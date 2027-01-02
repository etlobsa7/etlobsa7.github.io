#!/usr/bin/env python3
"""Cuts the site's font files to the characters its pages really use, without changing how anything looks.

Each big file gets a small "-core" twin with the everyday letters, digits and signs. In assets/fonts/fonts.css the twin takes those
characters and the big file keeps the rest, so the browser fetches a big file only when a page holds a rare character (é, پ).
Needs: pip install fonttools brotli.   Usage: python3 tools/small_fonts.py [--check]   (--check: is fonts.css up to date, and are all
characters of the pages in the core files?)
"""
import pathlib, re, subprocess, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
FONTS, CSS = ROOT / 'assets/fonts', ROOT / 'assets/fonts/fonts.css'
ARABIC = 'U+060C, U+061B, U+061F, U+0621-063A, U+0640-0652, U+0660-066C, U+0670'
LATIN = 'U+0020-007E, U+00A0, U+00AB, U+00B0-00B2, U+00B7, U+00BB, U+00D7, U+2009-200F, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+202A-202F, U+2060-206F, U+2212'

def chars(r):
    out = set()
    for p in r.replace(' ', '').split(','):
        a, _, b = p[2:].partition('-'); out |= set(range(int(a, 16), int(b or a, 16) + 1))
    return out
def ranges(s):
    out, run = [], []
    for c in sorted(s) + [None]:
        if run and c != run[-1] + 1: out.append('U+%04X' % run[0] + ('-%04X' % run[-1] if run[-1] > run[0] else '')); run = []
        run.append(c)
    return ', '.join(out)

def main(check):
    css = CSS.read_text()
    faces = re.findall(r'/\* [\w-]+ \*/\n@font-face \{.*?\n\}\n', css, flags=re.S)
    head, out, core_all = css[:css.index(faces[0])], [], set()
    big = {}                                               # every big file's full range: what its own face and its core face hold together
    for f in faces:
        name = re.search(r'/fonts/([\w-]+)\.woff2', f).group(1)
        big.setdefault(name.removesuffix('-core'), set()).update(chars(re.search(r'unicode-range: (.*?);', f).group(1)))
    for f in faces:
        name, kind = re.search(r'/fonts/([\w-]+)\.woff2', f).group(1), re.match(r'/\* ([\w-]+) \*/', f).group(1)
        if name.endswith('-core'): continue
        core = chars({'arabic': ARABIC, 'latin': LATIN}.get(kind, '') or 'U+0') & big[name]
        rng = lambda s: re.sub(r'unicode-range: .*?;', lambda m: 'unicode-range: ' + ranges(s) + ';', f)
        if core:
            core_all |= core; small = FONTS / (name + '-core.woff2')
            if not check:
                subprocess.run([sys.executable, '-m', 'fontTools.subset', str(FONTS / (name + '.woff2')), '--unicodes=' + ranges(core).replace(' ', ''), '--layout-features=*', '--flavor=woff2', '--output-file=' + str(small)], check=True)
                print(f'{name}: {(FONTS / (name + ".woff2")).stat().st_size} -> {small.stat().st_size} bytes')
            out.append(rng(core).replace(name + '.woff2', name + '-core.woff2').replace('/* ' + kind + ' */', '/* ' + kind + '-core */'))
            f = rng(big[name] - core)
        out.append(f)
    new = head + ''.join(out)
    if not check: CSS.write_text(new); return
    text = ''.join((ROOT / p).read_text() for p in ('index.html', 'app/index.html', 'demo/index.html', '404.html'))
    rare = sorted({c for c in text if ord(c) > 126 and ord(c) not in core_all}); ok = new == css
    print('fonts.css', 'is up to date' if ok else 'is OUT OF DATE: run tools/small_fonts.py', '| characters on the pages outside the core files:', ' '.join('%s U+%04X' % (c, ord(c)) for c in rare) or 'none')
    sys.exit(0 if ok else 1)
main('--check' in sys.argv)
