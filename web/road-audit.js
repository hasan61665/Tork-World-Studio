// Local spatial index, small synthetic gaps repaired; no connections across decks.
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const key=p=>Math.round(p[0]*2)+':'+Math.round(p[1]*2);
export function repairGround(ways,synthetic=false,maxGap=2){
 const grid=new Map(),cuts=new Map(),added=[],degree=new Map(),cell=20;
 for(let [wi,w] of ways.entries()){if(w.walk)continue;for(let i=1;i<w.a.length;i++){let a=w.a[i-1],b=w.a[i],D=dist(a,b);if(D<.05)continue;for(let q of [a,b])degree.set(key(q),(degree.get(key(q))||0)+1);let s={wi,i,a,b,D};for(let x=Math.floor((Math.min(a[0],b[0])-maxGap)/cell);x<=Math.floor((Math.max(a[0],b[0])+maxGap)/cell);x++)for(let z=Math.floor((Math.min(a[1],b[1])-maxGap)/cell);z<=Math.floor((Math.max(a[1],b[1])+maxGap)/cell);z++){let k=x+':'+z;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(s)}}}
 let repaired=0,nearGaps=0;
 for(let [wi,w] of ways.entries()){if(w.walk)continue;for(let q of [w.a[0],w.a.at(-1)]){if(degree.get(key(q))!==1)continue;let best=null,d=maxGap;for(let s of grid.get(Math.floor(q[0]/cell)+':'+Math.floor(q[1]/cell))||[]){if(s.wi===wi)continue;let t=Math.max(0,Math.min(1,((q[0]-s.a[0])*(s.b[0]-s.a[0])+(q[1]-s.a[1])*(s.b[1]-s.a[1]))/(s.D*s.D))),p=s.a.map((v,i)=>v+(s.b[i]-v)*t),n=dist(p,q);if(n<d){d=n;best={s,t,p}}}if(!best)continue;
 // Exact T-junctions are split for all maps; short synthetic gaps receive a connector.
 if(d>.05){nearGaps++;if(!synthetic)continue;added.push({a:[q,best.p],w:Math.min(w.w,ways[best.s.wi].w),walk:false,t:{highway:'service',_repair:'yes'}});repaired++}
 let {s,t,p}=best;if(t*s.D>.02&&(1-t)*s.D>.02){let k=s.wi+':'+s.i;if(!cuts.has(k))cuts.set(k,[]);cuts.get(k).push({t,p})}
 }}
 return {repaired,nearGaps,ways:ways.map((w,wi)=>{let a=[w.a[0]];for(let i=1;i<w.a.length;i++){for(let v of (cuts.get(wi+':'+i)||[]).sort((a,b)=>a.t-b.t))if(dist(a.at(-1),v.p)>.02)a.push(v.p);a.push(w.a[i])}return {...w,a}}).concat(added)}
}
export function auditGraph(graph,r){let seen=new Set(),sizes=[],deadEnds=0,boundaryEnds=0;for(let v of graph.nodes.values()){if(v.next.length===1){if(Math.max(Math.abs(v.p.x),Math.abs(v.p.z))>=r-15)boundaryEnds++;else deadEnds++}if(seen.has(v))continue;let stack=[v],count=0;seen.add(v);while(stack.length){let u=stack.pop();count++;for(let e of u.next)if(!seen.has(e.b)){seen.add(e.b);stack.push(e.b)}}sizes.push(count)}sizes.sort((a,b)=>b-a);return {nodes:graph.nodes.size,components:sizes.length,largest:sizes[0]||0,isolated:sizes.filter(n=>n<5).length,deadEnds,boundaryEnds}}
