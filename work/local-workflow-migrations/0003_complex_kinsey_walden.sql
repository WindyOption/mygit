CREATE TABLE `lan_accounts` (
	`member_id` integer PRIMARY KEY NOT NULL,
	`salt` text NOT NULL,
	`digest` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `lan_invites` (
	`hash` text PRIMARY KEY NOT NULL,
	`member_id` integer NOT NULL,
	`email` text NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `lan_sessions` (
	`hash` text PRIMARY KEY NOT NULL,
	`member_id` integer NOT NULL,
	`expires` integer NOT NULL
);
