ALTER TABLE `messages` ADD `crew_id` text;
--> statement-breakpoint
ALTER TABLE `messages` ADD `reply_to` text;
--> statement-breakpoint
ALTER TABLE `messages` ADD `forwarded` integer;
--> statement-breakpoint
ALTER TABLE `messages` ADD `file_name` text;
--> statement-breakpoint
ALTER TABLE `messages` ADD `poll` text;
--> statement-breakpoint
ALTER TABLE `messages` ADD `edited_at` integer;
--> statement-breakpoint
ALTER TABLE `messages` ADD `deleted_at` integer;
--> statement-breakpoint
ALTER TABLE `messages` ADD `expires_at` integer;
--> statement-breakpoint
CREATE INDEX `messages_crew_idx` ON `messages` (`crew_id`,`created_at`);
--> statement-breakpoint
CREATE TABLE `crews` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`photo_url` text,
	`invite_code` text NOT NULL,
	`who_sends` text DEFAULT 'all' NOT NULL,
	`who_edits` text DEFAULT 'admins' NOT NULL,
	`who_adds` text DEFAULT 'admins' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `crews_invite_code_unique` ON `crews` (`invite_code`);
--> statement-breakpoint
CREATE TABLE `crew_members` (
	`crew_id` text NOT NULL,
	`user_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
	`role` text NOT NULL,
	`muted` integer NOT NULL,
	`joined_at` integer NOT NULL,
	`received_at` integer,
	`read_at` integer,
	PRIMARY KEY(`crew_id`,`user_id`)
);
--> statement-breakpoint
CREATE INDEX `crew_members_user_idx` ON `crew_members` (`user_id`);
--> statement-breakpoint
CREATE TABLE `message_reactions` (
	`message_id` text NOT NULL,
	`user_id` text NOT NULL,
	`emoji` text NOT NULL,
	PRIMARY KEY(`message_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `message_hidden` (
	`user_id` text NOT NULL,
	`message_id` text NOT NULL,
	PRIMARY KEY(`user_id`,`message_id`)
);
--> statement-breakpoint
CREATE TABLE `message_stars` (
	`user_id` text NOT NULL,
	`message_id` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`user_id`,`message_id`)
);
--> statement-breakpoint
CREATE TABLE `message_pins` (
	`chat_key` text NOT NULL,
	`message_id` text NOT NULL,
	`pinned_at` integer NOT NULL,
	PRIMARY KEY(`chat_key`,`message_id`)
);
--> statement-breakpoint
CREATE TABLE `chat_timers` (
	`chat_key` text PRIMARY KEY NOT NULL,
	`seconds` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `poll_votes` (
	`message_id` text NOT NULL,
	`user_id` text NOT NULL,
	`choice` integer NOT NULL,
	PRIMARY KEY(`message_id`,`user_id`,`choice`)
);
