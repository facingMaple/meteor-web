#!/usr/bin/env python3
"""Convert the shared full-bleed PNG with the same JDK as the APK build."""
import subprocess

from build import MAIN, REPO, ROOT, java_tools


if __name__ == '__main__':
    subprocess.run([
        java_tools()['java'], '-Djava.awt.headless=true', ROOT / 'LauncherIcons.java',
        REPO / 'desktop' / 'app' / 'assets' / 'icon-source.png', MAIN / 'res',
    ], check=True)
