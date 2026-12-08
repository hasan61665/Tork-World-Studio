// Mobile adaptations of CityGenerator MIT, Alexander Korotkin 2026.
// Upstream c5ec23ecd31150567f46f1c9516aed99a5af729f:
// City_Area__map__bld_parts_resolve.py (spatial containment),
// City_Area__layout__roads_graph.py (grid-indexed crossing split).
// Changes: preserve real roads, never create a ring road, never flatten bridges;
// preserve original outlines when partial OSM building coverage is ambiguous.
import {points,ring,inside,height} from './geo.js';
import {intersection,union} from './integer-polygons.js';
import {polyArea,wallRuns,volumeMetrics} from './citygen-geometry.js';
const bbox=p=>p.reduce((b,q)=>[Math.min(b[0],q[0]),Math.min(b[1],q[1]),Math.max(b[2],q[0]),Math.max(b[3],q[1])],[Infinity,Infinity,-Infinity,-Infinity]);
const closed=p=>[[...p,p[0]]];
const multiArea=a=>a.reduce((s,p)=>s+polyArea(p[0])-p.slice(1).reduce((n,q)=>n+polyArea(q),0),0);
const minH=t=>{let m=Number.parseFloat(t.min_height),l=Number.parseFloat(t['building:min_level']);return Math.max(0,Number.isFinite(m)?m:Number.isFinite(l)?l*3.1:0)};
const roofShapes=new Set(['gabled','hipped','pyramidal','skillion']);
export function volumeHeight(t){let low=minH(t),H=height(t),r=Number.parseFloat(t['roof:height']);if(!Number.isFinite(Number.parseFloat(t.height))&&roofShapes.has(t['roof:shape'])&&Number.isFinite(r)&&r>0)H+=Math.min(10,r);return Math.max(low+.3,H)}
export function isBuilding(t){return !!((t.building&&t.building!=='no')||(t['building:part']&&t['building:part']!=='no'))}
export function resolveVolumes(project){
 const parents=[],parts=[],grid=new Map(),cell=60,skip=new Set(),replace=new Map(),stats={parents:0,parts:0,orphans:0,partial:0};
 for(let e of project.osm.elements){let t=e.tags||{};if(e.type!=='way'||!isBuilding(t))continue;let a=ring(points(e,project));if(a.length<3||a.length>1800)continue;let b=bbox(a);if(b[2]-b[0]>project.radius*4||b[3]-b[1]>project.radius*4||polyArea(a)<.1)continue;let item={e,a,b,area:polyArea(a),parts:[]};if(t['building:part']&&t['building:part']!=='no')parts.push(item);else{parents.push(item);for(let x=Math.floor(b[0]/cell);x<=Math.floor(b[2]/cell);x++)for(let z=Math.floor(b[1]/cell);z<=Math.floor(b[3]/cell);z++){let k=x+':'+z;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(item)}}}
 for(let q of parts){let cx=q.a.reduce((s,v)=>s+v[0],0)/q.a.length,cz=q.a.reduce((s,v)=>s+v[1],0)/q.a.length,samples=[[cx,cz],...q.a.slice(0,8).map(v=>[(cx+v[0])*.5,(cz+v[1])*.5])],candidates=new Set();for(let [x,z] of samples)for(let v of grid.get(Math.floor(x/cell)+':'+Math.floor(z/cell))||[])if(v.b[0]<=x&&v.b[2]>=x&&v.b[1]<=z&&v.b[3]>=z&&inside(x,z,v.a))candidates.add(v);
 let best=null,score=0;for(let p of candidates){try{let overlap=multiArea(intersection(closed(q.a),closed(p.a)))/q.area;if(overlap>.92&&(overlap>score+1e-5||Math.abs(overlap-score)<1e-5&&p.area<(best?.area??Infinity))){score=overlap;best=p}}catch{}}
 if(best){best.parts.push(q);q.parent=best}else stats.orphans++;
 }
 for(let p of parents){if(!p.parts.length)continue;let coverage=0;try{let ground=p.parts.filter(q=>minH(q.e.tags)<.3).map(q=>closed(q.a));if(ground.length)coverage=multiArea(intersection(union(...ground),closed(p.a)))/p.area}catch{}
 if(coverage>=.95){skip.add(p.e);stats.parents++}else stats.partial++;
 for(let q of p.parts){let tag={...p.e.tags,...q.e.tags}; // do not inherit parent height, level count or roof geometry into parts
 for(let k of ['height','building:levels','min_height','building:min_level','roof:height','roof:shape','roof:orientation','roof:direction'])if(!(k in q.e.tags))delete tag[k];
 let lo=minH(tag),hi=volumeHeight(tag);if(coverage<.95){lo=Math.max(lo,volumeHeight(p.e.tags));if(hi<=lo+.3){skip.add(q.e);continue}}
 tag.min_height=String(lo);tag.height=String(hi);tag.building=tag.building&&tag.building!=='no'?tag.building:'yes';replace.set(q.e,{...q.e,tags:tag,_cityDatum:p.e.geometry,_cityPart:true});stats.parts++;
 }}
 for(let q of parts)if(!q.parent){let t={...q.e.tags,building:q.e.tags.building&&q.e.tags.building!=='no'?q.e.tags.building:'yes'};replace.set(q.e,{...q.e,tags:t,_cityPart:true});stats.parts++}
 return {...project,osm:{...project.osm,elements:project.osm.elements.filter(e=>!skip.has(e)).map(e=>replace.get(e)||e)},cityDiagnostics:stats}
}
export const bottomHeight=minH;
// Source's spatial grid and crossing formula, with only at-grade vehicle roads.
// Input arrays remain immutable; inserting a node preserves each surveyed polyline.
export function splitRoadCrossings(ways,cell=50){
 const segs=[],grid=new Map(),cuts=new Map(),seen=new Set();let count=0;
 for(let w=0;w<ways.length;w++){let way=ways[w];if(way.walk||way.t?.bridge&&way.t.bridge!=='no'||way.t?.tunnel&&way.t.tunnel!=='no'||Number(way.t?.layer||0)!==0)continue;
 for(let i=1;i<way.a.length;i++){let a=way.a[i-1],b=way.a[i],L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<.05)continue;let id=segs.length;segs.push({w,i,a,b,L});let B=bbox([a,b]);for(let x=Math.floor(B[0]/cell);x<=Math.floor(B[2]/cell);x++)for(let z=Math.floor(B[1]/cell);z<=Math.floor(B[3]/cell);z++){let k=x+':'+z;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(id)}}}
 function add(s,t,q){let k=s.w+':'+s.i;if(!cuts.has(k))cuts.set(k,[]);cuts.get(k).push({t,q})}
 for(let ids of grid.values())for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){let ia=ids[i],ib=ids[j],k=ia+':'+ib;if(seen.has(k))continue;seen.add(k);let A=segs[ia],B=segs[ib];if(A.w===B.w&&Math.abs(A.i-B.i)<=1)continue;
 let rx=A.b[0]-A.a[0],rz=A.b[1]-A.a[1],sx=B.b[0]-B.a[0],sz=B.b[1]-B.a[1],den=rx*sz-rz*sx;if(Math.abs(den)<1e-9)continue;
 let dx=B.a[0]-A.a[0],dz=B.a[1]-A.a[1],ta=(dx*sz-dz*sx)/den,tb=(dx*rz-dz*rx)/den;
 if(ta< -1e-7||ta>1+1e-7||tb< -1e-7||tb>1+1e-7)continue;let ai=ta*A.L>.05&&ta*A.L<A.L-.05,bi=tb*B.L>.05&&tb*B.L<B.L-.05;if(!ai&&!bi)continue;
 let q=[A.a[0]+ta*rx,A.a[1]+ta*rz];if(ai)add(A,ta,q);if(bi)add(B,tb,q);count++}
 return {count,ways:ways.map((w,wi)=>{let a=[w.a[0]];for(let i=1;i<w.a.length;i++){let q=cuts.get(wi+':'+i)||[];q.sort((a,b)=>a.t-b.t);for(let v of q)if(Math.hypot(v.q[0]-a.at(-1)[0],v.q[1]-a.at(-1)[1])>.02)a.push(v.q);a.push(w.a[i])}return {...w,a}})}
}
// Original mobile roof mesh, limited to nearly rectangular surveyed outlines.
// All vertices are tied to existing footprint. Arbitrary footprints keep flat roofs.
export function roofPlan(p,t,total){
 let shape=t['roof:shape'],q=wallRuns(p);if(!roofShapes.has(shape)||q.length!==4)return null;
 let m=volumeMetrics(q);if(m.area<1||Math.abs(m.width*m.depth-m.area)/m.area>.012)return null;
 let L=q.map((a,i)=>Math.hypot(q[(i+1)%4][0]-a[0],q[(i+1)%4][1]-a[1])),i=L.indexOf(Math.max(...L));if(t['roof:orientation']==='across')i=(i+1)%4;q=q.slice(i).concat(q.slice(0,i));
 let rh=Number.parseFloat(t['roof:height']);if(!Number.isFinite(rh)||rh<=0)rh=Math.min(3,Math.min(m.width,m.depth)*.22);rh=Math.min(rh,total*.35,10);if(rh<.15)return null;
 let mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2],a=mid(q[0],q[3]),b=mid(q[1],q[2]),v=q.map(p=>[p[0],0,p[1]]),R=p=>[p[0],rh,p[1]],faces=[],ends=[];
 if(shape==='pyramidal'){let c=R(mid(a,b));for(let j=0;j<4;j++)faces.push([v[j],v[(j+1)%4],c])}
 else if(shape==='skillion'){v[2][1]=rh;v[3][1]=rh;faces.push([v[0],v[1],v[2],v[3]]);let low=q.map(p=>[p[0],0,p[1]]);for(let j=0;j<4;j++)if(v[j][1]>0||v[(j+1)%4][1]>0)ends.push([low[j],low[(j+1)%4],v[(j+1)%4],v[j]])}
 else if(shape==='hipped'){let span=Math.hypot(b[0]-a[0],b[1]-a[1]),f=Math.min(.45,Math.min(m.width,m.depth)/(2*span)),A=R([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]),B=R([b[0]+(a[0]-b[0])*f,b[1]+(a[1]-b[1])*f]);faces.push([v[0],v[1],B,A],[v[1],v[2],B],[v[2],v[3],A,B],[v[3],v[0],A])}
 else{let A=R(a),B=R(b);faces.push([v[0],v[1],B,A],[v[2],v[3],A,B]);ends.push([v[1],v[2],B],[v[3],v[0],A])}
 return {height:rh,faces,ends}
}
