// Mobile adaptation of Generate_map (MIT), revision 1c8223c18e9adf2aeda4fda6e89eb41b0f1dce33.
// Context extraction: ai_director.py; metric window grid: facade_texture_gen.py.
// Tork's existing OSM, triangulation, road, texture and terrain engine is reused.
export const GM_STYLES=['residential','downtown','suburban','european','industrial'];
export const GM_LABELS={residential:'Konut',downtown:'Şehir merkezi',suburban:'Banliyö',european:'Avrupa mimarisi',industrial:'Sanayi'};
const finiteHeight=t=>{const h=Number.parseFloat(t.height),l=Number.parseFloat(t['building:levels']);return h>0&&Number.isFinite(h)?h:l>0&&Number.isFinite(l)?l*3:null};
export function mapContext(p){
 const buildings=[],roads={};let heights=[],types={};
 for(const e of p.osm?.elements||[]){if(e.type!=='way'||!e.tags)continue;const t=e.tags;if(t.building&&t.building!=='no'&&(e.geometry?.length||0)>=3){buildings.push(e);types[t.building]=(types[t.building]||0)+1;const h=finiteHeight(t);if(h!==null)heights.push(h)}if(t.highway)roads[t.highway]=(roads[t.highway]||0)+1}
 const top=o=>Object.fromEntries(Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,8));
 return {n_buildings:buildings.length,n_roads:Object.values(roads).reduce((a,b)=>a+b,0),avg_building_height_m:heights.length?heights.reduce((a,b)=>a+b,0)/heights.length:null,max_building_height_m:heights.length?heights.reduce((a,b)=>Math.max(a,b),0):null,known_heights:heights.length,building_type_counts:top(types),road_type_counts:top(roads)};
}
export function chooseMapStyle(c){const t=c.building_type_counts,n=Math.max(c.n_buildings,1),count=(...keys)=>keys.reduce((a,k)=>a+(t[k]||0),0);if(count('industrial','warehouse','factory','manufacture')/n>.28)return 'industrial';if((c.avg_building_height_m||0)>22||count('office','commercial','retail')/n>.25)return 'downtown';if(count('house','detached','semidetached_house','terrace')/n>.48)return 'suburban';return 'residential'}
export function mapSpec(p,style,terrain){const context=mapContext(p);return {version:1,source:'NAREN747/Generate_map',revision:'1c8223c18e9adf2aeda4fda6e89eb41b0f1dce33',style:GM_STYLES.includes(style)?style:chooseMapStyle(context),automatic:style==='auto',terrain:!!terrain,context,textureMode:'local-procedural-photo',terrainAvailable:Array.isArray(p.elevation)&&p.elevation.length===81&&p.elevation.every(Number.isFinite)}}
export function applyMapSpec(area,spec){if(!spec)return area;return {...area,generateMap:spec,elevation:spec.terrain?area.elevation:null}}
export function mapGrid(length,H,levels){const floors=Math.max(1,Math.min(60,Math.round(Number.isFinite(levels)&&levels>0?levels:H/3))),cols=Math.max(1,Math.round(length/2.5));return {floors,cols,margin:.15}}
export function mapFacade(info,t,H,preset){if(!GM_STYLES.includes(preset)||['blank','parking','industrial','retail'].includes(info.style)||t['building:material']||t['facade:material']||t['facade:colour']||t['building:colour'])return info;
 // Explicit OSM use/architecture takes precedence; the preset supplies only a plausible missing material.
 const explicit=!!(t.office||t['building:use']||['office','commercial','retail','church','mosque','warehouse','industrial','house','detached','terrace','semidetached_house'].includes(t.building));
 let style=info.style,mat=info.mat,colorIndex=info.colorIndex;
 if(preset==='european'){if(!explicit&&H<27)style='classic';mat=info.seed%2?'stone':'brick';colorIndex=info.seed%4}
 if(preset==='suburban'){if(!explicit&&H<10)style='home';mat=info.seed%3?'brick':'wood';colorIndex=info.seed%5}
 if(preset==='residential'){mat=info.seed%3?'plaster':'concrete';colorIndex=info.seed%6}
 if(preset==='downtown'){if(!explicit&&H>=15)style=H>=35?'tower':'office';mat=['office','tower'].includes(style)?'glass':'concrete';colorIndex=info.seed%4}
 if(preset==='industrial'){mat=info.seed%2?'metal':'concrete';if(!explicit&&H<13)style='industrial'}
 return {...info,style,mat,colorIndex};
}
export function mapReport(p){const c=mapContext(p);return {format:'Tork Generate Map 1',attribution:'© OpenStreetMap contributors — ODbL; https://www.openstreetmap.org/copyright',coordinates:[p.lat,p.lon],regionWidthMeters:p.radius*2,worldWidthMeters:(p.worldRadius||p.radius)*2,spec:p.generateMap,quality:{...c,estimated_heights:c.n_buildings-c.known_heights,terrainAvailable:!!p.elevation,scope:'center tile only; tag coverage, not a visual quality score'}}}
