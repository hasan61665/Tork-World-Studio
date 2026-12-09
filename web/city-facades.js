import {mapGrid} from './generate-map.js';
import {volumeMetrics} from './citygen-geometry.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const styles={
 home:{spacing:2.45,w:1.12,h:1.45,sill:.86,frame:.075,ledge:.10},
 apartment:{spacing:2.75,w:1.5,h:1.55,sill:.82,frame:.085,ledge:.12},
 classic:{spacing:2.35,w:1.12,h:1.90,sill:.70,frame:.11,ledge:.15},
 office:{spacing:2.85,w:2.35,h:2.15,sill:.48,frame:.065,ledge:.075},
 tower:{spacing:3.10,w:2.72,h:2.65,sill:.28,frame:.065,ledge:.06},
 retail:{spacing:3.25,w:2.55,h:2.35,sill:.25,frame:.10,ledge:.13},
 industrial:{spacing:4.15,w:2.1,h:1.03,sill:1.65,frame:.075,ledge:.05},
 parking:{spacing:4.10,w:3.35,h:1.15,sill:.95,frame:.09,ledge:.16},
 blank:{spacing:4,w:0,h:0,sill:0,frame:0,ledge:0}
};
export const styleNames=Object.keys(styles);
export const palette=[0xf3f1eb,0xe8d8c4,0xe4e8ea,0xcbd2d0,0xf1dbc4,0xd4c6b6,0xc0b6a4,0xcbd9e0,0xc5cbb8,0xdec6b5,0x9ba4ab,0xe5e1d5];
const named={white:0xf2f0e8,grey:0x999b9d,gray:0x999b9d,beige:0xd9c5a5,brown:0x9b7358,red:0xa55a47,blue:0x8bafc0,yellow:0xe5d194,green:0x9da98a,black:0x53585d};
function hash(id){let x=Number(id)|0;x=Math.imul(x^(x>>>16),0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return (x^(x>>>16))>>>0}
export function classifyBuilding(t,pts,H,id){
 let m=volumeMetrics(pts),b=String(t.building||''),use=String(t['building:use']||''),year=Number.parseInt(t.start_date),style='apartment',s=hash(id);
 if(['garage','shed','roof','service','hut'].includes(b))style='blank';
 else if(['warehouse','industrial','factory','manufacture','hangar'].includes(b)||t.industrial)style='industrial';
 else if(['parking','parking_garage','car_park'].includes(b)||t.parking==='multi-storey')style='parking';
 else if(['retail','supermarket','commercial'].includes(b)||t.shop)style='retail';
 else if(b==='office'||use==='office'||t.office)style=H>=35?'tower':'office';
 else if(b==='house'||b==='detached'||b==='terrace'||b==='semidetached_house'||H<8&&m.area<220)style=year>0&&year<1930?'classic':'home';
 else if(year>0&&year<1940)style='classic';
 else if(H>=42)style='tower';
 else if(s%5===0)style='classic';
 let raw=String(t['facade:material']||t['building:material']||'').toLowerCase(),mat=raw.includes('brick')?'brick':raw.includes('metal')?'metal':raw.includes('glass')?'glass':raw.includes('concrete')?'concrete':raw.includes('stone')?'stone':raw.includes('wood')?'wood':raw?'plaster':style==='industrial'?'metal':style==='tower'?'glass':style==='parking'?'concrete':s%4===0?'brick':'plaster';
 let colorRaw=String(t['facade:colour']||t['building:colour']||'').trim().toLowerCase(),color=/^#[0-9a-f]{6}$/.test(colorRaw)?parseInt(colorRaw.slice(1),16):named[colorRaw];
 let colorIndex=color===undefined?s%palette.length:palette.reduce((best,v,i)=>dist(v,color)<dist(palette[best],color)?i:best,0);
 return {style,mat,colorIndex,metrics:m,seed:s,balcony:t.balcony==='yes'};
}
function dist(a,b){return [0,8,16].reduce((s,k)=>s+(((a>>k)&255)-((b>>k)&255))**2,0)}
// Metric layout. A rectangular control layout describes each facade before photos are composed.
// Independently implemented; no City Builder source or AI weights copied.
export function facadePlan(length,H,levels,style,entrance,generateMap=false){
 const s=styles[style]||styles.apartment;
 let floors=Number.isFinite(levels)&&levels>0?clamp(Math.round(levels),1,60):clamp(Math.round(H/3.1),1,60);
 if(H/floors<2.1||H/floors>5.2)floors=clamp(Math.round(H/3.1),1,60);
 const grid=generateMap?mapGrid(length,H,levels):null;if(grid&&H/grid.floors>=2.1&&H/grid.floors<=5.2)floors=grid.floors;const floor=H/floors,cols=style==='blank'||length<1.8?0:grid?grid.cols:Math.max(1,Math.round(length/s.spacing)),bay=cols?length/cols:length,doorCol=Math.floor(cols/2);
 const w=cols?Math.min(s.w,bay*(grid?1-2*grid.margin:.82)):0,h=Math.min(s.h,floor*(grid?1-2*grid.margin:.78)),sill=clamp(s.sill,.18,Math.max(.18,floor-h-.17));
 return {floors,floor,cols,bay,w,h,sill,doorCol,door:entrance&&length>=2.6&&H>=2.4,frame:s.frame,ledge:s.ledge,style};
}
// Quantized metric proportions restrict texture memory; UVs map to physical floor/bay extents.
export function tileSpec(plan){const q=v=>clamp(Math.round(v*16)/16,0,1);return {w:q(plan.w/Math.max(.01,plan.bay)),h:q(plan.h/Math.max(.01,plan.floor)),sill:q(plan.sill/Math.max(.01,plan.floor)),frame:q(plan.frame/Math.max(.01,plan.bay))||.035,ledge:q(plan.ledge/Math.max(.01,plan.floor))||.025}}
