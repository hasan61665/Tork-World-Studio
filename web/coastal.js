import {filletCorners,curvedSegment,connector} from './organic-roads.js';
// Deterministic city-wide coast in the same coordinate frame as City Seed/Taipei.
// Stored map data only; no fabricated survey claims.
import {intersection} from './integer-polygons.js';
const M=111320;
export function shoreX(seed,R,z){let phase=(seed%1021)/1021*6.2831853,amp=Math.min(130,R*.07);return R*1.54+amp*(.62*Math.sin(z/Math.max(140,R*.22)+phase)+.38*Math.sin(z/Math.max(90,R*.095)+phase*.7))}
export function shoreHeight(seed,R,x,z,base){let d=shoreX(seed,R,z)-x;if(d<=0)return Math.max(-22,d*.13);if(d<100){let t=d/100;return (1-t)*d*.035+t*Math.max(2,base)}return Math.max(2,base)}
const worldPoint=q=>[q.lon*M,-q.lat*M],geo=q=>({lat:-q[1]/M,lon:q[0]/M});
const close=p=>[...p,p[0]];
function landRibbon(seed,R,x0,z0,x1,z1,offset=0){let p=[[x0,z0]],n=Math.ceil((z1-z0)/16);for(let i=0;i<=n;i++){let z=z0+(z1-z0)*i/n;p.push([Math.max(x0,Math.min(x1,shoreX(seed,R,z)-offset)),z])}p.push([x0,z1]);return close(p)}
function lineRuns(p,dist){let out=[],cur=[];for(let j=1;j<p.length;j++){let a=p[j-1],b=p[j],da=dist(a),db=dist(b);if(da>=0&&!cur.length)cur.push(a);if((da>=0)!==(db>=0)){let t=da/(da-db),q=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];cur.push(q);if(da>=0){if(cur.length>1)out.push(cur);cur=[]}}if(db>=0)cur.push(b)}if(cur.length>1)out.push(cur);return out}
export function applyCoast(tile){let R=tile.worldRadius,seed=tile.seed,cx=tile.lon*M,cz=-tile.lat*M,r=tile.radius,x0=cx-r-24,x1=cx+r+24,z0=cz-r-24,z1=cz+r+24;
 if([z0,(z0+z1)/2,z1].every(z=>shoreX(seed,R,z)>x1+180)){let elevation=tile.elevation.map(h=>Math.max(2,h));return {...tile,coastal:true,seaDatum:-elevation[40],elevation}}
 const modern=!!tile.organic,roadLimit=modern?70:10,buildingLimit=modern?82:18,connections=[];
 let dist=p=>shoreX(seed,R,p[1])-p[0],land=landRibbon(seed,R,x0,z0,x1,z1,8),out=[],id=0;
 const emit=(tags,p)=>{if(p.length>=2)out.push({type:'way',id:++id,tags,geometry:p.map(geo)})};
 for(let e of tile.osm.elements){let t=e.tags||{},p=e.geometry?.map(worldPoint)||[];if(!p.length)continue;
 if(t.building||t['building:part']){if(p.every(q=>dist(q)>buildingLimit))emit(t,p);continue}
 if(t._forecourt&&modern){if(p.every(q=>dist(q)>buildingLimit))emit(t,p);continue}
 if(t.highway||t.railway){let q=[p[0]];for(let j=1;j<p.length;j++){let a=p[j-1],b=p[j],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/20);for(let k=1;k<=n;k++)q.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n])}for(let a of lineRuns(q,v=>dist(v)-roadLimit)){emit(t,a);if(modern&&!t.railway&&t.bridge!=='yes'&&t.highway!=='footway'){for(let k of [0,a.length-1]){let tip=a[k];if(Math.abs(dist(tip)-roadLimit)<.12){let prev=a[k===0?1:a.length-2];connections.push({tip,prev,t})}}}}continue}
 if(p.length>=4){try{for(let a of intersection([p],[land]))if(a.length===1)emit(t,a[0])}catch{}}}
 const shore=[];let n=Math.ceil((z1-z0)/16);for(let i=0;i<=n;i++){let z=z0+(z1-z0)*i/n;shore.push([shoreX(seed,R,z),z])}
 // Sea polygon clipped to tile, straight water datum; separate sand strip and promenade.
 const rect=close([[x0,z0],[x1,z0],[x1,z1],[x0,z1]]);
 const sea=close([...shore,[Math.max(x1,Math.max(...shore.map(q=>q[0]))+10),z1],[Math.max(x1,Math.max(...shore.map(q=>q[0]))+10),z0]]);
 const beach=close([...shore,...shore.slice().reverse().map(q=>[q[0]-(modern?24:16),q[1]])]);
 for(let [tags,p] of [[{natural:'water',_sea:'yes'},sea],[{natural:'beach'},beach]])try{for(let a of intersection([p],[rect]))if(a.length===1)emit(tags,a[0])}catch{}
 for(let a of lineRuns(shore.map(q=>[q[0]-(modern?30:22),q[1]]),p=>Math.min(p[0]-x0,x1-p[0])))emit({highway:'footway',width:'4',_promenade:'yes'},a);
 if(modern){
 let joins=[],dedup=new Set();for(let {tip,prev,t} of connections){let k=tip.map(v=>Math.round(v)).join(':');if(dedup.has(k))continue;dedup.add(k);let z=tip[1],target=[shoreX(seed,R,z)-48,z],heading=Math.atan2(tip[1]-prev[1],tip[0]-prev[0]),curve=connector(tip,target,heading,0,4)||filletCorners(curvedSegment(tip,target,.08),4,4);
 if(curve.every(q=>dist(q)>=44&&dist(q)<=85)){emit({...t,_coastConnector:'yes'},curve);joins.push(target)}else{emit({...t,_coastConnector:'yes'},[tip,target]);joins.push(target)}}
 let boulevard=[...shore.map(q=>[q[0]-48,q[1]]),...joins].sort((a,b)=>a[1]-b[1]).filter((q,i,a)=>!i||Math.hypot(q[0]-a[i-1][0],q[1]-a[i-1][1])>.01);
 for(let a of lineRuns(boulevard,p=>Math.min(p[0]-x0,x1-p[0])))emit({highway:'secondary',width:'12',sidewalk:'both',_coastRoad:'yes'},a);
 let green=close([...shore.map(q=>[q[0]-35,q[1]]),...shore.slice().reverse().map(q=>[q[0]-40,q[1]])]);try{for(let a of intersection([green],[rect]))if(a.length===1)emit({landuse:'grass',_shorePark:'yes'},a[0])}catch{}
 }
 // Fixed harbor locations in global coordinates, same shape from neighbouring tiles.
 let interval=Math.max(220,Math.min(700,R*.5));for(let k=Math.floor(z0/interval);k<=Math.ceil(z1/interval);k++){let z=k*interval+interval*.35,x=shoreX(seed,R,z);if(z<z0-20||z>z1+20||x<x0-90||x>x1+90||z<0||z>R*2)continue;let width=14,length=Math.min(95,R*.22);emit({man_made:'pier',_dock:'yes'},close([[x-(modern?34:26),z-width/2],[x+length,z-width/2],[x+length,z+width/2],[x-(modern?34:26),z+width/2]]))}
 let elevation=tile.elevation.map((h,i)=>shoreHeight(seed,R,cx-r+(i%9)*r/4,cz-r+Math.floor(i/9)*r/4,h));return {...tile,coastal:true,seaDatum:-elevation[40],elevation,osm:{...tile.osm,elements:out}}
}
