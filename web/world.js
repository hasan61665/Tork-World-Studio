import * as T from 'three';
import {local,elevation,points,ring,inside,segmentDistance,height,roadWidth} from './geo.js';
import {photoImage} from './photos.js';
import {buildRoads,terrainSampler,splitTriangle,surfaceHeight} from './road-network.js';
import {facadeLayout} from './facade.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function random(seed){let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296}}
function texture(kind,variant=0,quality='balanced',normal=false){const key=(kind==='wall'?'wall'+variant:kind)+(normal?'_normal':'');const photo=photoImage(key);if(photo){const c=document.createElement('canvas');let size=quality==='low'?256:quality==='balanced'?512:1024;c.width=c.height=size;c.getContext('2d').drawImage(photo,0,0,size,size);const t=new T.CanvasTexture(c);t.colorSpace=normal?T.NoColorSpace:T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t;}const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),rnd=random(123+variant*79);let base=({wall:['#c9bba6','#a7aaa6','#d9c5ac','#b99c89','#e2dfd5'][variant%5],roof:'#8b5b47',asphalt:'#505359',walk:'#aaa9a1',grass:'#79975a',water:'#5994b1',trunk:'#80634a',leaf:'#4f7b42'})[kind]||'#aaa';g.fillStyle=base;g.fillRect(0,0,128,128);
 for(let i=0;i<2200;i++){g.fillStyle=rnd()>.5?'rgba(255,255,255,.055)':'rgba(0,0,0,.065)';g.fillRect(rnd()*128,rnd()*128,1+rnd()*3,1+rnd()*3)}
 if(kind==='wall'){g.fillStyle='rgba(255,255,255,.3)';g.fillRect(0,2,128,6);g.fillStyle='#776d60';g.fillRect(28,24,72,75);let gr=g.createLinearGradient(0,24,0,98);gr.addColorStop(0,'#415c70');gr.addColorStop(.42,'#6e8a9a');gr.addColorStop(1,'#263b47');g.fillStyle=gr;g.fillRect(32,29,64,64);g.fillStyle='#bfc4bd';g.fillRect(62,29,4,64);g.fillRect(32,58,64,3);g.fillStyle='#e0d9c7';g.fillRect(24,99,80,5)}
 if(kind==='roof'||kind==='walk'){g.strokeStyle='rgba(0,0,0,.15)';g.lineWidth=1;for(let y=0;y<128;y+=16){g.beginPath();g.moveTo(0,y);g.lineTo(128,y);g.stroke();for(let x=(y%32?8:0);x<128;x+=32){g.beginPath();g.moveTo(x,y);g.lineTo(x,y+16);g.stroke()}}}
 let t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=2;return t}
function material(kind,i=0,quality='balanced'){const map=texture(kind,i,quality),key=(kind==='wall'?'wall'+i:kind)+'_normal',normalMap=quality!=='low'&&photoImage(key)?texture(kind,i,quality,true):null;return new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(.65,.65),roughness:kind==='water'?.48:.92,metalness:0,side:T.DoubleSide})}

// One physical floor / window bay per tile, shared by every building.
// Photographic wall surfaces are never sourced from the ground texture.
function facadeTile(kind,quality){const c=document.createElement('canvas'),size=quality==='low'?256:quality==='balanced'?512:1024;c.width=c.height=size;const g=c.getContext('2d'),wall=photoImage(kind)||photoImage('brick'),win=photoImage('window');
 g.fillStyle=kind==='brick'?'#a26e56':'#dfdcd2';g.fillRect(0,0,size,size);
 if(wall)g.drawImage(wall,0,0,size,size);
 let x=size*.275,y=size*.22,ww=size*.45,hh=size*.45;
 g.fillStyle='#3b4247';g.fillRect(x-size*.025,y-size*.018,ww+size*.05,hh+size*.036);
 if(win)g.drawImage(win,x,y,ww,hh);else{let gr=g.createLinearGradient(x,y,x+ww,y+hh);gr.addColorStop(0,'#869daa');gr.addColorStop(.45,'#536d7b');gr.addColorStop(1,'#263b48');g.fillStyle=gr;g.fillRect(x,y,ww,hh);g.fillStyle='#b3bec2';g.fillRect(x+ww*.48,y,ww*.04,hh);g.fillRect(x,y+hh*.49,ww,hh*.035)}
 g.fillStyle='#c6c4bd';g.fillRect(x-size*.035,y+hh,ww+size*.07,size*.025);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t}

