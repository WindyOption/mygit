package com.ohcolours.work;

import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Project-owner task removal keeps a restorable copy of the original task and its ID. */
public final class WorkTaskDeletion {
    private WorkTaskDeletion() {}
    public static boolean canDelete(Map<String,Object> me,Map<String,Object> task,Map<String,Object> project) {
        return WorkRules.hasRole(me,"admin")||WorkRules.owns(me,project)||(WorkRules.followUp(task)&&WorkRules.hasRole(me,"coordinator","supervisor"));
    }
    private static void ensure(WorkDb db)throws SQLException {
        db.update("CREATE TABLE IF NOT EXISTS work_deleted_tasks(id INTEGER PRIMARY KEY AUTOINCREMENT,task_id INTEGER NOT NULL,project_id INTEGER NOT NULL,data_json TEXT NOT NULL,actor_id INTEGER NOT NULL,deleted_at TEXT NOT NULL,restored_at TEXT NOT NULL DEFAULT '')");
    }
    public static void remove(WorkDb db,Map<String,Object> me,long id,long expectedProject)throws SQLException {
        var task=db.one("SELECT * FROM work_tasks WHERE id=?",id);
        if(task==null)throw WorkHttp.fail("任务不存在",404);
        if(expectedProject>0&&WorkRules.id(task.get("project_id"))!=expectedProject)throw WorkHttp.fail("不能删除其他项目的任务",403);
        var project=db.one("SELECT * FROM work_projects WHERE id=?",WorkRules.id(task.get("project_id")));
        if(!canDelete(me,task,project))throw WorkHttp.fail("仅项目负责人或有管理权限人员可删除此任务",403);
        ensure(db);
        db.update("INSERT INTO work_deleted_tasks(task_id,project_id,data_json,actor_id,deleted_at) VALUES(?,?,?,?,?)",id,WorkRules.id(task.get("project_id")),WorkRules.json(task),me.get("id"),Instant.now().toString());
        db.update("DELETE FROM work_tasks WHERE id=?",id);
    }
    public static List<Map<String,Object>> removed(WorkDb db,Map<String,Object> me,Map<String,Object> project)throws SQLException {
        if(!(WorkRules.hasRole(me,"admin")||WorkRules.owns(me,project)))return List.of();
        if(db.one("SELECT name FROM sqlite_master WHERE type='table' AND name='work_deleted_tasks'")==null)return List.of();
        List<Map<String,Object>> result=new ArrayList<>();
        for(var row:db.query("SELECT * FROM work_deleted_tasks WHERE project_id=? AND restored_at='' ORDER BY id DESC",project.get("id"))) {
            Object parsed=WorkRules.parseJson(row.get("data_json"),Map.of());
            if(parsed instanceof Map<?,?> data)result.add(Map.of("archive_id",row.get("id"),"task_id",row.get("task_id"),"title",WorkRules.str(data.get("title")),"assignee_name",WorkRules.str(data.get("assignee_name")),"quantity",WorkRules.str(data.get("quantity")),"deleted_at",row.get("deleted_at")));
        }
        return result;
    }
    public static void restore(WorkDb db,Map<String,Object> me,long archiveId)throws SQLException {
        ensure(db);
        var row=db.one("SELECT * FROM work_deleted_tasks WHERE id=? AND restored_at=''",archiveId);
        if(row==null)throw WorkHttp.fail("删除记录不存在或已经恢复",404);
        var project=db.one("SELECT * FROM work_projects WHERE id=?",row.get("project_id"));
        if(project==null)throw WorkHttp.fail("所属项目不存在，暂不能恢复",409);
        if(!(WorkRules.hasRole(me,"admin")||WorkRules.owns(me,project)))throw WorkHttp.fail("仅项目负责人或管理员可恢复任务",403);
        Object parsed=WorkRules.parseJson(row.get("data_json"),Map.of());
        if(!(parsed instanceof Map<?,?> data)||data.isEmpty())throw WorkHttp.fail("任务记录格式错误");
        if("已完成".equals(project.get("status"))&&!"已完成".equals(data.get("status"))&&"normal".equals(WorkRules.taskKind((Map<String,Object>)data)))throw WorkHttp.fail("不能向已归档项目恢复未完成任务",409);
        if(db.one("SELECT id FROM work_tasks WHERE id=?",row.get("task_id"))!=null)throw WorkHttp.fail("任务编号已存在，不能覆盖",409);
        List<String> columns=new ArrayList<>();List<Object> values=new ArrayList<>();
        for(var column:db.query("PRAGMA table_info(work_tasks)")) {
            String name=WorkRules.str(column.get("name"));
            if(!name.matches("[a-z_]+"))throw WorkHttp.fail("任务字段格式错误");
            if(data.containsKey(name)){columns.add(name);values.add(data.get(name));}
        }
        if(!data.containsKey("task_kind")){columns.add("task_kind");values.add(WorkRules.taskKind((Map<String,Object>)data));}
        db.update("INSERT INTO work_tasks("+String.join(",",columns)+") VALUES("+String.join(",",columns.stream().map(c->"?").toList())+")",values.toArray());
        db.update("UPDATE work_deleted_tasks SET restored_at=? WHERE id=?",Instant.now().toString(),archiveId);
    }
}
