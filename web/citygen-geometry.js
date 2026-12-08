// Adapted from CityGenerator, City_Area__layout__bld_tiers.py, MIT.
// Upstream c5ec23ecd31150567f46f1c9516aed99a5af729f.
// Ported NumPy box_frame/sides/poly_area to JavaScript; no Houdini or Epic assets.
export function boxFrame(P){
 let best=-1,u=[1,0];
 for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length],x=b[0]-a[0],z=b[1]-a[1],L=Math.hypot(x,z);if(L>best&&L>1e-9){best=L;u=[x/L,z/L]}}
 return [u,[-u[1],u[0]]];
}
export function sides(P,u,v){
 const pu=P.map(p=>p[0]*u[0]+p[1]*u[1]),pv=P.map(p=>p[0]*v[0]+p[1]*v[1]);
 return [Math.max(...pu)-Math.min(...pu),Math.max(...pv)-Math.min(...pv)];
}
export function polyArea(P){return .5*Math.abs(P.reduce((s,p,i)=>{const q=P[(i+1)%P.length];return s+p[0]*q[1]-p[1]*q[0]},0))}
export function volumeMetrics(P){const [u,v]=boxFrame(P),[width,depth]=sides(P,u,v);return {width,depth,area:polyArea(P),u,v}}

const EPS=1e-8;
export function area(p){return p.reduce((s,a,i)=>{let b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1]},0)/2}
export function wallRuns(p){let q=p.map(v=>[...v]),changed=true;
 while(changed&&q.length>3){changed=false;for(let i=0;i<q.length;i++){let a=q[(i+q.length-1)%q.length],b=q[i],c=q[(i+1)%q.length],ux=a[0]-b[0],uy=a[1]-b[1],vx=c[0]-b[0],vy=c[1]-b[1],lu=Math.hypot(ux,uy),lv=Math.hypot(vx,vy);if(lu<EPS||lv<EPS){q.splice(i,1);changed=true;break}
 let cos=(ux*vx+uy*vy)/(lu*lv),L=Math.hypot(c[0]-a[0],c[1]-a[1]),deviation=L?Math.abs(ux*vy-uy*vx)/L:Infinity;
 if(cos<-.99999&&deviation<.025){q.splice(i,1);changed=true;break}}}
 return q}

function distanceSq(p,a,b){let dx=b[0]-a[0],dz=b[1]-a[1],d=dx*dx+dz*dz,t=d?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/d)):0;return (p[0]-a[0]-t*dx)**2+(p[1]-a[1]-t*dz)**2}
// Build once per tile, so entrance selection does not loop over every road for every building.
export function streetIndex(roads,cell=40){let cells=new Map();for(let road of roads){let a=road.a||[];for(let i=1;i<a.length;i++){let A=a[i-1],B=a[i],n=Math.max(1,Math.ceil(Math.hypot(B[0]-A[0],B[1]-A[1])/cell));for(let j=0;j<n;j++){let u=A.map((x,k)=>x+(B[k]-x)*j/n),v=A.map((x,k)=>x+(B[k]-x)*(j+1)/n);for(let x=Math.floor(Math.min(u[0],v[0])/cell);x<=Math.floor(Math.max(u[0],v[0])/cell);x++)for(let z=Math.floor(Math.min(u[1],v[1])/cell);z<=Math.floor(Math.max(u[1],v[1])/cell);z++){let key=x+':'+z;if(!cells.has(key))cells.set(key,[]);cells.get(key).push([u,v])}}}}
 return (p,nx,nz)=>{let best=Infinity,x=Math.floor(p[0]/cell),z=Math.floor(p[1]/cell);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(let [u,v] of cells.get((x+a)+':'+(z+b))||[]){let mx=(u[0]+v[0])/2-p[0],mz=(u[1]+v[1])/2-p[1];if(mx*nx+mz*nz<-.1)continue;best=Math.min(best,distanceSq(p,u,v))}return best}}
export function entranceEdge(p,street){let sign=area(p)>=0?1:-1,best=-Infinity,edge=-1;for(let i=0;i<p.length;i++){let a=p[i],b=p[(i+1)%p.length],dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz);if(L<2.6)continue;let d=street([(a[0]+b[0])/2,(a[1]+b[1])/2],dz/L*sign,-dx/L*sign),s=Number.isFinite(d)?100-Math.sqrt(d)+Math.min(L,20)*.08:Math.min(L,20)*.08;if(s>best){best=s;edge=i}}return edge}
