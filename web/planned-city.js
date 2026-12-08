// Terrain-first deterministic global city, using actual Terrain Studio source.
import {elevation as natural,hash,smoothstep,level} from './terrain-studio/terrain.js';
const M=111320,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),mix=(a,b,t)=>a+(b-a)*t,dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),lerp=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t)),smooth=t=>t*t*(3-2*t),close=a=>[...a,a[0]],key=(i,j)=>i+':'+j;
const bbox=a=>a.reduce((b,q)=>[Math.min(b[0],q[0]),Math.min(b[1],q[1]),Math.max(b[2],q[0]),Math.max(b[3],q[1])],[Infinity,Infinity,-Infinity,-Infinity]),overlap=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
export function cityTerrain(c){
 const R=c.worldRadius,s=c.seed|0,biome=c.biome||'Karma',phase=hash(1,1,s)*6.283,p={seed:s,km:R/500,type:biome==='Karma'?'Dağlık':biome,rough:biome==='Çöl'?48:65,forest:75,water:0,edits:[]};
 const coast=(x,z)=>{let u=x/R,v=z/R,west=-.83+.13*Math.sin(v*3+phase)+.055*Math.sin(v*9+phase),east=.86+.09*Math.sin(v*4-phase),south=.78+.10*Math.cos(u*4+phase)+.04*Math.sin(u*11);return Math.min((u-west)*R,(east-u)*R,(south-v)*R)};
 const shore=(x,z)=>Math.min(coast(x,z),Math.hypot(x+.38*R,z+.69*R)-.12*R);
 const urban=(x,z)=>1-smoothstep(.43,.92,Math.hypot(x/R,(z-.08*R)/(R*.88)));
 const datum=(x,z)=>{let d=shore(x,z);if(d<=0)return Math.max(-28,d*.14);let u=urban(x,z),base=4+1.35*Math.sin(x/Math.max(60,R*.21)+phase)+.9*Math.cos(z/Math.max(60,R*.23));let raw=natural(p,x,z)-level(p),relief=Math.max(0,raw)*.75;return mix(d*.11,mix(base,8+relief,1-u),smoothstep(8,Math.min(95,R*.24),d))};
 const slope=(x,z)=>Math.hypot(datum(x+3,z)-datum(x-3,z),datum(x,z+3)-datum(x,z-3))/6;
 const kind=(x,z)=>{let h=datum(x,z),d=shore(x,z);if(d<18)return 'sand';if(biome==='Çöl')return slope(x,z)>.45?'rock':'sand';if(biome==='Karlı'&&urban(x,z)<.55||h>120)return 'snow';if(slope(x,z)>.48)return 'rock';if(biome==='Karma'&&x>R*.45&&z<-.25*R)return 'sand';return 'grass'};
 const zone=(x,z)=>{let u=urban(x,z),d=shore(x,z);if(d<Math.min(65,R*.15))return 'shore';if(u<.30)return 'nature';if(x>R*.24&&z>R*.28&&u>.35)return 'port';if(u>.78)return 'core';if(u>.54)return 'urban';return 'suburb'};
 return {datum,shore,slope,kind,zone,urban}
}
function connectedFrom(edges,start){let adj=new Map();for(let e of edges)for(let [a,b] of [[e.a,e.b],[e.b,e.a]]){if(!adj.has(a))adj.set(a,[]);adj.get(a).push(b)}let seen=new Set([start]),q=[start];for(let i=0;i<q.length;i++)for(let b of adj.get(q[i])||[])if(!seen.has(b)){seen.add(b);q.push(b)}return seen}
export function planCity(c){
 const R=c.worldRadius,s=c.seed|0,t=cityTerrain(c),step=Math.max(42,Math.min(400,R/5.8),R/32),N=Math.floor(R/step),nodes=new Map(),edges=[];
 const warp=(i,j)=>{let x=i*step,z=j*step,a=.12+.30*(1-t.urban(x,z));return [x+step*a*Math.sin(j*.83+i*.24+s%19)+step*.10*Math.sin(i*.47+j*.29),z+step*a*Math.sin(i*.76-j*.19+s%23)+step*.08*Math.cos(j*.42+i*.31)]};
 const safe=(a,margin)=>t.shore(...a)>margin&&Math.max(Math.abs(a[0]),Math.abs(a[1]))<R-2;
 for(let j=-N;j<=N;j++)for(let i=-N;i<=N;i++){let a=warp(i,j);if(safe(a,Math.min(35,R*.10)))nodes.set(key(i,j),{a,i,j,k:key(i,j)})}
 for(let a of nodes.values())for(let [di,dj] of [[1,0],[0,1]]){let b=nodes.get(key(a.i+di,a.j+dj));if(!b)continue;let A=a.a,B=b.a,d=dist(A,B),n=Math.max(2,Math.ceil(d/10)),u=t.urban(...lerp(A,B,.5)),kind=(a.i===0&&b.i===0||a.j===0&&b.j===0)?'primary':(a.i===b.i&&a.i%3===0||a.j===b.j&&a.j%3===0)?'secondary':'residential',w=kind==='primary'?Math.min(14,step*.24):kind==='secondary'?Math.min(10,step*.19):Math.min(6.5,step*.14),P=[],bend=u>.65?.035:.12,dx=B[0]-A[0],dz=B[1]-A[1],sgn=hash(a.i*31+b.i,a.j*37+b.j,s)>.5?1:-1;
 for(let k=0;k<=n;k++){let f=k/n,g=Math.sin(Math.PI*f)**2*bend*sgn;P.push([mix(A[0],B[0],f)-dz*g,mix(A[1],B[1],f)+dx*g])}P[0]=A;P[n]=B;
 if(P.some(q=>!safe(q,w/2+12)))continue;let h=P.map(q=>t.datum(...q));if(h.some((y,i)=>i&&Math.abs(y-h[i-1])/dist(P[i],P[i-1])>.095))continue;
 if(u<.29&&kind==='residential'&&hash(a.i+b.i,a.j+b.j,s+7)>.20||u<.48&&kind==='residential'&&hash(a.i+b.i,a.j+b.j,s+9)>.65)continue;
 edges.push({a:a.k,b:b.k,P,w,kind})}
 if(!edges.length)throw Error('Güvenli şehir yol ağı oluşturulamadı.');
 let start=edges.flatMap(e=>[nodes.get(e.a),nodes.get(e.b)]).sort((a,b)=>Math.hypot(...a.a)-Math.hypot(...b.a))[0].k,connected=connectedFrom(edges,start),allRoads=edges.filter(e=>connected.has(e.a)&&connected.has(e.b)),roadKeys=new Set(allRoads.map(e=>[e.a,e.b].sort().join('|'))),bridges=[],removed=new Set();
 // Replace an arterial stretch by a continuous elevated road, never float an isolated deck.
 if(R>=750)for(let row of [0,1,-1,2,-2]){let chain=[];for(let i=-2;i<2;i++){let e=allRoads.find(e=>e.a===key(i,row)&&e.b===key(i+1,row));if(e)chain.push(e)}if(chain.length!==4)continue;let P=chain.flatMap((e,i)=>i?e.P.slice(1):e.P),len=a=>a.reduce((v,q,i)=>v+(i?dist(q,a[i-1]):0),0),L=len(P),A=len(chain[0].P),B=len(chain[3].P);if(A<110||B<110||L<440||P.some(q=>t.shore(...q)<35))continue;
 let H=[],d=0;for(let i=0;i<P.length;i++){if(i)d+=dist(P[i],P[i-1]);H.push(7.2*smooth(clamp(Math.min(d/A,(L-d)/B),0,1)))}H[0]=H[H.length-1]=0;
 if(H.some((v,i)=>i&&Math.abs(v+t.datum(...P[i])-H[i-1]-t.datum(...P[i-1]))/dist(P[i],P[i-1])>.105))continue;
 let trial=new Set(chain),b={P,H,w:Math.max(10,chain[0].w),a:chain[0].a,b:chain[3].b};if(connectedFrom([...allRoads.filter(e=>!trial.has(e)),b],start).size!==connected.size)continue;removed=trial;bridges.push(b);break}
 return {t,step,N,nodes,roads:allRoads.filter(e=>!removed.has(e)),allRoads,roadKeys,connected,bridges}
}
let cacheKey='',cached=null;function getPlan(c){let k=[c.seed,c.worldRadius,c.biome,c.cityStyle].join('|');if(k!==cacheKey){cached=planCity(c);cacheKey=k}return cached}
function segDist(p,a,b){let dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,f=l?clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l,0,1):0;return dist(p,[a[0]+f*dx,a[1]+f*dz])}
function shape(q,v){let [a,b,c,d]=q,uv=(u,v)=>lerp(lerp(a,b,u),lerp(d,c,u),v),k=v%10,s=.12+Math.floor(v/10)*.10;if(k===0)return q;if(k===1)return [uv(s,0),uv(1-s,0),uv(1,s),uv(1,1-s),uv(1-s,1),uv(s,1),uv(0,1-s),uv(0,s)];if(k===2)return [a,b,uv(1,.45),uv(.5,.45),uv(.5,1),d];if(k===3)return [a,uv(.3,0),uv(.3,.55),uv(.7,.55),uv(.7,0),b,c,d];if(k===4)return [uv(.2,0),b,c,uv(.15,1),uv(0,.75),uv(0,.2)];if(k===5)return [a,b,uv(1,.7),uv(.8,.7),uv(.8,1),d];if(k===6)return [uv(0,.15),uv(.15,0),uv(.85,0),uv(1,.15),uv(1,.85),uv(.85,1),uv(.15,1),uv(0,.85)];if(k===7)return [a,uv(.72,0),b,uv(.9,1),d];if(k===8)return [uv(.1,0),uv(.9,0),c,d];return [a,b,uv(1,.35),uv(.75,.35),uv(.75,1),uv(.25,1),uv(.25,.35),uv(0,.35)]}
export function makePlannedTile(c,ix=0,iz=0){
 const R=c.worldRadius,seed=c.seed|0,g=getPlan(c),{t,step,nodes,roadKeys}=g,r=Math.min(750,R),cx=ix*1000,cz=iz*1000,B=[cx-r-30,cz-r-30,cx+r+30,cz+r+30],elements=[],checks={roadNodes:g.connected.size,components:1,bridges:g.bridges.length,rejectedLots:0,buildings:0,roadWaterViolations:0};
 const emit=(tags,a)=>{if(overlap(bbox(a),B))elements.push({id:Math.round(hash(Math.round(a[0][0]*10),Math.round(a[0][1]*10),seed+(tags['building:part']?17:0))*2e9),type:'way',tags,geometry:a.map(q=>({lat:-q[1]/M,lon:q[0]/M}))})};
 let segs=[];for(let e of g.allRoads)if(overlap(bbox(e.P),[B[0]-step,B[1]-step,B[2]+step,B[3]+step]))for(let i=1;i<e.P.length;i++)segs.push([e.P[i-1],e.P[i],e.w/2]);
 for(let e of g.roads)if(overlap(bbox(e.P),B)){emit({highway:e.kind,width:String(e.w),sidewalk:'both'},e.P);for(let q of e.P)if(t.shore(...q)<=e.w/2)checks.roadWaterViolations++}
 for(let b of g.bridges)if(overlap(bbox(b.P),B))emit({highway:'primary',bridge:'yes',layer:'1',width:String(b.w),_heights:JSON.stringify(b.H),_interchange:'yes'},b.P);
 const near=(q,m)=>segs.some(([a,b,w])=>Math.min(a[0],b[0])-w-m<=q[0]&&Math.max(a[0],b[0])+w+m>=q[0]&&Math.min(a[1],b[1])-w-m<=q[1]&&Math.max(a[1],b[1])+w+m>=q[1]&&segDist(q,a,b)<w+m),has=(a,b)=>roadKeys.has([a,b].sort().join('|'));
 for(let j=Math.max(-g.N,Math.floor(B[1]/step)-2);j<=Math.min(g.N-1,Math.ceil(B[3]/step)+2);j++)for(let i=Math.max(-g.N,Math.floor(B[0]/step)-2);i<=Math.min(g.N-1,Math.ceil(B[2]/step)+2);i++){
 let keys=[key(i,j),key(i+1,j),key(i+1,j+1),key(i,j+1)],Q=keys.map(k=>nodes.get(k)?.a);if(Q.some(q=>!q)||!keys.every((k,n)=>has(k,keys[(n+1)%4])))continue;
 let uv=(u,v)=>lerp(lerp(Q[0],Q[1],u),lerp(Q[3],Q[2],u),v),mid=uv(.5,.5),zone=t.zone(...mid),rn=k=>hash(i*97+k,j*103-k,seed);if(zone==='nature'||zone==='shore'||rn(1)<.12)continue;
 let count=zone==='port'?1:zone==='suburb'?2:Math.min(6,Math.max(2,Math.round(step/50))),offset=Math.max(.19,Math.min(.31,13/step)),usable=1-2*offset;
 for(let a=0;a<count;a++)for(let b=0;b<count;b++){let x=offset+usable*a/count,z=offset+usable*b/count,w=usable/count,pad=Math.min(.08,w*.15),Q2=[uv(x+pad,z+pad),uv(x+w-pad,z+pad),uv(x+w-pad,z+w-pad),uv(x+pad,z+w-pad)],C=uv(x+w/2,z+w/2),k=a*count+b,rand=n=>rn(10+k*21+n);if(!overlap(bbox(Q2),B))continue;let sample=[C,...Q2,...Q2.map((q,i)=>lerp(q,Q2[(i+1)%4],.5))],hs=sample.map(q=>t.datum(...q));if(sample.some(q=>t.shore(...q)<Math.min(35,R*.10)||near(q,3))||Math.max(...hs)-Math.min(...hs)>Math.min(4,step*.045)){checks.rejectedLots++;continue}
 let floors=zone==='core'?5+Math.floor(rand(1)**1.5*(c.cityStyle==='modern'?38:26)):zone==='urban'?3+Math.floor(rand(1)*8):zone==='port'?1+Math.floor(rand(1)*3):1+Math.floor(rand(1)*3);if(c.cityStyle==='residential')floors=Math.min(floors,6);
 let type=zone==='port'?'industrial':floors<=2?'house':zone==='core'&&rand(2)>.40?'office':'apartments',variant=Math.floor(rand(3)*20),foot=shape(Q2,variant),mat=type==='office'?['glass','concrete','stone'][Math.floor(rand(4)*3)]:type==='industrial'?'metal':['brick','plaster','stone','concrete'][Math.floor(rand(4)*4)],tag={building:type,'building:levels':String(floors),height:String(floors*3.2),'building:material':mat,_architecture:'planned-'+variant,_variant:String(variant),_district:zone,balcony:rand(5)>.5?'yes':'no'};
 if(floors<=2){tag['roof:shape']=rand(6)>.5?'hipped':'gabled';tag['roof:height']='1.6';tag.height=String(floors*3.2+1.6)}
 if(floors>=9&&variant>=10&&[0,1,4,6,8].includes(variant%10)){let low=2+Math.floor(rand(7)*3),inner=foot.map(q=>lerp(C,q,.66+rand(8)*.13));emit({...tag,height:String(low*3.2),'building:levels':String(low)},close(foot));emit({...tag,'building:part':'yes',min_height:String(low*3.2),height:String(floors*3.2),'building:levels':String(floors-low)},close(inner))}else emit(tag,close(foot));checks.buildings++
 }}
 const spacing=Math.max(11,Math.min(23,R/35));for(let j=Math.floor(B[1]/spacing);j<=Math.ceil(B[3]/spacing);j++)for(let i=Math.floor(B[0]/spacing);i<=Math.ceil(B[2]/spacing);i++){let x=(i+hash(i,j,seed)*.85)*spacing,z=(j+hash(j,i,seed+2)*.85)*spacing;if(Math.abs(x)>R||Math.abs(z)>R||t.shore(x,z)<12||t.slope(x,z)>.48||near([x,z],6)||t.kind(x,z)==='sand')continue;let zone=t.zone(x,z),density=zone==='nature'?.62:zone==='shore'?.23:zone==='suburb'?.08:.015;if(hash(i,j,seed+31)>density)continue;elements.push({type:'node',id:Math.round(hash(i,j,seed+41)*2e9),lat:-z/M,lon:x/M,tags:{natural:'tree',_kind:c.biome==='Karlı'||zone==='nature'?'pine':'oak'}})}
 let elevation=[];for(let j=0;j<9;j++)for(let i=0;i<9;i++)elevation.push(t.datum(cx-r+i*r/4,cz-r+j*r/4));if(checks.roadWaterViolations)throw Error('Şehir su sınırı doğrulaması başarısız');
 return {lat:-cz/M,lon:cx/M,projectionLat:0,radius:r,worldRadius:R,seed:c.seed,cityStyle:c.cityStyle,biome:c.biome||'Karma',cityEngine:'planned-v2',planned:true,synthetic:true,hybrid:true,organic:true,coastal:false,seaDatum:-elevation[40],elevation,planAudit:checks,osm:{elements}}
}
