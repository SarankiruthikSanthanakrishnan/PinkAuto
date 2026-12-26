CREATE TABLE `contact_messages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`full_name` varchar(120) NOT NULL,
	`email` varchar(160) NOT NULL,
	`phone` varchar(24),
	`subject` varchar(160) NOT NULL,
	`message` text NOT NULL,
	`status` enum('new','read','resolved') NOT NULL DEFAULT 'new',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `contact_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`ride_id` int,
	`driver_id` int,
	`review_type` enum('ride','platform') NOT NULL DEFAULT 'ride',
	`rating` int NOT NULL,
	`comment` text,
	`is_featured` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `reviews_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_review_ride_id` UNIQUE(`ride_id`)
);
--> statement-breakpoint
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_ride_id_rides_id_fk` FOREIGN KEY (`ride_id`) REFERENCES `rides`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_driver_id_drivers_id_fk` FOREIGN KEY (`driver_id`) REFERENCES `drivers`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_contact_status` ON `contact_messages` (`status`);--> statement-breakpoint
CREATE INDEX `idx_reviews_user_id` ON `reviews` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_reviews_driver_id` ON `reviews` (`driver_id`);--> statement-breakpoint
CREATE INDEX `idx_reviews_type` ON `reviews` (`review_type`);