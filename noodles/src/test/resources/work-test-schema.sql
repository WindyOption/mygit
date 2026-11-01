CREATE TABLE `members` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`role` text DEFAULT 'executor' NOT NULL
);
CREATE TABLE `project_executors` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`member_id` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
);
CREATE TABLE `projects` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`client` text,
	`total_count` text,
	`owner_id` integer,
	`priority` text DEFAULT '中' NOT NULL,
	`status` text DEFAULT '待开始' NOT NULL,
	`start_date` text,
	`draft_date` text,
	`final_date` text,
	`preview_url` text,
	`final_url` text,
	`notes` text,
	`created_at` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
);
CREATE TABLE `tasks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`assignee_id` integer,
	`title` text NOT NULL,
	`quantity` text,
	`status` text DEFAULT '待完成' NOT NULL,
	`priority` text DEFAULT '中' NOT NULL,
	`is_urgent` integer DEFAULT false NOT NULL,
	`scheduled_at` text,
	`due_at` text,
	`notes` text,
	`created_at` text DEFAULT 'CURRENT_TIMESTAMP' NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`assignee_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
);
CREATE TABLE work_members (id INTEGER PRIMARY KEY AUTOINCREMENT,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'employee', `active` integer DEFAULT 1 NOT NULL, `disabled_at` text DEFAULT '' NOT NULL);
CREATE TABLE work_projects (id INTEGER PRIMARY KEY AUTOINCREMENT,code TEXT UNIQUE NOT NULL,name TEXT NOT NULL,client TEXT DEFAULT '',total_count TEXT DEFAULT '',owner TEXT DEFAULT '',priority TEXT DEFAULT '中',status TEXT DEFAULT '待开始',executors TEXT DEFAULT '',start_date TEXT DEFAULT '',draft_date TEXT DEFAULT '',final_date TEXT DEFAULT '',progress INTEGER DEFAULT 0,notes TEXT DEFAULT '',created_at TEXT DEFAULT CURRENT_TIMESTAMP, completion_preview_url TEXT NOT NULL DEFAULT '', `reviewer_id` integer DEFAULT 0 NOT NULL, `completed_by` text DEFAULT '' NOT NULL, `completed_at` text DEFAULT '' NOT NULL, `owner_id` integer DEFAULT 0 NOT NULL, `executor_ids` text DEFAULT '[]' NOT NULL, `executor_quantities` text DEFAULT '{}' NOT NULL);
CREATE TABLE work_tasks (id INTEGER PRIMARY KEY AUTOINCREMENT,project_code TEXT NOT NULL,title TEXT NOT NULL,assignee_name TEXT NOT NULL,assignee_email TEXT DEFAULT '',owner_name TEXT DEFAULT '',quantity TEXT DEFAULT '',status TEXT DEFAULT '待完成',is_urgent INTEGER DEFAULT 0,scheduled_at TEXT DEFAULT '',due_at TEXT DEFAULT '',notes TEXT DEFAULT '',created_at TEXT DEFAULT CURRENT_TIMESTAMP, `reviewer_id` integer DEFAULT 0 NOT NULL, `review_note` text DEFAULT '' NOT NULL, `reviewed_by` text DEFAULT '' NOT NULL, `reviewed_at` text DEFAULT '' NOT NULL, `submitted_at` text DEFAULT '' NOT NULL, `project_id` integer DEFAULT 0 NOT NULL, `assignee_id` integer DEFAULT 0 NOT NULL, `owner_id` integer DEFAULT 0 NOT NULL, `progress` integer, `progress_version` integer DEFAULT 0 NOT NULL, `progress_updated_at` text DEFAULT '' NOT NULL, `progress_updated_by` integer DEFAULT 0 NOT NULL, `is_rework` integer DEFAULT 0 NOT NULL, `performance_excluded` integer DEFAULT 0 NOT NULL, assignee_quantities TEXT NOT NULL DEFAULT "{}", assignee_ids TEXT NOT NULL DEFAULT "[]");
CREATE UNIQUE INDEX `members_email_unique` ON `members` (`email`);
CREATE UNIQUE INDEX `projects_code_unique` ON `projects` (`code`);
CREATE INDEX idx_work_projects_status ON work_projects(status);
CREATE INDEX idx_work_tasks_assignee_due ON work_tasks(assignee_email,due_at);
CREATE TABLE _cf_METADATA (
        key INTEGER PRIMARY KEY,
        value BLOB
      );
CREATE TABLE `work_handovers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`task_id` integer NOT NULL,
	`from_id` integer NOT NULL,
	`to_id` integer NOT NULL,
	`actor_id` integer NOT NULL,
	`created_at` text NOT NULL
);
CREATE TABLE `lan_accounts` (
	`member_id` integer PRIMARY KEY NOT NULL,
	`salt` text NOT NULL,
	`digest` text NOT NULL
);
CREATE TABLE `lan_invites` (
	`hash` text PRIMARY KEY NOT NULL,
	`member_id` integer NOT NULL,
	`email` text NOT NULL,
	`expires` integer NOT NULL
);
CREATE TABLE `lan_sessions` (
	`hash` text PRIMARY KEY NOT NULL,
	`member_id` integer NOT NULL,
	`expires` integer NOT NULL
);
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
CREATE TABLE `work_review_recalls` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`task_id` integer NOT NULL,
	`actor_id` integer NOT NULL,
	`actor_name` text NOT NULL,
	`reason` text NOT NULL,
	`created_at` text NOT NULL,
	`previous_reviewer` text NOT NULL,
	`previous_reviewed_at` text NOT NULL,
	`previous_review_note` text NOT NULL
);
