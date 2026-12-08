import * as T from 'three';
import {Tree,TreeType,Billboard} from '../../vendor/ez-tree/src/lib/index.js';
// Real upstream generator, using the project's own baked textures and instancing.
export function ezGeometry(kind,detail,seed){
 const tree=new Tree(),o=tree.options,pine=kind==='pine',tall=kind==='tall',shrub=kind==='shrub';
 o.seed=seed>>>0;o.type=pine?TreeType.Evergreen:TreeType.Deciduous;
 Object.assign(o.branch,{levels:2,children:{0:pine?14:shrub?8:10,1:4,2:0},length:{0:20,1:pine?7:tall?6:10,2:pine?2:4},radius:{0:pine?.7:tall?.65:.8,1:.32,2:.2},angle:{1:pine?75:tall?50:62,2:45},start:{1:shrub?.12:pine?.18:tall?.55:.33,2:.25},sections:{0:12,1:6,2:4},segments:{0:8,1:5,2:4},gnarliness:{0:.07,1:.17,2:.12},taper:{0:.85,1:.85,2:.9},twist:{0:0,1:0,2:0}});
 Object.assign(o.leaves,{count:pine?6:8,size:pine?2.3:3.0,sizeVariance:.45,start:.05,billboard:Billboard.Double,angle:25});
 const d=detail===2?{}:detail===1?{sectionStride:2,segmentFactor:.7,leafStride:2,leafScale:1.3}:{sectionStride:4,segmentFactor:.5,leafStride:3,leafScale:1.5,billboard:Billboard.Single};
 const {branches:trunk,leaves:leaf}=tree.createGeometry(d);
 if(!trunk.attributes.position.count||!leaf.attributes.position.count)throw Error('EZ-Tree empty geometry');
 trunk.computeBoundingBox();leaf.computeBoundingBox();const h=Math.max(trunk.boundingBox.max.y,leaf.boundingBox.max.y);
 if(!Number.isFinite(h)||h<=0)throw Error('EZ-Tree height invalid');
 for(let g of [trunk,leaf]){g.scale(1/h,1/h,1/h);g.translate(0,-.12,0);g.computeBoundingBox();g.computeBoundingSphere()}
 // Shared existing leaf material expects vertex colors.
 let colors=new Float32Array(leaf.attributes.position.count*3);colors.fill(.85);leaf.setAttribute('color',new T.BufferAttribute(colors,3));
 tree.branchesMesh.geometry.dispose();tree.branchesMesh.material.dispose();tree.leavesMesh.geometry.dispose();tree.leavesMesh.material.dispose();
 return {trunk,leaf};
}
