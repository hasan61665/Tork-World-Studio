import base64, gzip, re, shutil, sys
from pathlib import Path
root=Path(__file__).resolve().parent
engine=Path(sys.argv[1]).resolve()
three=Path(sys.argv[2]).resolve()
out=root/'android/app/src/main/assets'
out.mkdir(parents=True,exist_ok=True)
html=(root/'index.html').read_text(encoding='utf8')
pat=r'(<script type="text/plain" id="tork-pay-main">)(.*?)(</script>)'
m=re.search(pat,html,re.S)
assert m
js=gzip.decompress(base64.b64decode(m[2])).decode()
assert "const VIBE_CDN=new URL('./vendor/vibe-engine/',document.baseURI).href;" in js
assert 'cdn.jsdelivr.net' not in js
js=js.replace('Vibe motoru yüklenemedi. İnternet bağlantısı veya yerel motor paketi gerekli.','APK içindeki yerel Vibe motoru yüklenemedi.')
js=js.replace('Vibe motoru · İlk kullanımda motor ve doku bağlantısı gerekir','Vibe motoru · Yerel motor ve dokular')
js=js.replace('Vibe Web Engine (MIT) ve Poly Haven PBR (CC0). Motor ve dokular bu s\\xFCr\\xFCmde internetten veya yerel paketten y\\xFCklenir.','Vibe Web Engine (MIT) ve Poly Haven PBR (CC0). Motor ve dokular APK içinde yereldir.')
# Let native Android rotate only the explorer; menu layout remains the supplied HTML's.
shim='<script>if(window.TorkNative){window.Capacitor={Plugins:{ScreenOrientation:{lock:async()=>{window.TorkNative.landscape(true)},unlock:async()=>{window.TorkNative.landscape(false)}}}};}</script>'
html=html.replace('</head>',shim+'</head>',1)
encoded=base64.b64encode(gzip.compress(js.encode(),mtime=0)).decode()
html=re.sub(pat,lambda m:m[1]+encoded+m[3],html,flags=re.S)
assert 'cdn.jsdelivr.net' not in html
(out/'index.html').write_text(html,encoding='utf8')
(root/'verify-main.js').write_text(js,encoding='utf8')
vendor=out/'vendor/vibe-engine'
shutil.copytree(engine/'src',vendor/'src',dirs_exist_ok=True)
shutil.copytree(engine/'samples/public',vendor/'samples/public',dirs_exist_ok=True)
shutil.copytree(three/'build',out/'node_modules/three/build',dirs_exist_ok=True)
shutil.copytree(three/'examples/jsm',out/'node_modules/three/examples/jsm',dirs_exist_ok=True)
licenses=out/'licenses';licenses.mkdir(exist_ok=True)
shutil.copy2(engine/'LICENSE',licenses/'vibe-MIT.txt')
shutil.copy2(three/'LICENSE',licenses/'three-MIT.txt')
for d in ('textures','textures-512'):
 p=vendor/'samples/public/nyc'/d/'manifest.json'
 assert p.is_file(),p
assert (out/'node_modules/three/build/three.module.js').is_file()
assert (vendor/'src/world/MapWorld.js').is_file()
print('Offline assets:',sum(p.stat().st_size for p in out.rglob('*') if p.is_file()),'bytes')
