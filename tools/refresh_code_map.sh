#!/bin/bash
# Refreshes the code map in graphify-out/. Run from anywhere: bash tools/refresh_code_map.sh
# The website, app and demo keep their code inside three index.html files, which graphify does not read.
# Their scripts are copied out for the build with every line at the same number as in the page
# (page-scripts/app.js line 900 is app/index.html line 900), then the copies are removed.
set -e
cd "$(dirname "$0")/.."
trap 'rm -rf page-scripts' EXIT
mkdir -p page-scripts
python3 - <<'PY'
import re
for page, name in (('index.html', 'site'), ('app/index.html', 'app'), ('demo/index.html', 'demo')):
    text = open(page, encoding='utf-8').read()
    out, at = [], 0
    for m in re.finditer(r'<script\b([^>]*)>(.*?)</script>', text, re.S):
        if 'src=' in m[1] or 'json' in m[1]:
            continue
        out.append('\n' * text.count('\n', at, m.start(2)) + m[2])
        at = m.end(2)
    open(f'page-scripts/{name}.js', 'w', encoding='utf-8').write(''.join(out))
PY
graphify update .
rm -rf graphify-out/20??-??-?? graphify-out/.graphify_build_state.json graphify-out/.graphify_labels.json.sig \
  graphify-out/.graphify_labels.pending.json graphify-out/.graphify_partition_cache.json
