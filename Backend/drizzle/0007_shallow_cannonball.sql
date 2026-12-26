CREATE TABLE `service_zones` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`city` varchar(80) NOT NULL DEFAULT 'Tiruchirappalli',
	`center_lat` double NOT NULL,
	`center_lng` double NOT NULL,
	`radius_km` double NOT NULL DEFAULT 20,
	`description` text,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_by` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `service_zones_id` PRIMARY KEY(`id`),
	CONSTRAINT `service_zones_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
ALTER TABLE `service_zones` ADD CONSTRAINT `service_zones_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_service_zones_active` ON `service_zones` (`is_active`);