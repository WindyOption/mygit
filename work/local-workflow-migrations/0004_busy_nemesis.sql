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
