import {clamp} from './terrain.js';
const smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
export function weights(p,h,slope,waterline){
 let sand=p.type==='Çöl'?.96:p.type==='Kanyon'?.86:1-smooth(waterline+1,waterline+7,h);
 if(p.type==='Orman'||p.type==='Karlı'||p.water===0&&p.type!=='Ada'&&p.type!=='Çöl'&&p.type!=='Kanyon')sand=0;
 let rock=p.type==='Çöl'?smooth(.65,1.6,slope)*.35:smooth(.35,1.25,slope),snow=p.type==='Karlı'?(1-.85*smooth(.8,1.75,slope))*(p.water===0?1:smooth(waterline-.7,waterline+2.5,h)):smooth(125,180,h);
 let soil=p.type==='Orman'?.72:p.type==='Çöl'?.8:.13;
 const a=(1-rock)*(1-snow),w=[a*(1-sand)*(1-soil),rock*(1-snow),a*sand,snow,a*(1-sand)*soil],sum=w.reduce((a,b)=>a+b,0);
 return w.map(v=>v/Math.max(sum,1e-8));
}
export const textureSize=q=>q==='low'?256:q==='medium'?512:1024;
export const particleBudget=q=>q==='low'?180:q==='medium'?480:900;
export const reflectionSize=q=>q==='high'?256:q==='medium'?128:0;
