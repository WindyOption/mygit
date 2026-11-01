package com.ohcolours.work;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/** Compare quantities as values, never JSON formatting or floating point totals. */
public final class WorkQuantity {
    private WorkQuantity() {}

    public static BigDecimal number(Object value) {
        String text = (value instanceof BigDecimal decimal ? decimal.toPlainString() : WorkRules.str(value)).trim();
        // Historical records may have an explicit 张/套 unit; never guess free-form quantities.
        if (!text.matches("\\d+(\\.0{1,2})?(张|套)?")) {
            throw WorkHttp.fail("数量须填写非负整数，不支持小数；请先核对历史数量：" + text);
        }
        return new BigDecimal(text.replaceAll("[张套]$", "")).setScale(0);
    }

    public static Map<String, BigDecimal> quantities(Object value) {
        Object parsed = value instanceof String ? WorkRules.parseJson(value, null) : value;
        if (!(parsed instanceof Map<?, ?> input)) throw WorkHttp.fail("分图数量格式错误");
        Map<String, BigDecimal> result = new TreeMap<>();
        input.forEach((key, quantity) -> result.put(String.valueOf(key), number(quantity).stripTrailingZeros()));
        return result;
    }

    public static boolean same(Object left, Object right) {
        try { return quantities(left).equals(quantities(right)); }
        catch (WorkHttp invalid) { return false; }
    }

    public static void shared(Map<String, Object> task) {
        if (!WorkRules.isSharedTask(task)) return;
        Map<String, BigDecimal> values = quantities(task.get("assignee_quantities"));
        List<Long> ids = WorkRules.taskAssigneeIds(task);
        if (values.size() != ids.size() || ids.stream().anyMatch(id -> !values.containsKey(id.toString()))) {
            throw WorkHttp.fail("共同任务须逐人填写实际数量，才能完整计入每个人的绩效");
        }
        BigDecimal sum = values.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        if (sum.compareTo(number(task.get("quantity"))) != 0) throw WorkHttp.fail("共同任务个人数量合计必须等于任务总量");
    }

    public static void project(WorkDb db, long projectId, boolean allowUnsplit) throws java.sql.SQLException {
        if (projectId == 0) return;
        Map<String, Object> project = db.one("SELECT * FROM work_projects WHERE id=?", projectId);
        if (project == null) throw WorkHttp.fail("关联项目不存在", 404);
        check(project.get("total_count"), db.query("SELECT * FROM work_tasks WHERE project_id=?", projectId), allowUnsplit);
    }

    public static void check(Object total, List<Map<String, Object>> tasks, boolean allowUnsplit) {
        if (tasks.isEmpty() && allowUnsplit) return;
        BigDecimal target = number(total);
        BigDecimal sum = tasks.stream().map(t -> number(t.get("quantity"))).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (sum.compareTo(target) != 0) throw WorkHttp.fail("项目总量 " + target.toPlainString() + "，任务合计 " + sum.toPlainString() + "，差额 " + target.subtract(sum).toPlainString() + "。请在项目编辑中核对各人任务数量。");
    }
}
