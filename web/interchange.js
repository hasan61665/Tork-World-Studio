// Original synthetic three-level interchange. Never alters surveyed maps.
import {points,inside,elevation} from './geo.js';
import {shoreX} from './coastal.js';
const M=111320,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
const smooth=t=>t*t*(3-2*t);
function projection(p,a,b){let dx=b[0]-a[0],dz=b[1]-a[1],D=dx*dx+dz*dz,t=D?clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dz)/D,0,1):0;return mix(a,b,t)}
export function interchangeGeometry(c){
 const at=(x,z)=>[c[0]+x,c[1]+z],out=[];
 function deck(a,heights,width,layer,link=false){out.push({a:a.map(q=>at(...q)),heights,width,layer,link})}
 const J=145,E=325;
 for(let axis=0;axis<2;axis++){let H=axis?14:7,pt=x=>axis?[0,x]:[x,0];
 // approach grade is eased over 180m; nodes at merges are exact.
 for(let s of [-1,1]){let a=[],heights=[];for(let i=0;i<=18;i++){let t=i/18;a.push(pt(s*(E-(E-J)*t)));heights.push(H*smooth(t))}deck(a,heights,14,axis+1)}
 deck([pt(-J),pt(0),pt(J)],[H,H,H],14,axis+1)}
 // Four tangent-continuous quarter turns between the two different decks.
 for(let sx of [-1,1])for(let sz of [-1,1]){let a=[],heights=[];for(let i=0;i<=30;i++){let t=i/30,theta=t*Math.PI/2;a.push([sx*J*(1-Math.sin(theta)),sz*J*(1-Math.cos(theta))]);heights.push(7+7*smooth(t))}a[0]=[sx*J,0];a[a.length-1]=[0,sz*J];deck(a,heights,6,2,true)}
 return {decks:out,ends:[at(-E,0),at(E,0),at(0,-E),at(0,E)]}
}
export function installInterchange(p){
 if(!p.synthetic||!p.interchange||p.radius<700)return p;
 // Only center tile owns this feature; neighbouring tiles are outside its reserved bounds.
 let segs=[],water=[],elements=p.osm.elements;
 for(let e of elements){let t=e.tags||{},a=points(e,p);if(t.natural==='water'&&a.length>=3)water.push(a);if(!t.highway||t.railway||t.bridge==='yes'||t.tunnel==='yes'||Number(t.layer||0)!==0||['footway','path','steps','cycleway','pedestrian'].includes(t.highway))continue;for(let i=1;i<a.length;i++)segs.push([a[i-1],a[i]])}
 const dry=q=>(!p.coastal||p.lon*M+q[0]<shoreX(p.seed,p.worldRadius,-p.lat*M+q[1])-100)&&!water.some(a=>inside(...q,a));
 function nearest(q){let best=null,d=85;for(let [a,b] of segs){let v=projection(q,a,b),n=dist(q,v);if(n<d){best=v;d=n}}return best}
 let chosen=null;
 for(let x of [-270,-150,0,150,270])for(let z of [0,-150,150,-270,270]){
 let g=interchangeGeometry([x,z]),all=g.decks.flatMap(d=>d.a);if(all.some(q=>Math.abs(q[0])>p.radius-55||Math.abs(q[1])>p.radius-55||!dry(q)))continue;
 let h=all.map(q=>elevation(p,...q));if(Math.max(...h)-Math.min(...h)>9)continue;
 let joins=g.ends.map(nearest);if(joins.some(q=>!q))continue;
 if(joins.some((q,i)=>Array.from({length:9},(_,j)=>mix(g.ends[i],q,j/8)).some(v=>!dry(v)||Math.abs(v[0])>p.radius-25||Math.abs(v[1])>p.radius-25)))continue;
 let score=joins.reduce((s,q,i)=>s+dist(q,g.ends[i]),0)+Math.max(...h)-Math.min(...h);
 if(!chosen||score<chosen.score)chosen={g,joins,score}
 }
 if(!chosen)return {...p,interchangeReport:{built:false,reason:'Kuru, yeterince düz ve bağlı kavşak alanı bulunamadı'}};
 let {g,joins}=chosen,segments=g.decks.flatMap(d=>d.a.slice(1).map((q,i)=>[d.a[i],q,d.width/2+8])).concat(joins.map((q,i)=>[g.ends[i],q,13]));
 // Conservative clearance: discard synthetic building/forecourt footprints whose
 // bounding rectangle intersects a corridor buffer; ground streets remain open.
 let out=elements.filter(e=>{let t=e.tags||{};if(!t.building&&!t['building:part']&&!t._forecourt)return true;let a=points(e,p);if(!a.length)return true;let X=a.map(q=>q[0]),Z=a.map(q=>q[1]),b=[Math.min(...X),Math.min(...Z),Math.max(...X),Math.max(...Z)];return !segments.some(([u,v,w])=>Math.min(u[0],v[0])-w<=b[2]&&Math.max(u[0],v[0])+w>=b[0]&&Math.min(u[1],v[1])-w<=b[3]&&Math.max(u[1],v[1])+w>=b[1])});
 let id=-900000000;const emit=(tags,a)=>out.push({type:'way',id:id--,tags,geometry:a.map(q=>({lon:p.lon+q[0]/M,lat:p.lat-q[1]/M}))});
 for(let d of g.decks)emit({highway:d.link?'motorway_link':'motorway',bridge:'yes',layer:String(d.layer),width:String(d.width),_interchange:'yes',_heights:JSON.stringify(d.heights)},d.a);
 for(let i=0;i<4;i++)if(dist(g.ends[i],joins[i])>.05)emit({highway:'primary',width:'10',_interchangeAccess:'yes'},[g.ends[i],joins[i]]);
 return {...p,interchangeReport:{built:true,levels:3,ramps:4},osm:{...p.osm,elements:out}}
}
