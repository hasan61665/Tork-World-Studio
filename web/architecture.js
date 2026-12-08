// BuildingGeneratorThreeJS MIT seeded cell RNG and OSM Building Grammar Apache-2.0
// facade proportions. All actual architecture geometry is original, no upstream model kit.
import {hash01,randBool} from './vendor/building-rng.js';
import {orientedBox} from './city-extras.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function avg(p){return p.reduce((a,q)=>[a[0]+q[0]/p.length,a[1]+q[1]/p.length],[0,0])}
const inset=(p,c,k)=>p.map(q=>mix(c,q,k));
export function architecture(p,levels,type,seed,citySeed,style,R){
 let c=avg(p),id=Math.round(c[0]*13+c[1]*197),n=i=>hash01(id+i*7919,citySeed),center=[R*.84,R*.95],d=Math.hypot(c[0]-center[0],c[1]-center[1])/R,core=Math.max(0,1-d/.65),b=orientedBox(p);
 let floors=clamp(Math.round(levels*(.5+n(1)*1.1)),1,55);
 if(style==='modern'&&type!=='industrial')floors=clamp(Math.round(floors*(.45+core*1.35)+core*n(2)*14),1,55);
 if(style==='residential'&&type!=='industrial')floors=clamp(Math.round(floors*.55),1,8);
 if(type==='industrial')floors=1+Math.floor(n(3)*3);
 if(floors<=2&&type!=='industrial')type='house';else if(type==='office'&&n(4)<.32)type='apartments';
 let material=type==='industrial'?'metal':type==='office'?['glass','concrete','stone','brick'][Math.floor(n(5)*4)]:['brick','plaster','stone','concrete'][Math.floor(n(6)*4)],shape='slab',foot=inset(p,c,.92+n(7)*.07),tiers=[];
 if(b&&b.width>13&&b.depth>13&&p.length===4&&Math.abs(b.area-(Math.abs(p.reduce((s,q,i)=>s+q[0]*p[(i+1)%p.length][1]-q[1]*p[(i+1)%p.length][0],0))/2))/b.area<.025){
 let q=foot,which=Math.floor(n(8)*7);
 if(which===0||which===1){shape=which===0?'chamfered':'octagonal';foot=q.flatMap((v,i)=>[mix(v,q[(i+3)%4],which===0?.12:.28),mix(v,q[(i+1)%4],which===0?.12:.28)])}
 else if(which===2&&floors>=4){shape='L-wing';foot=[q[0],q[1],mix(q[1],q[2],.48),avg([q[0],q[1],q[2],q[3]]),mix(q[3],q[2],.48),q[3]]}
 else if(which===3&&floors>=4){shape='U-wing';let a=mix(q[0],q[1],.32),b=mix(q[0],q[1],.68),d=mix(q[3],q[2],.32),e=mix(q[3],q[2],.68);foot=[q[0],a,mix(a,d,.58),mix(b,e,.58),b,q[1],q[2],q[3]]}
 else if(which===4&&floors>=8){shape='podium-tower';let low=Math.max(2,Math.floor(floors*.25));tiers=[{p:foot,lo:0,hi:low},{p:inset(foot,c,.69),lo:low,hi:floors}]}
 else if(which===5&&floors>=10){shape='stepped-tower';let a=Math.floor(floors*.4),b=Math.floor(floors*.75);tiers=[{p:foot,lo:0,hi:a},{p:inset(foot,c,.79),lo:a,hi:b},{p:inset(foot,c,.58),lo:b,hi:floors}]}
 else if(which===6&&floors>=7){shape='offset-tower';let a=Math.floor(floors*.35),k=.65,center=mix(c,q[1],.23);tiers=[{p:foot,lo:0,hi:a},{p:inset(foot,center,k),lo:a,hi:floors}]}
 }
 let tag={building:type,'building:levels':String(floors),height:String(floors*3.2),'building:material':material,_architecture:shape,_variant:String(Math.floor(n(9)*12)),balcony:type==='apartments'&&n(10)<.52?'yes':'no'};
 if(type==='house'){tag['roof:shape']=n(11)<.5?'gabled':'hipped';tag['roof:height']='1.6';tag.height=String(floors*3.2+1.6)}
 if(type==='apartments'&&n(12)<.18)tag.start_date='1935';
 return {foot,tiers,tag,forecourt:inset(p,c,1.03)}
}
export function detailCells(floors,cols,seed,quality){let out=[];if(quality==='low')return out;for(let f=1;f<Math.min(floors,12);f++)for(let c=0;c<cols;c++){let i=f*cols+c;if(randBool(.11,i,seed))out.push({floor:f,col:c,kind:'ac'});else if(randBool(.07,i,seed+91))out.push({floor:f,col:c,kind:'awning'})}return out.slice(0,quality==='high'?12:5)}
