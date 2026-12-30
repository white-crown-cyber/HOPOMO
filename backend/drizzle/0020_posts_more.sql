ALTER TABLE `posts` ADD `more_media` text;
--> statement-breakpoint
CREATE TABLE `post_views` (
	`post_id` text NOT NULL,
	`user_id` text NOT NULL,
	PRIMARY KEY(`post_id`,`user_id`)
);
