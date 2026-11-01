package com.ohcolours.work;

import java.sql.SQLException;

/** Explicit task type; urgency is independent. Never infer revision work from an old urgent flag. */
public final class WorkTaskKind {
    private WorkTaskKind() {}
    public static synchronized void ensure(WorkDb db) throws SQLException {
        if(db.one("SELECT name FROM sqlite_master WHERE type='table' AND name='work_tasks'")==null)return;
        if(db.query("PRAGMA table_info(work_tasks)").stream().anyMatch(c->"task_kind".equals(c.get("name"))))return;
        db.begin();
        try {
            db.schema("ALTER TABLE work_tasks ADD COLUMN task_kind TEXT NOT NULL DEFAULT 'normal' CHECK(task_kind IN ('normal','rework','revision'))");
            db.update("UPDATE work_tasks SET task_kind='rework' WHERE is_rework=1");
            db.commit();
        } catch(SQLException e){db.rollback();throw e;}
    }
}
