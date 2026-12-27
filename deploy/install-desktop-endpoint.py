"""Install the desktop download page and the HTTPS routes. Do not publish releases here."""
from pathlib import Path
import shlex
import subprocess

root = Path(__file__).resolve().parent
config = root / 'desktop-updates.nginx'
page = root / 'desktop-download.html'
# On the production host, change only the include inside the existing TLS server.
# Keep the previous text in memory until nginx accepts the change.
remote = r"""
import json, os, pathlib, subprocess, sys, tempfile
data = json.loads(sys.stdin.buffer.read().decode('utf-8'))
site = pathlib.Path('/etc/nginx/conf.d/meteor-web.conf')
part = pathlib.Path('/etc/nginx/meteor-desktop-updates.nginx')
web = pathlib.Path('/var/www/meteor-web/desktop-updates')
web.mkdir(mode=0o755, exist_ok=True)
page = web / 'download.html'
if site.is_symlink() or part.is_symlink() or web.is_symlink() or page.is_symlink():
    sys.exit('Unexpected link in update configuration')
before = site.read_text(encoding='utf-8')
head, marker, tls = before.partition('listen 443 ssl')
anchor = '    location ^~ /lx/ {'
line = '    include /etc/nginx/meteor-desktop-updates.nginx;'
if not marker or 'server_name linfengya.cn www.linfengya.cn;' not in tls or tls.count(anchor) != 1:
    sys.exit('Check the HTTPS server block before installing')
if line not in tls:
    tls = tls.replace(anchor, line + '\n' + anchor)
after = head + marker + tls
changes = [(page, data['page']), (part, data['config']), (site, after)]
def replace(p, text):
    fd, tmp = tempfile.mkstemp(dir=str(p.parent), prefix='.meteor-deploy-')
    try:
        with os.fdopen(fd, 'wb') as f:
            f.write(text.encode('utf-8'))
            os.fchmod(f.fileno(), (p.stat().st_mode & 0o777) if p.exists() else 0o644)
        os.replace(tmp, str(p))
    finally:
        if os.path.exists(tmp):
            os.unlink(tmp)
subprocess.check_call(['nginx','-t'])
changed = {}
try:
    for p, text in changes:
        old = p.read_text(encoding='utf-8') if p.exists() else None
        if old == text:
            continue
        if p == site and old != before:
            sys.exit('Concurrent change in site config')
        changed[p] = old
        replace(p, text)
    if site in changed or part in changed:
        subprocess.check_call(['nginx','-t'])
        subprocess.check_call(['systemctl','reload','nginx'])
except BaseException:
    for p, old in changed.items():
        if old is None:
            if p.exists(): p.unlink()
        else: replace(p, old)
    raise
print('Updated:', sorted(str(p) for p in changed))
"""

if __name__ == '__main__':
    import argparse
    import json
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--install', action='store_true', help='Apply the HTTPS endpoint to the game server')
    args = parser.parse_args()
    payload = json.dumps({'page': page.read_text(encoding='utf-8'), 'config': config.read_text(encoding='utf-8')}).encode()
    if args.install:
        subprocess.run(['ssh', '-o', 'IdentitiesOnly=yes', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes',
                        '-i', str(root.parent / '.deploy/fengfengMac.pem'), 'root@43.142.241.129',
                        'python3 -c ' + shlex.quote(remote)], input=payload, check=True)
    else:
        print('Dry run. Add --install to update nginx and the full-client download page.')
