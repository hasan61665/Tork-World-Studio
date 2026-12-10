package com.gametork.world.vibe;
import android.app.Activity;
import android.os.Bundle;
import android.content.pm.ActivityInfo;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
import java.io.InputStream;
import java.io.IOException;
import java.util.Locale;
import java.io.ByteArrayInputStream;
import java.util.Collections;
public class MainActivity extends Activity {
 private WebView web;
 private static final String HOST="appassets.androidplatform.net";
 private static final String HOME="https://"+HOST+"/assets/index.html";
 @Override public void onCreate(Bundle b){
  super.onCreate(b);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  web=new WebView(this);
  WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
  s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMediaPlaybackRequiresUserGesture(true);
  s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  web.setBackgroundColor(0xff0c121b);
  web.setWebViewClient(new WebViewClient(){
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    if("https".equals(r.getUrl().getScheme())&&HOST.equals(r.getUrl().getHost())){
     String path=r.getUrl().getPath();
     if(path!=null&&path.startsWith("/assets/")&&!path.contains("..")&&!path.contains("\\")){
      try{
       String asset=path.substring(8),ext=asset.substring(asset.lastIndexOf('.')+1).toLowerCase(Locale.ROOT);
       String mime;
       switch(ext){
        case "html": mime="text/html";break;
        case "js": case "mjs": mime="text/javascript";break;
        case "css": mime="text/css";break;
        case "json": mime="application/json";break;
        case "wasm": mime="application/wasm";break;
        case "jpg": case "jpeg": mime="image/jpeg";break;
        case "png": mime="image/png";break;
        case "webp": mime="image/webp";break;
        case "svg": mime="image/svg+xml";break;
        case "glb": mime="model/gltf-binary";break;
        case "gltf": mime="model/gltf+json";break;
        case "ktx2": mime="image/ktx2";break;
        default: mime="application/octet-stream";
       }
       InputStream stream=getAssets().open(asset);
       String encoding=mime.startsWith("text/")||mime.equals("application/json")?"UTF-8":null;
       return new WebResourceResponse(mime,encoding,200,"OK",Collections.singletonMap("Cache-Control","no-cache"),stream);
      }catch(IOException ignored){}
     }
    }
    return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
   }
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !HOST.equals(r.getUrl().getHost());}
  });
  web.setWebChromeClient(new WebChromeClient());
  web.addJavascriptInterface(new OrientationBridge(),"TorkNative");
  setContentView(web);immersive();web.loadUrl(HOME);
 }
 private void immersive(){getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY|View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN|View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_LAYOUT_STABLE);}
 @Override public void onWindowFocusChanged(boolean focus){super.onWindowFocusChanged(focus);if(focus)immersive();}
 public final class OrientationBridge {
  @JavascriptInterface public void landscape(boolean on){runOnUiThread(()->{setRequestedOrientation(on?ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE:ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);immersive();});}
 }
 @Override protected void onPause(){super.onPause();web.onPause();}
 @Override protected void onResume(){super.onResume();web.onResume();}
 @Override protected void onDestroy(){if(web!=null){web.removeJavascriptInterface("TorkNative");web.destroy();}super.onDestroy();}
}
