import {repairGround} from './road-audit.js';
import * as pc from './integer-polygons.js';
import {points,ring,roadWidth,inside} from './geo.js';
import {splitRoadCrossings,isBuilding,bottomHeight} from './city-layout.js';
export const ROAD_CELL=100,GROUND_STEP=25;
const snap=v=>Math.round(v*1000)/1000;
const closed=a=>{let p=a.map(q=>[snap(q[0]),snap(q[1])]);if(p.length&& (p[0][0]!==p.at(-1)[0]||p[0][1]!==p.at(-1)[1]))p.push(p[0]);return [p]};
const rect=(x,z,X,Z)=>closed([[x,z],[X,z],[X,Z],[x,Z]]);
export function bbox(a){let b=[Infinity,Infinity,-Infinity,-Infinity];for(const q of a){b[0]=Math.min(b[0],q[0]);b[1]=Math.min(b[1],q[1]);b[2]=Math.max(b[2],q[0]);b[3]=Math.max(b[3],q[1])}return b}
export function capsule(a,b,w){const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<.05||w<=0)return null;const t=Math.atan2(dz,dx),r=w/2,p=[];for(let i=0;i<=8;i++){let q=t-Math.PI/2+i*Math.PI/8;p.push([b[0]+Math.cos(q)*r,b[1]+Math.sin(q)*r])}for(let i=0;i<=8;i++){let q=t+Math.PI/2+i*Math.PI/8;p.push([a[0]+Math.cos(q)*r,a[1]+Math.sin(q)*r])}return closed(p)}
function unite(a){if(!a.length)return [];let list=a.slice();while(list.length>1){let next=[];for(let i=0;i<list.length;i+=16){let q=list.slice(i,i+16);next.push(q.length===1?q[0]:pc.union(...q))}list=next}return pc.union(list[0])}
const diff=(a,b)=>!a.length||!b.length?a:pc.difference(a,b);
const intersect=(a,b)=>a.length?pc.intersection(a,b):[];
export function inMulti(x,z,polys){for(const p of polys){if(inside(x,z,p[0])&&!p.slice(1).some(r=>inside(x,z,r)))return true}return false}
export function buildRoads(p){
 const r=p.radius,bins=new Map(),roads=[],bridges=[],tunnels=[],excluded={elevated:0,conflicts:0,recovered:0,skipped:0};let markers=[];
 function put(kind,poly){if(!poly||poly[0].length<4)return;const [a,b,c,d]=bbox(poly[0]);for(let i=Math.max(Math.floor(-r/ROAD_CELL),Math.floor(a/ROAD_CELL));i<=Math.min(Math.floor((r-1e-6)/ROAD_CELL),Math.floor(c/ROAD_CELL));i++)for(let j=Math.max(Math.floor(-r/ROAD_CELL),Math.floor(b/ROAD_CELL));j<=Math.min(Math.floor((r-1e-6)/ROAD_CELL),Math.floor(d/ROAD_CELL));j++){let key=i+':'+j,v=bins.get(key);if(!v){v={i,j,road:[],outer:[],path:[],building:[],line:[]};bins.set(key,v)}v[kind].push(poly)}}
 const foot=new Set(['footway','path','pedestrian','steps','cycleway','bridleway']);
 const nodes=new Map(),key=q=>Math.round(q[0]*2)+':'+Math.round(q[1]*2);
 let ways=[];
 for(const e of p.osm.elements){const t=e.tags||{};if(e.type!=='way')continue;let a=points(e,p);if(a.length<2||a.length>1800)continue;const b=bbox(a);if(b[2]<-r-25||b[0]>r+25||b[3]<-r-25||b[1]>r+25||b[2]-b[0]>r*4||b[3]-b[1]>r*4)continue;
 if(isBuilding(t)){a=ring(a);if(a.length>=3&&bottomHeight(t)<2.2)put('building',closed(a));continue}
 if(!t.highway&&!['rail','light_rail','subway','tram'].includes(t.railway)||['proposed','construction','raceway'].includes(t.highway))continue;
 if(t.tunnel&&t.tunnel!=='no'||Number(t.layer||0)<0||t.railway==='subway'&&t.bridge!=='yes'){if(t.railway)tunnels.push({a,w:7,t});else excluded.elevated++;continue}if(t.railway||t.bridge&&t.bridge!=='no'||Number(t.layer||0)>0){bridges.push({a,w:t.railway?(Number(t.width)||7):roadWidth(t),t:t.railway&&t.bridge!=='yes'&&!(Number(t.layer)>0)?{...t,_lift:'.12'}:t});continue}
 const w=roadWidth(t),walk=foot.has(t.highway);ways.push({a,w,walk,t});
 }
 const graph=splitRoadCrossings(ways);let repaired=repairGround(graph.ways,!!p.synthetic&&!p.planned);ways=repaired.ways;excluded.crossings=graph.count;excluded.repairedGaps=repaired.repaired;excluded.nearGaps=repaired.nearGaps;
 for(const {a,w,walk,t} of ways){roads.push({a,w});if(!walk)for(let i=0;i<a.length;i++){let k=key(a[i]);nodes.set(k,(nodes.get(k)||0)+(i===0||i===a.length-1?1:2))}}
 for(const {a,w,walk,t} of ways){let distance=0;for(let i=1;i<a.length;i++){let u=a[i-1],v=a[i],dx=v[0]-u[0],dz=v[1]-u[1],len=Math.hypot(dx,dz);if(len<.05)continue;
 put(walk?'path':'road',capsule(u,v,w));
 const sw=t.sidewalk==='no'||t.sidewalk==='none'||t.sidewalk==='separate'||['motorway','trunk','motorway_link','trunk_link','track'].includes(t.highway)?0:1.45;
 if(!walk&&sw){if(t.sidewalk==='left'||t.sidewalk==='right'){let side=t.sidewalk==='left'?1:-1,nx=dz/len*side,nz=-dx/len*side,shift=(w+sw)/2;put('outer',capsule([u[0]+nx*shift,u[1]+nz*shift],[v[0]+nx*shift,v[1]+nz*shift],sw))}else put('outer',capsule(u,v,w+2*sw))}
 if(!walk&&w>=5.5&&t.oneway!=='yes'&&t.oneway!=='-1'&&t.junction!=='roundabout'&&t.highway!=='living_street'){let start=nodes.get(key(u))>2?w/2+3:.2,end=nodes.get(key(v))>2?w/2+3:.2;let d=Math.ceil((distance+start)/10)*10-distance;for(;d+2.8<len-end;d+=10){let A=[u[0]+dx*d/len,u[1]+dz*d/len],B=[u[0]+dx*(d+2.8)/len,u[1]+dz*(d+2.8)/len];put('line',capsule(A,B,.12))}}
 if(!walk&&sw&&w>=5&&len>24&&i%3===0)markers.push([(u[0]+v[0])/2-dz/len*(w/2+sw*.75),(u[1]+v[1])/2+dx/len*(w/2+sw*.75)]);
 distance+=len;
 }}
 const cells=new Map();
 for(const [key,b] of bins){if(!b.road.length&&!b.path.length&&!b.outer.length)continue;let x=Math.max(-r,b.i*ROAD_CELL),z=Math.max(-r,b.j*ROAD_CELL),X=Math.min(r,(b.i+1)*ROAD_CELL),Z=Math.min(r,(b.j+1)*ROAD_CELL),clip=rect(x,z,X,Z);
 // Clip each input first; a bounded, deterministic local union avoids whole-city boolean operations.
 const clipped=list=>unite(list.map(v=>intersect(v,clip)).filter(v=>v.length));
 try{
 const buildings=clipped(b.building),raw=clipped(b.road);
 if(raw.length&&buildings.length&&pc.intersection(raw,buildings).length)excluded.conflicts++;
 const asphalt=diff(raw,buildings),walk=diff(diff(clipped([...b.outer,...b.path]),raw),buildings),line=intersect(clipped(b.line),asphalt);
 cells.set(key,{x,z,X,Z,asphalt,walk,line});
 }catch(error){
  // A malformed individual footprint must not prevent the entire city opening.
  // Recover each road independently, still subtracting valid building footprints.
  excluded.recovered++;let buildings=[];for(const p of b.building){try{buildings=pc.union(buildings,pc.intersection(p,clip))}catch(e){excluded.skipped++}}
  let asphalt=[],walk=[],line=[];
  for(const p of b.road){try{asphalt=pc.union(asphalt,diff(pc.intersection(p,clip),buildings))}catch(e){excluded.skipped++}}
  for(const p of [...b.outer,...b.path]){try{walk=pc.union(walk,diff(diff(pc.intersection(p,clip),asphalt),buildings))}catch(e){excluded.skipped++}}
  cells.set(key,{x,z,X,Z,asphalt,walk,line});
 }
 }
 const at=(x,z)=>cells.get(Math.floor(x/ROAD_CELL)+':'+Math.floor(z/ROAD_CELL));
 const isWalk=(x,z)=>{let c=at(x,z);return !!c&&inMulti(x,z,c.walk)};
 const isRoad=(x,z)=>{let c=at(x,z);return !!c&&inMulti(x,z,c.asphalt)};
 return {cells,roads,bridges,tunnels,trafficRoads:ways.filter(w=>!w.walk&&w.w>=3.5),markers:markers.filter(q=>isWalk(...q)),excluded,isWalk,isRoad};
}
// Terrain and paved meshes use precisely the same triangle planes.
export function terrainSampler(r,raw,spacing=GROUND_STEP){const n=Math.ceil(r*2/spacing),step=r*2/n,grid=new Float64Array((n+1)*(n+1));for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)grid[j*(n+1)+i]=raw(-r+i*step,-r+j*step);
 const h=(x,z)=>{let u=Math.max(0,Math.min(n,(x+r)/step)),v=Math.max(0,Math.min(n,(z+r)/step)),i=Math.min(n-1,Math.floor(u)),j=Math.min(n-1,Math.floor(v)),s=u-i,t=v-j,k=j*(n+1)+i,a=grid[k],b=grid[k+1],c=grid[k+n+1],d=grid[k+n+2];return t>=s?a+(c-a)*t+(d-c)*s:a+(b-a)*s+(d-b)*t};
 return {h,n,step,r};
}
function clipHalf(a,dist){let out=[];for(let i=0;i<a.length;i++){const p=a[i],q=a[(i+1)%a.length],d=dist(p),e=dist(q),pin=d>=-1e-8,qin=e>=-1e-8;if(pin)out.push(p);if(pin!==qin){let t=d/(d-e);out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t])}}return out}
export function splitTriangle(tri,terrain,emit){const {r,n,step}=terrain,[a,b,c,d]=bbox(tri);let idx=v=>Math.max(0,Math.min(n-1,Math.floor((v+r)/step)));for(let j=idx(b);j<=idx(d);j++)for(let i=idx(a);i<=idx(c);i++){let x=-r+i*step,z=-r+j*step,X=x+step,Z=z+step,p=tri;for(const f of [q=>q[0]-x,q=>X-q[0],q=>q[1]-z,q=>Z-q[1]]){p=clipHalf(p,f);if(p.length<3)break}if(p.length<3)continue;for(let side of [-1,1]){let q=clipHalf(p,v=>side*((v[0]-x)-(v[1]-z)));for(let k=1;k+1<q.length;k++){let A=q[0],B=q[k],C=q[k+1],area=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);if(Math.abs(area)>1e-7)emit(area>0?[A,C,B]:[A,B,C])}}}}
export function surfaceHeight(terrain,network,x,z){return terrain.h(x,z)+(network.isWalk(x,z)?.20:network.isRoad(x,z)?.065:0)}
