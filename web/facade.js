const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export function facadeLayout(length,buildingHeight,levels,entrance=false){
 const floors=Number.isFinite(levels)&&levels>0?clamp(Math.round(levels),1,60):clamp(Math.round(buildingHeight/3.1),1,60),floor=buildingHeight/floors;
 const cols=Math.max(0,Math.floor(length/2.7)),spacing=cols?length/cols:0,windows=[];
 const door=entrance&&length>=2.6&&buildingHeight>=2.4?{x:length/2,w:Math.min(1.15,length*.4),h:Math.min(2.15,buildingHeight-.18)}:null;
 for(let j=0;j<floors;j++)for(let i=0;i<cols;i++){const x=(i+.5)*spacing,w=Math.min(1.45,spacing*.58),h=Math.min(1.45,floor*.46),y=j*floor+Math.max(.32,(floor-h)*.53);if(h<.65||w<.65||y+h>buildingHeight-.08)continue;if(door&&j===0&&Math.abs(x-door.x)<(w+door.w)/2+.18)continue;windows.push({x,y,w,h})}
 return {floors,floor,windows,door};
}