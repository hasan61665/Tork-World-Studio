package com.gametork.world;
import java.io.IOException;
final class MapFallback {
 static final String[] ENDPOINTS={"https://overpass-api.de/api/interpreter","https://overpass.private.coffee/api/interpreter"};
 static final class HttpFailure extends IOException {
  final int status;
  HttpFailure(int s){super("Harita servisi HTTP "+s+" döndürdü.");status=s;}
 }
 interface Request {String run(String endpoint)throws Exception;}
 interface Progress {void attempt(int number);}
 static String fetch(Request request,Progress progress)throws Exception{
  IOException last=null;
  for(int i=0;i<ENDPOINTS.length;i++){
   if(Thread.currentThread().isInterrupted())throw new InterruptedException("İşlem iptal edildi.");
   progress.attempt(i+1);
   try{return request.run(ENDPOINTS[i]);}
   catch(IOException e){
    if(e instanceof HttpFailure){int status=((HttpFailure)e).status;if(status<500&&status!=408&&status!=429)throw e;}
    if(e.getMessage()!=null&&e.getMessage().startsWith("Bölge çok büyük"))throw e;
    last=e;
   }
  }
  throw new IOException("İki harita sunucusundan da yanıt alınamadı. İnternet bağlantını kontrol et veya 500 × 500 m alanı daha sonra dene. Son hata: "+(last==null?"Bilinmiyor":last.getMessage()),last);
 }
}