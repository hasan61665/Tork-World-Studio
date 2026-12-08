import {makePlannedTile} from './planned-city.js';
import {installInterchange} from './interchange.js';
import {architecture} from './architecture.js';
import {organicPoint,organicPath} from './organic-roads.js';
import {applyCoast} from './coastal.js';
// Real upstream City Seed WASM core + Taipei PCG geometry/TOD + PCG World materials.
// City Seed coordinates are planar metres. Virtual lon/lat are storage coordinates only.
import {cityWasm} from './city-seed.generated.js';
import {generateCity as taipei,todFactor} from './vendor/taipei/generator.js';
import {intersection} from './integer-polygons.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),M=111320;
const point=p=>[p.x,p.y],box=(x,z,X,Z)=>[[x,z],[X,z],[X,Z],[x,Z],[x,z]];
const bounds=p=>p.reduce((b,q)=>[Math.min(b[0],q[0]),Math.min(b[1],q[1]),Math.max(b[2],q[0]),Math.max(b[3],q[1])],[Infinity,Infinity,-Infinity,-Infinity]);
const touches=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
const centroid=p=>p.reduce((c,q)=>[c[0]+q[0]/p.length,c[1]+q[1]/p.length],[0,0]);
const ring=p=>p.length&&p[0][0]===p.at(-1)[0]&&p[0][1]===p.at(-1)[1]?p:[...p,p[0]];
let wasmPromise;
async function runtime(){if(!wasmPromise)wasmPromise=WebAssembly.instantiate(Uint8Array.from(atob(cityWasm),c=>c.charCodeAt(0)),{}).then(r=>r.instance.exports).catch(e=>{wasmPromise=null;throw e});return wasmPromise}
function read(e,p){if(!p)throw Error('City Seed: '+(e.city_last_error?read(e,e.city_last_error()):'üretim başarısız'));let a=new Uint8Array(e.memory.buffer),n=p;while(n<a.length&&a[n])n++;let s=new TextDecoder().decode(a.subarray(p,n));e.city_string_free(p);return s}
function input(e,data){let a=new TextEncoder().encode(JSON.stringify(data)+'\0'),p=e.city_alloc(a.length);new Uint8Array(e.memory.buffer,p,a.length).set(a);return {p,free:()=>e.city_dealloc(p,a.length)}}
function clipSegment(a,b,B){let lo=0,hi=1,dx=b[0]-a[0],dz=b[1]-a[1];for(let [p,q] of [[-dx,a[0]-B[0]],[dx,B[2]-a[0]],[-dz,a[1]-B[1]],[dz,B[3]-a[1]]]){if(Math.abs(p)<1e-9){if(q<0)return null;continue}let t=q/p;if(p<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);if(lo>hi)return null}return [[a[0]+lo*dx,a[1]+lo*dz],[a[0]+hi*dx,a[1]+hi*dz]]}
function gridHeight(g,x,z){if(!g?.heights?.length)return 0;let u=clamp((x-g.origin.x)/g.cell,0,g.cols-1),v=clamp((z-g.origin.y)/g.cell,0,g.rows-1),i=Math.min(g.cols-2,Math.floor(u)),j=Math.min(g.rows-2,Math.floor(v)),s=u-i,t=v-j,k=j*g.cols+i,a=g.heights;return (a[k]*(1-s)+a[k+1]*s)*(1-t)+(a[k+g.cols]*(1-s)+a[k+g.cols+1]*s)*t}
function writer(cx,cz,r,config){let B=[cx-r-100,cz-r-100,cx+r+100,cz+r+100],elements=[],seen=new Set(),id=1;const geo=q=>({lat:-q[1]/M,lon:q[0]/M});
 function add(t,p,closed=false,warped=false){if(config?.organic&&!warped)p=closed?ring(p).map(q=>organicPoint(q,config.seed,config.worldRadius)):organicPath(p,config.seed,config.worldRadius);if(p.length<(closed?3:2)||!touches(bounds(p),B))return;let a=closed?ring(p):p;elements.push({id:id++,type:'way',tags:t,geometry:a.map(geo)})}
 function line(t,a,b){let path=config?.organic?organicPath([a,b],config.seed,config.worldRadius):[a,b];for(let i=1;i<path.length;i++){let q=clipSegment(path[i-1],path[i],B);if(!q||Math.hypot(q[0][0]-q[1][0],q[0][1]-q[1][1])<.1)continue;let k=q.map(v=>v.map(x=>Math.round(x*10)).join(':')).sort().join('|')+'|'+(t.railway||'road');if(seen.has(k))continue;seen.add(k);add(t,q,false,true)}}
 function area(t,p){if(config?.organic)p=ring(p).map(q=>organicPoint(q,config.seed,config.worldRadius));if(!touches(bounds(p),B))return;for(let a of intersection([ring(p)],[box(...B)]))if(a.length===1)add(t,a[0],true,true)}
 return {B,elements,add,line,area,config}}
