package com.gametork.world;
import java.io.*;
public final class MapFallbackTest {
 public static void main(String[] args)throws Exception{
  int[] calls={0};
  String s=MapFallback.fetch(endpoint->{calls[0]++;if(calls[0]==1)throw new MapFallback.HttpFailure(502);if(!endpoint.equals(MapFallback.ENDPOINTS[1]))throw new AssertionError("Wrong fallback");return "ok";},i->{});
  if(!"ok".equals(s)||calls[0]!=2)throw new AssertionError("Fallback failed");
  calls[0]=0;
  try{MapFallback.fetch(e->{calls[0]++;throw new MapFallback.HttpFailure(400);},i->{});throw new AssertionError("Expected 400");}catch(MapFallback.HttpFailure e){if(e.status!=400||calls[0]!=1)throw new AssertionError("Retried invalid request");}
  calls[0]=0;
  try{MapFallback.fetch(e->{calls[0]++;throw new IOException("Timeout");},i->{});throw new AssertionError("Expected failure");}catch(IOException e){if(calls[0]!=2||!e.getMessage().contains("İki harita sunucusundan"))throw new AssertionError("Missing final error");}
  System.out.println("502 fallback, 400 stop and both-server failure verified");
 }
}