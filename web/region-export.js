import {STEP,tileAt,tileKey} from './tiles.js';
export const EXPORT_LIMIT=48*1024*1024;
export function exportPlan(worldRadius,km,x=0,z=0){
 if(!Number.isFinite(worldRadius)||worldRadius<150||worldRadius>15000)throw Error('Geçersiz dünya boyutu.');
 let maxKm=Math.min(5,worldRadius*2/1000);
 let n=Number(km);if(!Number.isFinite(n))n=1.5;
 let size=maxKm<1.5?maxKm:Math.min(maxKm,Math.max(1.5,Math.round(n*2)/2));
 let half=size*500,limit=worldRadius-half;
 const clamp=v=>Math.max(-limit,Math.min(limit,Number.isFinite(v)?v:0));
 x=clamp(x);z=clamp(z);
 let bounds={minX:x-half,maxX:x+half,minZ:z-half,maxZ:z+half};
 let [ix,iz]=worldRadius<=750?[0,0]:tileAt(x,z);
 const origin={ix,iz},tiles=[{ix,iz,key:tileKey(ix,iz),relative:'0:0'}];
 if(worldRadius>750){
  let low=v=>Math.floor((v+STEP/2)/STEP),high=v=>Math.floor((v-1e-6+STEP/2)/STEP);
  for(let j=low(bounds.minZ);j<=high(bounds.maxZ);j++)for(let i=low(bounds.minX);i<=high(bounds.maxX);i++){
   if(i===ix&&j===iz)continue;
   tiles.push({ix:i,iz:j,key:tileKey(i,j),relative:tileKey(i-ix,j-iz)});
  }
 }
 let relativeBounds={minX:bounds.minX-ix*STEP,maxX:bounds.maxX-ix*STEP,minZ:bounds.minZ-iz*STEP,maxZ:bounds.maxZ-iz*STEP};
 return {size,x,z,half,bounds,relativeBounds,origin,tiles};
}
export function withinExport(x,z,b){return x>=b.minX+1&&x<=b.maxX-1&&z>=b.minZ+1&&z<=b.maxZ-1}
export function scriptJSON(v){return JSON.stringify(v).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')}
export function inlineScript(s){return s.replace(/<\/script/gi,'<\\/script')}
export function exportName(id,plan){return id+'_bolge_'+Math.round(plan.x)+'_'+Math.round(plan.z)+'_'+Math.round(plan.size*1000)+'m.html'}
