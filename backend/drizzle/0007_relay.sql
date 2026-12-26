CREATE TABLE `messages` (
	`id` text PRIMARY KEY NOT NULL,
	`sender_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
	`recipient_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
	`text` text DEFAULT '' NOT NULL,
	`post_id` text REFERENCES `posts`(`id`) ON DELETE set null,
	`created_at` integer NOT NULL,
	`received_at` integer,
	`seen_at` integer
);
--> statement-breakpoint
CREATE INDEX `messages_sender_idx` ON `messages` (`sender_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `messages_recipient_idx` ON `messages` (`recipient_id`,`created_at`);
--> statement-breakpoint
CREATE TABLE `message_requests` (
	`user_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
	`other_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
	`accepted` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `message_requests_pair_idx` ON `message_requests` (`user_id`,`other_id`);
