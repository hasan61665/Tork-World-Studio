import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:850,height:420},deviceScaleFactor:1});
const failures=[],external=[];
page.on('pageerror',e=>failures.push(e.message));
page.on('dialog',async d=>{failures.push(d.message());await d.dismiss()});
await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.protocol==='http:'&&u.hostname==='127.0.0.1'||u.protocol==='blob:'||u.protocol==='data:')return r.continue();external.push(u.href);return r.abort()});
try{
 await page.goto('http://127.0.0.1:8091/index.html',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__torkBooted===true,{timeout:30000});
 const modules=await page.evaluate(async()=>{const [T,W,P,R]=await Promise.all([import('three'),import('./vendor/vibe-engine/src/world/index.js'),import('./vendor/vibe-engine/src/physics/index.js'),import('./vendor/vibe-engine/src/render/index.js')]);return {three:T.REVISION,world:typeof W.MapWorld,vehicle:typeof P.VehicleController,fx:typeof R.PostFX,roads:W.generateProceduralCity(42).roads.length}});
 assert.equal(modules.three,'180');assert.equal(modules.world,'function');assert.ok(modules.roads>0);console.log('Local Vibe modules:',modules);
 await page.locator('[data-go="create"]').click();
 await page.locator('#fSize').evaluate(e=>{e.value='0.5';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))});
 await page.locator('#genBtn').click();
 await page.locator('#rExplore').waitFor({state:'visible',timeout:90000});
 assert.equal(failures.length,0,failures.join('\n'));console.log('Offline world generation succeeded');
 await page.locator('#rExplore').click();
 await page.waitForFunction(()=>document.querySelector('#explore.on #xroot > canvas')!==null,{timeout:90000});
 await page.waitForFunction(()=>{const c=document.querySelector('#explore.on #xroot > canvas');return c&&c.width>100&&c.height>100},{timeout:90000});
 await page.waitForTimeout(5000);
 await page.screenshot({path:'vibe-offline-smoke.png'});
 assert.equal(failures.length,0,failures.join('\n'));assert.equal(external.length,0,external.join('\n'));
 console.log('Offline 3D view smoke passed. No external network requests.');
}finally{await browser.close()}
