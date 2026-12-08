import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {leafAtlas,leafyTree} from './terrain-studio/foliage.js';
import {ezGeometry} from './terrain-studio/ez-adapter.js';
export function natureTrees(group,sites,quality,bark,exporting=false){
 if(!sites.length)return {update(){},dispose(){}};
 const leafMap=leafAtlas(),leaf=new T.MeshStandardMaterial({map:leafMap,alphaTest:.48,side:T.DoubleSide,vertexColors:true,roughness:.9}),wood=new T.MeshStandardMaterial({map:bark?.map||null,color:0x78634b,roughness:1}),geos=new Map(),batches=new Map(),lod=[],dummy=new T.Object3D();
 sites=sites.slice().sort((a,b)=>a.seed-b.seed).slice(0,quality==='low'?280:quality==='balanced'?550:850);
 function kit(kind,d){let k=kind+':'+d;if(!geos.has(k)){let g;try{g=ezGeometry(kind,d,42)}catch{g=leafyTree(kind,d,42)}geos.set(k,g)}return geos.get(k)}
 for(let s of sites){let k=s.kind+':'+Math.floor(s.x/100)+':'+Math.floor(s.z/100);if(!batches.has(k))batches.set(k,[]);batches.get(k).push(s)}
 function matrix(s){dummy.position.set(s.x,s.y,s.z);dummy.rotation.set(0,s.seed*.000001%6.283,0);dummy.scale.setScalar(s.height);dummy.updateMatrix();return dummy.matrix}
 for(let list of batches.values()){let kind=list[0].kind,meshes=[];for(let d of exporting||quality==='low'?[0]:[0,1]){let g=kit(kind,d),set=[];for(let [geo,mat] of [[g.trunk,wood],[g.leaf,leaf]]){let m;if(exporting){let copies=list.map(s=>geo.clone().applyMatrix4(matrix(s))),joined=mergeGeometries(copies);copies.forEach(v=>v.dispose());m=new T.Mesh(joined,mat)}else{m=new T.InstancedMesh(geo,mat,list.length);list.forEach((s,i)=>m.setMatrixAt(i,matrix(s)));m.computeBoundingSphere()}m.name='Nature '+kind;m.castShadow=d===1;m.receiveShadow=true;m.visible=d===0;group.add(m);set.push(m)}meshes.push(set)}lod.push({x:list.reduce((a,s)=>a+s.x/list.length,0),z:list.reduce((a,s)=>a+s.z/list.length,0),meshes,near:false})}
 return {update(x,z){for(let b of lod){if(b.meshes.length<2)continue;let d=Math.hypot(x-b.x,z-b.z),near=b.near?d<200:d<165;if(near!==b.near){b.near=near;b.meshes[0].forEach(m=>m.visible=!near);b.meshes[1].forEach(m=>m.visible=near)}}},dispose(){for(let g of geos.values()){g.trunk.dispose();g.leaf.dispose()}leaf.dispose();wood.dispose();leafMap.dispose()}}
}
