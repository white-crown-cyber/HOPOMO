CREATE TABLE `chat_prefs` (
	`user_id` text NOT NULL,
	`chat_id` text NOT NULL,
	`pinned` integer,
	`archived` integer,
	`muted` integer,
	PRIMARY KEY(`user_id`,`chat_id`)
);
