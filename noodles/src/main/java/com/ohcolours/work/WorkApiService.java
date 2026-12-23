package com.ohcolours.work;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
public class WorkApiService {
    private static final org.slf4j.Logger LOG = org.slf4j.LoggerFactory.getLogger(WorkApiService.class);
    private static final ObjectMapper JSON = new ObjectMapper();
    private final String databaseUrl;
    private final WorkAuthService auth;

    public WorkApiService(@Value("${work.datasource.url}") String databaseUrl, WorkAuthService auth) {
        this.databaseUrl = databaseUrl;
        this.auth = auth;
    }

    public Map<String, Object> read(Map<String, Object> session, Map<String, Object> me) {
        try (WorkDb db = open()) {
            return view(db, session, me);
        } catch (WorkHttp http) {
            throw http;
        } catch (Exception exception) {
            LOG.error("Work data read failed", exception);
            throw new WorkHttp(503, "工作台数据暂不可用");
        }
    }

    public Map<String, Object> write(Map<String, Object> session, Map<String, Object> me, Map<String, Object> body) {
        try (WorkDb db = open()) {
            if("performance.read".equals(body.get("action")))return performanceView(db,session,me,WorkRules.id(body.get("member_id")));
            // Password reset owns a separate connection and transaction in WorkAuthService.
            boolean transactional = !"member.resetPassword".equals(body.get("action"));
            if (transactional) db.begin();
            boolean quantitiesChanged = Set.of("project.save","task.save","task.delete","task.amend","task.quantities","task.split","member.handover","project.task.restore").contains(WorkRules.str(body.get("action")));
            Map<Long,WorkQuantityReview.State> before = quantitiesChanged ? WorkQuantityReview.snapshot(db) : Map.of();
            Map<String,Object> review=null;
            if("project.quantities.prepare".equals(body.get("action")))review=WorkQuantityReview.prepare(db,me,body);
            else apply(db, me, body);
            if (quantitiesChanged) WorkQuantityReview.aggregateChanged(db, before);
            if (transactional) db.commit();
            var result=view(db, session, me);
            if(review!=null)result.put("quantity_review",review);
            if("project.save".equals(body.get("action"))){
                var saved=db.one("SELECT id FROM work_projects WHERE code=?",map(body.get("project")).get("code"));
                if(saved!=null)result.put("saved_project_id",saved.get("id"));
            }
            return result;
        } catch (WorkHttp http) {
            throw http;
        } catch (IllegalArgumentException exception) {
            throw WorkHttp.fail(exception.getMessage());
        } catch (Exception exception) {
            LOG.error("Work data write failed for action {}", body.get("action"), exception);
            throw new WorkHttp(503, "工作台数据暂不可用");
        }
    }

    public Map<String, Object> memberById(long id) {
        try (WorkDb db = open()) {
            return db.one("SELECT * FROM work_members WHERE id=? AND active=1", id);
        } catch (SQLException exception) {
            throw new WorkHttp(503, "工作台数据暂不可用");
        }
    }

    /** Performance access is independent of task allocation / project-owner privileges. */
    @SuppressWarnings("unchecked")
    private Map<String,Object> performanceView(WorkDb db,Map<String,Object> session,Map<String,Object> me,long requestedId)throws SQLException{
        boolean all=WorkRules.hasRole(me,"admin","coordinator");long personId=requestedId==0?WorkRules.id(me.get("id")):requestedId;
        if(!all&&personId!=WorkRules.id(me.get("id")))throw WorkHttp.fail("仅管理员和项目统筹可查看他人绩效",403);
        Map<String,Object> data=view(db,session,me);
        if(all&&requestedId==0)return data;
        Snapshot raw=snapshot(db);var person=raw.members.stream().filter(m->WorkRules.id(m.get("id"))==personId).findFirst().orElseThrow(()->WorkHttp.fail("人员不存在",404));
        List<Map<String,Object>> ownTasks=new ArrayList<>();Set<Long> projectIds=new LinkedHashSet<>(),reviewIds=new LinkedHashSet<>();
        if(WorkRules.hasRole(person,"reviewer","admin"))for(var project:raw.projects){
            if(WorkRules.id(project.get("reviewer_id"))==personId||raw.tasks.stream().anyMatch(t->WorkRules.id(t.get("project_id"))==WorkRules.id(project.get("id"))&&WorkRules.reviewerId(t,project)==personId))reviewIds.add(WorkRules.id(project.get("id")));
        }
        for(var task:(List<Map<String,Object>>)data.get("tasks"))if(WorkRules.taskAssigneeIds(task).contains(personId)){
            var item=new LinkedHashMap<String,Object>(task);projectIds.add(WorkRules.id(task.get("project_id")));
            if(!all){item.put("assignee_email",person.get("email"));item.put("assignee_emails",List.of(person.get("email")));}
            if(!all&&WorkRules.isSharedTask(task)){
                Object quantities=task.get("assignee_quantities");if(quantities instanceof String)quantities=WorkRules.parseJson(quantities,Map.of());
                Object own=quantities instanceof Map<?,?> values?values.get(String.valueOf(personId)):null;
                item.put("assignee_quantities",own==null?Map.of():Map.of(String.valueOf(personId),own));item.put("assignee_ids",List.of(personId));item.put("assignee_id",personId);item.put("assignee_name",person.get("name"));item.put("assignee_members",List.of(Map.of("id",personId,"name",person.get("name"))));item.put("quantity","");
            }
            ownTasks.add(item);
        }
        List<Map<String,Object>> ownProjects=new ArrayList<>();
        for(var project:(List<Map<String,Object>>)data.get("projects"))if(projectIds.contains(WorkRules.id(project.get("id")))||reviewIds.contains(WorkRules.id(project.get("id")))){
            var item=new LinkedHashMap<String,Object>(project);if(reviewIds.contains(WorkRules.id(project.get("id"))))item.put("performance_review_assignee_id",personId);
            if(!all){item.put("executor_quantities",Map.of());item.put("quantity_history",List.of());item.put("deleted_tasks",List.of());}
            ownProjects.add(item);
        }
        data.put("members",List.of(person));data.put("tasks",ownTasks);data.put("projects",ownProjects);return data;
    }

