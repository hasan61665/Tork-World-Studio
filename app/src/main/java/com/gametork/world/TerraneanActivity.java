package com.gametork.world;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.webkit.*;
import android.widget.*;
import android.graphics.Color;
import java.util.HashSet;
import java.util.Set;
import java.io.*;
import java.nio.charset.StandardCharsets;

/** Remote content deliberately has no access to the local Tork JavaScript bridge. */
public final class TerraneanActivity extends Activity {
 static final String SITE = "https://willjoe.github.io/terranian/";
 WebView web; TextView status; LinearLayout controls;
 final Set<String> held = new HashSet<>();
 boolean ready = false, failed = false;
 int dp(float n){return Math.round(n*getResources().getDisplayMetrics().density);}
 static boolean allowed(Uri u){
  String p=u.getPath();
  return "https".equals(u.getScheme()) && "willjoe.github.io".equals(u.getHost())
   && (u.getPort()==-1||u.getPort()==443) && p!=null && p.startsWith("/terranian/");
 }
 void launchBrowser(){try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(SITE)));}catch(Exception e){status.setText("Tarayıcı bulunamadı.");status.setVisibility(View.VISIBLE);}}
 Button button(String title,Runnable click){Button b=new Button(this);b.setText(title);b.setAllCaps(false);b.setMinHeight(dp(38));b.setMinimumHeight(dp(38));b.setOnClickListener(v->click.run());return b;}
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(Color.rgb(24,29,36));
  LinearLayout bar=new LinearLayout(this);bar.setGravity(Gravity.CENTER_VERTICAL);
  bar.addView(button("Geri",()->finish()));
  bar.addView(button("Yenile",()->load()));
  bar.addView(button("Tarayıcı",()->launchBrowser()));
  bar.addView(button("Sürüş tuşları",()->{releaseAll();controls.setVisibility(controls.getVisibility()==View.VISIBLE?View.GONE:View.VISIBLE);}));
  TextView label=new TextView(this);label.setText("Terranian · çevrimiçi");label.setTextColor(Color.WHITE);label.setPadding(dp(8),0,0,0);bar.addView(label,new LinearLayout.LayoutParams(0,-2,1));
  root.addView(bar,new LinearLayout.LayoutParams(-1,-2));
  status=new TextView(this);status.setTextColor(Color.WHITE);status.setPadding(dp(10),dp(4),dp(10),dp(4));root.addView(status);
  FrameLayout area=new FrameLayout(this);root.addView(area,new LinearLayout.LayoutParams(-1,0,1));
  web=new WebView(this);area.addView(web,new FrameLayout.LayoutParams(-1,-1));
  WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setGeolocationEnabled(false);s.setSupportMultipleWindows(false);s.setMediaPlaybackRequiresUserGesture(true);s.setUseWideViewPort(true);s.setLoadWithOverviewMode(true);
  CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
  web.setWebViewClient(new WebViewClient(){
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){Uri u=r.getUrl();if(allowed(u)&&"/terranian/__tork_map".equals(u.getPath()))return TerranianMap.request(r);return null;}
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !allowed(r.getUrl());}
   @Override public void onPageStarted(WebView v,String url,android.graphics.Bitmap icon){ready=false;failed=false;held.clear();status.setText("Terranian yükleniyor…");status.setVisibility(View.VISIBLE);}
   @Override public void onPageFinished(WebView v,String url){if(!failed&&allowed(Uri.parse(url))){ready=true;status.setVisibility(View.GONE);installMapAdapter();}}
   @Override public void onReceivedError(WebView v,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame())error("Terranian açılamadı. Bağlantıyı kontrol edip Yenile veya Tarayıcı düğmesini kullan.");}
   @Override public void onReceivedHttpError(WebView v,WebResourceRequest r,WebResourceResponse e){if(r.isForMainFrame())error("Terranian sunucusu HTTP "+e.getStatusCode()+" döndürdü. Yenile veya Tarayıcı düğmesini kullan.");}
  });
  controls=new LinearLayout(this);controls.setGravity(Gravity.CENTER_VERTICAL);controls.setOrientation(LinearLayout.HORIZONTAL);
  LinearLayout steering=new LinearLayout(this);steering.addView(keyButton("Sol","ArrowLeft"));steering.addView(keyButton("Sağ","ArrowRight"));controls.addView(steering);
  controls.addView(new View(this),new LinearLayout.LayoutParams(0,1,1));
  LinearLayout pedals=new LinearLayout(this);pedals.addView(keyButton("Fren / geri","ArrowDown"));pedals.addView(keyButton("Gaz","ArrowUp"));controls.addView(pedals);
  FrameLayout.LayoutParams overlay=new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM);overlay.setMargins(dp(10),0,dp(10),dp(8));area.addView(controls,overlay);controls.setVisibility(View.GONE);
  setContentView(root);load();
 }
 void installMapAdapter(){try(InputStream in=getAssets().open("terranian-map.js"); ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] buf=new byte[4096];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);web.evaluateJavascript(new String(out.toByteArray(),StandardCharsets.UTF_8),null);}catch(IOException e){status.setText("Harita bağlantı eklentisi yüklenemedi.");status.setVisibility(View.VISIBLE);}}
 void error(String message){ready=false;failed=true;held.clear();status.setText(message);status.setVisibility(View.VISIBLE);}
 void load(){releaseAll();ready=false;failed=false;status.setVisibility(View.VISIBLE);status.setText("Terranian yükleniyor…");web.loadUrl(SITE);}
 Button keyButton(String title,String key){
  Button b=button(title,()->{});b.setAlpha(.85f);b.setMinWidth(dp(68));b.setMinHeight(dp(52));
  b.setOnTouchListener((v,e)->{switch(e.getActionMasked()){
   case MotionEvent.ACTION_DOWN: if(held.add(key))send(key,true);return true;
   case MotionEvent.ACTION_UP: case MotionEvent.ACTION_CANCEL: if(held.remove(key))send(key,false);return true;
   default:return true;
  }});return b;
 }
 void send(String key,boolean down){
  if(!ready||web==null||web.getUrl()==null||!allowed(Uri.parse(web.getUrl())))return;
  // Fixed keys only; no external input is interpolated.
  if(!key.equals("ArrowUp")&&!key.equals("ArrowDown")&&!key.equals("ArrowLeft")&&!key.equals("ArrowRight"))return;
  web.evaluateJavascript("document.dispatchEvent(new KeyboardEvent('"+(down?"keydown":"keyup")+"',{key:'"+key+"',code:'"+key+"',bubbles:true,cancelable:true}));",null);
 }
 void releaseAll(){for(String key:held)send(key,false);held.clear();}
 @Override protected void onPause(){releaseAll();if(web!=null)web.onPause();super.onPause();}
 @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();}
 @Override public void onWindowFocusChanged(boolean focus){super.onWindowFocusChanged(focus);if(!focus)releaseAll();}
 @Override public void onBackPressed(){finish();}
 @Override protected void onDestroy(){releaseAll();if(web!=null){web.stopLoading();web.destroy();web=null;}super.onDestroy();}
}
