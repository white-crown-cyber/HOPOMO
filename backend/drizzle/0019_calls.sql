CREATE TABLE `call_permissions` (
	`user_a` text NOT NULL,
	`user_b` text NOT NULL,
	`requested_by` text NOT NULL,
	`accepted` integer,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`user_a`,`user_b`)
);
