import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {hash} from './terrain.js';
// Transparent leaf sprig atlas. Fallback is explicitly procedural, not a photograph.
export function leafAtlas(im=null){let c=document.createElement('canvas');c.width=c.height=512;let g=c.getContext('2d');if(im){g.drawImage(im,0,0,512,512)}else{
 let rnd=(i,k)=>hash(i,k,7823);g.lineCap='round';g.strokeStyle='#566f32';g.lineWidth=4;g.beginPath();g.moveTo(256,500);g.quadraticCurveTo(230,250,260,12);g.stroke();
 for(let i=0;i<24;i++){let y=38+i*18.5,x=250+Math.sin(i*.6)*15,side=i%2?1:-1,L=65+85*rnd(i,2),W=15+18*rnd(i,3);g.save();g.translate(x,y);g.rotate(side*(.7+.55*rnd(i,4)));g.scale(side,1);let gr=g.createLinearGradient(0,-W,L,W);gr.addColorStop(0,'#345522');gr.addColorStop(.45,'#83b44c');gr.addColorStop(1,'#46752b');g.fillStyle=gr;g.beginPath();g.moveTo(0,0);g.bezierCurveTo(L*.28,-W*1.8,L*.75,-W,L,0);g.bezierCurveTo(L*.7,W,L*.25,W*1.5,0,0);g.fill();g.strokeStyle='#a5c77688';g.lineWidth=1.1;g.beginPath();g.moveTo(0,0);g.lineTo(L*.94,0);for(let j=1;j<5;j++){g.moveTo(j*L/6,0);g.lineTo(j*L/6+L*.13,-W*.72);g.moveTo(j*L/6,0);g.lineTo(j*L/6+L*.13,W*.72)}g.stroke();g.restore()}
 }
 let t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t}
function tube(a,b,r,R,sides){let A=new T.Vector3(...a),B=new T.Vector3(...b),d=B.clone().sub(A),g=new T.CylinderGeometry(R,r,d.length(),sides,1);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));g.translate(...A.add(B).multiplyScalar(.5).toArray());return g}
function merge(a){let g=mergeGeometries(a);a.forEach(x=>x.dispose());return g}
export function leafyTree(kind,detail,seed=12){let wood=[],leaves=[],rnd=(i,k)=>hash(i,k,seed),near=detail===2,far=detail===0,fern=kind==='fern',palm=kind==='palm'||fern,pine=kind==='pine',tall=kind==='tall',shrub=kind==='shrub',spread=shrub?.48:tall?.20:kind==='canopy'?.38:.29;
 const branch=(a,b,r,R)=>wood.push(tube(a,b,r,R,far?4:6));
 function card(x,y,z,w,h,az,tilt,i){let g=new T.PlaneGeometry(w,h,1,1);g.rotateX(tilt);g.rotateY(az);g.translate(x,y,z);const color=new T.Color().setHSL(.24+rnd(i,8)*.04,.32,.66+rnd(i,9)*.24),c=[];for(let j=0;j<g.attributes.position.count;j++)c.push(color.r,color.g,color.b);g.setAttribute('color',new T.Float32BufferAttribute(c,3));leaves.push(g)}
 function spray(x,y,z,r,i){let n=near?7:far?2:4;for(let j=0;j<n;j++){let a=j*2.39996+i*.77,d=r*.45*Math.sqrt(rnd(i*19+j,4));card(x+Math.cos(a)*d,y+(rnd(i*19+j,5)-.4)*r,z+Math.sin(a)*d,r*1.55,r*1.5,a,(rnd(i*19+j,6)-.5)*1.7,i*19+j)}}
 let base=[0,-.12,0],top=[.015,fern?.22:palm?.91:.99,.015];branch(base,top,fern?.012:tall?.025:shrub?.045:.035,.006);
 if(palm){let n=near?14:far?5:9;for(let i=0;i<n;i++){let a=i*2.39996,L=fern?.65:.44,y=fern?.18:.91,x=Math.cos(a)*L,z=Math.sin(a)*L;let end=[x,y-(fern?.01:.14),z];branch([0,y,0],end,.009,.002);for(let j=0;j<(near?5:far?2:3);j++){let t=(j+.5)/(near?5:far?2:3);card(x*t,y+.10*Math.sin(t*Math.PI)-.14*t,z*t,L*.63,L*.65,a+Math.PI/2,-.8,i*7+j)}}}
 else if(pine){let n=near?28:far?9:17;for(let i=0;i<n;i++){let t=i/(n-1),y=.2+t*.76,a=i*2.39996,r=.27*(1-t)*(.8+.2*rnd(i,2)),x=Math.cos(a)*r,z=Math.sin(a)*r;branch([0,y,0],[x,y+.05,z],.011*(1-t)+.002,.002);spray(x*.8,y+.06,z*.8,.11*(1-t)+.035,i)}}
 else{let n=near?24:far?7:14;for(let i=0;i<n;i++){let a=i*2.39996,t=rnd(i,2),y=(shrub?.2:tall?.62:.38)+t*(shrub?.60:tall?.26:.48),r=spread*(.55+.45*rnd(i,3)),x=Math.cos(a)*r,z=Math.sin(a)*r;let A=[0,y*.68,0],B=[x*.65,y,z*.65],C=[x,y+.10,z];branch(A,B,.013,.006);if(!far)branch(B,C,.006,.0015);spray(x,y+.08,z,spread*(tall?.72:.65),i);if(near)spray(x*.55,y+.15,z*.55,spread*.50,i+40)}spray(0,.98,0,spread*.65,100);

 }
 return {trunk:merge(wood),leaf:merge(leaves)};
}
