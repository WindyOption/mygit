ALTER TABLE `work_projects` ADD `reviewer_id` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `work_projects` ADD `completed_by` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `work_projects` ADD `completed_at` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `work_tasks` ADD `reviewer_id` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `work_tasks` ADD `review_note` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `work_tasks` ADD `reviewed_by` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `work_tasks` ADD `reviewed_at` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `work_tasks` ADD `submitted_at` text DEFAULT '' NOT NULL;