    private Map<String, Object> view(WorkDb db, Map<String, Object> session, Map<String, Object> me) throws SQLException {
        Snapshot all = snapshot(db);
        List<Map<String, Object>> recalls = db.query("SELECT * FROM work_review_recalls ORDER BY id DESC");
        List<Map<String, Object>> tasks = new ArrayList<>();
        for (Map<String, Object> task : all.tasks) {
            Map<String, Object> project = projectByCode(all.projects, WorkRules.str(task.get("project_code")));
            if (!WorkRules.canSeeTask(me, task, project)) {
                continue;
            }
            Map<String, Object> reviewer = memberById(all.members, WorkRules.reviewerId(task, project));
            String reviewerName = "未指定";
            if (reviewer != null) {
                reviewerName = WorkRules.str(reviewer.get("name"));
                if (WorkRules.id(reviewer.get("active")) != 1) {
                    reviewerName += "（已停用）";
                } else if (!WorkRules.hasRole(reviewer, "admin", "reviewer")) {
                    reviewerName += "（无审图权限）";
                }
            }
            Map<String, Object> row = new LinkedHashMap<>(task);
            row.put("effective_reviewer_name", reviewerName);
            row.put("review_planned_at", text(task.get("due_at")).isBlank() && project != null ? text(project.get("draft_date")) : text(task.get("due_at")));
            row.put("is_review_assigned", WorkRules.hasRole(me, "admin", "reviewer") && !WorkRules.assigned(me, task) && WorkRules.reviewerId(task, project) == WorkRules.id(me.get("id")));
            row.put("can_manage_quantities", WorkRules.isSharedTask(task) && (WorkRules.canAllocate(me) || WorkRules.owns(me, project)));
            row.put("assignee_members", assigneeMembers(task, all.members));
            row.put("can_edit_task", WorkRules.canAllocate(me, project));
            row.put("can_delete_task", WorkTaskDeletion.canDelete(me,task,project));
            row.put("can_manage_rework", WorkRules.truthy(task.get("is_rework")) && WorkRules.hasRole(me, "admin", "coordinator", "supervisor"));
            row.put("can_update_progress", !"已完成".equals(task.get("status")) && (WorkRules.projectTaskOpen(task, project)) && WorkRules.canUpdateTaskProgress(me, task, project));
            row.put("can_edit_urgent", WorkRules.truthy(task.get("is_urgent")) && WorkRules.canAllocate(me, project) && (WorkRules.projectTaskOpen(task, project)));
            row.put("can_delete_urgent", WorkRules.truthy(task.get("is_urgent")) && WorkRules.hasRole(me, "admin"));
            row.put("recall_history", recalls.stream().filter(item -> WorkRules.id(item.get("task_id")) == WorkRules.id(task.get("id"))).toList());
            row.put("can_recall", (WorkRules.projectTaskOpen(task, project)) && "已完成".equals(task.get("status")) && !text(task.get("reviewed_at")).isBlank() && WorkRules.canReview(me, task, project));
            row.put("can_submit", (WorkRules.projectTaskOpen(task, project)) && WorkRules.canSubmit(me, task, project));
            row.put("can_review", (WorkRules.projectTaskOpen(task, project)) && WorkRules.canReview(me, task, project));
            tasks.add(row);
        }
        List<Map<String, Object>> projects = new ArrayList<>();
        for (Map<String, Object> project : all.projects) {
            if (!WorkRules.canSeeProject(me, project, all.tasks)) {
                continue;
            }
            Map<String, Object> row = new LinkedHashMap<>(project);
            boolean seeFinal = WorkRules.canSeeFinal(me, project);
            if (!seeFinal) {
                row.put("final_date", "");
            }
            row.put("can_see_final", seeFinal);
            row.put("can_link", WorkRules.canLink(me, project, all.tasks));
            row.put("can_allocate", WorkRules.canAllocate(me, project));
            row.put("allocation_version", WorkAllocation.version(db, project));
            row.put("quantity_check", WorkQuantityReview.status(db, project));
            row.put("quantity_history",WorkRules.canAllocate(me,project)?WorkQuantityReview.history(db,project):List.of());
            row.put("can_confirm_quantities", WorkRules.canConfirmQuantities(me, project));
            row.put("can_delete_tasks", WorkRules.hasRole(me,"admin")||WorkRules.owns(me,project));
            row.put("deleted_tasks", WorkTaskDeletion.removed(db,me,project));
            row.put("draft_due_soon", deadlineSoon(project.get("draft_date"), project));
            row.put("final_due_soon", deadlineSoon(project.get("final_date"), project));
            var projectTasks = all.tasks.stream().filter(t -> WorkRules.id(t.get("project_id")) == WorkRules.id(project.get("id")) && WorkRules.newTaskPerformanceExclusion(t)==0).toList();
            row.put("revision_task_count",all.tasks.stream().filter(t->WorkRules.id(t.get("project_id"))==WorkRules.id(project.get("id"))&&"revision".equals(WorkRules.taskKind(t))).count());
            row.put("rework_total",projectTasks.stream().filter(t->"rework".equals(WorkRules.taskKind(t))).map(t->{try{return WorkQuantity.number(t.get("quantity"));}catch(WorkHttp e){return java.math.BigDecimal.ZERO;}}).reduce(java.math.BigDecimal.ZERO,java.math.BigDecimal::add).toPlainString());
            try {
                var sum=projectTasks.stream().map(t->WorkQuantity.number(t.get("quantity"))).reduce(java.math.BigDecimal.ZERO,java.math.BigDecimal::add);
                row.put("allocated_total",sum.toPlainString());
                if(text(project.get("total_count")).isBlank()){
                    row.put("quantity_balanced",false);row.put("quantity_warning","项目总张数未填写，请补填后核对");
                }else{
                    var target=WorkQuantity.number(project.get("total_count"));var difference=sum.subtract(target);
                    row.put("quantity_balanced",difference.signum()==0);row.put("quantity_difference",difference.toPlainString());
                    row.put("quantity_warning",difference.signum()==0?"":"任务合计 "+sum.toPlainString()+" 张，比项目登记"+(difference.signum()>0?"多 ":"少 ")+difference.abs().toPlainString()+" 张，待二次确认");
                }
            }catch(WorkHttp invalid){row.put("quantity_balanced",false);row.putIfAbsent("allocated_total","待补正历史数量");row.put("quantity_warning","数量格式待补正");}
            projects.add(row);
        }
        List<Map<String, Object>> members;
        if (WorkRules.hasRole(me, "admin", "coordinator")) {
            members = all.members;
        } else if (WorkRules.hasRole(me, "supervisor") || all.projects.stream().anyMatch(p -> WorkRules.owns(me, p))) {
            members = all.members.stream().map(member -> {
                Map<String, Object> brief = new LinkedHashMap<>();
                brief.put("id", member.get("id"));
                brief.put("name", member.get("name"));
                brief.put("email", member.get("email"));
                brief.put("role", member.get("role"));
                brief.put("active", member.get("active"));
                return brief;
            }).toList();
        } else {
            members = all.members.stream().filter(member -> WorkRules.id(member.get("id")) == WorkRules.id(me.get("id"))).toList();
        }
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("projects", projects);
        payload.put("tasks", tasks);
        payload.put("members", members);
        payload.put("me", me);
        payload.put("sessionIsAdmin", WorkRules.hasRole(session, "admin"));
        if (WorkRules.hasRole(session, "admin")) {
            payload.put("testMembers", all.members.stream().filter(member -> WorkRules.id(member.get("active")) == 1).map(member -> {
                Map<String, Object> brief = new LinkedHashMap<>();
                brief.put("id", member.get("id"));
                brief.put("name", member.get("name"));
                brief.put("role", member.get("role"));
                return brief;
            }).toList());
        }
        return payload;
    }

    private boolean deadlineSoon(Object value, Map<String, Object> project) {
        if ("已完成".equals(project.get("status")) || text(value).length() < 10) return false;
        try { return !LocalDate.parse(text(value).substring(0, 10)).isAfter(LocalDate.now(ZoneOffset.ofHours(8)).plusDays(2)); }
        catch (Exception invalid) { return false; }
    }

    private void apply(WorkDb db, Map<String, Object> me, Map<String, Object> body) throws SQLException {
        String action = WorkRules.str(body.get("action"));
        boolean admin = WorkRules.hasRole(me, "admin");
        if ("task.split".equals(action)) { WorkTaskSplit.split(db,me,WorkRules.id(body.get("id")),body.get("expected_version")); return; }
        if ("project.task.restore".equals(action)) {
            WorkTaskDeletion.restore(db,me,WorkRules.id(body.get("id")));
            return;
        }
        if ("project.save".equals(action) && WorkRules.id(map(body.get("project")).get("dbId"))==0 && !WorkRules.hasRole(me,"admin","coordinator")) throw WorkHttp.fail("仅管理员和项目统筹可新建项目",403);
        if ("project.allocate".equals(action)) throw WorkHttp.fail("请在项目编辑中分配任务和核对数量", 410);
        if ("project.quantities.confirm".equals(action)) {
            WorkQuantityReview.confirm(db, me, body);
            return;
        }
        if ("task.save".equals(action) || "task.delete".equals(action)) {
            Map<String, Object> task = map(body.get("task"));
            long id = "task.save".equals(action) ? WorkRules.id(task.get("dbId")) : WorkRules.id(body.get("id"));
            Map<String, Object> previous = id == 0 ? null : db.one("SELECT * FROM work_tasks WHERE id=?", id);
            if (id != 0 && previous == null) {
                throw WorkHttp.fail("任务不存在", 404);
            }
            WorkRules.taskKind(task);
            Map<String, Object> project = previous == null
                    ? db.one("SELECT * FROM work_projects WHERE code=?", text(task.get("project_code")))
                    : db.one("SELECT * FROM work_projects WHERE id=?", WorkRules.id(previous.get("project_id")));
            boolean allowed = "task.delete".equals(action) ? WorkTaskDeletion.canDelete(me,previous,project) : WorkRules.canAllocate(me, project);
            if (previous != null && "task.save".equals(action)) {
                Map<String, Object> target = db.one("SELECT * FROM work_projects WHERE code=?", text(task.get("project_code")));
                if (!WorkRules.canAllocate(me, target)) allowed = false;
            }
            if (!allowed) {
                throw WorkHttp.fail("没有该任务的管理权限", 403);
            }
        }
        if (Set.of("member.save", "member.create", "member.delete", "member.active", "member.handover", "member.resetPassword", "project.delete").contains(action) && !admin) {
            throw WorkHttp.fail("仅管理员可执行此操作", 403);
        }
        if ("project.save".equals(action) && !WorkRules.canAllocate(me, WorkRules.id(map(body.get("project")).get("dbId")) == 0 ? map(body.get("project")) : db.one("SELECT * FROM work_projects WHERE id=?", WorkRules.id(map(body.get("project")).get("dbId"))))) {
            throw WorkHttp.fail("仅主管、项目统筹或管理员可分配和编辑", 403);
        }
        if ("task.amend".equals(action)) {
            amend(db, me, body);
            return;
        }
        if ("member.active".equals(action) || "member.delete".equals(action)) {
            if (WorkRules.id(body.get("id")) == WorkRules.id(me.get("id"))) {
                throw WorkHttp.fail("不能停用自己的账号");
            }
            Map<String, Object> target = db.one("SELECT * FROM work_members WHERE id=?", WorkRules.id(body.get("id")));
            if (target == null) {
                throw WorkHttp.fail("人员不存在", 404);
            }
            int active = "member.delete".equals(action) ? 0 : (Boolean.TRUE.equals(body.get("active")) ? 1 : 0);
            db.update("UPDATE work_members SET active=?,disabled_at=? WHERE id=?", active, active == 1 ? "" : Instant.now().toString(), WorkRules.id(target.get("id")));
            return;
        }
        if ("member.resetPassword".equals(action)) {
            auth.resetPassword(WorkRules.id(body.get("id")), WorkRules.str(body.get("password")));
            return;
        }
        if ("member.handover".equals(action)) {
            handover(db, me, body);
            return;
        }
        if ("task.quantities".equals(action)) {
            quantities(db, me, body);
            return;
        }
        if ("task.toggle".equals(action)) {
            throw WorkHttp.fail("请使用提交审核，任务不能直接标记完成", 409);
        }
        if ("task.progress".equals(action)) {
            progress(db, me, body);
            return;
        }
        if ("project.link".equals(action) || "project.complete".equals(action)) {
            projectAction(db, me, body, action);
            return;
        }
        if ("task.recall".equals(action)) {
            recall(db, me, body);
            return;
        }
        if ("task.submit".equals(action) || "task.review".equals(action)) {
            review(db, me, body, action);
            return;
        }
        if ("member.save".equals(action) || "member.create".equals(action)) {
            validateMember(db, me, map(body.get("member")));
        }
        if ("project.save".equals(action)) {
            Map<String,Object> project = map(body.get("project"));
            if (WorkRules.id(project.get("dbId")) != 0 && (project.containsKey("project_tasks") || project.containsKey("new_tasks") || project.containsKey("deleted_task_ids"))) {
                var previous = db.one("SELECT * FROM work_projects WHERE id=?", WorkRules.id(project.get("dbId")));
                if (previous == null) throw WorkHttp.fail("项目不存在", 404);
                if (!WorkAllocation.version(db, previous).equals(project.get("expected_allocation_version"))) throw WorkHttp.fail("项目任务已变化，请重新打开项目编辑", 409);
            }
            prepareProject(db, me, project);
        }
        if ("task.save".equals(action)) {
            saveTask(db, me, map(body.get("task")));
            return;
        }
        if ("project.save".equals(action)) {
            Map<String,Object> project = map(body.get("project"));
            saveProject(db, project);
            saveProjectTasks(db, me, project);
        }
        if ("project.delete".equals(action)) {
            db.begin();
            try {
                db.update("DELETE FROM work_tasks WHERE project_id=?", WorkRules.id(body.get("id")));
                db.update("DELETE FROM work_projects WHERE id=?", WorkRules.id(body.get("id")));
                db.commit();
            } catch (SQLException exception) {
                db.rollback();
                throw exception;
            }
        }
        if ("task.delete".equals(action)) {
            WorkTaskDeletion.remove(db,me,WorkRules.id(body.get("id")),0);
        }
        if ("member.save".equals(action)) {
            Map<String, Object> member = map(body.get("member"));
            db.update("UPDATE work_members SET name=?,email=?,role=? WHERE id=?", member.get("name"), member.get("email"), member.get("role"), WorkRules.id(member.get("id")));
        }
        if ("member.create".equals(action)) {
            Map<String, Object> member = map(body.get("member"));
            Map<String, Object> count = db.one("SELECT COUNT(*) AS n FROM work_members WHERE active=1");
            if (WorkRules.id(count.get("n")) >= 40) {
                throw WorkHttp.fail("当前最多启用40个人员档案，请先停用不再使用的档案");
            }
            db.update("INSERT INTO work_members(name,email,role) VALUES(?,?,?)", member.get("name"), member.get("email"), text(member.get("role")).isBlank() ? "employee" : member.get("role"));
        }
    }

