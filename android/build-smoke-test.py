#!/usr/bin/env python3
"""Build the optional Android instrumentation checks with the app's local key."""
import json
import os
from pathlib import Path
import shutil
import zipfile
from build import ROOT, java_tools, run

sdk = Path(os.environ.get('ANDROID_HOME', str(ROOT / '.local' / 'sdk')))
tools = sdk / 'build-tools' / '35.0.0'
android_jar = sdk / 'platforms' / 'android-35' / 'android.jar'
java = java_tools()
work = ROOT / '.local' / 'smoke-build'
if work.exists(): shutil.rmtree(work)
for name in ['classes', 'dex']: (work / name).mkdir(parents=True, exist_ok=True)
run([tools / 'aapt2', 'link', '-o', work / 'unsigned.apk', '-I', android_jar, '--manifest', ROOT / 'tests' / 'AndroidManifest.xml'])
run([java['javac'], '-encoding', 'UTF-8', '-source', '8', '-target', '8', '-Xlint:-options',
     '-bootclasspath', str(tools / 'core-lambda-stubs.jar') + os.pathsep + str(android_jar),
     '-classpath', android_jar, '-d', work / 'classes', ROOT / 'tests' / 'SmokeInstrumentation.java'])
run([java['java'], '-cp', tools / 'lib' / 'd8.jar', 'com.android.tools.r8.D8', '--min-api', '26',
     '--lib', android_jar, '--output', work / 'dex', *sorted((work / 'classes').rglob('*.class'))])
with zipfile.ZipFile(work / 'unsigned.apk', 'a', compression=zipfile.ZIP_DEFLATED) as apk:
    apk.write(work / 'dex' / 'classes.dex', 'classes.dex')
run([tools / 'zipalign', '-f', '4', work / 'unsigned.apk', work / 'aligned.apk'])
signing_dir = ROOT / '.local' / 'signing'
signing = json.loads((signing_dir / 'credentials.json').read_text())
env = dict(os.environ, METEOR_ANDROID_STORE_PASS=signing['password'])
run([java['java'], '-jar', tools / 'lib' / 'apksigner.jar', 'sign', '--ks', signing_dir / 'meteor-web-online.p12',
     '--ks-type', 'PKCS12', '--ks-key-alias', signing['alias'], '--ks-pass', 'env:METEOR_ANDROID_STORE_PASS',
     '--key-pass', 'env:METEOR_ANDROID_STORE_PASS', '--out', work / 'smoke.apk', work / 'aligned.apk'], env=env)
print('Test APK:', work / 'smoke.apk')