function rect(t){let c=Math.cos(t.yaw||0),s=Math.sin(t.yaw||0);return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>[t.x+a*t.w/2*c-b*t.d/2*s,t.z+a*t.w/2*s+b*t.d/2*c])}
function writeBuilding(w,p,levels,type,seed){if(w.config?.organic){
 p=ring(p).slice(0,-1);let a=architecture(p,levels,type,seed,w.config.seed,w.config.cityStyle,w.config.worldRadius);w.add({_forecourt:'yes',surface:a.tag.building==='house'?'grass':'paving_stones'},a.forecourt,true);
 if(a.tiers.length){w.add(a.tag,a.foot,true);for(let tier of a.tiers)w.add({...a.tag,'building:part':'yes','building:levels':String(tier.hi-tier.lo),min_height:String(tier.lo*3.2),height:String(tier.hi*3.2)},tier.p,true)}else w.add(a.tag,a.foot,true);return}
 levels=clamp(Math.round(levels),1,55);let tag={building:type,'building:levels':String(levels),height:String(levels*3.2),'building:material':type==='industrial'?'metal':type==='office'?'glass':seed%3===0?'brick':'plaster'};
 if(levels<=2&&type==='house'){tag['roof:shape']='gabled';tag['roof:height']='1.4';tag.height=String(levels*3.2+1.4)}
 w.add(tag,p,true)}
function tileResult(w,r,cx,cz,worldRadius,seed,style,elevation,engine){return {lat:-cz/M,lon:cx/M,projectionLat:0,radius:r,worldRadius,synthetic:true,hybrid:true,cityEngine:engine,seed,cityStyle:style,elevation,osm:{elements:w.elements}}}
function taipeiTile(seed,style,r,config){let model=taipei({seed,sizeKm:r*2/1000,gridRegularity:config?.organic?.28:.6,curviness:config?.organic?.58:.22,towerProb:style==='modern'?.16:.035,mrtLines:2,includeRiver:true,includeMountain:true,parkFrequency:.08});let w=writer(r,r,r,config);for(let b of model.buildings)writeBuilding(w,rect(b),b.floors,b.isTower?'office':b.floors<=2?'house':'apartments',Math.floor(b.x+b.z));for(let t of model.parks)w.area({leisure:'park'},rect(t));
 function ribbon(t,k){let n=Math.min(t.left.length,t.right.length);for(let i=1;i<n;i++){let mid=j=>[(t.left[j][0]+t.right[j][0])/2,(t.left[j][1]+t.right[j][1])/2],width=Math.hypot(t.left[i][0]-t.right[i][0],t.left[i][1]-t.right[i][1]);w.line({...k,width:String(width)},mid(i-1),mid(i))}}
 for(let q of model.roads)ribbon(q,{highway:q.klass==='arterial'?'primary':'residential'});
 for(let q of model.mrt.tracks)ribbon(q,{highway:'service',railway:'light_rail',bridge:'yes',layer:'1',_lift:'8'});
 for(let b of model.mrt.boxes.filter(b=>b.kind==='station'))w.add({building:'train_station',height:String(b.baseY+b.h),min_height:String(b.baseY),_station:'yes'},rect(b),true);
 if(model.terrain.water){let q=model.terrain.water;w.area({natural:'water'},q.left.concat([...q.right].reverse()))}
 // Source mountain vertices sampled into the existing 9x9 terrain height grid.
 let elev=Array(81).fill(0),g=model.terrain.mountain;if(g?.positions?.length){for(let j=0;j<9;j++)for(let i=0;i<9;i++){let x=i*r/4,z=j*r/4,best=Infinity,h=0;for(let k=0;k<g.positions.length;k+=3){let d=(g.positions[k]-x)**2+(g.positions[k+2]-z)**2;if(d<best){best=d;h=g.positions[k+1]}}if(best<(r/4)**2)elev[j*9+i]=h}}
 return tileResult(w,r,r,r,r,seed,style,elev,'taipei')}
