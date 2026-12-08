// Mobile city creation and bridge geometry. CityGenerator MIT (Alexander Korotkin, 2026)
// c5ec23ecd31150567f46f1c9516aed99a5af729f:
// bld_comb.py convex_hull / obb / clip_halfplane and fw_frame.py principal-axis calculation.
// Synthetic layout is original; no Epic models or Houdini dependencies.
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1],cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
export function hull(P){let q=[...new Map(P.map(p=>[p.join(':'),p])).values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(q.length<3)return q;let lo=[],hi=[];for(let p of q){while(lo.length>=2&&cross(lo.at(-2),lo.at(-1),p)<=0)lo.pop();lo.push(p)}for(let p of [...q].reverse()){while(hi.length>=2&&cross(hi.at(-2),hi.at(-1),p)<=0)hi.pop();hi.push(p)}return lo.slice(0,-1).concat(hi.slice(0,-1))}
export function orientedBox(P){let H=hull(P),best=null;for(let i=0;i<H.length;i++){let a=H[i],b=H[(i+1)%H.length],L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<1e-6)continue;let u=[(b[0]-a[0])/L,(b[1]-a[1])/L],v=[-u[1],u[0]],x=H.map(p=>dot(p,u)),z=H.map(p=>dot(p,v)),x0=Math.min(...x),x1=Math.max(...x),z0=Math.min(...z),z1=Math.max(...z),area=(x1-x0)*(z1-z0);if(!best||area<best.area)best={area,u,v,width:x1-x0,depth:z1-z0,center:[u[0]*(x0+x1)/2+v[0]*(z0+z1)/2,u[1]*(x0+x1)/2+v[1]*(z0+z1)/2]}}return best}
export function clipHalfplane(P,p,n){let out=[];for(let i=0;i<P.length;i++){let a=P[i],b=P[(i+1)%P.length],da=dot([a[0]-p[0],a[1]-p[1]],n),db=dot([b[0]-p[0],b[1]-p[1]],n);if(da>=0)out.push(a);if((da>=0)!==(db>=0)){let t=da/(da-db);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}}return out}
function rng(seed){let x=seed>>>0;return ()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296}}
function rect(x,z,X,Z){return [[x,z],[X,z],[X,Z],[x,Z]]}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function syntheticCity(seed,style='mixed',radius=750){
 const rand=rng(seed),elements=[];let id=1;
 const way=(tags,p,closed=false)=>elements.push({type:'way',id:id++,tags,geometry:(closed?[...p,p[0]]:p).map(([x,z])=>({lat:-z/111320,lon:x/111320}))});
 const step=style==='modern'?150:style==='residential'?100:125,n=Math.floor((radius-20)/step),grid=[];for(let i=-n;i<=n;i++)grid.push(i*step);
 const margin=12;for(let x of grid)way({highway:x===0?'primary':'residential',width:x===0?'14':'7',sidewalk:'both'},[[x,-radius],[x,radius]]);
 for(let z of grid)way({highway:z===0?'primary':'residential',width:z===0?'14':'7',sidewalk:'both'},[[-radius,z],[radius,z]]);
 for(let i=0;i<grid.length-1;i++)for(let j=0;j<grid.length-1;j++){
 let x=grid[i]+margin,z=grid[j]+margin,X=grid[i+1]-margin,Z=grid[j+1]-margin,d=Math.hypot((x+X)/2,(z+Z)/2)/radius;
 if(rand()<.09){way({leisure:'park',landuse:'grass'},rect(x,z,X,Z),true);continue}
 let commercial=style==='modern'&&d<.8||style==='mixed'&&d<.42,industrial=style==='mixed'&&d>.7&&rand()<.25,rows=industrial?1:2,cols=industrial?2:commercial?2:3;
 for(let a=0;a<cols;a++)for(let b=0;b<rows;b++){let lx=x+(X-x)*a/cols,lz=z+(Z-z)*b/rows,LX=x+(X-x)*(a+1)/cols,LZ=z+(Z-z)*(b+1)/rows;
 if(style!=='residential'&&lz< -step*.5+12&&LZ> -step*.5-12)continue;
 let lot=rect(lx,lz,LX,LZ),ob=orientedBox(lot),set=3+rand()*2;let u=ob.u,v=ob.v,c=ob.center,clip=lot;for(let [axis,w] of [[u,ob.width],[v,ob.depth]])for(let s of [-1,1])clip=clipHalfplane(clip,[c[0]+axis[0]*s*(w/2-set),c[1]+axis[1]*s*(w/2-set)],[-s*axis[0],-s*axis[1]]);if(clip.length<3)continue;
 let levels=industrial?2:commercial?5+Math.floor(rand()*13):style==='residential'?1+Math.floor(rand()*2):2+Math.floor(rand()*4),h=levels*3.1,mat=industrial?'metal':commercial?'glass':rand()<.4?'brick':'plaster',type=industrial?'warehouse':commercial?'office':levels<=2?'house':'apartments';
 let t={building:type,'building:levels':String(levels),height:String(h),'building:material':mat};
 if(type==='house'){t['roof:shape']=rand()<.65?'gabled':'hipped';t['roof:height']='1.8';t.height=String(h+1.8)}
 if(commercial&&levels>=10&&rand()<.7){let low=Math.floor(levels*.45)*3.1;way({...t,height:String(h)},clip,true);way({...t,'building:part':'yes',height:String(low),'building:levels':String(Math.round(low/3.1))},clip,true);let inner=clip.map(p=>[c[0]+(p[0]-c[0])*.72,c[1]+(p[1]-c[1])*.72]);way({...t,'building:part':'yes',min_height:String(low),height:String(h),'building:levels':String(Math.round((h-low)/3.1))},inner,true)}else way(t,clip,true)
 }}
 if(style!=='residential')way({highway:'motorway',bridge:'yes',layer:'1',width:'12',maxheight:'5'},[[-radius,-step*.5],[radius,-step*.5]]);
 return {lat:0,lon:0,radius,worldRadius:radius,osm:{elements},synthetic:true,seed,cityStyle:style}
}
// Principal axis from CityGenerator fw_frame.py. Used to orient structural support beams.
export function freewayFrame(P){if(P.length<2)return null;let mx=P.reduce((s,p)=>s+p[0],0)/P.length,mz=P.reduce((s,p)=>s+p[1],0)/P.length,xx=0,zz=0,xz=0;for(let p of P){let x=p[0]-mx,z=p[1]-mz;xx+=x*x;zz+=z*z;xz+=x*z}let a=.5*Math.atan2(2*xz,xx-zz);return {center:[mx,mz],axis:[Math.cos(a),Math.sin(a)]}}
export function bridgeProfile(road,h){
 let P=road.a,s=[0];for(let i=1;i<P.length;i++)s.push(s.at(-1)+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]));let L=s.at(-1);if(L<.1)return [];
 if(road.t._heights){try{let H=JSON.parse(road.t._heights);if(H.length===P.length&&H.every(Number.isFinite)){let out=[];for(let i=1;i<P.length;i++){let d=s[i]-s[i-1],n=Math.max(1,Math.ceil(d/5));for(let j=i===1?0:1;j<=n;j++){let t=j/n,x=P[i-1][0]+(P[i][0]-P[i-1][0])*t,z=P[i-1][1]+(P[i][1]-P[i-1][1])*t;out.push({x,z,y:h(x,z)+.065+H[i-1]+(H[i]-H[i-1])*t,d:s[i-1]+d*t})}}return out}}catch{}}
 let layer=clamp(Number(road.t.layer)||1,1,5),clear=clamp(Number.parseFloat(road.t.maxheight)||5,3,12),lift=Number.isFinite(Number(road.t._lift))?Math.max(.12,Number(road.t._lift)):clear+(layer-1)*4+.65,base=Math.max(...P.map(p=>h(...p))),frame=freewayFrame(P),samples=[];
 // approximate deck grade; short bridges retain clearance, no flattening into ground junctions
 for(let i=1;i<P.length;i++){let a=P[i-1],b=P[i],d=s[i]-s[i-1],n=Math.max(1,Math.ceil(d/8));for(let j=i===1?0:1;j<=n;j++){let t=j/n,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;samples.push({x,z,y:road.t.railway?h(x,z)+lift:road.t._ramp==='yes'&&L>=45?h(x,z)+.065+(base+lift-h(x,z)-.065)*Math.min(1,(s[i-1]+d*t)/Math.min(60,L*.28),(L-s[i-1]-d*t)/Math.min(60,L*.28)):(lift<.5?h(x,z):base)+lift,d:s[i-1]+d*t,axis:frame.axis})}}
 return samples
}

// Reusable original architecture-kit descriptors. Roof fixtures fit wholly within a
// rectangular footprint; no outside model assets, no fabricated real survey details.
export function roofKit(p,style,seed){let b=orientedBox(p);if(!b||b.width<8||b.depth<8)return [];if(!['office','tower','industrial','retail','apartment'].includes(style))return [];let rand=rng(seed),result=[],c=b.center;
 // Only accept axis-aligned small modules whose corners lie inside the actual roof.
 const inside=(x,z)=>{let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++){let a=p[i],b=p[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit}return hit};
 let n=style==='industrial'?2:style==='tower'?3:1;
 for(let i=0;i<n;i++){let x=c[0]+(rand()-.5)*b.width*.25,z=c[1]+(rand()-.5)*b.depth*.25,w=style==='industrial'?3:2,d=style==='industrial'?2:1.5;
 if([[-1,-1],[-1,1],[1,-1],[1,1]].every(([a,b])=>inside(x+a*(w/2+.4),z+b*(d/2+.4))))result.push({x,z,w,d,h:.65+rand()*.45,kind:'hvac'})}
 return result}
