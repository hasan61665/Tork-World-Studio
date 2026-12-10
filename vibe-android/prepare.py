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
# Correct camera-relative movement; camera yaw is player yaw minus PI.
def replace_once(old,new):
 global js
 assert js.count(old)==1, 'Unexpected bridge source: '+old[:100]
 js=js.replace(old,new,1)
replace_once(
 'let dx=(Math.cos(p.yaw)*mx+Math.sin(p.yaw)*my)*dt*speed/L,dz=(-Math.sin(p.yaw)*mx+Math.cos(p.yaw)*my)*dt*speed/L;',
 'let [dx,dz]=__torkVibe_moveVector(p.yaw,mx,my,dt*speed/L);')
replace_once('class VibeViewer{', '''function __torkVibe_moveVector(yaw,mx,my,scale){
 return [(-Math.cos(yaw)*mx+Math.sin(yaw)*my)*scale,(Math.sin(yaw)*mx+Math.cos(yaw)*my)*scale];
}
class VibeViewer{''')
# Present progress before any heavy 3D setup, and retain it until the first frame is rendered.
replace_once('async function Zr(i=!1,t=null){Ki("explore");let e=ht("#xroot");if(Pf(),G.viewer)G.viewer.start();else try{',
 '''async function Zr(i=!1,t=null){if(G._opening3D)return;Ki("explore");let e=ht("#xroot");if(Pf(),G.viewer)G.viewer.start();else try{
 G._opening3D=true;
 const loading=ht("#prog");loading.classList.add("on");
 ht("#progTitle").textContent="3D dünya hazırlanıyor";
 ht("#progLog").textContent="Motor, arazi ve dokular yükleniyor…";
 ht("#progBar").style.width="3%";
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));''')
replace_once('adaptive:G.settings.adaptive}),G.viewer.controls.rotated',
 '''adaptive:G.settings.adaptive,progress:(value,label)=>{
  ht("#progBar").style.width=Math.max(3,Math.min(95,Math.round(value*95)))+"%";
  ht("#progLog").textContent=label;
 }}),G.viewer.controls.rotated''')
replace_once('G.viewer.start(),Hb()}catch(n){console.error(n),alert("3D',
 '''G.viewer.resize(),G.viewer.draw(0),G.viewer.start(),Hb();
 ht("#progBar").style.width="100%";ht("#progLog").textContent="Dünya hazır";
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 }catch(n){console.error(n),alert("3D''')
replace_once('"+n.message),om();return}kf(i)}function fm()', '"+n.message),om();return}finally{G._opening3D=false;ht("#prog").classList.remove("on")}kf(i)}function fm()')
replace_once('try{await next.load();if(this.disposed)',
 '''try{await next.load(old?undefined:(value,label)=>this.opts.progress?.(value,({
 "Loading map data":"Harita verileri hazırlanıyor","Terrain":"Arazi hazırlanıyor",
 "Sky and lighting":"Gökyüzü ve aydınlatma","Textures":"Yerel dokular yükleniyor",
 "Land and water":"Kara ve su yüzeyleri","Terrain surface":"Zemin geometrisi",
 "Road network":"Yollar oluşturuluyor","Buildings":"Binalar oluşturuluyor",
 "Street furniture":"Çevre ayrıntıları","Traffic":"Trafik hazırlanıyor","Ready":"İlk görüntü hazırlanıyor"
 })[label]||"3D dünya hazırlanıyor…"));if(this.disposed)''')
# Verify movement against the actual camera coordinate system at multiple headings.
import subprocess
helper=re.search(r'function __torkVibe_moveVector\(yaw,mx,my,scale\)\{.*?\n\}',js,re.S)[0]
subprocess.run(['node','-e',helper+'''
 const assert=require('node:assert/strict');
 for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2,0.73]){
  const right=[Math.cos(yaw-Math.PI),-Math.sin(yaw-Math.PI)];
  const forward=[-Math.sin(yaw-Math.PI),-Math.cos(yaw-Math.PI)];
  for(const [mx,my] of [[1,0],[-1,0],[0,1],[0,-1],[0.5,0.5]]){
   const [x,z]=__torkVibe_moveVector(yaw,mx,my,1);
   assert.ok(Math.abs(x*right[0]+z*right[1]-mx)<1e-9);
   assert.ok(Math.abs(x*forward[0]+z*forward[1]-my)<1e-9);
  }
 }
 console.log('Camera-relative joystick direction regression: passed');
 '''],check=True)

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
