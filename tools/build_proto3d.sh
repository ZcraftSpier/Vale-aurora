#!/bin/sh
# Gera dist/vale-aurora-3d-teste.html (arquivo único). Requer esbuild e three@0.160 (NODE_PATH).
# Uso: NODE_PATH=/caminho/node_modules sh tools/build_proto3d.sh /caminho/esbuild
set -e
ROOT=$(cd "$(dirname "$0")/.." && pwd)
"$1" "$ROOT/js/proto3d_main.js" --bundle --format=iife --minify --outfile="$ROOT/dist/proto3d.js"
python3 - "$ROOT" <<'PY'
import sys, os
root = sys.argv[1]
html = open(os.path.join(root, 'tools/proto3d.html'), encoding='utf-8').read()
js = open(os.path.join(root, 'dist/proto3d.js'), encoding='utf-8').read().replace('</script', '<\\/script')
open(os.path.join(root, 'dist/vale-aurora-3d-teste.html'), 'w', encoding='utf-8').write(html.replace('<!--SCRIPT-->', '<script>' + js + '</script>'))
os.remove(os.path.join(root, 'dist/proto3d.js'))
print('ok', round(os.path.getsize(os.path.join(root, 'dist/vale-aurora-3d-teste.html')) / 1e6, 2), 'MB')
PY
