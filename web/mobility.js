// Geometry-aware route graph, bounded moving vehicle instances, and layered walking.
import * as T from 'three';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),key=p=>Math.round(p.x*2)+':'+Math.round(p.z*2)+':'+Math.round(p.y*2);
export function projection(x,z,a,b){let dx=b.x-a.x,dz=b.z-a.z,L=dx*dx+dz*dz,t=L?Math.min(1,Math.max(0,((x-a.x)*dx+(z-a.z)*dz)/L)):0;return {t,d:Math.hypot(x-a.x-dx*t,z-a.z-dz*t),y:a.y+(b.y-a.y)*t}}
export function walkSurface(x,z,previous,ground,blocked,segments){let candidates=[];if(!blocked&&Math.abs(ground-previous)<=1.25)candidates.push(ground);for(let v of segments){if(v.d?.b?.t?.railway||v.railway)continue;let q=projection(x,z,v.a,v.b);if(q.d<Math.max(.3,v.w-.43)&&Math.abs(q.y-previous)<=.75)candidates.push(q.y)}if(!candidates.length)return null;let rise=candidates.filter(y=>y>ground+.025&&Math.abs(y-previous)<=.4);if(rise.length&&previous>=ground-.25)return rise.sort((a,b)=>Math.abs(a-previous)-Math.abs(b-previous))[0];return candidates.sort((a,b)=>Math.abs(a-previous)-Math.abs(b-previous))[0]}
export function routeGraph(paths){let nodes=new Map(),edges=[],seen=new Set();function at(p){let k=key(p);if(!nodes.has(k))nodes.set(k,{p,next:[]});return nodes.get(k)}
 for(let p of paths)for(let j=1;j<p.length;j++){let a=at(p[j-1]),b=at(p[j]),L=dist(a.p,b.p);if(a===b||L<.5)continue;let k=[key(a.p),key(b.p)].sort().join('|');if(seen.has(k))continue;seen.add(k);let f={a,b,L},r={a:b,b:a,L};a.next.push(f);b.next.push(r);edges.push(f,r)}
 return {nodes,edges}}
export function sampleRoute(edge,t,offset=0){let a=edge.a.p,b=edge.b.p,dx=b.x-a.x,dz=b.z-a.z,L=edge.L;return {x:a.x+dx*t-dz/L*offset,y:a.y+(b.y-a.y)*t,z:a.z+dz*t+dx/L*offset,yaw:Math.atan2(dx,dz)}}
export function makeTraffic(world,quality){
 const group=new T.Group();group.name='Dynamic transport';let counts=quality==='low'?[18,2]:quality==='balanced'?[45,4]:[75,7],cars=routeGraph(world.carPaths||[]),trains=routeGraph(world.trainPaths||[]),rnd=(()=>{let x=31337;return()=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x/4294967296}})();
 const populations=[],geos=[],mats=[],dummy=new T.Object3D();
 function fleet(graph,count,train){if(!graph.edges.length)return;count=Math.min(count,Math.max(1,Math.floor(graph.edges.reduce((s,e)=>s+e.L,0)/(train?160:50))));let sizes=train?[[2.75,2.45,9,1.6,0],[2.64,.85,8.6,2.3,0],[2.7,.3,9,.35,0]]:[[1.8,.58,4.1,.65,0],[1.58,.65,2.2,1.18,-.15],[1.67,.36,.58,.36,1.55],[1.67,.36,.58,.36,-1.55]];
 let colors=train?[0xc1c7c8,0x243946,0x40474b]:[0x6e7784,0x293940,0x242424,0x242424];let meshes=sizes.map((s,i)=>{let geo=new T.BoxGeometry(s[0],s[1],s[2]),mat=new T.MeshStandardMaterial({color:colors[i],roughness:i===1?.32:.72,metalness:.08});geos.push(geo);mats.push(mat);let m=new T.InstancedMesh(geo,mat,count);m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.frustumCulled=false;group.add(m);return m});
 let agents=Array.from({length:count},(_,i)=>{let edge=graph.edges[Math.floor(rnd()*graph.edges.length)];if(!train)meshes[0].setColorAt(i,new T.Color().setHSL(rnd(),.4,.28+rnd()*.28));return {edge,t:rnd(),speed:train?12:4+rnd()*5,wait:0}});
 populations.push({train,agents,meshes,sizes})}
 fleet(cars,counts[0],false);fleet(trains,counts[1],true);
 return {group,update(dt){for(let {train,agents,meshes,sizes} of populations){for(let [i,a] of agents.entries()){let travel=a.speed*dt;if(a.wait>0){a.wait-=dt;travel=0}for(let k=0;k<8&&travel>0;k++){let remaining=(1-a.t)*a.edge.L;if(travel<remaining){a.t+=travel/a.edge.L;break}travel-=remaining;let old=a.edge,choices=old.b.next.filter(e=>e.b!==old.a);a.edge=choices.length?choices[Math.floor(rnd()*choices.length)]:old.b.next.find(e=>e.b===old.a)||old;a.t=0;if(train&&rnd()<.07){a.wait=2;break}}let p=sampleRoute(a.edge,a.t,train?0:.75);for(let j=0;j<meshes.length;j++){let s=sizes[j],off=s[4];dummy.position.set(p.x+Math.sin(p.yaw)*off,p.y+s[3],p.z+Math.cos(p.yaw)*off);dummy.rotation.set(0,p.yaw,0);dummy.updateMatrix();meshes[j].setMatrixAt(i,dummy.matrix)}}for(let m of meshes)m.instanceMatrix.needsUpdate=true}},dispose(){group.removeFromParent();geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());for(let p of populations)for(let m of p.meshes)m.dispose()}}
}

