import * as T from 'three';
import {MapWorld,findSpawn,createCarVisual} from '@vibe/engine/world';
import {VehicleController} from '@vibe/engine/physics';
import {PostFX,TextureSets} from '@vibe/engine/render';
import {toVibeMap,toVibeTerrain} from './vibe-map.js';
import {tileAt,tileKey,tileOffset,withinWorld} from './tiles.js';
import {withinExport} from './region-export.js';
import {performanceMonitor} from './performance.js';
import {makeMetroRide} from './mobility.js';
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function freeScene(scene){
 const geos=new Set(),mats=new Set();
 scene.traverse(o=>{if(o.geometry)geos.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m)mats.add(m)});
 for(const g of geos)g.dispose();for(const m of mats)m.dispose();scene.clear();
}
export async function createVibeRuntime(host,play,o){
 const p=o.project,q=o.quality,R=p.worldRadius||p.radius,scale=Math.min(devicePixelRatio,q==='low'?1:q==='high'?1.5:1.25);
 const renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance',alpha:false});
 renderer.setPixelRatio(scale);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.shadowMap.enabled=q!=='low';renderer.shadowMap.type=T.PCFSoftShadowMap;host.prepend(renderer.domElement);
 const cam=new T.PerspectiveCamera(play?70:48,1,.12,8500);cam.rotation.order='YXZ';
 const mini=host.querySelector('.mini canvas'),miniBg=document.createElement('canvas');miniBg.width=miniBg.height=240;
 const joy=host.querySelector('.joy'),knob=host.querySelector('.knob'),overlay=host.querySelector('.overlay'),tileStatus=host.querySelector('.tileStatus'),can=renderer.domElement;
 const status=s=>{if(tileStatus){tileStatus.textContent=s;tileStatus.hidden=!s}};
 const texBase=new URL(q==='high'?'textures/':'textures-512/',document.baseURI).href;
 TextureSets.configure({base:texBase,manifestIds:true,ktx2:false,arrayKtx2:false});
 let stopped=false,paused=false,raf=0,observer,monitor,post=null,world=null,scene=null,w=null,ox=0,oz=0,activeKey='0:0',loading=false,failedKey='',retryAt=0,mode='walk',car=null,visual=null,physics=null,metro=null;
 let x=0,z=0,foot=0,flyY=0,yaw=0,pitch=0,move={x:0,y:0},left=null,right=null,anchorX=0,anchorY=0,rightX=0,rightY=0,keys=new Set(),last=0,frame=0,mapTime=0,acc=0,clock=o.night?22:12;
 const fits=(x,z)=>p.exportBounds?withinExport(x,z,p.exportBounds):withinWorld(x,z,R);
 function release(item){if(!item)return;item.world.traffic?.dispose?.();item.world.streamer?.dispose?.();item.world.atmo?.dispose?.();freeScene(item.scene)}
 async function build(area){
  const nextScene=new T.Scene(),{map,tunnels}=toVibeMap(area),terrain=toVibeTerrain(area);
  // MapWorld's heightfield uses metres above sea level, not relative elevations.
  if(terrain){const datum=Math.round(area.elevation[40]*10);terrain.h=terrain.h.map(v=>v+datum)}
  const url=terrain?URL.createObjectURL(new Blob([JSON.stringify(terrain)],{type:'application/json'})):null;
  const sp=findSpawn(map,map.bounds);
  const next=new MapWorld({scene:nextScene,renderer,data:{map,terrainUrl:url||undefined,farlandUrl:false},terrain:!!terrain,spawn:{at:{x:0,z:0}},timeOfDay:clock,atmosphere:{camera:cam},pbrSize:q==='high'?1024:512,filler:false,traffic:play&&o.trafficEnabled?{count:q==='high'?60:q==='balanced'?30:12,worker:false}:false,streaming:{radius:q==='low'?400:650,spawnRadius:250,budgetMs:2,uploadBytesPerFrame:1500000},water:{refraction:false}});
  try{await next.load((v,label)=>status('Dünya hazırlanıyor · '+Math.round(v*100)+'%'));if(stopped)throw Error('Dünya kapatıldı');next.atmo.camera=cam;
   const b=map.buildings.map(b=>b.p),roads=map.roads.map(r=>({a:r.p,w:r.w})),parks=[...map.parks.map(p=>({a:p.p,water:false})),...map.water.map(p=>({a:p.p,water:true}))];
   const h=(x,z,y)=>next.getGroundHeight(x,z,y),blocked=(x,z,y=h(x,z))=>Math.abs(x)>area.radius-1||Math.abs(z)>area.radius-1||(!next.isLand(x,z)&&next.carriagewayAt(x,z)<.5)||next.queryColliders(x,z,.4).some(b=>x>b.minX-.3&&x<b.maxX+.3&&z>b.minZ-.3&&z<b.maxZ+.3&&y+1.65>b.minY&&y+.12<b.maxY);
   next.group.userData.radius=area.radius;next.group.userData.vibe=true;
   return {world:next,scene:nextScene,w:{group:next.group,buildings:b,roads,parks,h,blocked,spawn:[sp.x,sp.z],tunnelPaths:tunnels}};
  }catch(e){release({world:next,scene:nextScene});throw e}finally{if(url)URL.revokeObjectURL(url)}
 }
 function install(item){
  if(post)post.dispose();world=item.world;scene=item.scene;w=item.w;
  try{post=new PostFX(renderer,scene,cam,{atmosphere:world.atmo,width:Math.max(1,host.clientWidth),height:Math.max(1,host.clientHeight),pixelRatio:scale,aa:'fxaa',gbuffer:false,ssr:false,volumetric:false,motionBlur:false})}catch(e){post=null;console.warn('Vibe post FX unavailable',e)}
  if(mini)o.mapDraw(miniBg,w);
 }
 function resize(){if(stopped)return;const a=host.clientWidth,b=host.clientHeight;if(a<1||b<1)return;renderer.setSize(a,b,false);cam.aspect=a/b;cam.updateProjectionMatrix();world?.setSize?.(a,b,scale);post?.setSize(a,b,scale)}
 function down(e){if(!play||paused||loading)return;can.setPointerCapture(e.pointerId);const r=host.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;if(px<r.width*.46&&left===null){left=e.pointerId;anchorX=px;anchorY=py;joy.style.left=px+'px';joy.style.top=py+'px';joy.style.display='block';move={x:0,y:0}}else if(right===null){right=e.pointerId;rightX=e.clientX;rightY=e.clientY}}
 function pointer(e){if(paused||loading)return;if(e.pointerId===left){const r=host.getBoundingClientRect(),dx=e.clientX-r.left-anchorX,dy=e.clientY-r.top-anchorY,l=Math.max(42,Math.hypot(dx,dy));move={x:dx/l,y:dy/l};knob.style.transform='translate('+move.x*34+'px,'+move.y*34+'px)'}else if(e.pointerId===right){yaw-=(e.clientX-rightX)*.003*o.sensitivity;pitch=clamp(pitch-(e.clientY-rightY)*.003*o.sensitivity,-1.45,1.45);rightX=e.clientX;rightY=e.clientY}}
 function up(e){if(e.pointerId===left){left=null;move={x:0,y:0};joy.style.display='none';knob.style.transform=''}if(e.pointerId===right)right=null}
 function keydown(e){keys.add(e.code);if(e.code==='Escape')pause(true);if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(e.code))e.preventDefault()}
 function keyup(e){keys.delete(e.code)}
 function pause(on){paused=on;move={x:0,y:0};left=right=null;keys.clear();if(joy)joy.style.display='none';if(overlay)overlay.classList.toggle('open',on)}
 function removeCar(){if(visual){scene?.remove(visual.root);visual.dispose();visual=null}car=null;physics=null;acc=0}
 function setMode(m){if(stopped||loading||metro||!['walk','fly','drive'].includes(m))return;removeCar();mode='walk';if(m==='drive'){
  if(w.blocked(x-ox,z-oz)){o.say('Araç için açık bir alana geç.');pause(false);return}
  physics=world.createPhysics();visual=createCarVisual('sedan',{color:0x355d80});car=new VehicleController(visual.spec);car.reset(new T.Vector3(x-ox,w.h(x-ox,z-oz),z-oz),yaw,physics);scene.add(visual.root);
 }else if(m==='fly')flyY=Math.max(foot+8,w.h(x-ox,z-oz)+8);else foot=w.h(x-ox,z-oz);
 mode=m;pause(false)}
 function toggleMetro(){if(metro){scene.remove(metro.group);metro.dispose();metro=null;w.group.visible=true;pause(false);return false}
  if(mode==='drive')setMode('walk');const ride=makeMetroRide(w.tunnelPaths,x-ox,z-oz);if(!ride){o.say('Bu bölgede yer altı metro hattı bulunmuyor.');return false}metro=ride;scene.add(ride.group);w.group.visible=false;pause(false);return true}
 function tryMove(gx,gz){if(!fits(gx,gz))return;const lx=gx-ox,lz=gz-oz,y=w.h(lx,lz,foot);if(!w.blocked(lx,lz,y)&&Math.abs(y-foot)<1.6){x=gx;z=gz;foot=y}}
 async function checkTile(){if(!play||loading||stopped||R<=p.radius)return;const [ix,iz]=tileAt(x,z),key=tileKey(ix,iz);if(key===activeKey||key===failedKey&&Date.now()<retryAt)return;loading=true;status('Yeni bölge yükleniyor…');let next;
  try{const area=await o.getArea(ix,iz,key);if(stopped)return;next=await build(area);if(stopped){release(next);return}const [nx,nz]=tileOffset(ix,iz);
   const lx=x-nx,lz=z-nz;if(mode!=='fly'&&next.w.blocked(lx,lz))throw Error('Yeni bölgedeki geçiş noktası kapalı');
   const prev={world,scene},m=mode;removeCar();ox=nx;oz=nz;install(next);next=null;foot=w.h(lx,lz);if(m==='drive'){mode='walk';loading=false;setMode('drive');loading=true}activeKey=key;failedKey='';status('');release(prev);
  }catch(e){if(next)release(next);if(!stopped){failedKey=key;retryAt=Date.now()+60000;status('Bölge yüklenemedi: '+e.message)}}finally{loading=false}}
 function loop(now){if(stopped)return;raf=requestAnimationFrame(loop);if(paused){last=now;return}if(now-frame<1000/(q==='high'?45:30)-1)return;const dt=Math.min(.05,(now-(last||now))/1000);last=frame=now;
  if(play&&!loading){const mx=move.x+(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0),my=move.y+(keys.has('KeyS')?1:0)-(keys.has('KeyW')?1:0),l=Math.max(1,Math.hypot(mx,my));
   if(keys.has('ArrowLeft'))yaw+=dt*1.6;if(keys.has('ArrowRight'))yaw-=dt*1.6;if(keys.has('ArrowUp'))pitch=clamp(pitch+dt,-1.45,1.45);if(keys.has('ArrowDown'))pitch=clamp(pitch-dt,-1.45,1.45);
   if(metro){const pos=metro.update(dt);cam.position.set(pos.x,pos.y+1.72,pos.z);cam.rotation.set(0,pos.yaw+Math.PI,0)}
   else if(mode==='drive'&&car){acc=Math.min(acc+dt,.1);while(acc>=1/120){car.step(1/120,{throttle:clamp(-my,0,1),brake:clamp(my,0,1),steer:clamp(mx,-1,1),handbrake:keys.has('Space')},physics);acc-=1/120}
    if(!fits(car.position.x+ox,car.position.z+oz))car.reset(new T.Vector3(x-ox,foot,z-oz),yaw,physics);
    x=car.position.x+ox;z=car.position.z+oz;foot=w.h(x-ox,z-oz);visual.root.position.copy(car.position);visual.root.quaternion.copy(car.quaternion);visual.update(dt,car,{darkness:world.atmo.darkness});const offset=new T.Vector3(0,3.2,7.8).applyQuaternion(car.quaternion);cam.position.copy(car.position).add(offset);cam.lookAt(car.position.x,car.position.y+1,car.position.z);
   }else if(mode==='fly'){const speed=35,dx=(Math.cos(yaw)*mx+Math.sin(yaw)*my)*dt*speed/l,dz=(-Math.sin(yaw)*mx+Math.cos(yaw)*my)*dt*speed/l;if(fits(x+dx,z+dz)){x+=dx;z+=dz}flyY=clamp(flyY-my*Math.sin(pitch)*dt*speed/l,w.h(x-ox,z-oz)+3,1500);cam.position.set(x-ox,flyY,z-oz);cam.rotation.set(pitch,yaw,0)}
   else{let dx=(Math.cos(yaw)*mx+Math.sin(yaw)*my)*dt*4/l,dz=(-Math.sin(yaw)*mx+Math.cos(yaw)*my)*dt*4/l;tryMove(x+dx,z);tryMove(x,z+dz);cam.position.set(x-ox,foot+1.72,z-oz);cam.rotation.set(pitch,yaw,0)}
   if(!metro)checkTile();if(mini&&now-mapTime>160){const c=mini.getContext('2d'),s=mini.width/(p.radius*2);c.drawImage(miniBg,0,0);c.save();c.translate((x-ox+p.radius)*s,(z-oz+p.radius)*s);c.rotate(-yaw);c.fillStyle='#267944';c.beginPath();c.moveTo(0,-9);c.lineTo(7,7);c.lineTo(0,3);c.lineTo(-7,7);c.closePath();c.fill();c.restore();mapTime=now}
  }else if(!play){let d=p.radius*1.55;cam.position.set(d,w.h(0,0)+d*.92,d);cam.lookAt(0,w.h(0,0),0)}
  if(o.cycleTime){clock=(clock+dt*.08)%24;if(Math.abs(clock-world.timeOfDay)>.05)world.setTimeOfDay(clock)}
  if(!metro)world.update(dt,cam.position);if(post)post.render(dt);else renderer.render(scene,cam);monitor?.tick(now,w);
 }
 function dispose(){stopped=true;cancelAnimationFrame(raf);observer?.disconnect();monitor?.dispose();window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);metro?.dispose();removeCar();post?.dispose();if(world)release({world,scene});renderer.dispose();renderer.forceContextLoss();can.remove()}
 try{install(await build(p));[x,z]=w.spawn;foot=w.h(x,z);if(w.blocked(x,z)){let found=false;for(let zz=-p.radius+5;zz<p.radius&&!found;zz+=12)for(let xx=-p.radius+5;xx<p.radius;xx+=12)if(!w.blocked(xx,zz)){x=xx;z=zz;foot=w.h(x,z);found=true;break}}
  observer=new ResizeObserver(resize);observer.observe(host);resize();monitor=performanceMonitor(host,renderer,o.native,q);
  if(play){for(const [event,fn] of [['pointerdown',down],['pointermove',pointer],['pointerup',up],['pointercancel',up],['lostpointercapture',up]])can.addEventListener(event,fn);window.addEventListener('keydown',keydown);window.addEventListener('keyup',keyup)}
  status('');raf=requestAnimationFrame(loop);
  return {get w(){return w},get metroActive(){return !!metro},setMode,toggleMetro,pause,testPerformance(){return monitor.toggle()},dispose};
 }catch(e){dispose();throw e}
}
