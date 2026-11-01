package com.ohcolours.work;

import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Explicitly split legacy shared tasks, preserving amounts, IDs, review state and an audit snapshot. */
public final class WorkTaskSplit {
 private WorkTaskSplit(){}
 public static void split(WorkDb db,Map<String,Object> actor,long id,Object expected)throws SQLException{
  var task=db.one("SELECT * FROM work_tasks WHERE id=?",id);
  if(task==null)throw WorkHttp.fail("任务不存在",404);
  var project=db.one("SELECT * FROM work_projects WHERE id=?",task.get("project_id"));
  if(!WorkRules.canAllocate(actor,project))throw WorkHttp.fail("仅项目负责人或管理人员可拆分任务",403);
  if(!WorkRules.isSharedTask(task))throw WorkHttp.fail("已经是个人任务，请刷新查看",409);
  if(expected==null||!WorkRules.str(expected).equals(WorkRules.amendmentVersion(task)))throw WorkHttp.fail("任务已更新，请刷新后重新拆分",409);
  WorkQuantity.shared(task);
  var ids=WorkRules.taskAssigneeIds(task);
  var quantities=WorkQuantity.quantities(task.get("assignee_quantities"));
  List<Map<String,Object>> people=new ArrayList<>();
  for(long memberId:ids){var person=db.one("SELECT * FROM work_members WHERE id=?",memberId);if(person==null)throw WorkHttp.fail("历史执行人员不存在，请先核对人员",409);people.add(person);}
  db.update("CREATE TABLE IF NOT EXISTS work_task_splits(id INTEGER PRIMARY KEY AUTOINCREMENT,original_task_id INTEGER NOT NULL,original_json TEXT NOT NULL,result_json TEXT NOT NULL,actor_id INTEGER NOT NULL,created_at TEXT NOT NULL)");
  List<String> columns=new ArrayList<>();
  for(var column:db.query("PRAGMA table_info(work_tasks)")){String name=WorkRules.str(column.get("name"));if(!name.matches("[a-z_]+"))throw WorkHttp.fail("任务字段格式错误");if(!name.equals("id"))columns.add(name);}
  List<Map<String,Object>> results=new ArrayList<>();
  for(int index=0;index<ids.size();index++){
   long memberId=ids.get(index);var person=people.get(index);var record=new LinkedHashMap<>(task);
   record.put("quantity",quantities.get(String.valueOf(memberId)).toPlainString());record.put("assignee_id",memberId);record.put("assignee_ids","[]");record.put("assignee_quantities","{}");record.put("assignee_name",person.get("name"));record.put("assignee_email",person.get("email"));
   long next=id;
   if(index==0){db.update("UPDATE work_tasks SET quantity=?,assignee_id=?,assignee_ids='[]',assignee_quantities='{}',assignee_name=?,assignee_email=? WHERE id=?",record.get("quantity"),memberId,person.get("name"),person.get("email"),id);}
   else{
    db.update("INSERT INTO work_tasks("+String.join(",",columns)+") VALUES("+String.join(",",columns.stream().map(c->"?").toList())+")",columns.stream().map(record::get).toArray());
    next=WorkRules.id(db.one("SELECT last_insert_rowid() id").get("id"));
    for(String history:List.of("work_review_recalls","work_task_amendments","work_task_assignment_changes","work_task_kind_changes","work_handovers"))copyHistory(db,history,id,next);
   }
   results.add(Map.of("task_id",next,"member_id",memberId,"quantity",record.get("quantity")));
  }
  db.update("INSERT INTO work_task_splits(original_task_id,original_json,result_json,actor_id,created_at) VALUES(?,?,?,?,?)",id,WorkRules.json(task),WorkRules.json(results),actor.get("id"),Instant.now().toString());
 }
 private static void copyHistory(WorkDb db,String table,long original,long next)throws SQLException{
  if(db.one("SELECT name FROM sqlite_master WHERE type='table' AND name=?",table)==null)return;
  var columns=db.query("PRAGMA table_info("+table+")").stream().map(c->WorkRules.str(c.get("name"))).filter(name->!name.equals("id")).toList();
  if(!columns.contains("task_id"))return;
  if(columns.stream().anyMatch(name->!name.matches("[a-z_]+")))throw WorkHttp.fail("历史字段格式错误");
  db.update("INSERT INTO "+table+"("+String.join(",",columns)+") SELECT "+String.join(",",columns.stream().map(name->name.equals("task_id")?"?":name).toList())+" FROM "+table+" WHERE task_id=?",next,original);
 }
}
