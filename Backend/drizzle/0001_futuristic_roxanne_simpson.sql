CREATE TABLE `sos_alerts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`ride_id` int,
	`lat` double,
	`lng` double,
	`address` varchar(255),
	`message` text,
	`status` enum('active','acknowledged','resolved') NOT NULL DEFAULT 'active',
	`acknowledged_by` int,
	`acknowledged_at` timestamp,
	`resolved_at` timestamp,
	`resolution_note` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `sos_alerts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `rides` MODIFY COLUMN `vehicle_type` enum('auto') NOT NULL DEFAULT 'auto';--> statement-breakpoint
ALTER TABLE `vehicles` MODIFY COLUMN `vehicle_type` enum('auto') NOT NULL DEFAULT 'auto';--> statement-breakpoint
ALTER TABLE `rides` ADD `co_passenger_count` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `sos_alerts` ADD CONSTRAINT `sos_alerts_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sos_alerts` ADD CONSTRAINT `sos_alerts_ride_id_rides_id_fk` FOREIGN KEY (`ride_id`) REFERENCES `rides`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sos_alerts` ADD CONSTRAINT `sos_alerts_acknowledged_by_users_id_fk` FOREIGN KEY (`acknowledged_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_sos_user_id` ON `sos_alerts` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_sos_ride_id` ON `sos_alerts` (`ride_id`);--> statement-breakpoint
CREATE INDEX `idx_sos_status` ON `sos_alerts` (`status`);