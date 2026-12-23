package com.ohcolours.work;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** 与 app/workflow.ts、task-assignees.ts、task-progress.ts、task-amendment.ts 保持同一套判断。 */
public final class WorkRules {
    public static final Map<String, String> ROLE_LABELS = Map.of(
            "admin", "管理员",
            "employee", "内部员工",
            "supervisor", "主管",
            "coordinator", "项目统筹",
            "reviewer", "审图人员",
            "vendor", "外包协作",
            "team", "线上团队");
    public static final List<String> AMENDMENT_FIELDS = List.of("title", "quantity", "scheduled_at", "due_at", "notes", "assignee_quantities");
    public static final List<String> AMENDMENT_REVISION_FIELDS = List.of(
            "title", "quantity", "scheduled_at", "due_at", "notes", "assignee_quantities",
            "id", "project_id", "project_code", "assignee_id", "assignee_ids",
            "owner_id", "reviewer_id", "status", "is_urgent", "is_rework", "reviewed_at", "reviewed_by", "review_note", "submitted_at", "task_kind");
    private static final ObjectMapper JSON = new ObjectMapper();

    private WorkRules() {
    }

    public static boolean hasRole(Map<String, Object> member, String... roles) {
        if (member == null || member.get("role") == null) {
            return false;
        }
        Set<String> wanted = Set.of(roles);
        for (String role : String.valueOf(member.get("role")).split(",")) {
            if (wanted.contains(role)) {
                return true;
            }
        }
        return false;
    }

    public static boolean internal(Map<String, Object> member) {
        return member != null && !hasRole(member, "vendor", "team");
    }

    public static boolean owns(Map<String, Object> member, Map<String, Object> project) {
        return member != null && internal(member) && project != null && id(project.get("owner_id")) == id(member.get("id"));
    }

    public static boolean canAllocate(Map<String, Object> member) {
        return hasRole(member, "admin", "coordinator", "supervisor");
    }

    public static boolean canAllocate(Map<String, Object> member, Map<String, Object> project) {
        return canAllocate(member) || owns(member, project);
    }

    public static boolean canConfirmQuantities(Map<String, Object> member, Map<String, Object> project) {
        return project != null && internal(member) && truthy(member.get("active"))
                && (hasRole(member, "admin", "coordinator", "supervisor") || owns(member, project));
    }

    public static boolean canClose(Map<String, Object> member) {
        return hasRole(member, "admin", "supervisor");
    }

    public static boolean canSeeFinal(Map<String, Object> member, Map<String, Object> project) {
        return hasRole(member, "admin", "coordinator") || owns(member, project);
    }

    public static boolean canUpdateTaskProgress(Map<String, Object> member, Map<String, Object> task, Map<String, Object> project) {
        return hasRole(member, "admin", "coordinator") || owns(member, project) || (project == null && internal(member) && id(task.get("owner_id")) == id(member.get("id")));
    }

    public static boolean assigned(Map<String, Object> member, Map<String, Object> task) {
        return member != null && taskAssigneeIds(task).contains(id(member.get("id")));
    }

    public static long reviewerId(Map<String, Object> task, Map<String, Object> project) {
        long direct = id(task.get("reviewer_id"));
        if (direct != 0) {
            return direct;
        }
        return project == null ? 0 : id(project.get("reviewer_id"));
    }

    public static boolean canReview(Map<String, Object> member, Map<String, Object> task, Map<String, Object> project) {
        if (member == null || assigned(member, task)) {
            return false;
        }
        return hasRole(member, "admin") || owns(member, project) || (hasRole(member, "reviewer") && reviewerId(task, project) == id(member.get("id")));
    }

    public static boolean canSubmit(Map<String, Object> member, Map<String, Object> task, Map<String, Object> project) {
        boolean teamTask = truthy(task.get("assignee_is_team"));
        return assigned(member, task) || hasRole(member, "admin") || (teamTask && (hasRole(member, "admin", "coordinator") || owns(member, project) || (internal(member) && id(task.get("owner_id")) == id(member.get("id")))));
    }

    public static boolean canSeeTask(Map<String, Object> member, Map<String, Object> task, Map<String, Object> project) {
        return hasRole(member, "admin", "supervisor", "coordinator") || assigned(member, task) || owns(member, project) || (internal(member) && id(task.get("owner_id")) == id(member.get("id"))) || canReview(member, task, project);
    }

    public static boolean canSeeProject(Map<String, Object> member, Map<String, Object> project, List<Map<String, Object>> tasks) {
        if (hasRole(member, "admin", "supervisor", "coordinator")) {
            return true;
        }
        if (hasRole(member, "admin", "reviewer") && id(project.get("reviewer_id")) == id(member.get("id"))) {
            return true;
        }
        if (owns(member, project)) {
            return true;
        }
        List<Long> executors = ids(project.get("executor_ids"));
        if (internal(member) && executors.contains(id(member.get("id")))) {
            return true;
        }
        for (Map<String, Object> task : tasks) {
            if (id(task.get("project_id")) == id(project.get("id")) && canSeeTask(member, task, project)) {
                return true;
            }
        }
        return false;
    }

