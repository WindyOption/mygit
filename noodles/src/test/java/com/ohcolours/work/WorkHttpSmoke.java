package com.ohcolours.work;

import com.ohcolours.noodles.NooldesApplication;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.web.servlet.context.ServletWebServerApplicationContext;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.HexFormat;

/** Full Spring HTTP checks against a disposable fixture; never use a production database. */
public final class WorkHttpSmoke {
 private static void check(boolean ok,String message){if(!ok)throw new AssertionError(message);}
 public static void main(String[] args)throws Exception{
  Path database=Path.of(args[0]).toAbsolutePath();
  if(!database.getFileName().toString().equals("http-smoke.sqlite"))throw new IllegalArgumentException("Disposable HTTP fixture required");
  String url="jdbc:sqlite:"+database,password="Synthetic-QA-Only-2026",salt=HexFormat.of().formatHex(new byte[16]);
  try(var db=new WorkDb(url)){
   db.update("INSERT INTO work_members(id,email,name,role,active) VALUES(1,'http-smoke@example.com','HTTP QA','admin',1)");
   db.update("INSERT INTO lan_accounts(member_id,salt,digest) VALUES(1,?,?)",salt,WorkAuthService.passwordHash(password,salt));
  }
  try(var context=SpringApplication.run(NooldesApplication.class,
    "--server.address=127.0.0.1","--server.port=0","--image.host=http://127.0.0.1/",
    "--image.storage.directory="+database.getParent().resolve("images"),
    "--spring.datasource.url=jdbc:h2:mem:http_smoke","--spring.jpa.hibernate.ddl-auto=create-drop",
    "--spring.jpa.open-in-view=false","--work.datasource.url="+url,"--work.cookie-secure=false",
    "--logging.level.root=ERROR","--spring.main.banner-mode=off")){
   int port=((ServletWebServerApplicationContext)context).getWebServer().getPort();String base="http://127.0.0.1:"+port;
   var client=HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NEVER).build();
   for(String path:new String[]{"/login","/login?next=%2F%3Ftask%3D1","/activate?token=fake"}){
    var response=client.send(HttpRequest.newBuilder(URI.create(base+path)).GET().build(),HttpResponse.BodyHandlers.ofString());check(response.statusCode()==200,"login/activation page HTTP "+path);
   }
   var anonymous=client.send(HttpRequest.newBuilder(URI.create(base+"/api/data")).header("x-c2clab-test-member","1").GET().build(),HttpResponse.BodyHandlers.ofString());check(anonymous.statusCode()==401,"forged test header cannot bypass login");
   String form="email=http-smoke%40example.com&password="+URLEncoder.encode(password,StandardCharsets.UTF_8)+"&next=%2F%3Ftask%3D1";
   var signed=client.send(HttpRequest.newBuilder(URI.create(base+"/login")).header("Content-Type","application/x-www-form-urlencoded").POST(HttpRequest.BodyPublishers.ofString(form)).build(),HttpResponse.BodyHandlers.ofString());
   check(signed.statusCode()==303&&signed.headers().firstValue("location").orElse("").equals("/?task=1"),"HTTP login returns to task link");
   String cookie=signed.headers().firstValue("set-cookie").orElseThrow();check(cookie.contains("Max-Age=2592000")&&cookie.contains("HttpOnly")&&cookie.contains("SameSite=Strict"),"real HTTP 30 day cookie protections");cookie=cookie.split(";",2)[0];
   var data=client.send(HttpRequest.newBuilder(URI.create(base+"/api/data")).header("Cookie",cookie).GET().build(),HttpResponse.BodyHandlers.ofString());check(data.statusCode()==200&&data.body().contains("HTTP QA"),"authenticated data controller works");
   var out=client.send(HttpRequest.newBuilder(URI.create(base+"/logout")).header("Cookie",cookie).POST(HttpRequest.BodyPublishers.noBody()).build(),HttpResponse.BodyHandlers.ofString());check(out.statusCode()==303&&out.headers().firstValue("set-cookie").orElse("").contains("Max-Age=0"),"HTTP logout clears cookie");
   var expired=client.send(HttpRequest.newBuilder(URI.create(base+"/api/data")).header("Cookie",cookie).GET().build(),HttpResponse.BodyHandlers.ofString());check(expired.statusCode()==401,"HTTP logout invalidates server session");
   System.out.println("PASS: full Spring Boot startup, login/activation routes, real 30-day login cookie, protected API, forged header rejection and logout");
  }
 }
}
