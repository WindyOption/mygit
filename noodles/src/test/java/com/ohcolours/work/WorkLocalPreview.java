package com.ohcolours.work;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;

/** Optional loopback-only UI preview using a regression fixture. Never run on a production database. */
public final class WorkLocalPreview {
    @SuppressWarnings("unchecked")
    public static void main(String[] args) throws Exception {
        String url="jdbc:sqlite:"+args[0];
        Path root=Path.of(args[1]).toAbsolutePath().normalize();
        WorkApiService api=new WorkApiService(url,new WorkAuthService(url,false));
        try(var db=new WorkDb(url)) {
            db.update("INSERT OR IGNORE INTO work_members(id,name,email,role,active) VALUES(9,'QA9','qa9@example.com','employee,supervisor',1),(10,'QA10','qa10@example.com','employee,coordinator',1),(11,'QA11','qa11@example.com','vendor',1),(12,'QA12','qa12@example.com','admin',1)");
        }
        var admin=api.memberById(1);
        try(var db=new WorkDb(url)) {
            if(db.one("SELECT id FROM work_projects WHERE code='QA-C'")==null) {
                var project=new LinkedHashMap<String,Object>(Map.of("code","QA-C","name","QA C 主管项目","owner_id",9,"reviewer_id",8,"priority","中","status","进行中","total_count","0","start_date","2026-10-26","draft_date","2026-10-27","final_date","2026-10-28"));
                api.write(admin,admin,Map.of("action","project.save","project",project));
                for(int id:List.of(3,9,11)) {
                    var draft=new LinkedHashMap<String,Object>(Map.of("project_code","QA-C","title","QA C task "+id,"owner_id",9,"reviewer_id",8,"assignee_emails",List.of("qa"+id+"@example.com"),"quantity",id==3?"4":id==9?"2":"3","scheduled_at","2026-10-26T09:00","due_at","2026-10-27T18:00","status","待完成"));
                    api.write(admin,admin,Map.of("action","task.save","task",draft));
                }
            }
        }
        ObjectMapper json=new ObjectMapper();
        HttpServer server=HttpServer.create(new InetSocketAddress("127.0.0.1",5190),0);
        server.createContext("/", exchange -> {
            int status=200;byte[] bytes;
            String path=exchange.getRequestURI().getPath();
            try {
                if ("/api/data".equals(path)) {
                    String identity=exchange.getRequestHeaders().getFirst("x-c2clab-test-member");
                    String referer=exchange.getRequestHeaders().getFirst("Referer");
                    boolean adminPage=referer!=null&&java.net.URI.create(referer).getPath().replaceAll("/+$","").equals("/admin");
                    long id=identity==null?(adminPage?1:2):Long.parseLong(identity);
                    Map<String,Object> actor=api.memberById(id),session=api.memberById(1);
                    if(actor==null)throw WorkHttp.fail("QA account missing",401);
                    Object result="POST".equals(exchange.getRequestMethod())?api.write(session,actor,json.readValue(exchange.getRequestBody(),Map.class)):api.read(session,actor);
                    bytes=json.writeValueAsBytes(result);exchange.getResponseHeaders().set("Content-Type","application/json;charset=utf-8");
                } else {
                    Path file=root.resolve(path.substring(1)).normalize();
                    if(!file.startsWith(root))throw WorkHttp.fail("Not found",404);
                    if(!Files.isRegularFile(file))file=root.resolve("index.html");
                    bytes=Files.readAllBytes(file);
                    String name=file.getFileName().toString();
                    exchange.getResponseHeaders().set("Content-Type",name.endsWith(".js")?"text/javascript":name.endsWith(".css")?"text/css":name.endsWith(".png")?"image/png":"text/html;charset=utf-8");
                    if(name.equals("index.html"))bytes=new String(bytes,StandardCharsets.UTF_8).replace("<body>","<body><div style='background:#fff3cd;padding:10px;text-align:center'>LOCAL QA / FICTIONAL TEST DATA / NOT THE LIVE WEBSITE</div>").getBytes(StandardCharsets.UTF_8);
                }
            } catch(WorkHttp error) {status=error.status;bytes=json.writeValueAsBytes(error.body);exchange.getResponseHeaders().set("Content-Type","application/json;charset=utf-8");}
            catch(Exception error) {status=500;bytes="Local QA error".getBytes(StandardCharsets.UTF_8);error.printStackTrace();}
            exchange.getResponseHeaders().set("Cache-Control","no-store");
            exchange.sendResponseHeaders(status,bytes.length);exchange.getResponseBody().write(bytes);exchange.close();
        });
        server.start();System.out.println("Local fixture preview: http://127.0.0.1:5190/ (synthetic data only)");
    }
}
