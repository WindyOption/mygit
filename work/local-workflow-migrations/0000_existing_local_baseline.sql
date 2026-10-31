CREATE TABLE `work_members` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`role` text DEFAULT 'employee' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `work_members_email_unique` ON `work_members` (`email`);--> statement-breakpoint
CREATE TABLE `work_projects` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`client` text DEFAULT '',
	`total_count` text DEFAULT '',
	`owner` text DEFAULT '',
	`priority` text DEFAULT '中',
	`status` text DEFAULT '待开始',
	`executors` text DEFAULT '',
	`start_date` text DEFAULT '',
	`draft_date` text DEFAULT '',
	`final_date` text DEFAULT '',
	`progress` integer DEFAULT 0,
	`notes` text DEFAULT '',
	`created_at` text DEFAULT 'CURRENT_TIMESTAMP',
	`completion_preview_url` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `work_projects_code_unique` ON `work_projects` (`code`);--> statement-breakpoint
CREATE TABLE `work_tasks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_code` text NOT NULL,
	`title` text NOT NULL,
	`assignee_name` text NOT NULL,
	`assignee_email` text DEFAULT '',
	`owner_name` text DEFAULT '',
	`quantity` text DEFAULT '',
	`status` text DEFAULT '待完成',
	`is_urgent` integer DEFAULT 0,
	`scheduled_at` text DEFAULT '',
	`due_at` text DEFAULT '',
	`notes` text DEFAULT '',
	`created_at` text DEFAULT 'CURRENT_TIMESTAMP'
);
