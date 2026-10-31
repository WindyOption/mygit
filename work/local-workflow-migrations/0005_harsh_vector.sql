ALTER TABLE `work_tasks` ADD `progress` integer;--> statement-breakpoint
ALTER TABLE `work_tasks` ADD `progress_version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `work_tasks` ADD `progress_updated_at` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `work_tasks` ADD `progress_updated_by` integer DEFAULT 0 NOT NULL;