    private void amend(WorkDb db, Map<String, Object> me, Map<String, Object> body) throws SQLException {
        Map<String, Object> input = map(body.get("task"));
        if (input.isEmpty() || !isSafeInteger(input.get("dbId"))) {
            throw WorkHttp.fail("请选择要编辑的已完成任务");
        }
        Map<String, Object> task = db.one("SELECT * FROM work_tasks WHERE id=?", WorkRules.id(input.get("dbId")));
        if (task == null) {
            throw WorkHttp.fail("任务不存在", 404);
        }
        if (!WorkRules.canAllocate(me, db.one("SELECT * FROM work_projects WHERE id=?", WorkRules.id(task.get("project_id"))))) throw WorkHttp.fail("没有本项目任务编辑权限", 403);
        if (!"已完成".equals(task.get("status"))) {
            throw WorkHttp.fail("任务已不在已完成归档中，请刷新后重新编辑", 409);
        }
        for (String key : input.keySet()) {
            if (!"dbId".equals(key) && !"expected_version".equals(key) && !"additional_assignee_ids".equals(key) && !WorkRules.AMENDMENT_FIELDS.contains(key)) {
                throw WorkHttp.fail("补充资料不能替换执行人、关联项目、审核信息或完成状态");
            }
        }
        if (!Objects.equals(String.valueOf(input.get("expected_version")), WorkRules.amendmentVersion(task))) {
            throw WorkHttp.fail("任务资料或个人数量已更新，请关闭编辑窗口后重新打开", 409);
        }
        Map<String, String> values = new LinkedHashMap<>();
        for (String key : List.of("title", "quantity", "scheduled_at", "due_at", "notes")) {
            if (input.containsKey(key) && !(input.get(key) instanceof String)) {
                throw WorkHttp.fail("任务资料格式错误");
            }
            values.put(key, input.containsKey(key) ? text(input.get(key)).trim() : text(task.get(key)));
        }
        values.put("quantity", WorkQuantity.number(values.get("quantity")).toPlainString());
        if (values.get("title").isBlank()) {
            throw WorkHttp.fail("请填写任务名称");
        }
        if (values.get("title").length() > 500 || values.get("quantity").length() > 100 || values.get("notes").length() > 10000) {
            throw WorkHttp.fail("任务名称、数量或备注过长，请缩短后保存");
        }
        for (String key : List.of("scheduled_at", "due_at")) {
            String next = values.get(key);
            if (!next.isBlank() && !next.equals(text(task.get(key))) && !validDate(next)) {
                throw WorkHttp.fail("请填写有效的开始和截止时间");
            }
        }
        WorkAllocation.requireStart(values.get("scheduled_at"));
        if (WorkRules.truthy(task.get("is_rework")) && values.get("scheduled_at").isBlank()) {
            throw WorkHttp.fail("加修任务必须保留开始时间，才能计入绩效");
        }
        List<Long> extra = longList(input.get("additional_assignee_ids"));
        if (extra.size() > 40) {
            throw WorkHttp.fail("补录人员格式错误");
        }
        List<Long> original = WorkRules.taskAssigneeIds(task);
        List<Long> added = extra.stream().distinct().filter(id -> !original.contains(id)).toList();
        for (Long id : added) {
            if (resolvePerson(db, id, "") == null) {
                throw WorkHttp.fail("补录人员不存在或已停用，请从花名册重新选择");
            }
        }
        List<Long> ids = new ArrayList<>(original);
        ids.addAll(added);
        boolean shared = WorkRules.isSharedTask(task) || !added.isEmpty();
        Map<String, String> previousQuantities = WorkRules.isSharedTask(task) ? stringMap(WorkRules.parseJson(task.get("assignee_quantities"), Map.of())) : new LinkedHashMap<>();
        if (!added.isEmpty() && !WorkRules.isSharedTask(task) && !original.isEmpty()) {
            if (!text(task.get("quantity")).matches("\\d+(\\.0{1,2})?")) {
                throw WorkHttp.fail("原任务数量不是纯数字，请先核实并保存原执行人的实际数量，再补录人员");
            }
            previousQuantities.put(String.valueOf(original.get(0)), text(task.get("quantity")));
        }
        Map<String, String> incoming = input.get("assignee_quantities") == null ? Map.of() : stringMap(input.get("assignee_quantities"));
        Map<String, String> merged = new LinkedHashMap<>(previousQuantities);
        merged.putAll(incoming);
        Map<String, String> quantities = WorkRules.normalizeQuantities(merged, shared ? ids : List.of());
        if (input.get("assignee_quantities") != null) {
            for (String key : stringMap(input.get("assignee_quantities")).keySet()) {
                if (!shared || !ids.contains(Long.parseLong(key))) {
                    throw WorkHttp.fail("只能填写原执行人或本次补录人员的实际数量");
                }
            }
        }
        for (Long id : added) {
            if (!quantities.containsKey(String.valueOf(id))) {
                throw WorkHttp.fail("请为每位补录人员填写实际完成数量（可以为 0）");
            }
        }
        values.put("assignee_quantities", WorkRules.json(quantities));
        String guard = WorkRules.AMENDMENT_REVISION_FIELDS.stream().map(field -> field + " IS ?").reduce((left, right) -> left + " AND " + right).orElse("1=1");
        List<Object> bindings = WorkRules.AMENDMENT_REVISION_FIELDS.stream().map(field -> task.get(field)).toList();
        db.begin();
        try {
            if (!added.isEmpty() && WorkRules.id(task.get("project_id")) != 0) {
                List<Object> args = new ArrayList<>();
                args.add(WorkRules.json(ids));
                args.add(WorkRules.id(task.get("project_id")));
                args.addAll(bindings);
                db.update("UPDATE work_projects SET executor_ids=(SELECT json_group_array(id) FROM (SELECT value AS id FROM json_each(work_projects.executor_ids) UNION SELECT value AS id FROM json_each(?))) WHERE id=? AND EXISTS(SELECT 1 FROM work_tasks WHERE " + guard + ")", args.toArray());
            }
            List<Object> args = new ArrayList<>();
            for (String field : WorkRules.AMENDMENT_FIELDS) {
                args.add(values.get(field));
            }
            String assignment = "";
            if (!added.isEmpty()) {
                assignment = ",assignee_ids=?";
                args.add(WorkRules.json(ids));
            }
            args.addAll(bindings);
            int changed = db.update("UPDATE work_tasks SET " + String.join(",", WorkRules.AMENDMENT_FIELDS.stream().map(field -> field + "=?").toList()) + assignment + " WHERE " + guard, args.toArray());
            if (changed == 0) {
                db.rollback();
                throw WorkHttp.fail("任务已被其他人更新，请关闭编辑窗口后重新打开", 409);
            }
            db.commit();
        } catch (WorkHttp http) {
            throw http;
        } catch (SQLException exception) {
            db.rollback();
            throw exception;
        }
    }

