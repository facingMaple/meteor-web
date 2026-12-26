#!/usr/bin/env python3
"""Build a small signed WebView APK using the Android SDK, without Gradle."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import secrets
import shutil
import subprocess
import xml.etree.ElementTree as ET
import zipfile

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent
MAIN = ROOT / 'app' / 'src' / 'main'
BUILD = ROOT / 'build'
DEFAULT_OUTPUT = ROOT / 'apk' / 'release'
ANDROID = '{http://schemas.android.com/apk/res/android}'

def run(args, **options):
    args = [str(value) for value in args]
    print('+', ' '.join(args), flush=True)
    subprocess.run(args, check=True, **options)

def java_tools():
    home = os.environ.get('JAVA_HOME')
    candidates = [Path(home)] if home else []
    candidates += [Path('/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home')]
    for candidate in candidates:
        if (candidate / 'bin' / 'javac').exists():
            return {name: candidate / 'bin' / name for name in ['java', 'javac', 'keytool']}
    return {name: shutil.which(name) or name for name in ['java', 'javac', 'keytool']}

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--sdk', type=Path, default=Path(os.environ.get('ANDROID_HOME', str(ROOT / '.local' / 'sdk'))))
    parser.add_argument('--output', type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    output_dir = args.output.resolve()
    sdk = args.sdk.resolve()
    tools = sdk / 'build-tools' / '35.0.0'
    android_jar = sdk / 'platforms' / 'android-35' / 'android.jar'
    java = java_tools()
    for path in [tools / 'aapt2', tools / 'lib' / 'd8.jar', tools / 'apksigner', tools / 'zipalign', android_jar]:
        if not path.exists():
            raise SystemExit('Missing Android build dependency: ' + str(path) + '\nRun: python3 android/bootstrap.py')
    if BUILD.exists():
        shutil.rmtree(BUILD)
    for directory in ['gen', 'classes', 'dex']:
        (BUILD / directory).mkdir(parents=True, exist_ok=True)
    if output_dir == DEFAULT_OUTPUT:
        # Release directory is fully managed by this script: rebuild it from scratch.
        if output_dir.exists():
            shutil.rmtree(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    manifest = ET.parse(MAIN / 'AndroidManifest.xml').getroot()
    version = manifest.get(ANDROID + 'versionName')
    package = manifest.get('package')
    app_name = ET.parse(MAIN / 'res' / 'values' / 'strings.xml').find("string[@name='app_name']").text
    output = output_dir / (app_name + '.apk')
    # Remove stale artifacts from earlier builds, including the apksigner .idsig file.
    for suffix in ['.apk', '.apk.idsig', '.apk.sha256', '.build.json']:
        Path(str(output) + suffix).unlink(missing_ok=True)
    run([tools / 'aapt2', 'compile', '--dir', MAIN / 'res', '-o', BUILD / 'resources.zip'])
    run([tools / 'aapt2', 'link', '-o', BUILD / 'resources.apk', '-I', android_jar,
         '--manifest', MAIN / 'AndroidManifest.xml', '--java', BUILD / 'gen',
         '-A', MAIN / 'assets', BUILD / 'resources.zip'])
    sources = sorted((MAIN / 'java').rglob('*.java')) + sorted((BUILD / 'gen').rglob('*.java'))
    run([java['javac'], '-encoding', 'UTF-8', '-source', '8', '-target', '8', '-Xlint:-options',
         '-bootclasspath', str(tools / 'core-lambda-stubs.jar') + os.pathsep + str(android_jar),
         '-classpath', android_jar, '-d', BUILD / 'classes', *sources])
    classes = sorted((BUILD / 'classes').rglob('*.class'))
    run([java['java'], '-cp', tools / 'lib' / 'd8.jar', 'com.android.tools.r8.D8',
         '--release', '--min-api', '26', '--lib', android_jar, '--output', BUILD / 'dex', *classes])
    unsigned = BUILD / 'unsigned.apk'
    shutil.copyfile(BUILD / 'resources.apk', unsigned)
    with zipfile.ZipFile(unsigned, 'a', compression=zipfile.ZIP_DEFLATED) as apk:
        for dex in sorted((BUILD / 'dex').glob('*.dex')):
            apk.write(dex, dex.name)
    run([tools / 'zipalign', '-f', '4', unsigned, BUILD / 'aligned.apk'])
    signing_dir = ROOT / '.local' / 'signing'
    signing_dir.mkdir(parents=True, exist_ok=True)
    signing_config = signing_dir / 'credentials.json'
    keystore = signing_dir / 'meteor-web-online.p12'
    if signing_config.exists():
        signing = json.loads(signing_config.read_text())
        if not keystore.exists():
            raise SystemExit('Signing configuration exists but the keystore is missing; restore it before building an update.')
    else:
        if keystore.exists():
            raise SystemExit('Keystore exists but its credentials are missing; restore the credentials before continuing.')
        signing = {'alias': 'meteor-web-online', 'password': secrets.token_urlsafe(32)}
        signing_config.write_text(json.dumps(signing))
        signing_config.chmod(0o600)
    env = dict(os.environ, METEOR_ANDROID_STORE_PASS=signing['password'])
    if not keystore.exists():
        run([java['keytool'], '-genkeypair', '-keystore', keystore, '-storetype', 'PKCS12',
             '-alias', signing['alias'], '-keyalg', 'RSA', '-keysize', '3072', '-validity', '10000',
             '-dname', 'CN=Meteor Web Online, O=Local Development, C=CN',
             '-storepass:env', 'METEOR_ANDROID_STORE_PASS', '-keypass:env', 'METEOR_ANDROID_STORE_PASS'], env=env)
        keystore.chmod(0o600)
    signer = [str(java['java']), '-jar', str(tools / 'lib' / 'apksigner.jar')]
    run([*signer, 'sign', '--ks', keystore, '--ks-type', 'PKCS12', '--ks-key-alias', signing['alias'],
         '--ks-pass', 'env:METEOR_ANDROID_STORE_PASS', '--key-pass', 'env:METEOR_ANDROID_STORE_PASS',
         '--out', output, BUILD / 'aligned.apk'], env=env)
    verification = subprocess.run([*signer, 'verify', '--verbose', '--print-certs', str(output)], check=True, capture_output=True, text=True)
    (BUILD / 'signature-verification.txt').write_text(verification.stdout)
    print(verification.stdout, end='')
    run([tools / 'zipalign', '-c', '4', output])
    badging = subprocess.run([str(tools / 'aapt2'), 'dump', 'badging', str(output)], check=True, capture_output=True, text=True)
    (BUILD / 'package-badging.txt').write_text(badging.stdout)
    if "name='" + package + "'" not in badging.stdout or "targetSdkVersion:'35'" not in badging.stdout:
        raise SystemExit('Unexpected packaged application metadata')
    if "application-label:'" + app_name + "'" not in badging.stdout:
        raise SystemExit('Unexpected installed application name')
    with zipfile.ZipFile(output) as apk:
        if 'classes.dex' not in apk.namelist() or apk.read('assets/webview-bootstrap.js') != (MAIN / 'assets' / 'webview-bootstrap.js').read_bytes():
            raise SystemExit('Packaged code or viewport configuration missing')
    digest = hashlib.sha256(output.read_bytes()).hexdigest()
    output.with_suffix('.apk.sha256').write_text(digest + '  ' + output.name + '\n')
    metadata = {'package': package, 'app_name': app_name, 'version': version, 'url': 'https://linfengya.cn/lx/', 'minSdk': 26,
                'targetSdk': 35, 'bytes': output.stat().st_size, 'sha256': digest, 'signed': True}
    output.with_suffix('.build.json').write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + '\n')
    print('APK ready:', output, '(' + str(output.stat().st_size) + ' bytes)')
    print('Keep android/.local/signing/ backed up privately to sign future updates.')

if __name__ == '__main__':
    main()