export function makeMetroRide(paths,x,z){
 const graph=routeGraph(paths);if(!graph.edges.length)return null;
 let edge=graph.edges.reduce((best,e)=>projection(x,z,e.a.p,e.b.p).d<projection(x,z,best.a.p,best.b.p).d?e:best,graph.edges[0]),t=projection(x,z,edge.a.p,edge.b.p).t;
 const group=new T.Group();group.name='Metro tunnel tour';let wall=[],track=[],platform=[];
 function quad(out,a,b,c,d){out.push(...a,...b,...c,...a,...c,...d)}
 for(let path of paths)for(let i=1;i<path.length;i++){let a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz);if(L<.5)continue;let nx=-dz/L,nz=dx/L;
 const v=(p,off,y)=>[p.x+nx*off,p.y+y,p.z+nz*off],section=[[-3.8,0],[-3.8,2.5],[-2.65,4.5],[0,5.3],[2.65,4.5],[3.8,2.5],[3.8,0]];
 for(let k=1;k<section.length;k++)quad(wall,v(a,...section[k-1]),v(b,...section[k-1]),v(b,...section[k]),v(a,...section[k]));
 quad(wall,v(a,-3.8,0),v(a,3.8,0),v(b,3.8,0),v(b,-3.8,0));for(let off of [-.74,.74])quad(track,v(a,off-.045,.065),v(a,off+.045,.065),v(b,off+.045,.065),v(b,off-.045,.065));
 quad(platform,v(a,-3.7,1),v(a,-2.65,1),v(b,-2.65,1),v(b,-3.7,1))}
 function mesh(data,color,rough){let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(data,3));g.computeVertexNormals();group.add(new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:rough,side:T.DoubleSide})))}
 mesh(wall,0x85888b,.92);mesh(track,0x858c90,.38);mesh(platform,0xb6b0a4,.84);let lamp=new T.PointLight(0xf6ecdb,55,30,1.45);group.add(lamp);
 const continuation=e=>{let a=e.a.p,b=e.b.p,opts=e.b.next.filter(n=>n.b!==e.a);if(!opts.length)return e.b.next.find(n=>n.b===e.a)||e;let score=q=>((q.b.p.x-b.x)*(b.x-a.x)+(q.b.p.z-b.z)*(b.z-a.z))/(q.L*e.L);return opts.sort((u,v)=>score(v)-score(u))[0]};
 return {group,update(dt){let move=dt*10;for(let k=0;k<16&&move>0;k++){let left=edge.L*(1-t);if(move<left){t+=move/edge.L;break}move-=left;edge=continuation(edge);t=0}let p=sampleRoute(edge,t);lamp.position.set(p.x,p.y+3.1,p.z+2);return p},dispose(){group.removeFromParent();group.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})}}
}
