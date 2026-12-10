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

# Keep the native Vibe renderer, but use real multisample AA for alpha-tested leaves and facade edges.
replace_once("antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:true", "antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:true")
replace_once("({dusuk:.85,orta:1,yuksek:1.25,ultra:1.5})[this.quality]", "({dusuk:1,orta:1.2,yuksek:1.5,ultra:1.8})[this.quality]")
replace_once("new T.PerspectiveCamera(70,1,.2,7500)", "new T.PerspectiveCamera(70,1,.4,7500)")
replace_once("manifestIds:true,ktx2:false,arrayKtx2:false", "manifestIds:true,ktx2:false,arrayKtx2:false,maxAnisotropy:high?16:8")
replace_once("pbrSize:high?1024:512,streaming:", "pbrSize:high?1024:512,buildings:{lodDist:high?700:480,detailFloors:high?6:3,maxWindows:high?50000:22000},streaming:")
replace_once("pixelRatio:this.pr,aa:'fxaa',gbuffer:false", "pixelRatio:this.pr,aa:this.quality==='dusuk'?'fxaa':'msaa',msaa:high?4:2,gbuffer:false")
# Align roadside construction to Vibe's real road and sidewalk dimensions.
replace_once("function __torkVibe_vshape(p,W){", '''function __torkVibe_fillFrontage(map,p,W){
 const density=__torkVibe_vc(Number(p.buildingDensity)||0,0,100)/100;
 if(!density)return 0;
 const rng=__torkVibe_vrng((p.seed^0x5f37ac91)>>>0),cell=32;
 const bbox=poly=>({minX:Math.min(...poly.map(q=>q[0])),maxX:Math.max(...poly.map(q=>q[0])),minZ:Math.min(...poly.map(q=>q[1])),maxZ:Math.max(...poly.map(q=>q[1]))});
 const grow=(b,n)=>({minX:b.minX-n,maxX:b.maxX+n,minZ:b.minZ-n,maxZ:b.maxZ+n});
 const overlaps=(a,b)=>a.minX<b.maxX&&a.maxX>b.minX&&a.minZ<b.maxZ&&a.maxZ>b.minZ;
 function index(){
  const cells=new Map(),visit=(b,fn)=>{for(let i=Math.floor(b.minX/cell);i<=Math.floor(b.maxX/cell);i++)for(let j=Math.floor(b.minZ/cell);j<=Math.floor(b.maxZ/cell);j++)fn(i+":"+j)};
  return {add(o){visit(o.box,k=>{if(!cells.has(k))cells.set(k,[]);cells.get(k).push(o)})},query(b){let set=new Set();visit(b,k=>{for(const o of cells.get(k)||[])if(overlaps(b,o.box))set.add(o)});return set}};
 }
 const roads=index(),occupied=index(),protectedAreas=index(),segments=[];
 for(const r of map.roads){
  const st=W.roadStyle(r);
  for(let i=1;i<r.p.length;i++){
   const a=r.p[i-1],b=r.p[i],len=__torkVibe_vdist(a,b);if(len<.1)continue;
   const clearance=st.hw+st.sidewalk+.7;
   const seg={a,b,len,clearance,st,r,box:grow(bbox([a,b]),clearance+.02)};
   roads.add(seg);if(!r.b&&!(r.ly||0)&&st.sidewalk>0&&!st.link)segments.push(seg);
  }
 }
 // Preserve every park, pond, plaza, car park and pier as a designated area.
 for(const k of ["parks","water","parking","plazas","piers"])for(const o of map[k]||[])if(o.p?.length>=3)protectedAreas.add({box:bbox(o.p),p:o.p});
 const land=(x,z)=>!map.land.length||map.land.some(l=>__torkVibe_vinside(x,z,l.p));
 function roadFree(poly){
  const box=bbox(poly);
  // Work in the building's own local axes so diagonal street-front plots need not use an oversized AABB.
  const a=poly[0],b=poly[1],len=__torkVibe_vdist(a,b);if(len<.01)return false;
  const ux=(b[0]-a[0])/len,uz=(b[1]-a[1])/len,local=q=>[(q[0]-a[0])*ux+(q[1]-a[1])*uz,-(q[0]-a[0])*uz+(q[1]-a[1])*ux];
  const lb=bbox(poly.map(local));
  for(const s of roads.query(box))if(__torkVibe_vsegment(local(s.a),local(s.b),grow(lb,s.clearance)))return false;
  return true;
 }
 // Discard unsafe or duplicate footprints from scaled districts; this also removes overlapping surfaces.
 const kept=[];
 for(const b of map.buildings){
  if(!b.p||b.p.length<3)continue;const box=grow(bbox(b.p),.25);
  const pier=map.piers.some(l=>b.p.every(q=>__torkVibe_vinside(q[0],q[1],l.p)));
  if((!pier&&!b.p.every(q=>land(q[0],q[1])))||!roadFree(b.p)||occupied.query(box).size)continue;
  occupied.add({box});kept.push(b);
 }
 map.buildings=kept;
 const small=map.size<1000,step=small?9:18,maxAdd=Math.min(6500,Math.ceil(segments.reduce((n,s)=>n+s.len,0)/step*2));
 const style=p.cityType;
 const heightCap=({kirsal:10,kasaba:18,avrupa:30,akdeniz:22,dagli:14,col:18,sanayi:15,ada:30,modern:65,amerikan:48,karma:36})[style]||28;
 let added=0;
 outer:for(const s of segments){
  const ux=(s.b[0]-s.a[0])/s.len,uz=(s.b[1]-s.a[1])/s.len,nx=-uz,nz=ux;
  const count=Math.max(1,Math.floor(s.len/step));
  for(let i=0;i<count;i++)for(const side of [-1,1]){
   if(added>=maxAdd)break outer;
   if(rng()>Math.min(1,density*1.22))continue;
   const pos=(i+.5)*s.len/count;
   const width=Math.min(s.len/count-1.5,(small?6:12)+rng()*(small?2:4));
   if(width<4)continue;
   // Try a shallow house if the parcel is too narrow for a full-depth building.
   for(const depth of small?[6,4.5]:[12,9,6]){
    const setback=s.clearance+1.2+depth/2;
    const x=s.a[0]+ux*pos+nx*side*setback,z=s.a[1]+uz*pos+nz*side*setback;
    const poly=[[-width/2,-depth/2],[width/2,-depth/2],[width/2,depth/2],[-width/2,depth/2]].map(([u,v])=>[x+ux*u+nx*v,z+uz*u+nz*v]);
    if(poly.some(q=>q[0]<map.bounds.minX+1||q[0]>map.bounds.maxX-1||q[1]<map.bounds.minZ+1||q[1]>map.bounds.maxZ-1||!land(q[0],q[1])))continue;
    const box=grow(bbox(poly),.6);
    if(occupied.query(box).size||protectedAreas.query(box).size||!roadFree(poly))continue;
    const h=Math.round(Math.min(heightCap,5+rng()**1.8*(heightCap-5))*10)/10;
    map.buildings.push({p:poly,h,lv:Math.max(1,Math.round(h/3)),t:style==='sanayi'?'industrial':h<10?'house':'apartments'});
    occupied.add({box});added++;break;
   }
  }
 }
 // Avoid trees being generated in the new building footprints.
 map.trees=(map.trees||[]).filter(q=>!occupied.query({minX:q[0]-.5,maxX:q[0]+.5,minZ:q[1]-.5,maxZ:q[1]+.5}).size);
 return added;
}
function __torkVibe_vshape(p,W){''')
# Apply after all roads (including connections) exist, so the final minimap and geometry use the same parcels.
replace_once(" return map;\n}\nfunction __torkVibe_vheight", " __torkVibe_fillFrontage(map,p,W);\n return map;\n}\nfunction __torkVibe_vheight")
# Unit exercise uses actual shipped source and a synthetic street, independent of the GPU.
frontage=js[js.index('const __torkVibe_vc='):js.index('function __torkVibe_vshape(p,W){')]
subprocess.run(['node','-e',frontage+'''
 const assert=require('node:assert/strict');
 const map={size:500,bounds:{minX:-250,maxX:250,minZ:-250,maxZ:250},
  roads:[{p:[[-100,0],[100,0]],c:'residential'}],buildings:[],land:[],parks:[{p:[[-30,8],[30,8],[30,30],[-30,30]]}],water:[],parking:[],plazas:[],piers:[],trees:[]};
 const W={roadStyle:()=>({hw:3,sidewalk:2.7,link:false})};
 const n=__torkVibe_fillFrontage(map,{buildingDensity:100,seed:42,cityType:'kasaba'},W);
 assert.ok(n>=15,'Street should gain buildings: '+n);
 for(const b of map.buildings){
  assert.ok(b.p.every(q=>Math.abs(q[1])>6.4));
  assert.ok(!b.p.some(q=>q[0]>-30&&q[0]<30&&q[1]>8&&q[1]<30));
 }
 const zero={...map,buildings:[]};assert.equal(__torkVibe_fillFrontage(zero,{buildingDensity:0,seed:1},W),0);
 console.log('Roadside parcel clearance regression: passed; added '+n+' buildings');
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
