CREATE TABLE `signature_visits` (
	`owner_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
	`visitor_id` text NOT NULL REFERENCES `users`(`id`) ON DELETE cascade,
	`visited_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `signature_visits_pair_idx` ON `signature_visits` (`owner_id`,`visitor_id`);
