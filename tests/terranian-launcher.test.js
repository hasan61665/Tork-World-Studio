import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Terranian is separate from the local bridge and existing menu',()=>{
 const main=file('web/main.js');
 assert.match(main,/action\('Terranian','map',terranian\)/);
 assert.match(main,/action\('Yeni Dünya','plus',select/);
 assert.match(main,/action\('Otomatik Şehir Oluştur','cube',generateCity/);
 const base='app/src/main/java/com/gametork/world/';
 const activity=file(base+'TerraneanActivity.java');
 assert.match(file(base+'MainActivity.java'),/new Intent\(MainActivity.this,TerraneanActivity.class\)/);
 assert.match(activity,/https:\/\/willjoe\.github\.io\/terranian\//);
 assert.doesNotMatch(activity,/addJavascriptInterface\s*\(/);
 assert.match(activity,/MIXED_CONTENT_NEVER_ALLOW/);
 assert.match(activity,/ACTION_CANCEL/);
 assert.match(activity,/onPause\(\)\{releaseAll/);
 assert.match(file('app/src/main/AndroidManifest.xml'),/android:name="\.TerraneanActivity" android:exported="false" android:screenOrientation="sensorLandscape"/);
});
