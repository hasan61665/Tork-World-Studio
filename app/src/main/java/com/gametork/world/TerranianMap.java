package com.gametork.world;

import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import org.json.JSONObject;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

final class TerranianMap {
 private static final String[] HOSTS={"https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter","https://overpass.private.coffee/api/interpreter"};
 static WebResourceResponse request(WebResourceRequest r){
  if(!"GET".equals(r.getMethod())||r.isForMainFrame())return response(400,"Bad Request","{\"error\":\"Invalid request\"}");
  HttpURLConnection c=null;
  try{
   Uri u=r.getUrl();int mirror=Integer.parseInt(u.getQueryParameter("mirror"));
   if(mirror<0||mirror>=HOSTS.length)throw new IllegalArgumentException();
   String raw=u.getQueryParameter("bbox");if(raw==null||raw.length()>180)throw new IllegalArgumentException();
   String[] parts=raw.split(",",-1);if(parts.length!=4)throw new IllegalArgumentException();
   double[] b=new double[4];
   for(int i=0;i<4;i++){b[i]=Double.parseDouble(parts[i]);if(!Double.isFinite(b[i]))throw new IllegalArgumentException();}
   if(b[0]<-90||b[2]>90||b[1]<-180||b[3]>180||b[2]<=b[0]||b[3]<=b[1]||b[2]-b[0]>.012||b[3]-b[1]>.012)throw new IllegalArgumentException();
   String box=String.format(Locale.US,"(%.8f,%.8f,%.8f,%.8f)",b[0],b[1],b[2],b[3]);
   StringBuilder q=new StringBuilder("[out:json][timeout:35];(");
   for(String tag:new String[]{"building","highway","landuse","natural","water","waterway"})q.append("way[\"").append(tag).append("\"]").append(box).append(";");
   q.append("way[\"leisure\"~\"^(park|garden)$\"]").append(box).append(";);out geom;");
   // GET with an explicitly encoded query removes form-body interpretation ambiguity.
   URL url=new URL(HOSTS[mirror]+"?data="+URLEncoder.encode(q.toString(),"UTF-8"));
   c=(HttpURLConnection)url.openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(8000);c.setReadTimeout(38000);
   c.setRequestProperty("User-Agent","TorkWorldStudio/0.14.1 (https://github.com/hasan61665/Tork-World-Studio)");
   c.setRequestProperty("Accept","application/json");int code=c.getResponseCode();
   if(code!=200)return response(code>=400&&code<=599?code:502,"Upstream Error","{\"error\":\"Harita sunucusu HTTP "+code+"\"}");
   ByteArrayOutputStream bytes=new ByteArrayOutputStream();
   try(InputStream in=c.getInputStream()){byte[] buf=new byte[16384];int n;while((n=in.read(buf))!=-1){if(bytes.size()+n>12000000)throw new IOException("Bölge çok büyük");bytes.write(buf,0,n);}}
   String body=new String(bytes.toByteArray(),StandardCharsets.UTF_8);
   JSONObject parsed=new JSONObject(body);
   if(parsed.optJSONArray("elements")==null||!parsed.optString("remark","").isEmpty())throw new IOException("Eksik veri");
   return response(200,"OK",body);
  }catch(IllegalArgumentException e){return response(400,"Bad Request","{\"error\":\"Geçersiz bölge\"}");}
  catch(Exception e){return response(502,"Bad Gateway","{\"error\":\"Sunucu geçerli JSON harita verisi döndürmedi veya bağlantı kesildi.\"}");}
  finally{if(c!=null)c.disconnect();}
 }
 private static WebResourceResponse response(int code,String reason,String body){
  return new WebResourceResponse("application/json","UTF-8",code,reason,Collections.singletonMap("Cache-Control","no-store"),new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
 }
}