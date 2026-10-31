ALTER TABLE `work_tasks` ADD `assignee_quantities` text DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE `work_tasks` ADD `assignee_ids` text DEFAULT '[]' NOT NULL;