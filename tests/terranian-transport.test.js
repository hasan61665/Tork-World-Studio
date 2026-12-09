import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../app/src/main/assets/terranian-map.js',import.meta.url),'utf8');
function setup(){
 const calls=[];const window={fetch:(...args)=>{calls.push(args);return Promise.resolve({ok:true})}};
 vm.runInNewContext(source,{window,URL,URLSearchParams,AbortController,setTimeout,clearTimeout,location:{href:'https://willjoe.github.io/terranian/'}});
 return {window,calls};
}
test('known bounded POST is mapped to the native GET with identical bounds',async()=>{
 const {window,calls}=setup();const q='[out:json][timeout:25];(way["building"](41.004,28.971,41.013,28.98););out geom;';
 await window.fetch('https://overpass.private.coffee/api/interpreter',{method:'POST',body:new URLSearchParams({data:q}).toString()});
 const u=new URL(calls[0][0],'https://willjoe.github.io');
 assert.equal(u.pathname,'/terranian/__tork_map');assert.equal(u.searchParams.get('mirror'),'2');assert.equal(u.searchParams.get('bbox'),'41.004,28.971,41.013,28.98');
});
test('unrelated URLs and oversized queries are not intercepted',async()=>{
 const {window,calls}=setup();const q='[out:json];way(0,0,20,20);out geom;';
 await window.fetch('https://overpass-api.de/api/interpreter',{method:'POST',body:new URLSearchParams({data:q}).toString()});
 await window.fetch('https://api.mapbox.com/example');
 assert.equal(calls[0][0],'https://overpass-api.de/api/interpreter');assert.equal(calls[1][0],'https://api.mapbox.com/example');
});