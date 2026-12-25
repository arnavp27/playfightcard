#!/usr/bin/env python3
"""Try the app on a real phone over your own Wi-Fi. Nothing is published.

    python3 tools/phone.py            then open the address it prints on the phone
    python3 tools/phone.py --port 8600

Phones only allow the camera on secure pages, so this makes its own certificate
the first time (kept in ~/Library/Caches/fight-card-phone, never in this folder).
The phone will warn about it once. Press Ctrl+C here to stop.
"""
import argparse, http.server, os, shutil, socket, ssl, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
KEYS = Path.home() / 'Library' / 'Caches' / 'fight-card-phone'
# Only these are served, so notes, tools and hidden files stay on the Mac.
ALLOWED = ('index.html', 'manifest.webmanifest', 'css/', 'js/', 'data/', 'icons/', 'characters/characters.json', 'characters/web/', 'characters/cutouts/')
TYPES = {'.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.avif': 'image/avif', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.html': 'text/html; charset=utf-8'}


def address():
    """This Mac's address on the local network. Nothing is sent."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('192.168.255.255', 9))
        return s.getsockname()[0]
    except OSError:
        return '127.0.0.1'
    finally:
        s.close()


def certificate(ip):
    KEYS.mkdir(parents=True, exist_ok=True)
    os.chmod(KEYS, 0o700)
    crt, key, conf = KEYS / f'{ip}.crt', KEYS / f'{ip}.key', KEYS / 'req.conf'
    if crt.exists() and key.exists() and subprocess.run(['/usr/bin/openssl', 'x509', '-checkend', '86400', '-noout', '-in', str(crt)], capture_output=True).returncode == 0:
        return crt, key
    conf.write_text(f'[req]\ndistinguished_name=dn\nx509_extensions=ext\nprompt=no\n[dn]\nCN={ip}\n[ext]\nsubjectAltName=IP:{ip},IP:127.0.0.1,DNS:localhost\nbasicConstraints=critical,CA:FALSE\nextendedKeyUsage=serverAuth\n')
    old = os.umask(0o077)
    try:
        r = subprocess.run(['/usr/bin/openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-days', '60', '-config', str(conf), '-keyout', str(key), '-out', str(crt)], capture_output=True, text=True)
    finally:
        os.umask(old)
    if r.returncode:
        sys.exit('Could not make a certificate:\n' + r.stderr)
    os.chmod(key, 0o600)
    return crt, key


class Handler(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, **TYPES}

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)

    def send_head(self):
        path = Path(self.translate_path(self.path)).resolve()
        if path == ROOT:
            path = ROOT / 'index.html'
        try:
            rel = path.relative_to(ROOT).as_posix()
        except ValueError:
            rel = ''
        ok = any(rel == a or (a.endswith('/') and rel.startswith(a)) for a in ALLOWED)
        if not ok or not path.is_file() or any(p.startswith('.') for p in rel.split('/')):
            self.send_error(404)
            return None
        return super().send_head()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def log_message(self, fmt, *args):
        if len(args) > 1 and str(args[1])[:1] in '45':
            print('  problem:', fmt % args)


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True

    def finish_request(self, request, client):
        request.settimeout(30)
        super().finish_request(request, client)

    def handle_error(self, request, client):
        pass  # phones drop connections while they decide whether to trust the page


def main():
    p = argparse.ArgumentParser(description='Serve the app to a phone on the same Wi-Fi.')
    p.add_argument('--port', type=int, default=8443)
    port = p.parse_args().port
    ip = address()
    crt, key = certificate(ip)
    try:
        httpd = Server(('0.0.0.0', port), Handler)
    except OSError as e:
        sys.exit(f'Port {port} is busy ({e.strerror}). Try: python3 tools/phone.py --port {port + 1}')
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(crt, key)
    # Handshakes happen in each connection's own thread, so one slow phone cannot block the rest.
    httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True, do_handshake_on_connect=False)
    url = f'https://{ip}:{port}/'
    print(f'\n  On your phone (same Wi-Fi), open:\n\n      {url}\n\n  The phone will say the page is not private. That is this Mac\'s own certificate.\n  iPhone: Show Details, then "visit this website".   Android: Advanced, then Proceed.\n  If nothing loads, allow incoming connections for Python when the Mac asks.\n\n  Press Ctrl+C to stop.\n', flush=True)
    if ip == '127.0.0.1':
        print('  No Wi-Fi address found, so only this Mac can open it.\n', flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print('\n  Stopped.')


if __name__ == '__main__':
    main()
