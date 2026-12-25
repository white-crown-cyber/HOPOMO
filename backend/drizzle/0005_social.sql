CREATE TABLE `post_likes` (
	`post_id` text NOT NULL REFERENCES `posts`(`id`) ON DELETE cascade,
	`user_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `post_likes_post_user_idx` ON `post_likes` (`post_id`,`user_id`);
--> statement-breakpoint
CREATE INDEX `post_likes_user_idx` ON `post_likes` (`user_id`);
--> statement-breakpoint
CREATE TABLE `follows` (
	`follower_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
	`followee_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `follows_pair_idx` ON `follows` (`follower_id`,`followee_id`);
--> statement-breakpoint
CREATE INDEX `follows_followee_idx` ON `follows` (`followee_id`);
--> statement-breakpoint
CREATE TABLE `post_comments` (
	`id` text PRIMARY KEY NOT NULL,
	`post_id` text NOT NULL REFERENCES `posts`(`id`) ON DELETE cascade,
	`author_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
	`text` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `post_comments_post_idx` ON `post_comments` (`post_id`,`created_at`);
