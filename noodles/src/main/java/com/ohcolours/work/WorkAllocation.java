package com.ohcolours.work;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;

/** A single transaction edits the project total and all task quantities together. */
public final class WorkAllocation {
    private WorkAllocation() {}

    public static String version(WorkDb db, Map<String, Object> project) throws SQLException {
        List<Object> values = new ArrayList<>();
        for (String key : List.of("id", "total_count", "status", "owner_id", "reviewer_id")) values.add(project.get(key));
        for (Map<String, Object> task : db.query("SELECT * FROM work_tasks WHERE project_id=? ORDER BY id", project.get("id"))) values.add(WorkRules.amendmentVersion(task));
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(WorkRules.json(values).getBytes(StandardCharsets.UTF_8))); }
        catch (java.security.NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
    }

    public static void requireStart(String start) {
        try { java.time.LocalDateTime.parse(start); }
        catch (Exception invalid) { throw WorkHttp.fail("每条任务必须填写有效开始时间，才能计入当月绩效"); }
    }
}
