export const types=['Dağlık','Orman','Ada','Çöl','Karlı','Vadi','Kanyon','Karma'];
export const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export function sizeKm(v){v=Number(v);return Number.isFinite(v)?clamp(Math.round(v*2)/2,.5,10):2}
export function normalized(p={}){return {id:String(p.id||Date.now()),name:String(p.name||'Yeni Dünya').slice(0,80),type:types.includes(p.type)?p.type:'Dağlık',km:sizeKm(p.km),seed:Number.isFinite(+p.seed)?(+p.seed|0):31415,rough:clamp(Number(p.rough)||0,0,100),forest:clamp(Number(p.forest)||0,0,100),water:clamp(Number(p.water)||0,0,100),quality:['low','medium','high'].includes(p.quality)?p.quality:'medium',weather:['clear','cloudy','rain','snow','fog'].includes(p.weather)?p.weather:'clear',timeOfDay:p.timeOfDay==='night'?'night':'day',edits:Array.isArray(p.edits)?p.edits.slice(-1000):[]}}
export function hash(x,z,seed){let n=Math.imul(x|0,374761393)^Math.imul(z|0,668265263)^Math.imul(seed|0,1274126177);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295}
function noise(x,z,s){const i=Math.floor(x),j=Math.floor(z);let a=x-i,b=z-j;a=a*a*(3-2*a);b=b*b*(3-2*b);return (hash(i,j,s)*(1-a)+hash(i+1,j,s)*a)*(1-b)+(hash(i,j+1,s)*(1-a)+hash(i+1,j+1,s)*a)*b}
function fbm(x,z,s){let n=0,a=.5;for(let i=0;i<5;i++){n+=noise(x,z,s+i*293)*a;x*=2.03;z*=2.03;a*=.5}return n}
export function level(p){return 4+p.water*.22}
export const smoothstep=(a,b,x)=>{let t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
export function riverCenter(z){return Math.sin(z/185)*48+Math.sin(z/490)*85}
export function riverHalfWidth(p,z){return 9+p.water*.12+2*Math.sin(z/97)}
export function riverBed(p,x,z,base){const d=Math.abs(x-riverCenter(z)),w=riverHalfWidth(p,z),L=level(p),bottom=L-1.6-.5*Math.cos(z/83);let near=bottom+(L+.5-bottom)*smoothstep(w*.25,w*1.04,d),bank=smoothstep(w*.85,w+34,d);return near*(1-bank)+base*bank;}
export function tideAmplitude(p){return p.type==='Ada'?.35:p.type==='Orman'||p.type==='Vadi'?.045:.12}
export function waterHeight(p,t){return level(p)+tideAmplitude(p)*Math.sin(t*.18)}
// Stable, world-space dune fields: curved, uneven crests with broad windward slopes.
export function desertDunes(p,x,z){
 const s=p.seed,angle=hash(21,19,s)*Math.PI*2,ca=Math.cos(angle),sa=Math.sin(angle),u=x*ca+z*sa,v=-x*sa+z*ca;
 const w1=noise(u/235,v/235,s+412),w2=noise(u/420+12,v/420-7,s+713);
 const phase=u/(67+32*w2)+1.6*noise(u/210,v/155,s+93)+.8*noise(u/380-3,v/95,s+315);
 const ridge=t=>{let a=.5+.5*Math.sin(t*Math.PI*2);return Math.pow(a,2.1)};
 const primary=ridge(phase),secondary=ridge((u*.45+v*.89)/125+1.4*w1);
 const envelope=smoothstep(.16,.79,noise(x/490,z/490,s+198));
 const amp=(4+p.rough*.20)*(.35+.65*envelope);
 return amp*(primary*.76+secondary*.24)*( .68+.32*w1 );
}
export function elevation(p,x,z){let n=fbm(x/360,z/360,p.seed),ridge=1-Math.abs(2*fbm(x/520+8,z/520-9,p.seed+55)-1),detail=fbm(x/45,z/45,p.seed+71);let a=12+p.rough*2.1,h=(n-.33)*a+detail*9+ridge**4*a*.65;const R=p.km*500;
 if(p.type==='Ada'){let radial=Math.hypot(x,z)/R,shore=.69+.045*Math.sin(Math.atan2(z,x)*5+p.seed%7)+.035*Math.cos(Math.atan2(z,x)*9);let d=(shore-radial)*R;let beach=level(p)+d*.10;h=beach+(Math.max(0,h)*.65+8)*smoothstep(8,65,d);h=Math.max(level(p)-32,h)}
 if(p.type==='Vadi'){const river=Math.sin(z/220)*75+Math.sin(z/570)*130;h-=Math.max(0,1-Math.abs(x-river)/130)*a*.85;}
 if(p.type==='Çöl')h=level(p)+(p.water===0?4:0)+(n-.42)*a*.30+desertDunes(p,x,z);
 if(p.type==='Kanyon')h=Math.floor(h/9)*9+detail*3-Math.max(0,1-Math.abs(x-Math.sin(z/150)*60)/75)*a*.85;
 if(p.type==='Orman'){h=level(p)+7+h*.23;if(p.water>0)h=riverBed(p,x,z,Math.max(level(p)+3.5,h));}
 for(const e of p.edits){let d=Math.hypot(x-e.x,z-e.z);if(d<e.r){let t=(1-d/e.r)**2;h+=e.mode==='flatten'?(e.h-h)*t:e.amount*t}}
 return h}
export function surface(p,x,z){const h=elevation(p,x,z),s=Math.hypot(elevation(p,x+2,z)-elevation(p,x-2,z),elevation(p,x,z+2)-elevation(p,x,z-2))/4;return {h,kind:h<level(p)+2?'sand':p.type==='Karlı'&&h>level(p)+5||h>150?'snow':s>.7?'rock':p.type==='Çöl'||p.type==='Kanyon'?'sand':'grass'}}
export function chunkPlan(p,x,z){const R=p.km*500,S=128,cx=Math.floor(x/S),cz=Math.floor(z/S),out=[];const range=p.quality==='high'?4:p.quality==='low'?2:3;for(let j=cz-range;j<=cz+range;j++)for(let i=cx-range;i<=cx+range;i++){let x0=Math.max(-R,i*S),z0=Math.max(-R,j*S),x1=Math.min(R,(i+1)*S),z1=Math.min(R,(j+1)*S);if(x0>=x1||z0>=z1)continue;let d=Math.max(Math.abs(i-cx),Math.abs(j-cz)),n=d===0?(p.quality==='high'?128:p.quality==='low'?32:64):d<=1?(p.quality==='high'?64:p.quality==='low'?32:64):d<=2?32:16;out.push({key:i+':'+j,n,x0,z0,x1,z1,d})}return out.sort((a,b)=>a.d-b.d)}