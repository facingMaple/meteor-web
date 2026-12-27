"""Package the complete browser runtime, including converted character assets."""
from pathlib import Path
from hashlib import sha256
import gzip
import json
import posixpath
import re
import subprocess
import sys
import tempfile
import zipfile
from release_files import public_runtime_file

ROOT = Path(__file__).resolve().parents[1]


def digest(data):
    return sha256(data).hexdigest()


def main():
    output = ROOT / 'artifacts'
    if '--local' in sys.argv:
        output /= 'compact'
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output) as temporary:
        staged = Path(temporary) / 'dist'
        subprocess.run(['node', str(ROOT / 'desktop/scripts/stage-game.mjs'), str(staged)], check=True)
        package_game(staged, output)


def package_game(staged, output):
    package = json.loads((ROOT / 'package.json').read_text())
    title = json.loads((ROOT / 'desktop/app/package.json').read_text())['productName']
    name = f"{title}-Web-v{package['version']}"
    target = output / f'{name}.zip'
    runtime_files = {
        'dist/' + path.relative_to(staged).as_posix(): path
        for path in staged.rglob('*')
        if path.is_file() and public_runtime_file(path.relative_to(staged).as_posix())
    }
    for filename in ['server.mjs', 'network-server.mjs']:
        path = ROOT / filename
        if not path.is_file():
            raise FileNotFoundError(filename)
        runtime_files[filename] = path
    launchers = sorted({*ROOT.glob('mac.*.command'), *ROOT.glob('windows.*.bat')}, key=lambda path: path.name)
    if not any('启动游戏' in path.name for path in launchers):
        raise FileNotFoundError('platform game launcher')
    for path in launchers:
        runtime_files[path.name] = path
    runtime_package = {
        'name': package['name'], 'version': package['version'],
        'private': True, 'type': 'module',
        'scripts': {'start': 'node server.mjs', 'dev': 'node server.mjs'},
    }
    run_instructions = [
        f'{title} Web 本地运行包',
        '',
        '请先完整解压，再运行。需要 Node.js 20 或更新版本。',
    ]
    if any(path.name.startswith('mac.') and path.name.endswith('.command') and '启动游戏' in path.name for path in launchers):
        run_instructions.append('macOS：双击「mac.启动游戏.command」，保留终端窗口。')
    if any(path.name.startswith('windows.') and path.name.endswith('.bat') and '启动游戏' in path.name for path in launchers):
        run_instructions.append('Windows：双击「windows.双击我启动游戏.bat」，保留命令窗口。')
    run_instructions.extend([
        '其他系统：在解压目录运行 npm start，打开 http://localhost:4173/ 。',
        '',
        'dist 包含游戏运行文件、人物转换网格、贴图、原骨架与动作、地图和声音。',
        '人物网格和适配数据已无损压缩，请使用随包提供的启动脚本或 npm start。',
        '当前精选人物与换装的转换网格及贴图已随包包含。',
        '运行不需要原始 PMX、Blender、Downloads 目录或 npm 安装依赖。',
        '不能直接双击 index.html 启动；请使用上述 HTTP 服务。',
    ])
    generated = {
        'package.json': (json.dumps(runtime_package, ensure_ascii=False, indent=2) + '\n').encode(),
        '运行说明.txt': ('\n'.join(run_instructions) + '\n').encode(),
    }
    records = []
    with tempfile.NamedTemporaryFile(dir=output, suffix='.zip', delete=False) as temporary:
        temp_path = Path(temporary.name)
    try:
        with zipfile.ZipFile(temp_path, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
            for filename, path in sorted(runtime_files.items()):
                data = path.read_bytes()
                info = zipfile.ZipInfo.from_file(path, arcname=f'{name}/{filename}')
                archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)
                records.append({'path': filename, 'bytes': len(data), 'sha256': digest(data)})
            for filename, data in generated.items():
                archive.writestr(f'{name}/{filename}', data)
                records.append({'path': filename, 'bytes': len(data), 'sha256': digest(data)})
            inventory = {
                'version': package['version'], 'files': records,
                'runtimeAssetsIncluded': 'Runtime dist tree excluding local debugger tools.',
                'originalPmxRequired': False,
            }
            archive.writestr(f'{name}/package-manifest.json', json.dumps(inventory, ensure_ascii=False, indent=2))

        with zipfile.ZipFile(temp_path) as archive:
            def read(filename):
                return archive.read(f'{name}/{filename}')

            expanded = sum(info.file_size for info in archive.infolist())
            included = {record['path'] for record in records}
            for record in records:
                data = read(record['path'])
                if len(data) != record['bytes'] or digest(data) != record['sha256']:
                    raise ValueError(f"Archive integrity failure: {record['path']}")
            # Check local module imports in the actual archive, including new
            # untracked runtime files that a Git-based packer could omit.
            imports = re.compile(r"(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(['\"])(\./[^'\"]+)\1")
            for filename in sorted(included):
                if not filename.endswith(('.js', '.mjs')):
                    continue
                for match in imports.finditer(read(filename).decode()):
                    relative = match[2].split('?')[0].split('#')[0]
                    required = posixpath.normpath(posixpath.join(posixpath.dirname(filename), relative))
                    if required not in included:
                        raise FileNotFoundError(f'{filename} imports missing packaged module {required}')
            characters = []
            enhanced_root = staged / 'assets' / 'enhanced'
            families = sorted(
                path.parent.name
                for path in enhanced_root.glob('*/manifest.json')
                if 'appearance' in json.loads(path.read_text())
            )
            for family in families:
                base = f'dist/assets/enhanced/{family}'
                manifest = json.loads(read(f'{base}/manifest.json'))
                if manifest.get('appearance') != family:
                    raise ValueError(f'{family}: packaged appearance identifier mismatch')
                mesh_path = posixpath.normpath(f"{base}/{manifest['mesh']}")
                packed_path = mesh_path + '.gz'
                skin = json.loads(gzip.decompress(read(packed_path)))
                mesh_directory = posixpath.dirname(mesh_path)
                textures = sorted({
                    material[field]
                    for material in skin['materials']
                    for field in ['texture', 'normal', 'roughnessMap']
                    if material.get(field) not in [None, '', 'null']
                })
                for texture in textures:
                    data = read(posixpath.normpath(f'{mesh_directory}/{texture}'))
                    is_png = data.startswith(b'\x89PNG\r\n\x1a\n')
                    is_jpeg = data.startswith(b'\xff\xd8\xff')
                    is_webp = data.startswith(b'RIFF') and data[8:12] == b'WEBP'
                    if not (is_png or is_jpeg or is_webp):
                        raise ValueError(f'{family}: invalid packaged PNG/JPEG/WebP {texture}')
                characters.append({'id': family, 'label': manifest['label'], 'mesh': packed_path, 'textures': len(textures)})
        if expanded >= 700_000_000:
            raise ValueError(f'Offline package too large: {expanded} bytes')
        temp_path.replace(target)
    finally:
        temp_path.unlink(missing_ok=True)
    summary = {
        'archive': str(target.relative_to(ROOT)), 'version': package['version'],
        'bytes': target.stat().st_size, 'unpackedBytes': expanded, 'sha256': digest(target.read_bytes()),
        'verifiedFiles': len(records), 'characters': characters,
        'originalPmxRequired': False,
    }
    target.with_suffix('.verification.json').write_text(json.dumps(summary, ensure_ascii=False, indent=2) + '\n')
    target.with_suffix('.zip.sha256').write_text(f"{summary['sha256']}  {target.name}\n")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
