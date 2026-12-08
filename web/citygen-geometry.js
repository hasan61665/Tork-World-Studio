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
