-- Apply once, explicitly after 0003. No schema changes at server startup.
CREATE TRIGGER lan_revoke_member_update AFTER UPDATE OF active,email,role ON work_members
WHEN OLD.active<>NEW.active OR OLD.email<>NEW.email OR OLD.role<>NEW.role
BEGIN
 DELETE FROM lan_sessions WHERE member_id=NEW.id;
 DELETE FROM lan_invites WHERE member_id=NEW.id;
 DELETE FROM lan_accounts WHERE member_id=NEW.id AND OLD.email<>NEW.email;
END;
CREATE TRIGGER lan_revoke_member_delete AFTER DELETE ON work_members
BEGIN
 DELETE FROM lan_sessions WHERE member_id=OLD.id;
 DELETE FROM lan_invites WHERE member_id=OLD.id;
 DELETE FROM lan_accounts WHERE member_id=OLD.id;
END;