export async function makeHybridTile(config,ix=0,iz=0){
 if(config.cityEngine==='planned-v2'||config.planned)return makePlannedTile(config,ix,iz);
 let {seed,cityStyle:style,worldRadius:R}=config;
 if(config.cityEngine==='taipei'||R<=750){if(ix||iz)throw Error('Şehir sınırı');let t={...taipeiTile(seed,style,R,config),organic:!!config.organic};return installInterchange({... (config.coastal?applyCoast(t):t),interchange:!!config.interchange})}
 const e=await runtime(),population=Math.max(1000,Math.round((R*2)**2*.003)),data=input(e,{seed,population,profile:{density:style==='modern'?.85:style==='residential'?.35:.65,block_shape:config.organic?.72:.35,street_irregularity:config.organic?.63:.32,park_share:.10,rivers:1,relief:.45,metro_density:1,rail_density:1}});let session;
 try{session=e.city_generate(data.p);if(!session)throw Error('City Seed: '+read(e,e.city_last_error()));
 const city=JSON.parse(read(e,e.city_json(session))),side=Math.sqrt(population/.003),cx=side/2+ix*1000,cz=side/2+iz*1000,r=750,w=writer(cx,cz,r,config);
 const stations=[];for(let n of city.networks.filter(n=>n.id==='metro'||n.id==='rail')){for(let idx of n.powered_nodes){let p=city.nodes[idx]?.pos;if(p)stations.push({x:p.x,z:p.y})}
 for(let s of n.segments){w.line({highway:'service',railway:n.id==='metro'?(s.overhead?'light_rail':'subway'):'rail',bridge:s.overhead?'yes':'no',layer:n.id==='metro'&&!s.overhead?'-1':s.overhead?'1':'0',tunnel:n.id==='metro'&&!s.overhead?'yes':'no',_lift:s.overhead?'8':'.12',width:'7'},point(s.pa),point(s.pb))}}
 for(let d of city.districts){if(!touches(bounds(d.polygon.map(point)),w.B))continue;let a=JSON.parse(read(e,e.city_district_json(session,d.id)));for(let s of a.street_edges)w.line({highway:s.class==='Arterial'?'primary':'residential',width:String(s.width),...(s.bridge?{bridge:'yes',layer:'1'}:{})},point(a.street_nodes[s.a].pos),point(a.street_nodes[s.b].pos));
 for(let l of a.lots){let t=l.land_use;if(['Park','Forest','Water','Wetland'].includes(t))w.area(t==='Water'?{natural:'water'}:t==='Forest'?{natural:'wood'}:{leisure:'park'},l.polygon.map(point))}
 for(let b of a.buildings){let p=b.footprint.map(point);if(!touches(bounds(p),w.B))continue;let c=centroid(p),floors=b.floors;if(b.land_use==='Commercial')floors*=todFactor(c[0],c[1],stations);let type=b.land_use==='Commercial'?'office':b.land_use==='Industrial'?'industrial':floors<=2?'house':'apartments';writeBuilding(w,p,floors,type,Math.round(c[0]+c[1]))}}
 // Macro transit may be absent at small populations; select a connected arterial
 // corridor for a local Taipei-style elevated line, with the same 8 m deck.
 if(!city.networks.some(n=>n.id==='metro'||n.id==='rail')){let mid=side/2,edges=city.edges.map(s=>({s,a:point(city.nodes[s.a].pos),b:point(city.nodes[s.b].pos)}));let nearest=edges.sort((a,b)=>Math.hypot((a.a[0]+a.b[0])/2-mid,(a.a[1]+a.b[1])/2-mid)-Math.hypot((b.a[0]+b.b[0])/2-mid,(b.a[1]+b.b[1])/2-mid))[0];if(nearest){w.line({highway:'service',railway:'light_rail',bridge:'yes',layer:'1',_lift:'8',width:'7'},nearest.a,nearest.b);w.line({highway:'service',railway:'subway',tunnel:'yes',layer:'-1',width:'7'},nearest.a,nearest.b)}}
 let elevation=[];for(let j=0;j<9;j++)for(let i=0;i<9;i++)elevation.push(gridHeight(city.terrain,cx-r+i*r/4,cz-r+j*r/4));
 let t={...tileResult(w,r,cx,cz,R,seed,style,elevation,'city-seed'),organic:!!config.organic};return ix===0&&iz===0?installInterchange({... (config.coastal?applyCoast(t):t),interchange:!!config.interchange}):{...(config.coastal?applyCoast(t):t),interchange:!!config.interchange}
 }finally{if(session)e.city_free(session);data.free()}
}
