ALTER TABLE `users` ADD `message_from` text;
--> statement-breakpoint
ALTER TABLE `users` ADD `comment_from` text;
--> statement-breakpoint
ALTER TABLE `users` ADD `activity_off` text;
--> statement-breakpoint
ALTER TABLE `sessions` ADD `device` text;
--> statement-breakpoint
CREATE TABLE `hidden_posts` (
	`user_id` text NOT NULL,
	`post_id` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `post_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `read_notes` (
	`user_id` text NOT NULL,
	`note_id` text NOT NULL,
	PRIMARY KEY(`user_id`, `note_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