    private void handover(WorkDb db, Map<String, Object> me, Map<String, Object> body) throws SQLException {
        long from = WorkRules.id(body.get("from_id"));
        long to = WorkRules.id(body.get("to_id"));
        Map<String, Object> target = resolvePerson(db, to, "");
        if (target == null || from == to) {
            throw WorkHttp.fail("请选择有效且不同的接手人员");
        }
        List<Map<String, Object>> affected = db.query("SELECT * FROM work_tasks WHERE status<>'已完成'").stream().filter(task -> WorkRules.taskAssigneeIds(task).contains(from)).toList();
        if (affected.stream().anyMatch(WorkRules::isSharedTask) && !WorkRules.hasRole(target, "team")) {
            throw WorkHttp.fail("共同任务请交接给线上团队成员；其他分组请在任务中重新分配");
        }
        db.begin();
        try {
            for (Map<String, Object> task : affected) {
                List<Long> ids = WorkRules.isSharedTask(task) ? WorkRules.taskAssigneeIds(task).stream().map(id -> id == from ? to : id).distinct().toList() : List.of();
                Map<String, String> quantities = new LinkedHashMap<>(stringMap(WorkRules.parseJson(task.get("assignee_quantities"), Map.of())));
                quantities.remove(String.valueOf(from));
                db.update("INSERT INTO work_handovers(task_id,from_id,to_id,actor_id,created_at) VALUES(?,?,?,?,?)", WorkRules.id(task.get("id")), from, to, WorkRules.id(me.get("id")), Instant.now().toString());
                db.update("UPDATE work_tasks SET assignee_id=?,assignee_ids=?,assignee_quantities=?,assignee_name=?,assignee_email=?,status='待完成',submitted_at='' WHERE id=?", ids.isEmpty() ? to : ids.get(0), WorkRules.json(ids), WorkRules.json(quantities), target.get("name"), target.get("email"), WorkRules.id(task.get("id")));
            }
            db.commit();
        } catch (SQLException exception) {
            db.rollback();
            throw exception;
        }
    }

    private void quantities(WorkDb db, Map<String, Object> me, Map<String, Object> body) throws SQLException {
        Map<String, Object> task = db.one("SELECT * FROM work_tasks WHERE id=?", WorkRules.id(body.get("id")));
        if (task == null) {
            throw WorkHttp.fail("任务不存在", 404);
        }
        Map<String, Object> project = WorkRules.id(task.get("project_id")) == 0 ? null : db.one("SELECT * FROM work_projects WHERE id=?", WorkRules.id(task.get("project_id")));
        if (!WorkRules.isSharedTask(task) || !(WorkRules.canAllocate(me) || WorkRules.owns(me, project))) {
            throw WorkHttp.fail("仅管理员、主管、项目统筹或项目负责人可填写团队个人数量", 403);
        }
        Map<String, String> quantities = WorkRules.normalizeQuantities(body.get("quantities"), WorkRules.taskAssigneeIds(task));
        if (!WorkQuantity.same(body.get("expected_quantities"), blankObject(task.get("assignee_quantities")))) {
            throw WorkHttp.fail("数量已更新，请刷新后再填写", 409);
        }
        int changed = db.update("UPDATE work_tasks SET assignee_quantities=? WHERE id=? AND assignee_quantities=?", WorkRules.json(quantities), WorkRules.id(task.get("id")), task.get("assignee_quantities"));
        if (changed == 0) {
            throw WorkHttp.fail("数量已更新，请刷新后重试", 409);
        }
    }

    private void progress(WorkDb db, Map<String, Object> me, Map<String, Object> body) throws SQLException {
        Map<String, Object> task = db.one("SELECT * FROM work_tasks WHERE id=?", WorkRules.id(body.get("id")));
        if (task == null) {
            throw WorkHttp.fail("任务不存在", 404);
        }
        Map<String, Object> project = WorkRules.id(task.get("project_id")) == 0 ? null : db.one("SELECT * FROM work_projects WHERE id=?", WorkRules.id(task.get("project_id")));
        if (!WorkRules.canUpdateTaskProgress(me, task, project)) {
            throw WorkHttp.fail("仅项目负责人、管理员或统筹可更新；独立任务由任务负责人更新", 403);
        }
        if ("已完成".equals(task.get("status")) || !WorkRules.projectTaskOpen(task,project)) {
            throw WorkHttp.fail("已完成任务或已完结项目的进度已锁定", 409);
        }
        if (!(body.get("progress") instanceof Number progress) || progress.intValue() != progress.doubleValue() || progress.intValue() < 0 || progress.intValue() > 100) {
            throw WorkHttp.fail("进度必须为 0 到 100 的整数");
        }
        if (!(body.get("expected_version") instanceof Number version) || version.intValue() < 0 || version.intValue() != version.doubleValue()) {
            throw WorkHttp.fail("请刷新任务后重试", 409);
        }
        int changed = db.update("UPDATE work_tasks SET progress=?,progress_updated_by=?,progress_updated_at=?,progress_version=progress_version+1 WHERE id=? AND progress_version=? AND status<>'已完成' AND (task_kind IN ('rework','revision') OR NOT EXISTS(SELECT 1 FROM work_projects p WHERE p.id=work_tasks.project_id AND p.status='已完成'))", progress.intValue(), WorkRules.id(me.get("id")), Instant.now().toString(), WorkRules.id(task.get("id")), version.intValue());
        if (changed == 0) {
            throw WorkHttp.fail("进度已被其他人更新或任务已归档，请刷新后重试", 409);
        }
    }

    private void projectAction(WorkDb db, Map<String, Object> me, Map<String, Object> body, String action) throws SQLException {
        Snapshot all = snapshot(db);
        Map<String, Object> project = all.projects.stream().filter(item -> WorkRules.id(item.get("id")) == WorkRules.id(body.get("id"))).findFirst().orElse(null);
        if (project == null) {
            throw WorkHttp.fail("项目不存在", 404);
        }
        boolean allowed = "project.link".equals(action) ? WorkRules.canLink(me, project, all.tasks) : WorkRules.canClose(me);
        if (!allowed) {
            throw WorkHttp.fail("没有此项目操作权限", 403);
        }
        if ("project.complete".equals(action) && "已完成".equals(project.get("status"))) {
            throw WorkHttp.fail("项目已归档，不能重复操作", 409);
        }
        if ("project.link".equals(action)) {
            String link = text(body.get("link")).trim();
            if (!link.isBlank() && !validLink(link)) {
                throw WorkHttp.fail("请填写 http 或 https 小图链接");
            }
            db.update("UPDATE work_projects SET completion_preview_url=? WHERE id=?", link, WorkRules.id(project.get("id")));
            return;
        }
        if (!validLink(text(project.get("completion_preview_url")))) {
            throw WorkHttp.fail("请先填写完成小图链接");
        }
        WorkQuantityReview.requireConfirmed(db, project);
        Map<String, Object> open = db.one("SELECT COUNT(*) n FROM work_tasks WHERE project_id=? AND status<>'已完成'", WorkRules.id(project.get("id")));
        if (WorkRules.id(open.get("n")) > 0) {
            throw WorkHttp.fail("项目仍有未审核通过的任务，请先完成审核", 409);
        }
        int changed = db.update("UPDATE work_projects SET status='已完成',progress=100,completed_by=?,completed_at=? WHERE id=? AND status<>'已完成' AND NOT EXISTS(SELECT 1 FROM work_tasks WHERE project_id=? AND status<>'已完成')", me.get("name"), Instant.now().toString(), WorkRules.id(project.get("id")), WorkRules.id(project.get("id")));
        if (changed == 0) {
            throw WorkHttp.fail("项目状态已变化，请刷新", 409);
        }
    }

    private void recall(WorkDb db, Map<String, Object> me, Map<String, Object> body) throws SQLException {
        Snapshot all = snapshot(db);
        Map<String, Object> task = all.tasks.stream().filter(item -> WorkRules.id(item.get("id")) == WorkRules.id(body.get("id"))).findFirst().orElse(null);
        if (task == null) {
            throw WorkHttp.fail("任务不存在", 404);
        }
        Map<String, Object> project = all.projects.stream().filter(item -> WorkRules.id(item.get("id")) == WorkRules.id(task.get("project_id"))).findFirst().orElse(null);
        if (!WorkRules.canReview(me, task, project)) {
            throw WorkHttp.fail("仅审图人员或管理员可撤回，执行人不能自行撤回", 403);
        }
        if (!WorkRules.projectTaskOpen(task,project)) {
            throw WorkHttp.fail("整个项目已确认完结，不能单独撤回任务", 409);
        }
        if (!"已完成".equals(task.get("status")) || text(task.get("reviewed_at")).isBlank()) {
            throw WorkHttp.fail("仅可撤回已审核通过的任务", 409);
        }
        String reason = text(body.get("reason")).trim();
        if (reason.isBlank() || reason.length() > 1000) {
            throw WorkHttp.fail("请填写撤回原因（最多 1000 字）");
        }
        String guard = "id=? AND status='已完成' AND reviewed_at=? AND (task_kind IN ('rework','revision') OR NOT EXISTS(SELECT 1 FROM work_projects p WHERE p.id=work_tasks.project_id AND p.status='已完成'))";
        db.begin();
        try {
            db.update("INSERT INTO work_review_recalls(task_id,actor_id,actor_name,reason,created_at,previous_reviewer,previous_reviewed_at,previous_review_note) SELECT id,?,?,?,?,reviewed_by,reviewed_at,review_note FROM work_tasks WHERE " + guard, WorkRules.id(me.get("id")), me.get("name"), reason, Instant.now().toString(), WorkRules.id(task.get("id")), task.get("reviewed_at"));
            int changed = db.update("UPDATE work_tasks SET status='待审核',review_note='',reviewed_by='',reviewed_at='' WHERE " + guard, WorkRules.id(task.get("id")), task.get("reviewed_at"));
            if (changed == 0) {
                db.rollback();
                throw WorkHttp.fail("任务状态已变化，请刷新后重试", 409);
            }
            db.commit();
        } catch (WorkHttp http) {
            throw http;
        } catch (SQLException exception) {
            db.rollback();
            throw exception;
        }
    }

