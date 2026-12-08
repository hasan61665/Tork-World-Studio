import * as T from 'three';
import {photoImage} from './photos.js';
import {tileSpec,palette} from './city-facades.js';
// Bounded shared facade textures, composed in a metric control layout. Actual photo albedo
// remains the base. Window recess/frames and seams receive matching normal/roughness masks.
export function makeFacadeCache(mats,quality){
 const cache=new Map(),limit=quality==='low'?20:quality==='balanced'?28:32,size=quality==='low'?128:quality==='balanced'?256:512;
 function canvas(){let c=document.createElement('canvas');c.width=c.height=size;return c}
 function tex(c,color){let t=new T.CanvasTexture(c);t.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t}
 function make(mat,style,spec,variant){
 let c=canvas(),g=c.getContext('2d'),n=canvas(),ng=n.getContext('2d'),rough=canvas(),rg=rough.getContext('2d');
 let source=({brick:'brick',plaster:'plaster',concrete:'concreteWall',metal:'metalWall',stone:'stoneWall',wood:'woodWall',glass:'metalWall'})[mat],photo=photoImage(source)||photoImage(mat==='brick'?'brick':'plaster')||photoImage('brick'),win=photoImage('window');
 g.fillStyle='#d7d2c5';g.fillRect(0,0,size,size);if(photo)g.drawImage(photo,0,0,size,size);
 // Albedo tint follows OSM semantic color when known. Keep neutral glass separate.
 g.globalCompositeOperation='multiply';g.fillStyle='#'+palette[variant].toString(16).padStart(6,'0');g.fillRect(0,0,size,size);g.globalCompositeOperation='source-over';
 ng.fillStyle='#8080ff';ng.fillRect(0,0,size,size);rg.fillStyle='#e6e6e6';rg.fillRect(0,0,size,size);
 let W=spec.w*size,H=spec.h*size,x=(size-W)/2,y=size*(1-spec.sill)-H,frame=Math.max(2,size*spec.frame),ledge=Math.max(2,size*spec.ledge);
 y=Math.max(frame,Math.min(size-H-frame,y));
 if(W>2&&H>2){
 g.fillStyle='#353c41';g.fillRect(x-frame,y-frame,W+frame*2,H+frame*2);
 if(win&&['home','apartment','classic','retail'].includes(style))g.drawImage(win,x,y,W,H);
 else{let grad=g.createLinearGradient(x,y,x+W,y+H);grad.addColorStop(0,style==='parking'?'#383a39':'#8babb9');grad.addColorStop(.45,style==='parking'?'#424443':'#496b7d');grad.addColorStop(1,'#263941');g.fillStyle=grad;g.fillRect(x,y,W,H)}
 g.fillStyle=style==='classic'?'#c2b5a2':'#636b6d';g.fillRect(x+W*.49-frame*.35,y,frame*.7,H);
 if(style==='classic'||style==='home'){g.fillRect(x,y+H*.50-frame*.3,W,frame*.6)}
 g.fillStyle='#c4c2b7';g.fillRect(x-frame,y+H+frame*.25,W+frame*2,ledge);
 ng.fillStyle='#b880e5';ng.fillRect(x-frame,y-frame,frame,H+frame*2);ng.fillStyle='#4880e5';ng.fillRect(x+W,y-frame,frame,H+frame*2);ng.fillStyle='#80b8e5';ng.fillRect(x,y-frame,W,frame);ng.fillStyle='#8048e5';ng.fillRect(x,y+H,W,frame);
 rg.fillStyle='#595959';rg.fillRect(x,y,W,H);
 }
 if(['industrial','tower','office','parking','classic'].includes(style)){g.fillStyle='rgba(30,35,35,.13)';g.fillRect(0,0,size,Math.max(1,size*.025));g.fillRect(0,0,Math.max(1,size*.017),size)}
 return new T.MeshStandardMaterial({map:tex(c,true),normalMap:quality==='low'?null:tex(n,false),roughnessMap:quality==='low'?null:tex(rough,false),normalScale:new T.Vector2(.45,.45),roughness:.85,metalness:0,side:T.DoubleSide})
 }
 return function materialFor(info,plan){
 let s=tileSpec(plan),variant=info.colorIndex,key=[info.mat,plan.style,variant,s.w,s.h,s.sill,s.frame,s.ledge].join(':');
 if(cache.has(key))return cache.get(key).name;
 if(cache.size>=limit){ // reuse closest existing layout of same material/style; never unbounded per-building textures
 let best=null,score=Infinity;for(let v of cache.values()){let d=(v.mat===info.mat?0:3)+(v.style===plan.style?0:4)+Math.abs(v.spec.w-s.w)+Math.abs(v.spec.h-s.h)+Math.abs(v.spec.sill-s.sill)+Math.abs(v.variant-variant)*.015;if(d<score){score=d;best=v}}
 return best.name;
 }
 let name='facadeMetric'+cache.size;mats[name]=make(info.mat,plan.style,s,variant);cache.set(key,{name,mat:info.mat,style:plan.style,spec:s,variant});return name;
 }
}
