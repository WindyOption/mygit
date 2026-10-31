CREATE TABLE `work_handovers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`task_id` integer NOT NULL,
	`from_id` integer NOT NULL,
	`to_id` integer NOT NULL,
	`actor_id` integer NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `work_members` ADD `active` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `work_members` ADD `disabled_at` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `work_projects` ADD `owner_id` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `work_projects` ADD `executor_ids` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `work_tasks` ADD `project_id` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `work_tasks` ADD `assignee_id` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `work_tasks` ADD `owner_id` integer DEFAULT 0 NOT NULL;