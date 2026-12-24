CREATE TABLE `posts` (
    `id` text PRIMARY KEY NOT NULL,
    `author_id` text NOT NULL,
    `kind` text NOT NULL CHECK (`kind` IN ('text', 'photo', 'video')),
    `destination` text NOT NULL CHECK (`destination` IN ('snips', 'home')) DEFAULT 'snips',
    `text` text NOT NULL DEFAULT '',
    `media_url` text,
    `poster_url` text,
    `video_duration_sec` real,
    `video_aspect_ratio` real,
    `created_at` integer NOT NULL,
    `updated_at` integer NOT NULL,
    FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `posts_author_idx` ON `posts` (`author_id`);--> statement-breakpoint
CREATE INDEX `posts_created_idx` ON `posts` (`created_at`);--> statement-breakpoint
CREATE INDEX `posts_kind_idx` ON `posts` (`kind`);--> statement-breakpoint
CREATE INDEX `posts_destination_idx` ON `posts` (`destination`);