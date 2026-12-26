CREATE TABLE IF NOT EXISTS `post_saves` (
	`post_id` text NOT NULL REFERENCES `posts`(`id`) ON DELETE cascade,
	`user_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `post_saves_post_user_idx` ON `post_saves` (`post_id`,`user_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `post_saves_user_idx` ON `post_saves` (`user_id`);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `post_reposts` (
	`post_id` text NOT NULL REFERENCES `posts`(`id`) ON DELETE cascade,
	`user_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `post_reposts_post_user_idx` ON `post_reposts` (`post_id`,`user_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `post_reposts_user_idx` ON `post_reposts` (`user_id`);