    private void review(WorkDb db, Map<String, Object> me, Map<String, Object> body, String action) throws SQLException {
        Snapshot all = snapshot(db);
        Map<String, Object> task = all.tasks.stream().filter(item -> WorkRules.id(item.get("id")) == WorkRules.id(body.get("id"))).findFirst().orElse(null);
        if (task == null) {
            throw WorkHttp.fail("任务不存在", 404);
        }
        Map<String, Object> project = projectByCode(all.projects, WorkRules.str(task.get("project_code")));
        if (!WorkRules.projectTaskOpen(task,project)) {
            throw WorkHttp.fail("项目已归档", 409);
        }
        if ("task.submit".equals(action)) {
            if (!WorkRules.canSubmit(me, task, project)) {
                throw WorkHttp.fail("仅执行人或线上团队的负责人、统筹可提交", 403);
            }
            if (!Set.of("待完成", "进行中", "待修改").contains(WorkRules.str(task.get("status")))) {
                throw WorkHttp.fail("当前状态不能重复提交", 409);
            }
            WorkAllocation.requireStart(text(task.get("scheduled_at")));
            long reviewer = WorkRules.reviewerId(task, project);
            Map<String, Object> owner = project == null ? null : db.one("SELECT * FROM work_members WHERE id=? AND active=1", WorkRules.id(project.get("owner_id")));
            boolean ownerCanReview = WorkRules.owns(owner, project) && !WorkRules.assigned(owner, task);
            if ((!validReviewer(db, reviewer) || reviewer == 0) && !ownerCanReview) {
                throw WorkHttp.fail("请先由统筹指定审图人员");
            }
            int changed = db.update("UPDATE work_tasks SET status='待审核',submitted_at=? WHERE id=? AND status=?", Instant.now().toString(), WorkRules.id(task.get("id")), task.get("status"));
            if (changed == 0) {
                throw WorkHttp.fail("任务已变化，请刷新", 409);
            }
            return;
        }
        if (!WorkRules.canReview(me, task, project)) {
            throw WorkHttp.fail("仅指定审图人员可审核，不能审核自己执行的任务", 403);
        }
        if (!"待审核".equals(task.get("status"))) {
            throw WorkHttp.fail("该任务不在待审核状态", 409);
        }
        String decision = WorkRules.str(body.get("decision"));
        if (!Set.of("approve", "reject").contains(decision)) {
            throw WorkHttp.fail("请选择审核结果");
        }
        String note = text(body.get("note")).trim();
        if ("reject".equals(decision) && note.isBlank()) {
            throw WorkHttp.fail("退回修改时必须填写修改意见");
        }
        if ("approve".equals(decision)) {
            WorkAllocation.requireStart(text(task.get("scheduled_at")));
        }
        int changed = db.update("UPDATE work_tasks SET status=?,review_note=?,reviewed_by=?,reviewed_at=? WHERE id=? AND status='待审核'", "approve".equals(decision) ? "已完成" : "待修改", note, me.get("name"), Instant.now().toString(), WorkRules.id(task.get("id")));
        if (changed == 0) {
            throw WorkHttp.fail("任务已被处理，请刷新", 409);
        }
    }

    private void validateMember(WorkDb db, Map<String, Object> me, Map<String, Object> member) throws SQLException {
        List<String> roles = List.of(WorkRules.str(member.get("role")).isBlank() ? new String[]{"employee"} : WorkRules.str(member.get("role")).split(","));
        if (roles.isEmpty() || roles.stream().anyMatch(role -> !WorkRules.ROLE_LABELS.containsKey(role))) {
            throw WorkHttp.fail("无效角色");
        }
        if (roles.stream().anyMatch(role -> role.equals("vendor") || role.equals("team")) && roles.size() != 1) {
            throw WorkHttp.fail("外包或团队执行组不能兼任内部管理角色");
        }
        if (WorkRules.id(member.get("id")) == WorkRules.id(me.get("id")) && !roles.contains("admin")) {
            throw WorkHttp.fail("不能移除自己的管理员权限");
        }
        Map<String, Object> duplicate = db.one("SELECT id FROM work_members WHERE email=? AND id<>?", member.get("email"), WorkRules.id(member.get("id")));
        if (duplicate != null) {
            throw WorkHttp.fail("邮箱已存在，请使用独立邮箱；旧账号停用后仍保留");
        }
    }

    private void prepareProject(WorkDb db, Map<String, Object> me, Map<String, Object> project) throws SQLException {
        Map<String, Object> previous = WorkRules.id(project.get("dbId")) == 0 ? null : db.one("SELECT * FROM work_projects WHERE id=?", WorkRules.id(project.get("dbId")));
        if (WorkRules.id(project.get("dbId")) != 0 && previous == null) {
            throw WorkHttp.fail("项目不存在", 404);
        }
        if (!WorkRules.canSeeFinal(me, previous == null ? project : previous)) {
            project.put("final_date", previous == null ? "" : text(previous.get("final_date")));
        }
        if (previous != null && !WorkRules.canAllocate(me) && WorkRules.id(project.get("owner_id")) != WorkRules.id(previous.get("owner_id"))) throw WorkHttp.fail("项目负责人不能转移项目归属", 403);
        if (previous != null && project.containsKey("expected_executor_quantities") && !WorkQuantity.same(project.get("expected_executor_quantities"), blankObject(previous.get("executor_quantities")))) {
            throw WorkHttp.fail("项目分图数量已更新，请重新打开项目编辑", 409);
        }
        if (previous != null && "已完成".equals(previous.get("status"))) {
            if (!"已完成".equals(project.get("status"))) {
                throw WorkHttp.fail("补充归档资料时须保留已完成状态", 409);
            }
            project.put("progress", previous.get("progress"));
        }
        if (previous != null) {
            Map<String, Object> count = db.one("SELECT COUNT(*) n FROM work_tasks WHERE project_id=?", WorkRules.id(previous.get("id")));
            if (WorkRules.id(count.get("n")) > 0) {
                project.put("progress", previous.get("progress"));
            }
        }
        if ("已完成".equals(project.get("status")) && (previous == null || !"已完成".equals(previous.get("status")))) {
            throw WorkHttp.fail("请由主管使用确认项目完成按钮", 409);
        }
        Map<String, Object> owner = resolvePerson(db, WorkRules.id(project.get("owner_id")), text(project.get("owner")));
        if ((WorkRules.id(project.get("owner_id")) != 0 || !text(project.get("owner")).isBlank()) && owner == null) {
            throw WorkHttp.fail("负责人未匹配或已停用，请重新选择");
        }
        project.put("owner_id", owner == null ? 0 : WorkRules.id(owner.get("id")));
        project.put("owner", owner == null ? "" : owner.get("name"));
        Set<Long> historicalExecutors=new LinkedHashSet<>();
        if(previous!=null)for(var task:db.query("SELECT * FROM work_tasks WHERE project_id=?",previous.get("id")))historicalExecutors.addAll(WorkRules.taskAssigneeIds(task));
        List<Map<String, Object>> people = new ArrayList<>();
        if (project.get("executor_ids") instanceof List<?> ids) {
            for (Object id : ids) {
                people.add(historicalExecutors.contains(WorkRules.id(id))?db.one("SELECT * FROM work_members WHERE id=?",WorkRules.id(id)):resolvePerson(db, WorkRules.id(id), ""));
            }
        } else {
            for (String name : text(project.get("executors")).split("[、,]")) {
                if (!name.isBlank()) {
                    people.add(resolvePerson(db, 0, name));
                }
            }
        }
        if (people.stream().anyMatch(Objects::isNull)) {
            throw WorkHttp.fail("执行人员未匹配或已停用，请重新选择");
        }
        List<Long> personIds = people.stream().map(person -> WorkRules.id(person.get("id"))).distinct().toList();
        Object quantitiesSource = project.get("executor_quantities") != null ? project.get("executor_quantities") : WorkRules.parseJson(previous == null ? "{}" : previous.get("executor_quantities"), Map.of());
        project.put("executor_quantities", WorkRules.json(WorkRules.normalizeQuantities(quantitiesSource, personIds)));
        project.put("executor_ids", WorkRules.json(personIds));
        project.put("executors", people.stream().map(person -> WorkRules.str(person.get("name"))).reduce((left, right) -> left + "、" + right).orElse(""));
        if (!validReviewer(db, WorkRules.id(project.get("reviewer_id")))) {
            throw WorkHttp.fail("所选人员没有审图权限");
        }
    }

