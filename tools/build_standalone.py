"""Gera dist/vale-aurora.html: um único arquivo com todo o jogo (JS e CSS embutidos).
Pode ser aberto direto no navegador (inclusive no celular), sem servidor.
Uso: python3 tools/build_standalone.py [caminho/do/esbuild]
"""
import base64, json, os, subprocess, sys, re
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
esbuild = sys.argv[1] if len(sys.argv) > 1 else 'esbuild'
js = subprocess.check_output([esbuild, os.path.join(root, 'js/main.js'), '--bundle', '--format=iife', '--minify'], cwd=root).decode()
css = open(os.path.join(root, 'css/style.css'), encoding='utf-8').read()
icon = 'data:image/png;base64,' + base64.b64encode(open(os.path.join(root, 'assets/icon-192.png'), 'rb').read()).decode()
html = open(os.path.join(root, 'index.html'), encoding='utf-8').read()
html = html.replace('<link rel="manifest" href="manifest.webmanifest">', '')
html = re.sub(r'<link rel="(icon|apple-touch-icon)" href="assets/icon-192.png">', lambda m: f'<link rel="{m.group(1)}" href="{icon}">', html)
html = html.replace('<link rel="stylesheet" href="css/style.css">', '<style>' + css + '</style>')
html = html.replace('<script type="module" src="js/main.js"></script>',
    '<script>' + js.replace('</script', '<\\/script') + '</script>')
os.makedirs(os.path.join(root, 'dist'), exist_ok=True)
out = os.path.join(root, 'dist/vale-aurora.html')
open(out, 'w', encoding='utf-8').write(html)
print(out, round(os.path.getsize(out) / 1e6, 2), 'MB')
