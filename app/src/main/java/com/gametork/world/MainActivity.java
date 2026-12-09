package com.gametork.world;
import android.app.*;import android.content.*;import android.content.pm.ActivityInfo;import android.os.*;import android.view.*;import android.webkit.*;import android.net.Uri;import android.util.Base64;import org.json.*;import java.io.*;import java.net.*;import java.nio.charset.StandardCharsets;import java.util.*;import java.util.concurrent.*;
public final class MainActivity extends Activity {
 WebView web; final ExecutorService io=Executors.newSingleThreadExecutor(); volatile boolean alive=true,exploring=false; File exportFile;String exportName,exportMime; final Object exportLock=new Object(); FileOutputStream exportStream;
 @Override public void onCreate(Bundle state){super.onCreate(state);web=new WebView(this);WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setMediaPlaybackRequiresUserGesture(true);
 web.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}@Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){Uri u=r.getUrl();if("https".equals(u.getScheme())&&"app.tork.local".equals(u.getHost())){String p=u.getPath();if(p!=null&&p.matches("/[a-zA-Z0-9_.-]+"))try{String mime=p.endsWith(".js")?"application/javascript":p.endsWith(".css")?"text/css":"text/html";return new WebResourceResponse(mime,"UTF-8",getAssets().open(p.substring(1)));}catch(IOException ignored){} }return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));}});
 web.addJavascriptInterface(new Bridge(),"Tork");setContentView(web);web.loadUrl("https://app.tork.local/index.html");}
 void eval(String s){runOnUiThread(()->{if(alive)web.evaluateJavascript(s,null);});}
 void result(String id,boolean ok,String data){eval("window.nativeResult("+JSONObject.quote(id)+","+ok+","+JSONObject.quote(data)+")");}
 File worlds(){File f=new File(getFilesDir(),"worlds");f.mkdirs();return f;}
 File project(String id)throws IOException{if(!id.matches("[a-zA-Z0-9_-]{1,80}"))throw new IOException("Geçersiz proje");return new File(worlds(),id+".json");}
 String read(InputStream in,int limit)throws IOException{try(InputStream src=in;ByteArrayOutputStream b=new ByteArrayOutputStream()){byte[] buf=new byte[32768];int n;while((n=src.read(buf))!=-1){if(b.size()+n>limit)throw new IOException("Bölge çok büyük. Daha küçük alan seçin.");b.write(buf,0,n);}return b.toString("UTF-8");}}
 String enc(String s)throws Exception{return URLEncoder.encode(s,"UTF-8");}
 String http(String url,String post,int limit)throws Exception{HttpURLConnection c=(HttpURLConnection)new URL(url).openConnection();c.setConnectTimeout(20000);c.setReadTimeout(90000);c.setRequestProperty("User-Agent","TorkWorldStudio/0.1 (https://github.com/hasan61665/Tork-World-Studio)");c.setRequestProperty("Accept","application/json");try{if(post!=null){c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/x-www-form-urlencoded");try(OutputStream out=c.getOutputStream()){out.write(post.getBytes(StandardCharsets.UTF_8));}}int status=c.getResponseCode();if(status!=200)throw new MapFallback.HttpFailure(status);return read(c.getInputStream(),limit);}finally{c.disconnect();}}
 interface Work{String run()throws Exception;}
 void submit(String id,Work w){io.submit(()->{try{result(id,true,w.run());}catch(Exception e){result(id,false,e.getMessage()==null?e.getClass().getSimpleName():e.getMessage());}});}
 String downloadRegion(double lat,double lon,int radius,double projectionLat,boolean showProgress)throws Exception{
 if(!Double.isFinite(lat)||!Double.isFinite(lon)||Math.abs(lat)>80||Math.abs(lon)>178||radius<150||radius>750)throw new IOException("Geçersiz bölge");
 double dy=radius/111320.0,dx=dy/Math.cos(Math.toRadians(projectionLat));String box=String.format(Locale.US,"%.6f,%.6f,%.6f,%.6f",lat-dy,lon-dx,lat+dy,lon+dx);
 String q="[out:json][timeout:65];(way[building]("+box+");way[\"building:part\"]("+box+");way[highway]("+box+");way[railway~\"^(rail|light_rail|subway|tram)$\"]("+box+");way[natural~\"^(water|wood)$\"]("+box+");way[landuse~\"^(grass|forest|meadow|recreation_ground)$\"]("+box+");way[leisure=park]("+box+");node[natural=tree]("+box+"););out geom;";
 final String post="data="+enc(q);
 JSONObject osm=new JSONObject(MapFallback.fetch(endpoint->{
  String raw=http(endpoint,post,12000000);JSONObject parsed;
  try{parsed=new JSONObject(raw);}catch(JSONException e){throw new IOException("Sunucu geçersiz harita yanıtı gönderdi.",e);}
  if(parsed.optJSONArray("elements")==null||!parsed.optString("remark","").isEmpty())throw new IOException("Sunucu eksik harita verisi gönderdi.");
  return raw;
 },(attempt)->{if(showProgress)eval("window.mapDownloadProgress("+attempt+")");}));
 JSONObject out=new JSONObject();out.put("osm",osm);out.put("lat",lat);out.put("lon",lon);out.put("radius",radius);out.put("projectionLat",projectionLat);
 // Optional DEM: 9x9 terrain samples. Failure is explicitly represented as flat terrain.
 try{StringBuilder la=new StringBuilder(),lo=new StringBuilder();for(int z=0;z<9;z++)for(int x=0;x<9;x++){if(la.length()>0){la.append(',');lo.append(',');}la.append(String.format(Locale.US,"%.6f",lat+dy-z*dy/4));lo.append(String.format(Locale.US,"%.6f",lon-dx+x*dx/4));}JSONObject dem=new JSONObject(http("https://api.open-meteo.com/v1/elevation?latitude="+la+"&longitude="+lo,null,100000));JSONArray heights=dem.optJSONArray("elevation");if(heights!=null&&heights.length()==81)out.put("elevation",heights);}catch(Exception ignored){}
 return out.toString();
 }
 File tileFolder(String key)throws IOException{project(key);return new File(worlds(),key+"_tiles");}
 void writeJson(File f,String raw)throws IOException{File tmp=new File(f.getPath()+".part");try{try(FileOutputStream out=new FileOutputStream(tmp)){out.write(raw.getBytes(StandardCharsets.UTF_8));}if(!tmp.renameTo(f))throw new IOException("Bölge kaydedilemedi");}finally{tmp.delete();}}

 final class Bridge{
 @JavascriptInterface public String performanceMemory(){try{ActivityManager am=(ActivityManager)getSystemService(ACTIVITY_SERVICE);ActivityManager.MemoryInfo m=new ActivityManager.MemoryInfo();am.getMemoryInfo(m);android.os.Debug.MemoryInfo d=new android.os.Debug.MemoryInfo();android.os.Debug.getMemoryInfo(d);return new JSONObject().put("appProcessPssMB",d.getTotalPss()/1024.0).put("deviceAvailableMB",m.availMem/1048576L).put("deviceTotalMB",m.totalMem/1048576L).put("lowMemory",m.lowMemory).put("model",Build.MODEL).put("android",Build.VERSION.RELEASE).toString();}catch(Exception e){return "{}";}}

 @JavascriptInterface public void search(String id,String query){submit(id,()->{String q=query.trim();if(q.length()<2||q.length()>100)throw new IOException("Şehir adını girin.");return http("https://geocoding-api.open-meteo.com/v1/search?count=8&language=tr&format=json&name="+enc(q),null,500000);});}
 @JavascriptInterface public void download(String id,double lat,double lon,int radius){submit(id,()->downloadRegion(lat,lon,radius,lat,true));}
 @JavascriptInterface public void tile(String id,String key,int ix,int iz){submit(id,()->{
 JSONObject root=new JSONObject(read(new FileInputStream(project(key)),16000000));
 int radius=root.optInt("worldRadius",root.getInt("radius"));
 if(radius<=750||radius>15000||Math.abs(ix)>15||Math.abs(iz)>15||Math.abs(ix*1000)>radius+500||Math.abs(iz*1000)>radius+500)throw new IOException("Dünya sınırına ulaşıldı.");
 if(ix==0&&iz==0)return root.toString();
 File dir=tileFolder(key),f=new File(dir,ix+"_"+iz+".json");
 if(f.isFile()){try{String saved=read(new FileInputStream(f),16000000);JSONObject check=new JSONObject(saved);if(check.optJSONObject("osm")!=null&&check.getJSONObject("osm").optJSONArray("elements")!=null)return saved;}catch(Exception ignored){}f.delete();}
 if(!dir.isDirectory()&&!dir.mkdirs())throw new IOException("Bölge klasörü açılamadı.");
 if(dir.getUsableSpace()<64000000L)throw new IOException("Depolama alanı yetersiz.");
 double lat=root.getDouble("lat"),lon=root.getDouble("lon"),cos=Math.cos(Math.toRadians(lat));
 String raw=downloadRegion(lat-iz*1000/111320.0,lon+ix*1000/(111320.0*cos),750,lat,false);
 writeJson(f,raw);return raw;
 });}
 @JavascriptInterface public void tileIndex(String id,String key){submit(id,()->{
  if(!project(key).isFile())throw new IOException("Dünya bulunamadı.");
  JSONArray a=new JSONArray();a.put("0:0");File[] fs=tileFolder(key).listFiles((d,n)->n.matches("-?[0-9]+_-?[0-9]+\\.json"));
  if(fs!=null)for(File f:fs)a.put(f.getName().replace(".json","").replace('_',':'));
  return a.toString();
 });}
 @JavascriptInterface public void store(String id,String key,String json){submit(id,()->{if(json.length()>15000000)throw new IOException("Proje çok büyük");new JSONObject(json);File f=project(key),tmp=new File(f.getPath()+".part");try(FileOutputStream out=new FileOutputStream(tmp)){out.write(json.getBytes(StandardCharsets.UTF_8));}if(!tmp.renameTo(f))throw new IOException("Proje kaydedilemedi");return "ok";});}
 @JavascriptInterface public void load(String id,String key){submit(id,()->read(new FileInputStream(project(key)),16000000));}
 @JavascriptInterface public void remove(String id,String key){submit(id,()->{File f=project(key);if(f.exists()&&!f.delete())throw new IOException("Silinemedi");File dir=tileFolder(key);File[] tiles=dir.listFiles();if(tiles!=null)for(File t:tiles)t.delete();dir.delete();return "ok";});}
 @JavascriptInterface public void list(String id){submit(id,()->{JSONArray arr=new JSONArray();File[] all=worlds().listFiles((d,n)->n.endsWith(".json"));if(all!=null){Arrays.sort(all,Comparator.comparingLong(File::lastModified).reversed());for(File f:all){try{JSONObject p=new JSONObject(read(new FileInputStream(f),16000000));JSONObject a=new JSONObject();for(String k:new String[]{"id","name","lat","lon","radius","worldRadius","created"})a.put(k,p.opt(k));long bytes=f.length();File[] tiles=tileFolder(p.getString("id")).listFiles((d,n)->n.endsWith(".json"));if(tiles!=null)for(File t:tiles)bytes+=t.length();a.put("bytes",bytes);a.put("cachedTiles",1+(tiles==null?0:tiles.length));arr.put(a);}catch(Exception ignored){}}}return arr.toString();});}
 @JavascriptInterface public void openTerranian(){runOnUiThread(()->startActivity(new Intent(MainActivity.this,TerraneanActivity.class)));}
 @JavascriptInterface public void exitApp(){runOnUiThread(()->finish());}
 @JavascriptInterface public void landscape(boolean on){runOnUiThread(()->orientation(on));}
 @JavascriptInterface public String exportBegin(String name,String mime){synchronized(exportLock){try{if(exportStream!=null)exportStream.close();if(exportFile!=null)exportFile.delete();if(!name.matches("[a-zA-Z0-9_.-]{1,100}")||!((mime.equals("model/gltf-binary")&&name.endsWith(".glb"))||(mime.equals("text/html")&&name.endsWith(".html"))||(mime.equals("text/plain")&&name.endsWith(".obj"))||(mime.equals("application/json")&&name.endsWith(".json"))))throw new IOException("Geçersiz dosya");exportName=name;exportMime=mime;exportFile=File.createTempFile("tork_export_",".tmp",getCacheDir());exportStream=new FileOutputStream(exportFile);return "ok";}catch(Exception e){return "Dışa aktarma başlatılamadı: "+e.getMessage();}}}
 @JavascriptInterface public String exportChunk(String data){synchronized(exportLock){try{if(exportStream==null)throw new IOException("Dosya açık değil");if(data.length()>500000)throw new IOException("Parça çok büyük");exportStream.write(Base64.decode(data,Base64.DEFAULT));return "ok";}catch(Exception e){return e.toString();}}}
 @JavascriptInterface public void exportFinish(){synchronized(exportLock){try{if(exportStream==null)throw new IOException("Dosya yok");exportStream.close();exportStream=null;runOnUiThread(()->{Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType(exportMime);i.putExtra(Intent.EXTRA_TITLE,exportName);startActivityForResult(i,201);});}catch(Exception e){eval("window.exportDone(false,"+JSONObject.quote(e.toString())+")");}}}
 @JavascriptInterface public void exportAbort(){synchronized(exportLock){try{if(exportStream!=null)exportStream.close();}catch(IOException ignored){}exportStream=null;if(exportFile!=null)exportFile.delete();exportFile=null;}}
 }
 void orientation(boolean on){exploring=on;setRequestedOrientation(on?ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE:ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);getWindow().getDecorView().setSystemUiVisibility(on?5894:View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);}
 @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request!=201)return;File src=exportFile;exportFile=null;if(result!=RESULT_OK||data==null||src==null){if(src!=null)src.delete();eval("window.exportDone(false,'Kaydetme iptal edildi.')");return;}Uri dest=data.getData();io.submit(()->{try(InputStream in=new FileInputStream(src);OutputStream out=getContentResolver().openOutputStream(dest)){if(out==null)throw new IOException("Dosya açılamadı");byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1)out.write(b,0,n);eval("window.exportDone(true,'Dosya kaydedildi.')");}catch(Exception e){eval("window.exportDone(false,"+JSONObject.quote(e.toString())+")");}finally{src.delete();}});}
 @Override public void onBackPressed(){eval("window.androidBack()");}
 @Override protected void onPause(){super.onPause();eval("window.pauseWorld()");web.onPause();}
 @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();}
 @Override protected void onDestroy(){alive=false;io.shutdownNow();if(web!=null){web.removeJavascriptInterface("Tork");web.destroy();}super.onDestroy();}
}