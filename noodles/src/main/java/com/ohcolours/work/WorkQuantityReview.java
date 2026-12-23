package com.ohcolours.work;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

/** Keep declared project quantities until an authorized reviewer completes two distinct confirmations. */
public final class WorkQuantityReview {
    private WorkQuantityReview() {}
    public record State(String signature,int taskCount) {}
    private static Object numeric(Object value){try{return WorkQuantity.number(value).stripTrailingZeros().toPlainString();}catch(WorkHttp invalid){return WorkRules.str(value);}}
    private static String hash(String value){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));}catch(Exception e){throw new IllegalStateException(e);}}
    public static String signature(WorkDb db,Map<String,Object> project)throws SQLException{
        List<Object> values=new ArrayList<>();values.add(project.get("id"));values.add(project.get("owner_id"));values.add(numeric(project.get("total_count")));
        for(var task:db.query("SELECT * FROM work_tasks WHERE project_id=? ORDER BY id",project.get("id"))){
            if(WorkRules.newTaskPerformanceExclusion(task)==1)continue;
            Map<String,Object> personal=new TreeMap<>();Object raw=WorkRules.parseJson(task.get("assignee_quantities"),Map.of());
            if(raw instanceof Map<?,?> quantities)quantities.forEach((id,quantity)->personal.put(String.valueOf(id),numeric(quantity)));
            values.add(List.of(task.get("id"),numeric(task.get("quantity")),WorkRules.taskAssigneeIds(task).stream().sorted().toList(),personal,WorkRules.str(task.get("scheduled_at"))));
        }
        return hash(WorkRules.json(values));
    }
    public static Map<Long,State> snapshot(WorkDb db)throws SQLException{
        Map<Long,State> states=new LinkedHashMap<>();for(var project:db.query("SELECT * FROM work_projects"))states.put(WorkRules.id(project.get("id")),new State(signature(db,project),(int)WorkRules.id(db.one("SELECT COUNT(*) n FROM work_tasks WHERE project_id=?",project.get("id")).get("n"))));return states;
    }
    /** Sync people and their task quantities, but NEVER overwrite the declared project total. */
    public static void aggregateChanged(WorkDb db,Map<Long,State> before)throws SQLException{
        for(var project:db.query("SELECT * FROM work_projects")){
            State previous=before.get(WorkRules.id(project.get("id")));var tasks=db.query("SELECT * FROM work_tasks WHERE project_id=? ORDER BY id",project.get("id"));
            if(previous!=null&&previous.signature().equals(signature(db,project)))continue;
            if(db.one("SELECT name FROM sqlite_master WHERE type='table' AND name='work_quantity_checks'")!=null)db.update("DELETE FROM work_quantity_checks WHERE project_id=?",project.get("id"));
            if(tasks.isEmpty()&&(previous==null||previous.taskCount()==0))continue;
            Map<Long,BigDecimal> quantities=new LinkedHashMap<>();boolean invalid=false;
            for(var task:tasks){
                if(WorkRules.newTaskPerformanceExclusion(task)==1)continue;
                try{WorkQuantity.number(task.get("quantity"));}catch(WorkHttp bad){invalid=true;break;}
                Object personal=WorkRules.parseJson(task.get("assignee_quantities"),Map.of());
                for(Long id:WorkRules.taskAssigneeIds(task)){
                    quantities.putIfAbsent(id,BigDecimal.ZERO);Object value=WorkRules.isSharedTask(task)&&personal instanceof Map<?,?> map?map.get(id.toString()):task.get("quantity");
                    if(value!=null&&!WorkRules.str(value).isBlank())try{quantities.merge(id,WorkQuantity.number(value),BigDecimal::add);}catch(WorkHttp bad){/* Owner must correct missing historical quantities before confirmation. */}
                }
            }
            if(invalid)continue;
            Map<String,String> plan=new LinkedHashMap<>();List<String> names=new ArrayList<>();
            for(var entry:quantities.entrySet()){plan.put(entry.getKey().toString(),entry.getValue().toPlainString());var member=db.one("SELECT name FROM work_members WHERE id=?",entry.getKey());names.add(member==null?"历史人员":WorkRules.str(member.get("name")));}
            db.update("UPDATE work_projects SET executor_ids=?,executor_quantities=?,executors=? WHERE id=?",WorkRules.json(new ArrayList<>(quantities.keySet())),WorkRules.json(plan),String.join("、",names),project.get("id"));
        }
    }
    private static void ensure(WorkDb db)throws SQLException{
        db.update("CREATE TABLE IF NOT EXISTS work_quantity_checks(project_id INTEGER PRIMARY KEY,signature TEXT NOT NULL,actor_id INTEGER NOT NULL,actor_name TEXT NOT NULL,checked_at TEXT NOT NULL)");
        db.update("CREATE TABLE IF NOT EXISTS work_quantity_review_challenges(token_hash TEXT PRIMARY KEY,project_id INTEGER NOT NULL,actor_id INTEGER NOT NULL,signature TEXT NOT NULL,expires_at TEXT NOT NULL,consumed_at TEXT NOT NULL DEFAULT '')");
        db.update("CREATE TABLE IF NOT EXISTS work_quantity_review_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,project_id INTEGER NOT NULL,actor_id INTEGER NOT NULL,actor_name TEXT NOT NULL,declared_total TEXT NOT NULL,task_total TEXT NOT NULL,difference TEXT NOT NULL,signature_before TEXT NOT NULL,signature_after TEXT NOT NULL,confirmed_at TEXT NOT NULL)");
    }
    public static Map<String,Object> status(WorkDb db,Map<String,Object> project)throws SQLException{
        String version=signature(db,project);Map<String,Object> saved=null;
        if(db.one("SELECT name FROM sqlite_master WHERE type='table' AND name='work_quantity_checks'")!=null)saved=db.one("SELECT * FROM work_quantity_checks WHERE project_id=?",project.get("id"));
        // The owner is part of the signature. Match the audit to the actual signer,
        // including managers who verified a project owned by someone else.
        boolean confirmed = saved != null && version.equals(saved.get("signature"))
                && db.one("SELECT name FROM sqlite_master WHERE type='table' AND name='work_quantity_review_audit'") != null
                && db.one("SELECT id FROM work_quantity_review_audit WHERE project_id=? AND actor_id=? AND signature_after=? AND confirmed_at=? LIMIT 1",
                        project.get("id"), saved.get("actor_id"), version, saved.get("checked_at")) != null;
        return Map.of("confirmed",confirmed,"version",version,"checked_at",confirmed?WorkRules.str(saved.get("checked_at")):"","checked_by",confirmed?WorkRules.str(saved.get("actor_name")):"");
    }
    public static List<Map<String,Object>> history(WorkDb db,Map<String,Object> project)throws SQLException{
        if(db.one("SELECT name FROM sqlite_master WHERE type='table' AND name='work_quantity_review_audit'")==null)return List.of();
        return db.query("SELECT actor_name,declared_total,task_total,difference,confirmed_at FROM work_quantity_review_audit WHERE project_id=? ORDER BY id DESC LIMIT 10",project.get("id"));
    }
    private static Map<String,Object> projectForReview(WorkDb db,Map<String,Object> me,Map<String,Object> body)throws SQLException{
        var project=db.one("SELECT * FROM work_projects WHERE id=?",WorkRules.id(body.get("id")));if(project==null)throw WorkHttp.fail("项目不存在",404);
        if(!WorkRules.canConfirmQuantities(me,project))throw WorkHttp.fail("仅管理人员或本项目负责人可核对数量",403);
        if(!signature(db,project).equals(body.get("expected_version")))throw WorkHttp.fail("项目张数或任务分配已变化，请重新核对",409);
        if(WorkRules.str(project.get("total_count")).isBlank())throw WorkHttp.fail("请先补填项目总张数并保存，再核对");
        WorkQuantity.number(project.get("total_count"));return project;
    }
    private static BigDecimal validatedTotal(WorkDb db,Map<String,Object> project)throws SQLException{
        var tasks=db.query("SELECT * FROM work_tasks WHERE project_id=?",project.get("id")).stream().filter(t->WorkRules.newTaskPerformanceExclusion(t)==0).toList();if(tasks.isEmpty())throw WorkHttp.fail("请先分配任务，再确认数量");
        BigDecimal total=BigDecimal.ZERO;
        for(var task:tasks){
            total=total.add(WorkQuantity.number(task.get("quantity")));if(WorkRules.taskAssigneeIds(task).isEmpty())throw WorkHttp.fail("有任务尚未指定执行人");
            for(Long id:WorkRules.taskAssigneeIds(task))if(db.one("SELECT id FROM work_members WHERE id=?",id)==null)throw WorkHttp.fail("任务执行人编号未匹配");
            WorkQuantity.shared(task);WorkAllocation.requireStart(WorkRules.str(task.get("scheduled_at")));
        }
        return total;
    }
    public static Map<String,Object> prepare(WorkDb db,Map<String,Object> me,Map<String,Object> body)throws SQLException{
        var project=projectForReview(db,me,body);BigDecimal total=validatedTotal(db,project),declared=WorkQuantity.number(project.get("total_count"));String version=signature(db,project);
        ensure(db);String token=UUID.randomUUID().toString(),expires=Instant.now().plusSeconds(900).toString();
        db.update("UPDATE work_quantity_review_challenges SET consumed_at=? WHERE project_id=? AND actor_id=? AND consumed_at=''",Instant.now().toString(),project.get("id"),me.get("id"));
        db.update("INSERT INTO work_quantity_review_challenges(token_hash,project_id,actor_id,signature,expires_at) VALUES(?,?,?,?,?)",hash(token),project.get("id"),me.get("id"),version,expires);
        return Map.of("token",token,"version",version,"project_id",project.get("id"),"project_total",declared.toPlainString(),"task_total",total.toPlainString(),"difference",total.subtract(declared).toPlainString(),"mismatch",declared.compareTo(total)!=0,"expires_at",expires);
    }
    public static void confirm(WorkDb db,Map<String,Object> me,Map<String,Object> body)throws SQLException{
        var project=projectForReview(db,me,body);ensure(db);String version=signature(db,project);
        var challenge=db.one("SELECT * FROM work_quantity_review_challenges WHERE token_hash=? AND project_id=? AND actor_id=? AND consumed_at=''",hash(WorkRules.str(body.get("review_token"))),project.get("id"),me.get("id"));
        if(challenge==null||!version.equals(challenge.get("signature"))||!Instant.parse(WorkRules.str(challenge.get("expires_at"))).isAfter(Instant.now()))throw WorkHttp.fail("请先完成第1次核对，再进行第2次确认；已变化或过期时需重新核对",409);
        if(!Boolean.TRUE.equals(body.get("acknowledge_difference")))throw WorkHttp.fail("请再次确认以任务合计更新项目总张数");
        BigDecimal total=validatedTotal(db,project),declared=WorkQuantity.number(project.get("total_count"));String now=Instant.now().toString();
        db.update("UPDATE work_projects SET total_count=? WHERE id=?",total.toPlainString(),project.get("id"));
        var updated=db.one("SELECT * FROM work_projects WHERE id=?",project.get("id"));String after=signature(db,updated);
        db.update("UPDATE work_quantity_review_challenges SET consumed_at=? WHERE project_id=? AND consumed_at=''",now,project.get("id"));
        db.update("INSERT INTO work_quantity_review_audit(project_id,actor_id,actor_name,declared_total,task_total,difference,signature_before,signature_after,confirmed_at) VALUES(?,?,?,?,?,?,?,?,?)",project.get("id"),me.get("id"),me.get("name"),declared.toPlainString(),total.toPlainString(),total.subtract(declared).toPlainString(),version,after,now);
        db.update("INSERT INTO work_quantity_checks(project_id,signature,actor_id,actor_name,checked_at) VALUES(?,?,?,?,?) ON CONFLICT(project_id) DO UPDATE SET signature=excluded.signature,actor_id=excluded.actor_id,actor_name=excluded.actor_name,checked_at=excluded.checked_at",project.get("id"),after,me.get("id"),me.get("name"),now);
    }
    public static void requireConfirmed(WorkDb db,Map<String,Object> project)throws SQLException{
        if(!Boolean.TRUE.equals(status(db,project).get("confirmed")))throw WorkHttp.fail("请先由管理人员或本项目负责人完成两次数量确认",409);
    }
}
