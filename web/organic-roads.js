// MIT: Symbios Tensor rationalize.rs (67faa1b), CityGraph generator.py (7d88cf1).
// Three Roads connector-curve.ts (d0d21b8): tangent-constrained cubic, handle search,
// sampled analytic curvature and minimum radius rejection. Mobile JS adaptation.
import {hash01} from './vendor/building-rng.js';
const add=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s],sub=(a,b)=>add(a,b,-1),mul=(a,s)=>[a[0]*s,a[1]*s],dot=(a,b)=>a[0]*b[0]+a[1]*b[1],len=a=>Math.hypot(...a),unit=a=>mul(a,1/(len(a)||1)),mix=(a,b,t)=>add(a,sub(b,a),t),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function filletCorners(p,radius=10,segments=6){if(p.length<3)return p.slice();let out=[p[0]];for(let i=1;i<p.length-1;i++){let a=sub(p[i-1],p[i]),b=sub(p[i+1],p[i]),A=len(a),B=len(b),u=unit(a),v=unit(b),cos=clamp(dot(u,v),-1,1);if(A<.001||B<.001||Math.abs(cos)>.999){out.push(p[i]);continue}let d=Math.min(radius/Math.tan(Math.acos(cos)*.5),A*.5,B*.5),p0=add(p[i],u,d),p2=add(p[i],v,d);for(let j=0;j<=segments;j++){let t=j/segments;out.push(add(add(mul(p0,(1-t)**2),p[i],2*t*(1-t)),p2,t*t))}}out.push(p.at(-1));return out}
// CityGraph's five-point curved segment, deterministic signed bend supplied by caller.
export function curvedSegment(a,b,bendRatio){let D=sub(b,a),L=len(D),u=unit(D),n=[-u[1],u[0]],bend=L*bendRatio,m=add(mix(a,b,.5),n,bend);return [a,add(mix(a,m,.5),n,bend*.18),m,add(mix(m,b,.5),n,-bend*.18),b]}
export function connector(a,b,headingA,headingB,minRadius=6){let L=len(sub(b,a));if(L<.1)return null;let best=null;for(let ra of [.18,.36,.68,1.15])for(let rb of [.18,.36,.68,1.15]){let p0=a,p1=add(a,[Math.cos(headingA),Math.sin(headingA)],L*ra),p2=add(b,[Math.cos(headingB),Math.sin(headingB)],-L*rb),p3=b,pts=[],max=0,score=0,prev=0;for(let i=0;i<=24;i++){let t=i/24,q=1-t,d=add(add(mul(sub(p1,p0),3*q*q),sub(p2,p1),6*q*t),sub(p3,p2),3*t*t),dd=add(mul(add(sub(p2,p1),sub(p0,p1)),6*q),add(sub(p3,p2),sub(p1,p2)),6*t),speed=len(d),k=speed<1e-5?Infinity:Math.abs((d[0]*dd[1]-d[1]*dd[0])/speed**3);max=Math.max(max,k);score+=i?(k-prev)**2:0;prev=k;pts.push(add(add(add(mul(p0,q**3),p1,3*q*q*t),p2,3*q*t*t),p3,t**3))}
 if(max<=1/minRadius+.002&&(!best||score<best.score))best={pts,score}}
 return best?.pts||null}
// Low-frequency bounded shared deformation, applied before clipping. Unlike independent
// per-road bends, this moves road edges and their building parcels together.
export function organicPoint(p,seed,R){let x=p[0],z=p[1],a=Math.min(70,R*.13),w=Math.max(220,Math.min(650,R*.7)),phase=hash01(11,seed)*Math.PI*2;
 // district-scale S bends plus a different wavelength on the second axis
 return [x+a*(.68*Math.sin(z/w+phase)+.32*Math.sin((z+x*.32)/(w*.58)+phase*.7)),z+a*(.7*Math.sin(x/(w*1.13)-phase)+.3*Math.sin((x-z*.21)/(w*.62)+phase))]}
export function organicPath(p,seed,R,closed=false){let out=[];for(let i=1;i<p.length;i++){let a=p[i-1],b=p[i],n=Math.max(1,Math.ceil(len(sub(b,a))/(closed?25:12)));for(let j=i===1?0:1;j<=n;j++)out.push(organicPoint(mix(a,b,j/n),seed,R))}return out}
