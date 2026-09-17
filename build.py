#!/usr/bin/env python3
"""Bundle index.html + style.css + js/*.js into one standalone meadowfall.html.

The multi-file version is the one to edit; re-run this to regenerate the
single-file build:  python3 build.py
"""
import re, pathlib, datetime

root = pathlib.Path(__file__).parent
html = (root / 'index.html').read_text()

# --- inline the stylesheet -------------------------------------------------
css = (root / 'style.css').read_text()
html = html.replace(
    '<link rel="stylesheet" href="style.css">',
    '<style>\n' + css.rstrip() + '\n</style>'
)

# --- inline every script in its original order -----------------------------
srcs = re.findall(r'<script src="([^"]+)"></script>', html)
if not srcs:
    raise SystemExit('no external scripts found - did index.html change?')

bundle_parts = []
for src in srcs:
    code = (root / src).read_text()
    # a literal </script> inside JS would close the tag early; none today,
    # but split it defensively so the build can never produce broken HTML
    code = code.replace('</script>', '<\\/script>')
    bundle_parts.append(f'/* ===== {src} ===== */\n{code.rstrip()}')

bundle = '<script>\n' + '\n\n'.join(bundle_parts) + '\n</script>'

# replace the first script tag with the bundle, drop the rest
first = f'<script src="{srcs[0]}"></script>'
html = html.replace(first, bundle, 1)
for src in srcs[1:]:
    html = html.replace(f'<script src="{src}"></script>\n', '')
    html = html.replace(f'<script src="{src}"></script>', '')

# tidy the blank lines left behind
html = re.sub(r'\n{3,}', '\n\n', html)

banner = (f'<!-- Meadowfall - single-file build, generated {datetime.date.today()} '
          'by build.py. Edit the files in js/ and re-run the script. -->\n')
html = html.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n' + banner.rstrip(), 1)

out = root / 'meadowfall.html'
out.write_text(html)
print(f'wrote {out.name}: {len(html):,} bytes, {len(srcs)} scripts + 1 stylesheet inlined')
