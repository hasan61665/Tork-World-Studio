import test from 'node:test';import assert from 'node:assert/strict';import {makeWorld} from '../web/world.js';
const context={fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},createLinearGradient(){return {addColorStop(){}}}};
globalThis.document={createElement(){return {width:0,height:0,getContext(){return context}}}};
test('world geometry, real footprint and collision',()=>{
const p={name:'Fixture',lat:0,lon:0,radius:250,osm:{elements:[
{type:'way',id:1,tags:{building:'yes','building:levels':'2'},geometry:[{lat:0,lon:0},{lat:0,lon:.0001},{lat:.0001,lon:.0001},{lat:.0001,lon:0},{lat:0,lon:0}]},
{type:'way',id:2,tags:{highway:'residential'},geometry:[{lat:-.0001,lon:-.001},{lat:-.0001,lon:.001}]}
]}};
let w=makeWorld(p,'low');assert.equal(w.buildings.length,1);assert.equal(w.roads.length,1);assert(w.blocked(5,-5));assert(!w.blocked(-20,20));assert(w.blocked(300,0));assert(w.group.children.length>0);
for(let m of w.group.children){const a=m.geometry.getAttribute('position'),uv=m.geometry.getAttribute('uv');assert.equal(a.count,uv.count);assert.equal(a.count%3,0);assert(a.array.every(Number.isFinite));assert(uv.array.every(Number.isFinite));}
w.dispose();
});
test('facades use window modules in all quality modes, never urban ground',()=>{const p={name:'Fixture',lat:0,lon:0,radius:250,osm:{elements:[{type:'way',id:1,tags:{building:'yes','building:levels':'5'},geometry:[{lat:0,lon:0},{lat:0,lon:.0002},{lat:.0002,lon:.0002},{lat:.0002,lon:0},{lat:0,lon:0}]}]}};for(let quality of ['low','balanced','high']){let w=makeWorld(p,quality);let modules=w.group.children.filter(m=>m.name.startsWith('facadeMetric'));assert(modules.length>0);assert(modules.every(m=>m.material.map&&m.material.map!==w.group.children.find(m=>m.name==='urban')?.material.map));assert(modules.some(m=>m.geometry.getAttribute('uv').array.some(v=>v>=5)));assert(modules.every(m=>quality==='low'?!m.material.normalMap:!!m.material.normalMap&&!!m.material.roughnessMap));w.dispose()}});

test('elevated bridge deck has independent real mesh and no ground road',()=>{let geo=(x,z)=>({lat:-z/111320,lon:x/111320}),p={name:'Bridge',lat:0,lon:0,radius:250,osm:{elements:[{type:'way',id:9,tags:{highway:'primary',bridge:'yes',layer:'1'},geometry:[geo(-50,0),geo(50,0)]}]}};let w=makeWorld(p,'low'),m=w.group.children.find(m=>m.name==='bridgeDeck');assert(m);assert.equal(w.group.userData.bridgeCount,1);assert(m.geometry.attributes.position.array.some((v,i)=>i%3===1&&v>5));assert.equal(w.h(0,0),0);w.dispose()});
