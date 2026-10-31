-- User confirmed that legacy project owner 面条 is member 1, er zhang.
UPDATE work_projects SET owner_id=1 WHERE id IN (7,8,10,13) AND owner='面条' AND owner_id=0 AND EXISTS(SELECT 1 FROM work_members WHERE id=1 AND name='er zhang' AND active=1);
