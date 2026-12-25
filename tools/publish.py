#!/usr/bin/env python3
"""Make the folder that goes online: only what the game needs, and nothing private.

    python3 tools/publish.py

Cloudflare Pages runs this after every change on the main branch and puts public/playfightcard online.
If something is wrong it stops, and the version that is online stays. Run it yourself to look at the result first.
"""
import html, json, re, sys
from pathlib import Path

SITE = 'playfightcard.pages.dev'   # the address. With a domain of your own, put that here
LISTED = False                     # True: search engines may show the page
TITLE = 'Fight Card'
ABOUT = 'Film yourself rolling 7 random heroes against 1 villain. Free, nothing to install, and your video stays on your phone.'

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'playfightcard'                               # Cloudflare looks for it here
WANTED = ['index.html', 'manifest.webmanifest', 'css', 'js', 'data', 'icons', 'characters/characters.json', 'characters/web', 'characters/small']
PRIVATE = re.compile(rb'/Users/|file://|localhost:\d|BEGIN [A-Z ]*PRIVATE KEY')


def page(text):
    """The front page, with what other apps show when somebody shares the link."""
    url, tags = f'https://{SITE}/', []
    for key, value in [('og:type', 'website'), ('og:url', url), ('og:title', TITLE), ('og:description', ABOUT), ('og:image', url + 'icons/preview.png'), ('og:image:width', '1200'), ('og:image:height', '630')]:
        tags.append(f'<meta property="{key}" content="{html.escape(value)}">')
    tags += ['<meta name="twitter:card" content="summary_large_image">', f'<link rel="canonical" href="{url}">']
    mark = '<meta name="theme-color"'
    if text.count(mark) != 1:
        sys.exit('index.html has changed: the place for the sharing tags is gone.')
    return text.replace(mark, '\n'.join(tags) + '\n' + mark)


def config(text):
    if text.count("site: ''") != 1:
        sys.exit("js/config.js has changed: there is no empty site: '' to fill in.")
    return text.replace("site: ''", f"site: '{SITE}'")


def headers():
    robots = '' if LISTED else '  X-Robots-Tag: noindex\n'
    return ('/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: no-referrer\n'
            '  Permissions-Policy: camera=(self), microphone=(self), geolocation=()\n' + robots)


MISSING = f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{TITLE}</title>
<body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:16px;text-align:center;background:#FFC91F;color:#14110F;font:700 22px system-ui"><p>There is nothing here.</p><a href="/" style="color:inherit">Play {TITLE}</a></body></html>
"""


def main():
    files = {}
    for name in WANTED:
        src = ROOT / name
        for f in ([src] if src.is_file() else sorted(p for p in src.rglob('*') if p.is_file())):
            if not f.name.startswith('.'):
                files[f.relative_to(ROOT).as_posix()] = f.read_bytes()
    files['index.html'] = page(files['index.html'].decode()).encode()
    files['js/config.js'] = config(files['js/config.js'].decode()).encode()
    files['_headers'] = headers().encode()
    files['404.html'] = MISSING.encode()

    # Better to stop here than to put something online that should not be there.
    for name, data in files.items():
        if name.endswith(('.html', '.js', '.css', '.json', '.webmanifest')) and PRIVATE.search(data):
            sys.exit(f'{name} mentions a folder or an address on this Mac. Nothing was made.')
    known = {c['id'] for c in json.loads(files['characters/characters.json'])['characters']}
    lost = [i for i in known if f'characters/web/{i}.avif' not in files]
    if lost:
        sys.exit('No picture for: ' + ', '.join(sorted(lost)))
    plain = [i for i in known if f'characters/small/{i}.webp' not in files]
    if plain:
        print('Phones that cannot read AVIF will not see: ' + ', '.join(sorted(plain)))

    changed = 0
    for name, data in files.items():
        f = OUT / name
        if not f.exists() or f.read_bytes() != data:
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_bytes(data)
            changed += 1
    for f in sorted(OUT.rglob('*'), reverse=True):   # only ever inside public/, which this script makes
        if f.is_file() and f.relative_to(OUT).as_posix() not in files:
            f.unlink()
        elif f.is_dir() and not any(f.iterdir()):
            f.rmdir()
    print(f'{OUT.relative_to(ROOT)}: {len(files)} files, {sum(map(len, files.values())) / 1e6:.1f} MB, {changed} new or changed.')
    print(f'Made for https://{SITE}/' + ('' if LISTED else '  (search engines are told not to list it)'))


if __name__ == '__main__':
    main()
