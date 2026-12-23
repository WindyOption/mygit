package com.ohcolours.work;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Synthetic integration tests; never runs against real customer data. */
public final class WorkLocalRegression {
 static WorkApiService api;static String url;static Map<String,Object> admin,owner,executor,outsider;
 static Map<String,Object> map(Object... values){Map<String,Object> result=new LinkedHashMap<>();for(int i=0;i<values.length;i+=2)result.put((String)values[i],values[i+1]);return result;}
 static void check(boolean value,String message){if(!value)throw new AssertionError(message);}
 @SuppressWarnings("unchecked") static List<Map<String,Object>> rows(Map<String,Object> data,String key){return (List<Map<String,Object>>)data.get(key);}
 @SuppressWarnings("unchecked") static Map<String,Object> obj(Object value){return (Map<String,Object>)value;}
 static Map<String,Object> read(Map<String,Object> actor){return api.read(actor,actor);}
 static Map<String,Object> write(Map<String,Object> actor,Map<String,Object> body){return api.write(actor,actor,body);}
 static Map<String,Object> project(Map<String,Object> actor,long id){return rows(read(actor),"projects").stream().filter(p->WorkRules.id(p.get("id"))==id).findFirst().orElseThrow();}
 static List<Map<String,Object>> tasks(long id){return rows(read(admin),"tasks").stream().filter(t->WorkRules.id(t.get("project_id"))==id).toList();}
 static Map<String,Object> draft(String code,long id,String quantity){return map("project_code",code,"title","QA task "+id,"assignee_emails",List.of("qa"+id+"@example.com"),"assignee_quantities",Map.of(),"quantity",quantity,"scheduled_at","2026-10-26T09:00","owner_id",2,"reviewer_id",8,"status","待完成");}
 static Map<String,Object> edit(Map<String,Object> actor,long id){var p=new LinkedHashMap<>(project(actor,id));p.put("dbId",id);p.put("expected_executor_quantities",p.get("executor_quantities"));p.put("expected_allocation_version",p.get("allocation_version"));p.put("project_tasks",tasks(id));p.put("new_tasks",List.of());return p;}
 static Map<String,Object> prepareBody(Map<String,Object> actor,long id){return map("action","project.quantities.prepare","id",id,"expected_version",obj(project(actor,id).get("quantity_check")).get("version"));}
 static Map<String,Object> second(long id,Map<String,Object> review){return map("action","project.quantities.confirm","id",id,"expected_version",review.get("version"),"review_token",review.get("token"),"acknowledge_difference",true);}
 static Map<String,Object> prepare(Map<String,Object> actor,long id){return obj(write(actor,prepareBody(actor,id)).get("quantity_review"));}
 static void confirm(Map<String,Object> actor,long id){write(actor,second(id,prepare(actor,id)));}
 static boolean confirmed(long id){return Boolean.TRUE.equals(obj(project(admin,id).get("quantity_check")).get("confirmed"));}
 static void rejected(Map<String,Object> actor,Map<String,Object> body,int status){try{write(actor,body);throw new AssertionError("Unexpected success "+body.get("action"));}catch(WorkHttp e){check(e.status==status,"Expected "+status+" got "+e.status+": "+e.getMessage());}}
 static String total(long id){return WorkRules.str(project(admin,id).get("total_count"));}
 static String allocated(long id){return WorkRules.str(project(admin,id).get("allocated_total"));}
 public static void main(String[] args)throws Exception{
  url="jdbc:sqlite:"+args[0];api=new WorkApiService(url,new WorkAuthService(url,false));
  try(var db=new WorkDb(url)){
   for(int i=1;i<=12;i++)db.update("INSERT INTO work_members(id,name,email,role,active) VALUES(?,?,?,?,1)",i,"QA"+i,"qa"+i+"@example.com",i==1||i==12?"admin":i==6||i==7?"team":i==8?"employee,reviewer":i==9?"employee,supervisor":i==10?"employee,coordinator":i==11?"vendor":"employee");
   admin=db.one("SELECT * FROM work_members WHERE id=1");owner=db.one("SELECT * FROM work_members WHERE id=2");executor=db.one("SELECT * FROM work_members WHERE id=3");outsider=db.one("SELECT * FROM work_members WHERE id=5");
  }
  check("10".equals(WorkQuantity.number("10.00张").toPlainString()),"whole counts canonicalize without decimals");
  for(String invalid:List.of("9.99","0.5","-1","1e2")){try{WorkQuantity.number(invalid);throw new AssertionError("fractional/invalid count accepted");}catch(WorkHttp expected){check(expected.status==400,"invalid quantity rejected");}}
  var intake=map("code","QA-A","name","未知数量项目","owner_id",2,"reviewer_id",8,"priority","中","status","进行中","total_count","","start_date","2026-10-26","draft_date","2026-10-27","final_date","2026-10-28");
  long id=WorkRules.id(write(admin,map("action","project.save","project",intake)).get("saved_project_id"));check(id==1&&total(1).isBlank(),"administrator can create intake without a quantity");
  var initial=edit(owner,1);initial.put("new_tasks",List.of(draft("QA-A",3,"4")));write(owner,map("action","project.save","keep_open",true,"project",initial));
  rejected(owner,map("action","task.save","task",draft("QA-A",3,"9.99")),400);
  var invalidAssignment=draft("QA-A",3,"10");invalidAssignment.put("assignee_quantities",map("3","9.99"));rejected(owner,map("action","task.save","task",invalidAssignment),400);
  var badProject=edit(owner,1);badProject.put("total_count","29.99");rejected(owner,map("action","project.save","project",badProject),400);
  check(tasks(1).size()==1&&total(1).isBlank(),"invalid decimal writes are atomic");
  check(total(1).isBlank()&&"4".equals(allocated(1)),"creating task does not overwrite unknown project quantity");
  rejected(owner,prepareBody(owner,1),400);
  var declared=edit(owner,1);declared.put("total_count","6");write(owner,map("action","project.save","project",declared));check("6".equals(total(1)),"owner can supply declared quantity independently");
  rejected(outsider,map("action","project.save","project",edit(owner,1)),403);
  for(var manager:List.of(admin,api.memberById(12),api.memberById(9),api.memberById(10))){
   check(Boolean.TRUE.equals(project(manager,1).get("can_confirm_quantities")),"management can verify another owner's project");
  }
  check(Boolean.TRUE.equals(project(owner,1).get("can_confirm_quantities")),"owner retains confirmation");
  check(Boolean.FALSE.equals(project(executor,1).get("can_confirm_quantities")),"executor cannot confirm");
  var adminReview=prepare(admin,1);
  for(var person:List.of(executor,outsider,api.memberById(8),api.memberById(6),api.memberById(11))){
   rejected(person,prepareBody(owner,1),403);
   rejected(person,second(1,adminReview),403);
  }
  rejected(api.memberById(9),second(1,adminReview),409);
  rejected(owner,second(1,adminReview),409);
  check("6".equals(total(1))&&!confirmed(1),"confirmation steps cannot be shared across people");
  
  rejected(owner,map("action","project.quantities.confirm","id",1,"expected_version",obj(project(owner,1).get("quantity_check")).get("version"),"acknowledge_difference",true),409);
  var review=prepare(owner,1);check(Boolean.TRUE.equals(review.get("mismatch"))&&"-2".equals(review.get("difference")),"first confirmation reports exact mismatch");
  check("6".equals(total(1))&&!confirmed(1),"first confirmation changes neither project quantity nor final confirmation");
  write(owner,map("action","task.save","task",draft("QA-A",4,"6")));check("6".equals(total(1))&&"10".equals(allocated(1)),"daily task changes preserve declared quantity");
  rejected(owner,second(1,review),409);review=prepare(owner,1);var noAck=second(1,review);noAck.put("acknowledge_difference",false);rejected(owner,noAck,400);
  write(owner,second(1,review));check("10".equals(total(1))&&confirmed(1),"only second confirmation updates declared total and signs");rejected(owner,second(1,review),409);
  check(rows(project(owner,1),"quantity_history").size()==1,"confirmed difference has an audit record");
  var expires=prepare(owner,1);try(var db=new WorkDb(url)){db.update("UPDATE work_quantity_review_challenges SET expires_at='2000-01-01T00:00:00Z' WHERE project_id=1 AND consumed_at=''");}rejected(owner,second(1,expires),409);
  var changed=edit(owner,1);changed.put("project_tasks",tasks(1).stream().map(t->{var r=new LinkedHashMap<>(t);if(WorkRules.id(t.get("assignee_id"))==3)r.put("quantity","5");return r;}).toList());write(owner,map("action","project.save","project",changed));
  check("10".equals(total(1))&&"11".equals(allocated(1))&&!confirmed(1),"task edit warns without replacing declared total");
  check(rows(read(executor),"tasks").size()==1,"employee execution scope remains own tasks");
  var ownPerf=write(executor,map("action","performance.read"));check(rows(ownPerf,"members").size()==1&&rows(ownPerf,"tasks").size()==1,"employee performance contains self only");
  for(var actor:List.of(executor,owner,api.memberById(9),api.memberById(6),api.memberById(11)))rejected(actor,map("action","performance.read","member_id",4),403);
  check(rows(write(api.memberById(10),map("action","performance.read")),"members").size()==12,"coordinator can see all performance records");
  check(rows(write(admin,map("action","performance.read","member_id",3)),"members").size()==1,"administrator can query selected member");
  var wrong=edit(owner,1);wrong.put("total_count","99");write(owner,map("action","project.save","project",wrong));
  for(var task:tasks(1)){write(api.memberById(WorkRules.id(task.get("assignee_id"))),map("action","task.submit","id",task.get("id")));write(owner,map("action","task.review","id",task.get("id"),"decision","approve"));}
  write(owner,map("action","project.link","id",1,"link","https://example.com/preview"));rejected(admin,map("action","project.complete","id",1),409);
  confirm(admin,1);check("11".equals(total(1))&&confirmed(1),"admin can accept the correct sum for another owner");
  check("QA1".equals(obj(project(owner,1).get("quantity_check")).get("checked_by")),"owner sees actual manager after refresh");
  write(admin,map("action","project.complete","id",1));check("已完成".equals(project(owner,1).get("status")),"final project archive still requires completed review and quantity confirmation");
  var correction=edit(owner,1);var first=tasks(1).stream().filter(t->WorkRules.id(t.get("assignee_id"))==3).findFirst().orElseThrow();long taskId=WorkRules.id(first.get("id"));
  correction.put("project_tasks",tasks(1).stream().map(t->{var r=new LinkedHashMap<>(t);if(WorkRules.id(t.get("id"))==taskId){r.put("title","历史数量补正");r.put("quantity","7");r.put("assignee_id",4);r.put("assignee_ids",List.of());r.put("due_at","2026-10-30T18:00");}return r;}).toList());write(owner,map("action","project.save","project",correction));
  check("11".equals(total(1))&&"13".equals(allocated(1))&&!confirmed(1)&&tasks(1).stream().allMatch(t->"已完成".equals(t.get("status"))),"completed corrections preserve archive state and require new quantity confirmation");
  var removal=edit(owner,1);removal.put("project_tasks",tasks(1).stream().filter(t->WorkRules.id(t.get("id"))!=taskId).toList());removal.put("deleted_task_ids",List.of(taskId));write(owner,map("action","project.save","project",removal));
  check("11".equals(total(1))&&"6".equals(allocated(1)),"deletion only changes task sum");var archive=rows(project(owner,1),"deleted_tasks").get(0);
  rejected(executor,map("action","project.task.restore","id",archive.get("archive_id")),403);write(owner,map("action","project.task.restore","id",archive.get("archive_id")));check("13".equals(allocated(1))&&"11".equals(total(1)),"restore does not silently rewrite declared quantity");confirm(api.memberById(9),1);
  check(confirmed(1)&&"QA9".equals(rows(project(owner,1),"quantity_history").get(0).get("actor_name")),"supervisor can verify archived corrections");
  var empty=edit(owner,1);empty.put("project_tasks",List.of());empty.put("deleted_task_ids",tasks(1).stream().map(t->t.get("id")).toList());write(owner,map("action","project.save","project",empty));check("13".equals(total(1))&&"0".equals(allocated(1)),"deleting last task preserves declared count and exposes zero task sum");
  for(var row:rows(project(owner,1),"deleted_tasks"))write(owner,map("action","project.task.restore","id",row.get("archive_id")));check(!confirmed(1),"restoring identical data cannot resurrect previous confirmation");
  var groupProject=map("code","QA-B","name","共同任务","owner_id",5,"reviewer_id",8,"priority","中","status","进行中","total_count","10","start_date","2026-10-26");long sharedProjectId=WorkRules.id(write(admin,map("action","project.save","project",groupProject)).get("saved_project_id"));
  var shared=draft("QA-B",6,"10");shared.put("assignee_emails",List.of("qa6@example.com","qa7@example.com"));shared.put("assignee_quantities",map("6","7","7","3"));write(outsider,map("action","task.save","task",shared));
  check(tasks(sharedProjectId).size()==2&&"10".equals(allocated(sharedProjectId)),"online team creates individual tasks with personal quantities, no multiplied totals");
  var online6=tasks(sharedProjectId).stream().filter(t->WorkRules.id(t.get("assignee_id"))==6).findFirst().orElseThrow();
  var online7=tasks(sharedProjectId).stream().filter(t->WorkRules.id(t.get("assignee_id"))==7).findFirst().orElseThrow();
  check("7".equals(online6.get("quantity"))&&"3".equals(online7.get("quantity"))&&!WorkRules.isSharedTask(online6),"online quantities stay separate");
  try(var db=new WorkDb(url)){db.update("DELETE FROM work_tasks WHERE id=?",online7.get("id"));db.update("UPDATE work_tasks SET quantity='10',assignee_ids='[6,7]',assignee_quantities=? WHERE id=?",WorkRules.json(map("6","7")),online6.get("id"));}
  var team=tasks(sharedProjectId).get(0);
  write(api.memberById(6),map("action","task.submit","id",team.get("id")));write(outsider,map("action","task.review","id",team.get("id"),"decision","approve"));rejected(outsider,prepareBody(outsider,sharedProjectId),400);
  rejected(outsider,map("action","task.split","id",team.get("id"),"expected_version",tasks(sharedProjectId).get(0).get("split_version")),400);
  check(tasks(sharedProjectId).size()==1,"incomplete personal counts never split or duplicate amounts");
  write(outsider,map("action","task.quantities","id",team.get("id"),"expected_quantities",map("6",7),"quantities",map("6","7","7","3")));confirm(outsider,sharedProjectId);
  var teamPerf=write(api.memberById(6),map("action","performance.read"));check(rows(teamPerf,"members").size()==1&&rows(teamPerf,"tasks").size()==1&&!obj(rows(teamPerf,"tasks").get(0).get("assignee_quantities")).containsKey("7"),"online member performance redacts co-worker quantities");
  var reviewPerf=write(api.memberById(8),map("action","performance.read"));check(rows(reviewPerf,"tasks").isEmpty()&&rows(reviewPerf,"projects").size()==2,"reviewer receives own review projects without other execution performance");
  var before=total(1);var cross=edit(owner,1);cross.put("deleted_task_ids",List.of(team.get("id")));rejected(owner,map("action","project.save","project",cross),403);check(before.equals(total(1))&&tasks(sharedProjectId).size()==1,"cross-project deletion rolls back");
  var splitBody=map("action","task.split","id",team.get("id"),"expected_version",tasks(sharedProjectId).get(0).get("split_version"));
  rejected(owner,splitBody,403);
  rejected(outsider,map("action","task.split","id",team.get("id"),"expected_version","stale"),409);
  write(outsider,splitBody);
  var splitRows=tasks(sharedProjectId);check(splitRows.size()==2&&splitRows.stream().noneMatch(WorkRules::isSharedTask)&&"10".equals(allocated(sharedProjectId)),"legacy split preserves total without duplicated work");
  check(splitRows.stream().allMatch(t->"已完成".equals(t.get("status"))&&!WorkRules.str(t.get("reviewed_at")).isBlank()),"legacy split preserves completion and reviewer history");
  check(!confirmed(sharedProjectId),"structural split requires quantity recheck");
  rejected(owner,prepareBody(outsider,sharedProjectId),403);
  confirm(api.memberById(10),sharedProjectId);
  check(confirmed(sharedProjectId)&&"QA10".equals(obj(project(outsider,sharedProjectId).get("quantity_check")).get("checked_by")),"coordinator can verify other projects");
  System.out.println("PASS: management and project owners, restricted roles, same-actor steps, audit signer and archive");
  rejected(outsider,splitBody,409);check(tasks(sharedProjectId).size()==2,"repeat split cannot duplicate tasks");
  var splitPerf=write(api.memberById(6),map("action","performance.read"));check(rows(splitPerf,"tasks").size()==1&&"7".equals(rows(splitPerf,"tasks").get(0).get("quantity")),"member sees only personal split amount");
  try(var db=new WorkDb(url)){check(db.one("SELECT id FROM work_task_splits WHERE original_task_id=?",team.get("id"))!=null,"original group snapshot retained for audit");}
  var secondAdmin=api.memberById(12);check(rows(read(admin),"projects").equals(rows(read(secondAdmin),"projects")),"administrators see identical management data");
  // Urgency never controls performance; follow-up work remains operable on archived projects.
  var legacy=tasks(1).get(0);check("normal".equals(legacy.get("task_kind")),"migration keeps old ordinary task type");
  var originalTotal=allocated(1);
  var revision=draft("QA-A",3,"5");revision.put("task_kind","revision");revision.put("is_urgent",true);revision.put("title","客户临时修改");revision.put("notes","调整颜色");
  write(owner,map("action","task.save","task",revision));var mod=tasks(1).get(0);
  check("revision".equals(mod.get("task_kind"))&&WorkRules.id(mod.get("performance_excluded"))==1&&WorkRules.truthy(mod.get("is_urgent")),"linked urgent revision excluded from performance");
  check(originalTotal.equals(allocated(1)),"revision does not inflate project repair quantities");
  write(owner,map("action","task.progress","id",mod.get("id"),"expected_version",mod.get("progress_version"),"progress",50));
  write(executor,map("action","task.submit","id",mod.get("id")));write(owner,map("action","task.review","id",mod.get("id"),"decision","reject","note","再调整"));
  write(executor,map("action","task.submit","id",mod.get("id")));write(owner,map("action","task.review","id",mod.get("id"),"decision","approve"));
  write(owner,map("action","task.recall","id",mod.get("id"),"reason","误点找回"));
  check("已完成".equals(project(owner,1).get("status")),"follow-up workflow retains original archived project");
  var extra=draft("QA-A",3,"2");extra.put("task_kind","rework");extra.put("is_urgent",true);extra.put("scheduled_at","2026-12-03T09:00");
  write(api.memberById(9),map("action","task.save","task",extra));var extraTask=tasks(1).get(0);
  check("rework".equals(extraTask.get("task_kind"))&&WorkRules.id(extraTask.get("performance_excluded"))==0&&WorkRules.truthy(extraTask.get("is_urgent")),"urgent rework included and urgency preserved");
  check("2026-12".equals(WorkRules.str(extraTask.get("scheduled_at")).substring(0,7)),"extra work retains new start month");
  check("2".equals(project(owner,1).get("rework_total")),"extra quantity shown separately");
  var ordinary=draft("QA-B",3,"1");ordinary.put("is_urgent",true);write(outsider,map("action","task.save","task",ordinary));
  check(WorkRules.id(tasks(sharedProjectId).get(0).get("performance_excluded"))==0&&"normal".equals(tasks(sharedProjectId).get(0).get("task_kind")),"ordinary urgent work still enters performance");
  var invalid=draft("QA-B",3,"1");invalid.put("task_kind","other");rejected(outsider,map("action","task.save","task",invalid),400);
  rejected(owner,map("action","task.save","task",draft("QA-A",3,"1")),409);
  var changeKind=edit(owner,1);changeKind.put("project_tasks",tasks(1).stream().map(t->{var r=new LinkedHashMap<>(t);if(WorkRules.id(t.get("id"))==WorkRules.id(extraTask.get("id")))r.put("task_kind","revision");return r;}).toList());
  write(owner,map("action","project.save","project",changeKind));
  check(WorkRules.id(tasks(1).stream().filter(t->t.get("id").equals(extraTask.get("id"))).findFirst().orElseThrow().get("performance_excluded"))==1,"owner can explicitly correct task type and performance updates");
  var noQty=map("code","QA-C","name","统筹建档","owner_id",2,"reviewer_id",8,"priority","中","status","待开始","total_count","");rejected(owner,map("action","project.save","project",noQty),403);rejected(api.memberById(9),map("action","project.save","project",noQty),403);write(api.memberById(10),map("action","project.save","project",noQty));
  try(var db=new WorkDb(url)){db.update("UPDATE work_members SET active=0 WHERE id=4");}var history=edit(owner,1);history.put("notes","历史人员保留");write(owner,map("action","project.save","project",history));
  check(!WorkRules.canReview(owner,map("assignee_id",2),project(owner,1))&&"".equals(project(api.memberById(6),sharedProjectId).get("final_date")),"self-review and Final restrictions remain");
  write(admin,map("action","member.resetPassword","id",8,"password","qa-only-disposable-password"));
  var auth=new WorkAuthService(url,false);var controller=new WorkAuthController(auth);
  var request=(jakarta.servlet.http.HttpServletRequest)java.lang.reflect.Proxy.newProxyInstance(WorkLocalRegression.class.getClassLoader(),new Class<?>[]{jakarta.servlet.http.HttpServletRequest.class},(proxy,method,parameters)->method.getName().equals("getRemoteAddr")?"127.0.0.1":null);
  String returnPath="/?task="+mod.get("id");
  check(controller.loginPage(returnPath).contains("name=\"next\" value=\""+returnPath+"\""),"login form retains task destination");
  var failed=controller.login("qa8@example.com","wrong-qa-password",returnPath,request);
  check(failed.getStatusCode().value()==401&&failed.getBody().contains("name=\"next\" value=\""+returnPath+"\""),"failed login retains task destination");
  var login=controller.login("qa8@example.com","qa-only-disposable-password",returnPath,request);
  check(login.getStatusCode().value()==303&&returnPath.equals(login.getHeaders().getFirst("Location")),"successful real auth returns to exact task ID");
  for(String target:List.of("https://outside.invalid/","//outside.invalid/","/admin","/?task=1&next=https://outside.invalid/","/?task=1\\r\\nLocation: https://outside.invalid/"))
   check("/".equals(WorkTaskLinks.destination(target)),"unsafe login destination rejected");
  check(rows(read(outsider),"tasks").stream().noneMatch(t->t.get("id").equals(mod.get("id"))),"task link cannot expose a task outside viewer permissions");
  // Project allocation follows the current internal owner ID, including newly added personnel.
  long auditProjectId=WorkRules.id(rows(read(admin),"projects").stream().filter(p->"QA-C".equals(p.get("code"))).findFirst().orElseThrow().get("id"));
  try(var db=new WorkDb(url)){db.update("INSERT INTO work_members(id,name,email,role,active) VALUES(1001,'新内部员工','new-internal@example.com','employee',1)");}
  long previousOwner=2;
  for(long memberId:List.of(3L,8L,1001L,9L)){
   var reassignment=edit(admin,auditProjectId);reassignment.put("owner_id",memberId);
   write(admin,map("action","project.save","project",reassignment));
   var current=api.memberById(memberId);check(Boolean.TRUE.equals(project(current,auditProjectId).get("can_allocate")),"any assigned active internal member obtains project allocation permission");
   var draftTask=draft("QA-C",3,"1");draftTask.put("owner_id",memberId);
   write(current,map("action","task.save","task",draftTask));
   var ownedEdit=edit(current,auditProjectId);ownedEdit.put("notes","负责人实际编辑验证");
   write(current,map("action","project.save","project",ownedEdit));
   rejected(api.memberById(previousOwner),map("action","project.save","project",edit(admin,auditProjectId)),403);
   rejected(api.memberById(previousOwner),map("action","task.save","task",draft("QA-C",3,"1")),403);
   previousOwner=memberId;
  }
  check(!WorkRules.canAllocate(api.memberById(6),map("owner_id",6))&&!WorkRules.canAllocate(api.memberById(11),map("owner_id",11)),"online and vendor assignment does not grant internal project owner privileges");
  check(WorkAuthService.SESSION_SECONDS==2592000,"login lifetime is exactly 30 days");
  check(auth.cookie("qa-token",false).contains("Max-Age=2592000")&&auth.cookie("",true).contains("Max-Age=0"),"browser cookie matches lifetime and logout clears it");
  var secureAuth=new WorkAuthService(url,true);check(secureAuth.cookie("qa-token",false).contains(" Secure;")&&secureAuth.cookie("qa-token",false).contains("HttpOnly; SameSite=Strict; Path=/"),"production cookie protections retained");
  long beforeLogin=java.time.Instant.now().getEpochSecond();String sessionToken=auth.login("qa8@example.com","qa-only-disposable-password");check(sessionToken!=null,"synthetic auth login succeeds");
  try(var db=new WorkDb(url)){
   long sessionExpiry=WorkRules.id(db.one("SELECT expires FROM lan_sessions WHERE hash=?",WorkAuthService.sha256(sessionToken)).get("expires"));
   check(sessionExpiry>=beforeLogin+2592000&&sessionExpiry<=java.time.Instant.now().getEpochSecond()+2592000,"server expiry matches 30-day cookie");
   db.update("UPDATE lan_sessions SET expires=? WHERE hash=?",java.time.Instant.now().getEpochSecond()+86400,WorkAuthService.sha256(sessionToken));
  }
  check(auth.sessionMember(sessionToken)!=null,"session remains valid beyond old 8-hour limit");
  try(var db=new WorkDb(url)){db.update("UPDATE work_members SET active=0 WHERE id=8");}check(auth.sessionMember(sessionToken)==null,"disabled member cannot use unexpired session");
  try(var db=new WorkDb(url)){db.update("UPDATE work_members SET active=1 WHERE id=8");}
  auth.logout(sessionToken);check(auth.sessionMember(sessionToken)==null,"logout revokes session immediately");
  sessionToken=auth.login("qa8@example.com","qa-only-disposable-password");auth.resetPassword(8,"qa-only-disposable-password");check(auth.sessionMember(sessionToken)==null,"password reset revokes 30-day session");
  sessionToken=auth.login("qa8@example.com","qa-only-disposable-password");
  try(var db=new WorkDb(url)){db.update("UPDATE lan_sessions SET expires=? WHERE hash=?",java.time.Instant.now().getEpochSecond()-1,WorkAuthService.sha256(sessionToken));}
  check(auth.sessionMember(sessionToken)==null,"expired session is rejected");
  System.out.println("PASS: arbitrary internal project owners, reassignment revocation and 30-day login expiry/cookies/logout/disable/reset");
  System.out.println("PASS: blank intake, independent declared/task totals, enforced two-step owner confirmation, exact mismatch/audit, expiry/stale/replay guards, daily review, archived corrections, deletion/recovery, performance privacy and admin/coordinator access");
 }
}
