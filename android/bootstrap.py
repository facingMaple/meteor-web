#!/usr/bin/env python3
"""Fetch the pinned Google SDK archives needed for a local macOS APK build."""
import hashlib
from pathlib import Path
import shutil
import sys
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parent
DOWNLOADS = ROOT / '.local' / 'downloads'
SDK = ROOT / '.local' / 'sdk'
ARCHIVES = [
    ('build-tools_r35_macosx.zip', '93ab8ce91230e067b5add4bfa79919c52b27f072', 'android-15', 'build-tools/35.0.0'),
    ('platform-35_r02.zip', '0bb560a90a7a2cbd0dd8348224d518b638fe7949', 'android-35', 'platforms/android-35'),
    ('platform-tools_r37.0.4-darwin.zip', 'd3a7b6bec229a1f6d4a820ca5b22eefbafdeb08f', 'platform-tools', 'platform-tools'),
]

def main():
    if sys.platform != 'darwin':
        raise SystemExit('Use an installed Android SDK with build.py --sdk on this platform; these bootstrap archives are for macOS.')
    DOWNLOADS.mkdir(parents=True, exist_ok=True)
    for name, checksum, prefix, target in ARCHIVES:
        archive = DOWNLOADS / name
        if not archive.exists():
            print('Downloading Google Android SDK:', name, flush=True)
            temporary = archive.with_suffix('.download')
            urllib.request.urlretrieve('https://dl.google.com/android/repository/' + name, temporary)
            temporary.replace(archive)
        # This pin is the checksum published in Google's repository2-1.xml.
        actual = hashlib.sha1(archive.read_bytes()).hexdigest()
        if actual != checksum:
            raise SystemExit('SDK archive checksum mismatch: ' + name)
        destination = SDK / target
        if destination.exists():
            continue
        extraction = ROOT / '.local' / 'unpack' / name.removesuffix('.zip')
        extraction.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(archive) as bundle:
            for entry in bundle.infolist():
                relative = Path(entry.filename)
                if relative.is_absolute() or '..' in relative.parts:
                    raise SystemExit('Invalid SDK archive path')
                path = Path(bundle.extract(entry, extraction))
                mode = (entry.external_attr >> 16) & 0o777
                if mode and path.is_file():
                    path.chmod(mode)
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(extraction / prefix), destination)
        shutil.rmtree(extraction)
        print('Ready:', destination.relative_to(ROOT), flush=True)
    print('Android SDK:', SDK)

if __name__ == '__main__':
    main()
