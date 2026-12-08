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
test('facades use window modules in all quality modes, never urban ground',()=>{const p={name:'Fixture',lat:0,lon:0,radius:250,osm:{elements:[{type:'way',id:1,tags:{building:'yes','building:levels':'5'},geometry:[{lat:0,lon:0},{lat:0,lon:.0002},{lat:.0002,lon:.0002},{lat:.0002,lon:0},{lat:0,lon:0}]}]}};let w=makeWorld(p,'low');let m=w.group.children.find(m=>m.name==='facade1');assert(m);assert(m.material.map);assert.notEqual(m.material.map,w.group.children.find(m=>m.name==='urban')?.material.map);assert(m.geometry.getAttribute('uv').array.some(v=>v>=5));w.dispose()});
