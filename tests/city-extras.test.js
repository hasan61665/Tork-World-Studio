import test from 'node:test';import assert from 'node:assert/strict';import {syntheticCity,orientedBox,clipHalfplane,bridgeProfile} from '../web/city-extras.js';
test('CityGenerator OBB and halfplane port',()=>{let P=[[0,0],[10,0],[10,5],[0,5]],b=orientedBox(P);assert.equal(b.area,50);assert(clipHalfplane(P,[2,0],[1,0]).every(p=>p[0]>=2))});
test('offline city deterministic, valid distinct layouts',()=>{let a=syntheticCity(123,'mixed',750);assert.deepEqual(a,syntheticCity(123,'mixed',750));assert(a.osm.elements.some(e=>e.tags.building));assert(a.osm.elements.some(e=>e.tags.highway));assert(a.osm.elements.every(e=>e.geometry.every(p=>Number.isFinite(p.lat)&&Number.isFinite(p.lon))));assert.notDeepEqual(a.osm,syntheticCity(234,'mixed',750).osm)});
test('bridge keeps separate elevation and samples axis',()=>{let b=bridgeProfile({a:[[0,0],[40,0]],t:{bridge:'yes',layer:1}},()=>0);assert(b.length>=6);assert(b.every(p=>p.y>=5&&Number.isFinite(p.x)));assert.equal(b.at(-1).x,40)});

import {roofKit} from '../web/city-extras.js';
test('synthetic bridge corridor is free from building footprints',()=>{let p=syntheticCity(123,'mixed',750),axis=-62.5;for(let e of p.osm.elements.filter(e=>e.tags.building)){let zs=e.geometry.map(v=>-v.lat*111320);assert(Math.max(...zs)<=axis-11.9||Math.min(...zs)>=axis+11.9)}});
test('architecture kit fits inside rectangular roof',()=>{let p=[[0,0],[20,0],[20,20],[0,20]],a=roofKit(p,'tower',42);assert(a.length>0);for(let q of a)assert(q.x-q.w/2>=0&&q.x+q.w/2<=20&&q.z-q.d/2>=0&&q.z+q.d/2<=20)});
