// Tork project -> Vibe MapWorld data contract; coordinates stay in Tork's metre frame.
import {points,ring,local,height,roadWidth,elevation} from './geo.js';
const num=(x,d=0)=>Number.isFinite(parseFloat(x))?parseFloat(x):d;
const yes=x=>x==='yes'||x==='true'||x===true;
const key=p=>p.map(v=>Math.round(v*10)).join(':');
export function toVibeMap(p){
 if(!p?.osm?.elements||!Number.isFinite(p.radius)||p.radius<=0)throw Error('Geçersiz dünya verisi');
 const r=p.radius, map={v:1,source:p.synthetic?'tork-generated':'osm',center:{lat:p.lat,lon:p.lon},size:r*2,outer:r*2,bounds:{minX:-r,maxX:r,minZ:-r,maxZ:r},buildings:[],roads:[],water:[],land:[],piers:[],parks:[],parking:[],plazas:[],rail:[],trees:[],signals:[],lamps:[]}, tunnels=[];
 for(const e of p.osm.elements){
  const t=e.tags||{};
  if(e.type==='node'&&Number.isFinite(e.lat)&&Number.isFinite(e.lon)){
   const q=local(e.lat,e.lon,p);if(t.natural==='tree')map.trees.push(q);if(t.highway==='traffic_signals')map.signals.push(q);if(t.highway==='street_lamp')map.lamps.push(q);continue;
  }
  if(e.type!=='way')continue;
  const a=points(e,p);if(a.length<2)continue;
  const poly=ring(a),b=yes(t.bridge),ly=num(t.layer),tunnel=yes(t.tunnel)||ly<0;
  if(t.railway){if(tunnel||t.railway==='subway')tunnels.push(a.map(([x,z])=>({x,z,y:elevation(p,x,z)-14})));else map.rail.push({p:a,k:t.railway,b:b?1:0,e:ly});continue;}
  if(t.highway&&!tunnel&&t.area!=='yes'){
   const path=t.oneway==='-1'?[...a].reverse():a;
   map.roads.push({p:path,c:t.highway,l:Math.max(1,num(t.lanes,2)),o:yes(t.oneway)||t.oneway==='-1'||t.junction==='roundabout'?1:0,w:roadWidth(t),n:t.name||'',b:b?1:0,ly,x:[],sv:t.service});continue;
  }
  if(poly.length<3)continue;
  if((t.building&&t.building!=='no')||t['building:part']){
   map.buildings.push({p:poly,h:height(t),mh:num(t.min_height),lv:num(t['building:levels'],0)||undefined,t:t.building||t['building:part'],r:t['roof:shape'],rh:num(t['roof:height']),c:t['building:colour'],m:t['building:material'],rc:t['roof:colour'],n:t.name});continue;
  }
  if(t._dock==='yes'||t.man_made==='pier')map.piers.push({p:poly});
  else if(t.natural==='water'||t.water||t.waterway==='riverbank')map.water.push({p:poly});
  else if(t.amenity==='parking')map.parking.push({p:poly});
  else if(t.highway==='pedestrian'&&t.area==='yes')map.plazas.push({p:poly});
  else if(t.landuse||t.leisure==='park'||t.natural==='wood'||t.natural==='grassland'||t.natural==='beach')map.parks.push({p:poly,k:t.landuse||t.leisure||t.natural});
 }
 // Shared vertices, not arbitrary crossing lines, form junctions; keep bridge layers separate.
 const nodes=new Map();
 for(const road of map.roads){const seen=new Set();for(const q of road.p){const k=road.ly+':'+key(q);if(!seen.has(k)){seen.add(k);nodes.set(k,(nodes.get(k)||0)+1)}}}
 for(const road of map.roads)road.x=road.p.map((q,i)=>nodes.get(road.ly+':'+key(q))>1?i:-1).filter(i=>i>=0);
 return {map,tunnels};
}
export function toVibeTerrain(p){
 const r=p.radius,h=p.elevation;
 if(!Array.isArray(h)||h.length!==81||!h.every(Number.isFinite))return null;
 return {origin:[-r,-r],cell:r/4,nx:9,nz:9,h:h.map(v=>Math.round((v-h[40])*10)),center:{lat:p.lat,lon:p.lon},source:'Tork DEM',datum:'relative to tile centre',frame:'metres east/south'};
}