    private void saveProject(WorkDb db, Map<String, Object> project) throws SQLException {
        if(!text(project.get("total_count")).isBlank())project.put("total_count",WorkQuantity.number(project.get("total_count")).toPlainString());
        String link = text(project.get("completion_preview_url")).trim();
        if (!link.isBlank() && !validLink(link)) {
            throw WorkHttp.fail("完成小图链接必须是 http 或 https 地址");
        }
        String code = text(project.get("code")).trim().toUpperCase();
        String name = text(project.get("name")).trim();
        if (name.isBlank()) {
            throw WorkHttp.fail("请填写项目名称");
        }
        if (code.isBlank()) {
            int largest = 0;
            for (Map<String, Object> row : db.query("SELECT code FROM work_projects")) {
                var match = java.util.regex.Pattern.compile("^P-(\\d+)$", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(WorkRules.str(row.get("code")));
                if (match.matches()) {
                    largest = Math.max(largest, Integer.parseInt(match.group(1)));
                }
            }
            code = "P-" + String.format("%03d", largest + 1);
        }
        Map<String, Object> duplicate = db.one("SELECT id FROM work_projects WHERE UPPER(code)=UPPER(?) AND id<>?", code, WorkRules.id(project.get("dbId")));
        if (duplicate != null) {
            throw WorkHttp.fail("项目编号 " + code + " 已存在，请更换编号", 409);
        }
        project.put("code", code);
        if (WorkRules.id(project.get("dbId")) != 0) {
            db.update("UPDATE work_projects SET code=?,name=?,client=?,total_count=?,owner=?,priority=?,status=CASE WHEN status='已完成' THEN status ELSE ? END,executors=?,start_date=?,draft_date=?,final_date=?,progress=CASE WHEN status='已完成' THEN progress ELSE ? END,notes=?,completion_preview_url=?,reviewer_id=?,owner_id=?,executor_ids=?,executor_quantities=? WHERE id=?",
                    code, name, text(project.get("client")), text(project.get("total_count")), text(project.get("owner")), project.get("priority"), project.get("status"), text(project.get("executors")), text(project.get("start_date")), text(project.get("draft_date")), text(project.get("final_date")), WorkRules.id(project.get("progress")), text(project.get("notes")), link, WorkRules.id(project.get("reviewer_id")), WorkRules.id(project.get("owner_id")), project.get("executor_ids"), project.get("executor_quantities"), WorkRules.id(project.get("dbId")));
        } else {
            db.update("INSERT INTO work_projects(code,name,client,total_count,owner,priority,status,executors,start_date,draft_date,final_date,progress,notes,completion_preview_url,reviewer_id,owner_id,executor_ids,executor_quantities) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    code, name, text(project.get("client")), text(project.get("total_count")), text(project.get("owner")), project.get("priority"), project.get("status"), text(project.get("executors")), text(project.get("start_date")), text(project.get("draft_date")), text(project.get("final_date")), WorkRules.id(project.get("progress")), text(project.get("notes")), link, WorkRules.id(project.get("reviewer_id")), WorkRules.id(project.get("owner_id")), project.get("executor_ids"), project.get("executor_quantities"));
        }
    }

    @SuppressWarnings("unchecked")
    private void saveProjectTasks(WorkDb db, Map<String,Object> me, Map<String,Object> form) throws SQLException {
        Map<String,Object> project = db.one("SELECT * FROM work_projects WHERE code=?", form.get("code"));
        if (project == null) throw WorkHttp.fail("项目不存在",404);
        if (!WorkRules.canAllocate(me,project)) throw WorkHttp.fail("没有本项目分配权限",403);
        if (form.get("project_tasks") instanceof List<?> updates) {
            for (Object row : updates) {
                if (!(row instanceof Map<?,?> update)) throw WorkHttp.fail("任务明细格式错误");
                Map<String,Object> task = db.one("SELECT * FROM work_tasks WHERE id=? AND project_id=?",WorkRules.id(update.get("id")),project.get("id"));
                if (task == null) throw WorkHttp.fail("不能修改其他项目的任务",403);
                String kind=update.containsKey("task_kind")?WorkRules.taskKind((Map<String,Object>)update):WorkRules.taskKind(task);
                boolean urgent=update.containsKey("is_urgent")?WorkRules.truthy(update.get("is_urgent")):WorkRules.truthy(task.get("is_urgent"));
                if("已完成".equals(project.get("status"))&&!"已完成".equals(task.get("status"))&&"normal".equals(kind))throw WorkHttp.fail("归档项目的后续任务不能改为普通修图",409);
                if(!kind.equals(WorkRules.taskKind(task))){
                    db.update("CREATE TABLE IF NOT EXISTS work_task_kind_changes(id INTEGER PRIMARY KEY AUTOINCREMENT,task_id INTEGER NOT NULL,before_kind TEXT NOT NULL,after_kind TEXT NOT NULL,actor_id INTEGER NOT NULL,created_at TEXT NOT NULL)");
                    db.update("INSERT INTO work_task_kind_changes(task_id,before_kind,after_kind,actor_id,created_at) VALUES(?,?,?,?,?)",task.get("id"),WorkRules.taskKind(task),kind,me.get("id"),Instant.now().toString());
                }
                String quantity=WorkQuantity.number(update.get("quantity")).toPlainString();
                String title=update.containsKey("title")?WorkRules.str(update.get("title")).trim():WorkRules.str(task.get("title"));
                if(title.isBlank()||title.length()>500)throw WorkHttp.fail("请填写有效任务名称（最多500字）");
                String due=update.containsKey("due_at")?WorkRules.str(update.get("due_at")):WorkRules.str(task.get("due_at"));
                if(!due.isBlank()&&!due.equals(WorkRules.str(task.get("due_at")))&&!validDate(due))throw WorkHttp.fail("请填写有效截止时间");
                String start=WorkRules.str(update.get("scheduled_at"));
                if (!start.isBlank() && !start.equals(WorkRules.str(task.get("scheduled_at")))) WorkAllocation.requireStart(start);
                String personal=WorkRules.str(task.get("assignee_quantities"));
                Map<String,Object> assignment=new LinkedHashMap<>(task);
                if(update.containsKey("assignee_id"))assignment.put("assignee_id",update.get("assignee_id"));
                if(update.containsKey("assignee_ids"))assignment.put("assignee_ids",update.get("assignee_ids"));
                List<Long> oldIds=WorkRules.taskAssigneeIds(task),ids=WorkRules.taskAssigneeIds(assignment);
                if(ids.isEmpty())throw WorkHttp.fail("每条任务至少需要一位执行人");
                boolean reassigned=!oldIds.equals(ids);
                List<Map<String,Object>> people=new ArrayList<>();
                for(Long id:ids){
                    var member=db.one("SELECT * FROM work_members WHERE id=?",id);
                    if(member==null||(!oldIds.contains(id)&&WorkRules.id(member.get("active"))!=1))throw WorkHttp.fail("新执行人不存在或已停用");
                    people.add(member);
                }
                if(WorkRules.isSharedTask(assignment))personal=WorkRules.json(WorkRules.normalizeQuantities(update.get("assignee_quantities"),ids));
                else if(reassigned)personal="{}";
                String nextStatus=reassigned&& !"已完成".equals(task.get("status"))?"待完成":WorkRules.str(task.get("status"));
                if(reassigned){
                    db.update("CREATE TABLE IF NOT EXISTS work_task_assignment_changes(id INTEGER PRIMARY KEY AUTOINCREMENT,task_id INTEGER NOT NULL,project_id INTEGER NOT NULL,before_ids TEXT NOT NULL,after_ids TEXT NOT NULL,actor_id INTEGER NOT NULL,created_at TEXT NOT NULL)");
                    db.update("INSERT INTO work_task_assignment_changes(task_id,project_id,before_ids,after_ids,actor_id,created_at) VALUES(?,?,?,?,?,?)",task.get("id"),project.get("id"),WorkRules.json(oldIds),WorkRules.json(ids),me.get("id"),Instant.now().toString());
                }
                String reset=reassigned&& !"已完成".equals(task.get("status"))?",progress=NULL,progress_version=progress_version+1,progress_updated_at='',progress_updated_by=0,submitted_at='',reviewed_at='',reviewed_by='',review_note=''":"";
                db.update("UPDATE work_tasks SET task_kind=?,is_rework=?,is_urgent=?,performance_excluded=?,title=?,quantity=?,scheduled_at=?,due_at=?,assignee_quantities=?,assignee_id=?,assignee_ids=?,assignee_name=?,assignee_email=?,status=?"+reset+" WHERE id=? AND project_id=?",kind,"rework".equals(kind)?1:0,urgent?1:0,"revision".equals(kind)?1:0,title,quantity,start,due,personal,ids.get(0),WorkRules.isSharedTask(assignment)?WorkRules.json(ids):"[]",String.join("、",people.stream().map(p->WorkRules.str(p.get("name"))).toList()),people.get(0).get("email"),nextStatus,task.get("id"),project.get("id"));
            }
        }
        if (form.get("deleted_task_ids") instanceof List<?> removals) {
            for(Long id:removals.stream().map(WorkRules::id).distinct().toList())WorkTaskDeletion.remove(db,me,id,WorkRules.id(project.get("id")));
        }
        if (form.get("new_tasks") instanceof List<?> additions) {
            if (additions.size()>100) throw WorkHttp.fail("新增任务过多");
            for (Object row : additions) {
                if (!(row instanceof Map<?,?> draft)) throw WorkHttp.fail("新任务格式错误");
                Map<String,Object> task = new LinkedHashMap<>((Map<String,Object>)draft);
                task.remove("dbId");
                task.put("project_code",project.get("code"));
                task.put("owner_id",project.get("owner_id"));
                task.put("owner_name",project.get("owner"));
                saveTask(db,me,task);
            }
        }
    }

    private void saveTask(WorkDb db, Map<String, Object> me, Map<String, Object> task) throws SQLException {
        Map<String, Object> previous = WorkRules.id(task.get("dbId")) == 0 ? null : db.one("SELECT * FROM work_tasks WHERE id=?", WorkRules.id(task.get("dbId")));
        if(!task.containsKey("task_kind")&&previous!=null)task.put("task_kind",WorkRules.taskKind(previous));
        String kind=WorkRules.taskKind(task);task.put("task_kind",kind);task.put("is_rework","rework".equals(kind));
        if (WorkRules.id(task.get("dbId")) != 0 && previous == null) {
            throw WorkHttp.fail("任务不存在", 404);
        }
        boolean resetReview = previous != null && Set.of("待审核", "已完成").contains(WorkRules.str(previous.get("status")));
        if (resetReview && "已完成".equals(previous.get("status")) && !WorkRules.truthy(previous.get("is_urgent")) && !WorkRules.followUp(previous)) {
            throw WorkHttp.fail("待审核或已完成任务不能直接编辑，请先处理审核", 409);
        }
        WorkAllocation.requireStart(text(task.get("scheduled_at")));
        if (WorkRules.truthy(task.get("is_rework")) && !text(task.get("scheduled_at")).matches("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}.*")) {
            throw WorkHttp.fail("加修任务必须填写有效开始时间，才能计入绩效");
        }
        
        if (text(task.get("title")).trim().isBlank()) {
            throw WorkHttp.fail("请填写任务名称");
        }
        Map<String, Object> owner = resolvePerson(db, WorkRules.id(task.get("owner_id")), text(task.get("owner_name")));
        if ((WorkRules.id(task.get("owner_id")) != 0 || !text(task.get("owner_name")).isBlank()) && owner == null) {
            throw WorkHttp.fail("任务负责人未匹配或已停用，请重新选择");
        }
        task.put("owner_id", owner == null ? 0 : WorkRules.id(owner.get("id")));
        task.put("owner_name", owner == null ? "" : owner.get("name"));
        if (!validReviewer(db, WorkRules.id(task.get("reviewer_id")))) {
            throw WorkHttp.fail("所选人员没有审图权限");
        }
        Map<String, Object> project = text(task.get("project_code")).isBlank() ? null : db.one("SELECT * FROM work_projects WHERE code=?", task.get("project_code"));
        if (!text(task.get("project_code")).isBlank() && project == null) {
            throw WorkHttp.fail("关联项目不存在");
        }
        if (!WorkRules.projectTaskOpen(task,project)) {
            throw WorkHttp.fail("已归档项目只能新增加修或修改，普通任务请补正历史记录", 409);
        }
        if (previous != null && !text(previous.get("project_code")).isBlank() && !text(previous.get("project_code")).equals(text(task.get("project_code")))) {
            Map<String, Object> old = db.one("SELECT status FROM work_projects WHERE code=?", previous.get("project_code"));
            if (old != null && "已完成".equals(old.get("status")) && !WorkRules.followUp(previous)) {
                throw WorkHttp.fail("不能移动已归档项目的任务", 409);
            }
        }
        if (!text(task.get("status")).isBlank() && !text(task.get("status")).equals(previous == null ? "待完成" : WorkRules.str(previous.get("status")))) {
            throw WorkHttp.fail("任务状态由提交和审核流程更新", 409);
        }
        task.put("project_id", project == null ? 0 : WorkRules.id(project.get("id")));
        task.put("status", resetReview ? "待完成" : (previous == null ? "待完成" : previous.get("status")));
        if (previous != null && WorkRules.isSharedTask(previous)) {
            Object expected = task.containsKey("expected_assignee_quantities") ? task.get("expected_assignee_quantities") : task.get("assignee_quantities");
            if (!WorkQuantity.same(expected == null ? Map.of() : expected, blankObject(previous.get("assignee_quantities")))) {
                throw WorkHttp.fail("个人数量已被更新，请关闭编辑窗口后重新打开", 409);
            }
        }
        List<String> emails = new ArrayList<>();
        if (task.get("assignee_emails") instanceof List<?> list && !list.isEmpty()) {
            for (Object email : list) {
                if (!emails.contains(String.valueOf(email))) {
                    emails.add(String.valueOf(email));
                }
            }
        } else if (!text(task.get("assignee_email")).isBlank()) {
            emails.add(text(task.get("assignee_email")));
        }
        List<Map<String, Object>> people = new ArrayList<>();
        for (String email : emails) {
            people.add(db.one("SELECT id,name,email,role FROM work_members WHERE email=? AND active=1", email));
        }
        if (people.isEmpty() || people.stream().anyMatch(Objects::isNull)) {
            throw WorkHttp.fail("请选择有效执行人");
        }
        List<List<Map<String, Object>>> groups = assignmentGroups(people);
        Map<String, String> quantities = WorkRules.normalizeQuantities(task.get("assignee_quantities"), people.stream().map(person -> WorkRules.id(person.get("id"))).toList());
        if(people.size()>1 && people.stream().anyMatch(person->!quantities.containsKey(String.valueOf(person.get("id")))))throw WorkHttp.fail("请为每位执行人填写整数张数");
        for (List<Map<String, Object>> group : groups) {
            Map<String, Object> candidate = new LinkedHashMap<>(task);
            boolean shared = false;
            candidate.put("assignee_ids", shared ? group.stream().map(person -> WorkRules.id(person.get("id"))).toList() : List.of());
            candidate.put("quantity", shared ? text(task.get("quantity")) : quantities.getOrDefault(String.valueOf(group.get(0).get("id")), text(task.get("quantity"))));
            Map<String, String> kept = new LinkedHashMap<>();
            for (var member : group) if (quantities.containsKey(String.valueOf(member.get("id")))) kept.put(String.valueOf(member.get("id")), quantities.get(String.valueOf(member.get("id"))));
            candidate.put("assignee_quantities", kept);
            WorkQuantity.number(candidate.get("quantity"));
        }
        String guard = "id=? AND status=? AND reviewed_at=? AND assignee_quantities=? AND (task_kind IN ('rework','revision') OR NOT EXISTS(SELECT 1 FROM work_projects p WHERE p.id=work_tasks.project_id AND p.status='已完成'))";
        List<Object> bindings = previous == null ? List.of() : List.of(WorkRules.id(previous.get("id")), previous.get("status"), text(previous.get("reviewed_at")), blankObject(previous.get("assignee_quantities")));
        db.begin();
        try {
            if (resetReview && previous != null) {
                List<Object> args = new ArrayList<>();
                args.add(WorkRules.id(me.get("id")));
                args.add(me.get("name"));
                args.add("编辑任务，原审核结果作废，需重新提交审核");
                args.add(Instant.now().toString());
                args.addAll(bindings);
                db.update("INSERT INTO work_review_recalls(task_id,actor_id,actor_name,reason,created_at,previous_reviewer,previous_reviewed_at,previous_review_note) SELECT id,?,?,?,?,reviewed_by,reviewed_at,review_note FROM work_tasks WHERE " + guard, args.toArray());
            }
            List<List<Map<String, Object>>> inserts = previous == null ? groups : groups.subList(1, groups.size());
            for (List<Map<String, Object>> group : inserts) {
                List<Object> args = taskValues(task, group, quantities);
                args.add(0, WorkRules.newTaskPerformanceExclusion(task));
                if (previous != null) {
                    args.addAll(bindings);
                    db.update("INSERT INTO work_tasks(performance_excluded,project_code,title,assignee_name,assignee_email,owner_name,quantity,status,is_urgent,is_rework,scheduled_at,due_at,notes,reviewer_id,project_id,assignee_id,owner_id,assignee_ids,assignee_quantities,task_kind) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? FROM work_tasks WHERE " + guard, args.toArray());
                } else {
                    db.update("INSERT INTO work_tasks(performance_excluded,project_code,title,assignee_name,assignee_email,owner_name,quantity,status,is_urgent,is_rework,scheduled_at,due_at,notes,reviewer_id,project_id,assignee_id,owner_id,assignee_ids,assignee_quantities,task_kind) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", args.toArray());
                }
            }
            if (previous != null) {
                String reset = resetReview ? ",progress=NULL,progress_version=progress_version+1,progress_updated_at='',progress_updated_by=0,review_note='',reviewed_by='',reviewed_at='',submitted_at=''" : "";
                List<Object> args = taskValues(task, groups.get(0), quantities);
                args.add(0, WorkRules.newTaskPerformanceExclusion(task));
                args.addAll(bindings);
                int changed = db.update("UPDATE work_tasks SET performance_excluded=?,project_code=?,title=?,assignee_name=?,assignee_email=?,owner_name=?,quantity=?,status=?,is_urgent=?,is_rework=?,scheduled_at=?,due_at=?,notes=?,reviewer_id=?,project_id=?,assignee_id=?,owner_id=?,assignee_ids=?,assignee_quantities=?,task_kind=?" + reset + " WHERE " + guard, args.toArray());
                if (changed == 0) {
                    db.rollback();
                    throw WorkHttp.fail("任务状态已变化，请刷新后重新编辑", 409);
                }
            }
            db.commit();
        } catch (WorkHttp http) {
            throw http;
        } catch (SQLException exception) {
            db.rollback();
            throw exception;
        }
    }

    private List<Object> taskValues(Map<String, Object> task, List<Map<String, Object>> group, Map<String, String> quantities) {
        Map<String, Object> first = group.get(0);
        boolean shared = false;
        List<Long> ids = shared ? group.stream().map(person -> WorkRules.id(person.get("id"))).toList() : List.of();
        Map<String, String> kept = new LinkedHashMap<>();
        for (Long id : ids) {
            if (quantities.containsKey(String.valueOf(id))) {
                kept.put(String.valueOf(id), quantities.get(String.valueOf(id)));
            }
        }
        String quantity = shared ? text(task.get("quantity")) : quantities.getOrDefault(String.valueOf(WorkRules.id(first.get("id"))), text(task.get("quantity")));
        List<Object> values = new ArrayList<>();
        values.add(text(task.get("project_code")));
        values.add(task.get("title"));
        values.add(group.stream().map(person -> WorkRules.str(person.get("name"))).reduce((left, right) -> left + "、" + right).orElse(""));
        values.add(first.get("email"));
        values.add(text(task.get("owner_name")));
        values.add(WorkQuantity.number(quantity).toPlainString());
        values.add(task.get("status"));
        values.add(WorkRules.truthy(task.get("is_urgent")) ? 1 : 0);
        values.add(WorkRules.truthy(task.get("is_rework")) ? 1 : 0);
        values.add(text(task.get("scheduled_at")));
        values.add(text(task.get("due_at")));
        values.add(text(task.get("notes")));
        values.add(WorkRules.id(task.get("reviewer_id")));
        values.add(WorkRules.id(task.get("project_id")));
        values.add(WorkRules.id(first.get("id")));
        values.add(WorkRules.id(task.get("owner_id")));
        values.add(WorkRules.json(ids));
        values.add(WorkRules.json(kept));
        values.add(WorkRules.taskKind(task));
        return values;
    }

    private Snapshot snapshot(WorkDb db) throws SQLException {
        List<Map<String, Object>> members = db.query("SELECT * FROM work_members ORDER BY name,id");
        List<Map<String, Object>> projects = new ArrayList<>();
        for (Map<String, Object> project : db.query("SELECT * FROM work_projects ORDER BY id DESC")) {
            Map<String, Object> row = new LinkedHashMap<>(project);
            Map<String, Object> owner = memberById(members, WorkRules.id(project.get("owner_id")));
            row.put("owner", owner == null ? project.get("owner") : owner.get("name"));
            row.put("executor_quantities", WorkRules.parseJson(project.get("executor_quantities"), Map.of()));
            List<Long> executorIds = WorkRules.ids(WorkRules.parseJson(project.get("executor_ids"), List.of()));
            row.put("executor_ids", executorIds);
            String names = executorIds.stream().map(id -> {
                Map<String, Object> member = memberById(members, id);
                return member == null ? "未匹配人员" : WorkRules.str(member.get("name"));
            }).reduce((left, right) -> left + "、" + right).orElse("");
            row.put("executors", names.isBlank() ? project.get("executors") : names);
            projects.add(row);
        }
        List<Map<String, Object>> tasks = new ArrayList<>();
        for (Map<String, Object> task : db.query("SELECT * FROM work_tasks ORDER BY id DESC")) {
            Map<String, Object> row = new LinkedHashMap<>(task);
            if(WorkRules.isSharedTask(task))row.put("split_version",WorkRules.amendmentVersion(task));
            if ("已完成".equals(task.get("status"))) {
                row.put("completed_edit_version", WorkRules.amendmentVersion(task));
            }
            row.put("task_kind",WorkRules.taskKind(task));
            row.put("is_rework","rework".equals(WorkRules.taskKind(task))?1:0);
            row.put("performance_excluded", WorkRules.newTaskPerformanceExclusion(task));
            row.put("progress", "已完成".equals(task.get("status")) ? 100 : task.get("progress"));
            Map<String, Object> updater = memberById(members, WorkRules.id(task.get("progress_updated_by")));
            row.put("progress_updated_by_name", updater == null ? "" : updater.get("name"));
            Map<String, Object> project = projectByCode(projects, WorkRules.str(task.get("project_code")));
            if (project == null) {
                project = projects.stream().filter(item -> WorkRules.id(item.get("id")) == WorkRules.id(task.get("project_id"))).findFirst().orElse(null);
            }
            row.put("project_code", project == null ? task.get("project_code") : project.get("code"));
            row.put("assignee_ids", WorkRules.sharedAssigneeIds(task));
            row.put("assignee_quantities", WorkRules.parseJson(task.get("assignee_quantities"), Map.of()));
            row.put("assignee_emails", WorkRules.taskAssigneeIds(task).stream().map(id -> memberById(members, id)).filter(Objects::nonNull).map(member -> member.get("email")).toList());
            String assigneeName = WorkRules.taskAssigneeIds(task).stream().map(id -> {
                Map<String, Object> member = memberById(members, id);
                return member == null ? "历史人员" : WorkRules.str(member.get("name"));
            }).reduce((left, right) -> left + "、" + right).orElse("");
            row.put("assignee_name", assigneeName.isBlank() ? task.get("assignee_name") : assigneeName);
            Map<String, Object> assignee = memberById(members, WorkRules.id(task.get("assignee_id")));
            row.put("assignee_email", assignee == null ? task.get("assignee_email") : assignee.get("email"));
            Map<String, Object> owner = memberById(members, WorkRules.id(task.get("owner_id")));
            row.put("owner_name", owner == null ? task.get("owner_name") : owner.get("name"));
            row.put("assignee_is_team", WorkRules.isSharedTask(task) || WorkRules.hasRole(assignee, "team"));
            tasks.add(row);
        }
        for (Map<String, Object> project : projects) {
            List<Map<String, Object>> linked = tasks.stream().filter(task -> WorkRules.id(task.get("project_id")) == WorkRules.id(project.get("id"))).toList();
            String today = chinaDay(Instant.now().toString());
            project.put("manual_progress", project.get("progress"));
            if ("已完成".equals(project.get("status"))) {
                project.put("progress", 100);
            } else if (!linked.isEmpty()) {
                int sum = 0;
                for (Map<String, Object> task : linked) {
                    Object progress = "已完成".equals(task.get("status")) ? 100 : task.get("progress");
                    sum += progress instanceof Number number ? number.intValue() : 0;
                }
                project.put("progress", Math.round(sum / (double) linked.size()));
            }
            project.put("progress_task_count", linked.size());
            project.put("progress_unreported_count", linked.stream().filter(task -> !"已完成".equals(task.get("status")) && task.get("progress") == null).count());
            project.put("progress_stale_count", linked.stream().filter(task -> !"已完成".equals(task.get("status")) && !today.equals(chinaDay(text(task.get("progress_updated_at"))))).count());
        }
        return new Snapshot(projects, tasks, members);
    }

    private Map<String, Object> resolvePerson(WorkDb db, long id, String name) throws SQLException {
        if (id != 0) {
            return db.one("SELECT * FROM work_members WHERE id=? AND active=1", id);
        }
        if (name == null || name.isBlank()) {
            return null;
        }
        List<Map<String, Object>> rows = db.query("SELECT * FROM work_members WHERE name=? AND active=1", name);
        return rows.size() == 1 ? rows.get(0) : null;
    }

    private boolean validReviewer(WorkDb db, long id) throws SQLException {
        if (id == 0) {
            return true;
        }
        Map<String, Object> member = db.one("SELECT * FROM work_members WHERE id=?", id);
        return member != null && WorkRules.id(member.get("active")) == 1 && WorkRules.hasRole(member, "reviewer", "admin");
    }

    private static List<List<Map<String, Object>>> assignmentGroups(List<Map<String, Object>> members) {
        List<Map<String, Object>> unique = new ArrayList<>();
        Set<Long> seen = new LinkedHashSet<>();
        for (Map<String, Object> member : members) {
            if (seen.add(WorkRules.id(member.get("id")))) {
                unique.add(member);
            }
        }
        List<List<Map<String, Object>>> groups = new ArrayList<>();
        unique.forEach(member -> groups.add(List.of(member)));
        return groups;
    }

    private static List<Map<String, Object>> assigneeMembers(Map<String, Object> task, List<Map<String, Object>> members) {
        List<Map<String, Object>> result = new ArrayList<>();
        for (Long id : WorkRules.taskAssigneeIds(task)) {
            Map<String, Object> member = memberById(members, id);
            Map<String, Object> brief = new LinkedHashMap<>();
            brief.put("id", id);
            brief.put("name", member == null ? "历史人员" : member.get("name"));
            result.add(brief);
        }
        return result;
    }

    private static Map<String, Object> memberById(List<Map<String, Object>> members, long id) {
        return members.stream().filter(member -> WorkRules.id(member.get("id")) == id).findFirst().orElse(null);
    }

    private static Map<String, Object> projectByCode(List<Map<String, Object>> projects, String code) {
        return projects.stream().filter(project -> code.equals(WorkRules.str(project.get("code")))).findFirst().orElse(null);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(Object value) {
        return value instanceof Map<?, ?> input ? (Map<String, Object>) input : new LinkedHashMap<>();
    }

    @SuppressWarnings("unchecked")
    private static Map<String, String> stringMap(Object value) {
        if (!(value instanceof Map<?, ?> input)) {
            throw WorkHttp.fail("个人数量格式错误");
        }
        Map<String, String> result = new LinkedHashMap<>();
        input.forEach((key, item) -> result.put(String.valueOf(key), item == null ? "" : String.valueOf(item)));
        return result;
    }

    private static List<Long> longList(Object value) {
        if (value == null) {
            return List.of();
        }
        if (!(value instanceof List<?> list)) {
            throw WorkHttp.fail("补录人员格式错误");
        }
        List<Long> result = new ArrayList<>();
        for (Object item : list) {
            if (!isSafeInteger(item) || WorkRules.id(item) <= 0) {
                throw WorkHttp.fail("补录人员格式错误");
            }
            result.add(WorkRules.id(item));
        }
        return result;
    }

    private static boolean isSafeInteger(Object value) {
        if (!(value instanceof Number number) || number.doubleValue() != number.longValue()) {
            return false;
        }
        long id = number.longValue();
        return id > 0 && id <= 9007199254740991L;
    }

    private static boolean validDate(String value) {
        if (!value.matches("\\d{4}-\\d{2}-\\d{2}(T\\d{2}:\\d{2}(:\\d{2})?)?")) {
            return false;
        }
        try {
            if (value.contains("T")) {
                LocalDateTime.parse(value.length() == 16 ? value + ":00" : value);
            } else {
                LocalDate.parse(value);
            }
            return true;
        } catch (Exception exception) {
            return false;
        }
    }

    private static boolean validLink(String link) {
        try {
            String protocol = new java.net.URI(link).getScheme();
            return "http".equals(protocol) || "https".equals(protocol);
        } catch (Exception exception) {
            return false;
        }
    }

    private static String blankObject(Object value) {
        String text = text(value);
        return text.isBlank() ? "{}" : text;
    }

    private static String text(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private static String chinaDay(String value) {
        if (value == null || value.isBlank()) {
            return "";
        }
        try {
            Instant instant = value.endsWith("Z") || value.contains("+") ? Instant.parse(value) : (value.contains("T") ? LocalDateTime.parse(value.replace("Z", "")).toInstant(ZoneOffset.UTC) : LocalDate.parse(value).atStartOfDay().toInstant(ZoneOffset.UTC));
            return instant.plus(Duration.ofHours(8)).toString().substring(0, 10);
        } catch (Exception exception) {
            return "";
        }
    }

    private WorkDb open() throws SQLException {
        WorkDb db=new WorkDb(databaseUrl);try{WorkTaskKind.ensure(db);return db;}catch(SQLException e){db.close();throw e;}
    }

    private record Snapshot(List<Map<String, Object>> projects, List<Map<String, Object>> tasks, List<Map<String, Object>> members) {
    }
}
