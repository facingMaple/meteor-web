"""Zip a directory with explicit UTF-8 names (Windows Explorer / Archive Utility compatible).

Preserves executable permission bits and symbolic links (needed for macOS .app bundles).

Usage: python3 zip_dir.py <source-dir> <archive.zip> [archive-root-name]
"""
import os
import stat
import sys
import zipfile

FIXED_DATE = (2026, 12, 25, 0, 0, 0)


def scan(source):
    """Collect (relative_path, absolute_path, kind) entries; never follow symlinks."""
    entries = []

    def walk(directory, relative):
        with os.scandir(directory) as iterator:
            children = sorted(iterator, key=lambda item: item.name)
        for entry in children:
            rel = f'{relative}/{entry.name}' if relative else entry.name
            full = entry.path
            if entry.is_symlink():
                entries.append((rel, full, 'symlink'))
            elif entry.is_dir(follow_symlinks=False):
                walk(full, rel)
            elif entry.is_file(follow_symlinks=False):
                entries.append((rel, full, 'file'))

    walk(source, '')
    entries.sort(key=lambda item: item[0])
    return entries


def main():
    source, archive = sys.argv[1], sys.argv[2]
    root_name = sys.argv[3] if len(sys.argv) > 3 else os.path.basename(source.rstrip('/'))
    source = os.path.abspath(source)
    entries = scan(source)
    files = 0
    with zipfile.ZipFile(archive, 'w', zipfile.ZIP_DEFLATED, compresslevel=6, allowZip64=True) as bundle:
        for relative, full, kind in entries:
            st = os.lstat(full)
            arcname = f'{root_name}/{relative}'
            mode = stat.S_IMODE(st.st_mode)
            date_time = FIXED_DATE
            if kind == 'symlink':
                info = zipfile.ZipInfo(arcname, date_time=date_time)
                info.create_system = 3  # Unix
                info.external_attr = (stat.S_IFLNK | 0o777) << 16
                bundle.writestr(info, os.readlink(full).encode('utf-8'), compress_type=zipfile.ZIP_STORED)
                continue
            info = zipfile.ZipInfo(arcname, date_time=date_time)
            info.create_system = 3  # Unix
            info.external_attr = (stat.S_IFREG | (mode or 0o644)) << 16
            info.compress_type = zipfile.ZIP_DEFLATED
            # Python sets the UTF-8 name flag automatically for non-ASCII names.
            with open(full, 'rb') as handle, bundle.open(info, 'w') as target:
                while True:
                    chunk = handle.read(1 << 20)
                    if not chunk:
                        break
                    target.write(chunk)
            files += 1
    print(f'[zip] {os.path.basename(archive)}: {files} files, {os.path.getsize(archive) / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