    public static boolean canLink(Map<String, Object> member, Map<String, Object> project, List<Map<String, Object>> tasks) {
        if (member == null || (member.get("active") != null && id(member.get("active")) == 0)) {
            return false;
        }
        if (hasRole(member, "admin", "coordinator", "supervisor") || owns(member, project)) {
            return true;
        }
        if (!(hasRole(member, "employee") && internal(member) && project != null)) {
            return false;
        }
        if (ids(project.get("executor_ids")).contains(id(member.get("id")))) {
            return true;
        }
        for (Map<String, Object> task : tasks) {
            if (id(task.get("project_id")) == id(project.get("id")) && taskAssigneeIds(task).contains(id(member.get("id")))) {
                return true;
            }
        }
        return false;
    }

    public static List<Long> sharedAssigneeIds(Map<String, Object> task) {
        Object raw = task.get("assignee_ids");
        List<?> values;
        try {
            if (raw instanceof String text) {
                values = JSON.readValue(text, List.class);
            } else if (raw instanceof List<?> list) {
                values = list;
            } else {
                return List.of();
            }
        } catch (Exception exception) {
            return List.of();
        }
        LinkedHashSet<Long> ids = new LinkedHashSet<>();
        for (Object value : values) {
            long id = id(value);
            if (id > 0) {
                ids.add(id);
            }
        }
        return new ArrayList<>(ids);
    }

    public static List<Long> taskAssigneeIds(Map<String, Object> task) {
        List<Long> shared = sharedAssigneeIds(task);
        if (!shared.isEmpty()) {
            return shared;
        }
        long assignee = id(task.get("assignee_id"));
        return assignee > 0 ? List.of(assignee) : List.of();
    }

    public static boolean isSharedTask(Map<String, Object> task) {
        return !sharedAssigneeIds(task).isEmpty();
    }

    public static Map<String, String> normalizeQuantities(Object value, Collection<Long> ids) {
        if (value == null) {
            return new LinkedHashMap<>();
        }
        if (!(value instanceof Map<?, ?> input)) {
            throw new IllegalArgumentException("个人数量格式错误");
        }
        Map<String, String> result = new LinkedHashMap<>();
        for (Long id : ids) {
            Object raw = input.get(String.valueOf(id));
            if (raw == null) {
                raw = input.get(id.intValue());
            }
            String quantity = raw == null ? "" : String.valueOf(raw).trim();
            if (!quantity.isEmpty() && !quantity.matches("\\d+(\\.0{1,2})?")) {
                throw new IllegalArgumentException("个人实际数量请填写非负整数，不支持小数");
            }
            if (!quantity.isEmpty()) {
                result.put(String.valueOf(id), WorkQuantity.number(quantity).toPlainString());
            }
        }
        return result;
    }

    public static int newTaskPerformanceExclusion(Map<String, Object> task) {
        return "revision".equals(taskKind(task)) ? 1 : 0;
    }

    public static String taskKind(Map<String,Object> task){
        String kind=str(task.get("task_kind"));
        if(kind.isBlank())return truthy(task.get("is_rework"))?"rework":"normal";
        if(!Set.of("normal","rework","revision").contains(kind))throw WorkHttp.fail("请选择普通修图、加修或修改任务");
        return kind;
    }
    public static boolean followUp(Map<String,Object> task){return !"normal".equals(taskKind(task));}
    public static boolean projectTaskOpen(Map<String,Object> task,Map<String,Object> project){return project==null||!"已完成".equals(project.get("status"))||followUp(task);}

    public static String amendmentVersion(Map<String, Object> task) {
        List<Object> values = new ArrayList<>();
        for (String field : AMENDMENT_REVISION_FIELDS) {
            values.add(task.get(field));
        }
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(JSON.writeValueAsBytes(values));
            StringBuilder hex = new StringBuilder();
            for (byte value : digest) {
                hex.append(String.format("%02x", value));
            }
            return hex.toString();
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }

    public static long id(Object value) {
        if (value instanceof Number number) {
            return number.longValue();
        }
        if (value == null || String.valueOf(value).isBlank()) {
            return 0;
        }
        try {
            return Long.parseLong(String.valueOf(value));
        } catch (NumberFormatException exception) {
            return 0;
        }
    }

    public static String str(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    public static boolean truthy(Object value) {
        if (value instanceof Boolean flag) {
            return flag;
        }
        if (value instanceof Number number) {
            return number.doubleValue() != 0;
        }
        return value != null && !String.valueOf(value).isBlank() && !"0".equals(String.valueOf(value)) && !"false".equals(String.valueOf(value));
    }

    @SuppressWarnings("unchecked")
    public static List<Long> ids(Object value) {
        if (value instanceof Collection<?> collection) {
            List<Long> result = new ArrayList<>();
            for (Object item : collection) {
                long id = id(item);
                if (id > 0) {
                    result.add(id);
                }
            }
            return result;
        }
        return sharedAssigneeIds(Map.of("assignee_ids", value == null ? "[]" : value));
    }

    public static String json(Object value) {
        try {
            return JSON.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new IllegalArgumentException(exception.getMessage());
        }
    }

    public static Object parseJson(Object value, Object fallback) {
        if (!(value instanceof String text) || text.isBlank()) {
            return fallback;
        }
        try {
            if (text.trim().startsWith("[")) {
                return JSON.readValue(text, List.class);
            }
            return JSON.readValue(text, LinkedHashMap.class);
        } catch (Exception exception) {
            return fallback;
        }
    }
}