export function makeWorld(p,quality='balanced'){
 const r=p.radius,group=new T.Group();group.name=p.name;group.userData={attribution:'© OpenStreetMap contributors — ODbL; https://www.openstreetmap.org/copyright. Terrain: Copernicus DEM via Open-Meteo, if available.',coordinates:[p.lat,p.lon],radius:r};
 const mats={};for(const kind of ['grass','asphalt','walk','urban','roof','roof2','roof3','brick','water','trunk','leaf'])mats[kind]=material(kind,0,quality);
 // Dedicated exterior wall photography, independent from ground.
 const plasterSource=photoImage('plaster')?'plaster':'brick',plaster=material(plasterSource,0,quality),brick=mats.brick;
 const plasterModule=facadeTile(plasterSource,quality),brickModule=facadeTile('brick',quality);
 for(const [i,color] of [0xf3f1eb,0xe8d8c4,0xe4e8ea,0xcbd2d0,0xf1dbc4,0xd4c6b6].entries()){mats['wall'+i]=plaster.clone();mats['wall'+i].color.setHex(color);mats['facade'+i]=new T.MeshStandardMaterial({map:plasterModule,color,roughness:.86,side:T.DoubleSide})}
 mats.facadeBrick=new T.MeshStandardMaterial({map:brickModule,roughness:.9,side:T.DoubleSide});
 mats.plasterBase=plaster;
 mats.window=photoImage('window')?material('window',0,quality):new T.MeshStandardMaterial({color:0x344752,roughness:.25,side:T.DoubleSide});mats.window.roughness=.35;
 mats.door=photoImage('door')?material('door',0,quality):new T.MeshStandardMaterial({color:0x514438,roughness:.8,side:T.DoubleSide});
 mats.frame=new T.MeshStandardMaterial({color:0x42484b,roughness:.67,side:T.DoubleSide});
 mats.line=new T.MeshStandardMaterial({color:0xe9e7d8,roughness:.95,side:T.DoubleSide});mats.curb=new T.MeshStandardMaterial({color:0x96918b,roughness:.95,side:T.DoubleSide});mats.metal=new T.MeshStandardMaterial({color:0x454b4e,roughness:.65,side:T.DoubleSide});mats.lamp=new T.MeshStandardMaterial({color:0xf1e7cb,roughness:.35,emissive:0x33291a,side:T.DoubleSide});
 const batches=new Map(),solids=new Map(),roads=[],buildings=[],parks=[];let features=0,treeCount=0,propCount=0,detailCount=0;
 const urbanCells=new Set();for(const e of p.osm.elements){if(e.type!=='way'||!e.tags?.building||e.tags.building==='no')continue;const q=points(e,p);if(!q.length)continue;let x=q[0][0],z=q[0][1];for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)urbanCells.add((Math.floor(x/40)+a)+':'+(Math.floor(z/40)+b));}
 const cell=50,chunk=150;
 const terrain=terrainSampler(r,(x,z)=>elevation(p,x,z)),h=terrain.h,network=buildRoads(p);
 roads.push(...network.roads);group.userData.roadDiagnostics=network.excluded;
 function addTri(kind,a,b,c,uv,center){const key=kind+':'+Math.floor(center[0]/chunk)+':'+Math.floor(center[1]/chunk);let v=batches.get(key);if(!v){v={kind,pos:[],uv:[]};batches.set(key,v)}v.pos.push(...a,...b,...c);v.uv.push(...uv)}
 function quad(kind,a,b,c,d,uv,center){addTri(kind,a,b,c,[...uv[0],...uv[1],...uv[2]],center);addTri(kind,a,c,d,[...uv[0],...uv[2],...uv[3]],center)}
 function polygon(kind,pts,alt,scale,center){if(pts.length<3)return;let v=pts.map(q=>new T.Vector2(...q));let tris=T.ShapeUtils.triangulateShape(v,[]);for(const t of tris){const a=pts[t[0]],b=pts[t[1]],c=pts[t[2]];let vv=[a,b,c];const cross=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);if(cross>0)vv=[a,c,b];addTri(kind,...vv.map(q=>[q[0],alt(q),q[1]]),vv.flatMap(q=>[q[0]/scale,q[1]/scale]),center)}}
 function bbox(pts){return [Math.min(...pts.map(q=>q[0])),Math.min(...pts.map(q=>q[1])),Math.max(...pts.map(q=>q[0])),Math.max(...pts.map(q=>q[1]))]}
 function indexSolid(pts,b){const s={pts,b};for(let x=Math.floor((b[0]-1)/cell);x<=Math.floor((b[2]+1)/cell);x++)for(let z=Math.floor((b[1]-1)/cell);z<=Math.floor((b[3]+1)/cell);z++){const k=x+':'+z;if(!solids.has(k))solids.set(k,[]);solids.get(k).push(s)}}
 function center(pts){return pts.reduce((a,q)=>[a[0]+q[0]/pts.length,a[1]+q[1]/pts.length],[0,0])}
 function paved(kind,polys,offset,scale,c){for(const p of polys){let rings=p.map(r=>ring(r));if(rings[0].length<3)continue;let outer=rings[0].map(q=>new T.Vector2(...q)),holes=rings.slice(1).map(a=>a.map(q=>new T.Vector2(...q))),all=rings.flat();for(const ix of T.ShapeUtils.triangulateShape(outer,holes)){let tri=ix.map(i=>all[i]);splitTriangle(tri,terrain,q=>addTri(kind,...q.map(v=>[v[0],h(...v)+offset,v[1]]),q.flatMap(v=>[v[0]/scale,v[1]/scale]),c))}}}
 function curbRings(cell){for(const poly of cell.walk)for(const loop of poly){let a=ring(loop);for(let i=0;i<a.length;i++){let u=a[i],v=a[(i+1)%a.length];const same=(axis,val)=>Math.abs(u[axis]-val)<.002&&Math.abs(v[axis]-val)<.002;if(same(0,cell.x)||same(0,cell.X)||same(1,cell.z)||same(1,cell.Z))continue;let len=Math.hypot(v[0]-u[0],v[1]-u[1]);if(len<.02)continue;let n=Math.ceil(len/1.5);for(let j=0;j<n;j++){let A=[u[0]+(v[0]-u[0])*j/n,u[1]+(v[1]-u[1])*j/n],B=[u[0]+(v[0]-u[0])*(j+1)/n,u[1]+(v[1]-u[1])*(j+1)/n],y=h(...A),Y=h(...B);quad('curb',[A[0],y+.02,A[1]],[B[0],Y+.02,B[1]],[B[0],Y+.20,B[1]],[A[0],y+.20,A[1]],[[0,0],[1,0],[1,1],[0,1]],A)}}}}
 function box(kind,x,y,z,sx,sy,sz){let v=[[x-sx/2,y,z-sz/2],[x+sx/2,y,z-sz/2],[x+sx/2,y,z+sz/2],[x-sx/2,y,z+sz/2]],u=v.map(q=>[q[0],q[1]+sy,q[2]]),c=[x,z],uv=[[0,0],[1,0],[1,1],[0,1]];quad(kind,u[0],u[3],u[2],u[1],uv,c);for(let i=0;i<4;i++){let j=(i+1)%4;quad(kind,v[i],v[j],u[j],u[i],uv,c)}}
 function streetLamp(x,z){if(propCount++>(quality==='low'?120:350))return;let y=h(x,z);box('metal',x,y,z,.13,5.8,.13);box('metal',x+.36,y+5.65,z,.78,.11,.12);box('lamp',x+.76,y+5.57,z,.36,.11,.23)}
 function facadeDetails(u,v,c,base,top,tag,entrance,orientation,kind){
 let len=Math.hypot(v[0]-u[0],v[1]-u[1]);if(len<1.5||['garage','shed','roof'].includes(tag.building))return;
 let dx=(v[0]-u[0])/len,dz=(v[1]-u[1])/len,nx=dz*orientation,nz=-dx*orientation;
 let layout=facadeLayout(len,top-base,Number.parseFloat(tag['building:levels']),entrance),floors=layout.floors;
 // Invalid OSM level counts cannot compress the windows to tiny slits.
 if((top-base)/floors<2.1||(top-base)/floors>4.8)floors=Math.max(1,Math.round((top-base)/3.1));
 const floor=(top-base)/floors,cols=Math.max(1,Math.round(len/2.7)),bay=len/cols,doorCol=Math.floor(cols/2),moduleKind=kind==='brick'?'facadeBrick':'facade'+kind.slice(4);
 function panel(mat,L,R,Y,H,offset,uu=1,vv=1){if(R-L<.02||H<.02)return;let A=[u[0]+dx*L+nx*offset,u[1]+dz*L+nz*offset],B=[u[0]+dx*R+nx*offset,u[1]+dz*R+nz*offset];quad(mat,[A[0],Y,A[1]],[B[0],Y,B[1]],[B[0],Y+H,B[1]],[A[0],Y+H,A[1]],[[0,0],[uu,0],[uu,vv],[0,vv]],c)}
 // A single repeated module mesh per floor range, not thousands of individual window objects.
 // Narrow architectural edges remain blank rather than showing pinched windows.
 if(len>=2.1){if(entrance&&len>=2.6&&top-base>=2.4){
  panel(moduleKind,0,doorCol*bay,base,floor,.065,doorCol,1);
  panel(moduleKind,(doorCol+1)*bay,len,base,floor,.065,cols-doorCol-1,1);
  if(floors>1)panel(moduleKind,0,len,base+floor,top-base-floor,.065,cols,floors-1);
 }else panel(moduleKind,0,len,base,top-base,.065,cols,floors)}
 if(entrance&&len>=2.6&&top-base>=2.4){let x=(doorCol+.5)*bay,w=Math.min(1.15,bay*.62),X=u[0]+dx*x,z=u[1]+dz*x,y=Math.max(base-.10,surfaceHeight(terrain,network,X+nx*.16,z+nz*.16)+.025),H=Math.min(2.15,top-y-.1,floor-.14);if(H>=1.8){panel('frame',x-w/2-.06,x+w/2+.06,y,H+.07,.085);panel('door',x-w/2,x+w/2,y,H,.105)}}
 if(tag.balcony==='yes'&&quality!=='low'&&len>=5){let mx=(u[0]+v[0])/2,mz=(u[1]+v[1])/2;for(let y=base+floor;y<top-1;y+=floor){if(detailCount++>=28000)break;let a=[mx-dx*1.2,mz-dz*1.2],b=[mx+dx*1.2,mz+dz*1.2],A=[a[0]+nx*.85,a[1]+nz*.85],B=[b[0]+nx*.85,b[1]+nz*.85],uv=[[0,0],[1,0],[1,1],[0,1]];quad('curb',[a[0],y,a[1]],[b[0],y,b[1]],[B[0],y,B[1]],[A[0],y,A[1]],uv,c);quad('curb',[A[0],y-.15,A[1]],[B[0],y-.15,B[1]],[B[0],y,B[1]],[A[0],y,A[1]],uv,c);quad('metal',[A[0],y+.75,A[1]],[B[0],y+.75,B[1]],[B[0],y+.85,B[1]],[A[0],y+.85,A[1]],uv,c)}}
 }
 function tree(x,z,seed){if(treeCount++>(quality==='low'?350:900))return;let rand=random(seed),ht=4+rand()*5,ground=h(x,z);const c=[x,z],tr=.22;for(let k=0;k<4;k++){let a=k*Math.PI/2,b=(k+1)*Math.PI/2;quad('trunk',[x+Math.cos(a)*tr,ground,z+Math.sin(a)*tr],[x+Math.cos(b)*tr,ground,z+Math.sin(b)*tr],[x+Math.cos(b)*tr,ground+ht*.55,z+Math.sin(b)*tr],[x+Math.cos(a)*tr,ground+ht*.55,z+Math.sin(a)*tr],[[0,0],[1,0],[1,2],[0,2]],c)}
 const rad=ht*.34;for(let k=0;k<7;k++){const a=k*Math.PI*2/7,b=(k+1)*Math.PI*2/7,A=[x+Math.cos(a)*rad,ground+ht*.6,z+Math.sin(a)*rad],B=[x+Math.cos(b)*rad,ground+ht*.6,z+Math.sin(b)*rad];addTri('leaf',A,B,[x,ground+ht,z],[0,0,1,0,.5,1],c);addTri('leaf',B,A,[x,ground+ht*.28,z],[1,0,0,0,.5,1],c)}}
 const step=terrain.step;for(let j=0;j<terrain.n;j++)for(let i=0;i<terrain.n;i++){let x=-r+i*step,z=-r+j*step,X=-r+(i+1)*step,Z=-r+(j+1)*step;let q=[[x,z],[x,Z],[X,Z],[X,z]];quad(urbanCells.has(Math.floor((x+X)/80)+':'+Math.floor((z+Z)/80))?'urban':'grass',...q.map(v=>[v[0],h(...v),v[1]]),q.map(v=>[v[0]/3,v[1]/3]),[x,z])}
 for(const e of p.osm.elements){const t=e.tags||{};if(e.type==='node'&&t.natural==='tree'){let q=local(e.lat,e.lon,p);if(Math.abs(q[0])<=r&&Math.abs(q[1])<=r)tree(...q,e.id);continue}if(e.type!=='way')continue;let a=points(e,p);if(a.length<2||a.length>1800)continue;let b=bbox(a);if(b[2]<-r||b[0]>r||b[3]<-r||b[1]>r||b[2]-b[0]>r*4||b[3]-b[1]>r*4)continue;
 if(t.building&&t.building!=='no'){a=ring(a);if(a.length<3)continue;const c=center(a);let samples=[];let orientation=0,entrance=-1,score=-Infinity;for(let i=0;i<a.length;i++){let u=a[i],v=a[(i+1)%a.length],l=Math.hypot(v[0]-u[0],v[1]-u[1]);orientation+=u[0]*v[1]-v[0]*u[1];let n=Math.max(1,Math.ceil(l/5));for(let j=0;j<=n;j++)samples.push(h(u[0]+(v[0]-u[0])*j/n,u[1]+(v[1]-u[1])*j/n));let s=l>=2.6?l+2*h((u[0]+v[0])/2,(u[1]+v[1])/2):-Infinity;if(s>score){score=s;entrance=i}}
 const base=Math.max(...samples)+.10,foundation=Math.min(...samples)-.35,top=base+height(t),kind=t['building:material']==='brick'||Math.abs(e.id||0)%4===0?'brick':'wall'+(Math.abs(e.id||0)%6),roofKind=t['roof:material']==='roof_tiles'||t.building==='house'?'roof':t['roof:material']==='metal'?'roof2':'roof3';
 polygon(roofKind,a,()=>top,2.5,c);for(let i=0;i<a.length;i++){let u=a[i],v=a[(i+1)%a.length],len=Math.hypot(v[0]-u[0],v[1]-u[1]);if(len<.05)continue;let scale=kind==='brick'?2:2.5;quad(kind,[u[0],foundation,u[1]],[v[0],foundation,v[1]],[v[0],top,v[1]],[u[0],top,u[1]],[[0,(foundation-base)/scale],[len/scale,(foundation-base)/scale],[len/scale,(top-base)/scale],[0,(top-base)/scale]],c);facadeDetails(u,v,c,base,top,t,i===entrance,orientation>=0?1:-1,kind)}indexSolid(a,b);buildings.push(a);features++;continue}
 if(t.highway){features++;continue}
 if(t.natural==='water'||t.landuse||t.leisure==='park'||t.natural==='wood'){a=ring(a);if(a.length<3)continue;const water=t.natural==='water';polygon(water?'water':'grass',a,q=>h(...q)+.025,5,center(a));parks.push({a,water});if(!water&&(t.natural==='wood'||t.landuse==='forest'||t.leisure==='park')){let rand=random(e.id);for(let i=0;i<Math.min(100,Math.floor((b[2]-b[0])*(b[3]-b[1])/350));i++){let x=b[0]+rand()*(b[2]-b[0]),z=b[1]+rand()*(b[3]-b[1]);if(Math.abs(x)<r&&Math.abs(z)<r&&inside(x,z,a))tree(x,z,e.id+i)}}}
 }
 for(const cell of network.cells.values()){let c=[(cell.x+cell.X)/2,(cell.z+cell.Z)/2];paved('asphalt',cell.asphalt,.065,4,c);paved('walk',cell.walk,.20,2.5,c);if(quality!=='low')paved('line',cell.line,.081,1,c);curbRings(cell)}
 if(quality!=='low')for(const q of network.markers)streetLamp(...q);
 for(const v of batches.values()){const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v.pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(v.uv,2));geo.computeVertexNormals();geo.computeBoundingSphere();let m=new T.Mesh(geo,mats[v.kind]);m.name=v.kind;m.castShadow=v.kind==='brick'||v.kind.startsWith('wall')||v.kind.startsWith('facade')||v.kind.startsWith('roof')||v.kind==='leaf'||v.kind==='metal';m.receiveShadow=true;group.add(m)}
 function blocked(x,z){if(Math.abs(x)>r-1||Math.abs(z)>r-1)return true;for(const s of solids.get(Math.floor(x/cell)+':'+Math.floor(z/cell))||[]){if(x<s.b[0]-.35||x>s.b[2]+.35||z<s.b[1]-.35||z>s.b[3]+.35)continue;if(inside(x,z,s.pts))return true;for(let i=0;i<s.pts.length;i++)if(segmentDistance(x,z,s.pts[i],s.pts[(i+1)%s.pts.length])<.38)return true}return false}
 let candidates=[[0,0]];for(const road of roads)for(let i=1;i<road.a.length;i++){const a=road.a[i-1],b=road.a[i];candidates.push([(a[0]+b[0])/2,(a[1]+b[1])/2])}candidates.sort((a,b)=>Math.hypot(...a)-Math.hypot(...b));let spawn=candidates.find(q=>!blocked(...q));if(!spawn){for(let z=-r+5;z<r&&!spawn;z+=8)for(let x=-r+5;x<r;x+=8)if(!blocked(x,z)){spawn=[x,z];break}}return {group,features,buildings,roads,parks,spawn:spawn||[0,0],h:(x,z)=>surfaceHeight(terrain,network,x,z),blocked,dispose(){group.traverse(o=>o.geometry?.dispose());const textures=new Set();for(const m of Object.values(mats)){if(m.map)textures.add(m.map);if(m.normalMap)textures.add(m.normalMap);m.dispose()}for(const t of textures)t.dispose()}}
}
