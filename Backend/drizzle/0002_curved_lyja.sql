CREATE TABLE `fare_settings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`vehicle_type` enum('auto') NOT NULL DEFAULT 'auto',
	`base_fare` decimal(10,2) NOT NULL DEFAULT '30.00',
	`per_km_fare` decimal(10,2) NOT NULL DEFAULT '15.00',
	`min_fare` decimal(10,2) NOT NULL DEFAULT '40.00',
	`co_passenger_fee` decimal(10,2) NOT NULL DEFAULT '0.00',
	`updated_by` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `fare_settings_id` PRIMARY KEY(`id`),
	CONSTRAINT `fare_settings_vehicle_type_unique` UNIQUE(`vehicle_type`)
);
--> statement-breakpoint
CREATE TABLE `festival_offers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`code` varchar(40) NOT NULL,
	`title` varchar(120) NOT NULL,
	`festival_name` varchar(80) NOT NULL,
	`description` text,
	`discount_type` enum('percentage','flat') NOT NULL DEFAULT 'percentage',
	`discount_value` decimal(10,2) NOT NULL,
	`max_discount` decimal(10,2),
	`min_ride_fare` decimal(10,2) NOT NULL DEFAULT '0.00',
	`start_date` timestamp NOT NULL,
	`end_date` timestamp NOT NULL,
	`usage_limit` int,
	`used_count` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_by` int,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `festival_offers_id` PRIMARY KEY(`id`),
	CONSTRAINT `festival_offers_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
ALTER TABLE `rides` ADD `base_fare_amount` decimal(10,2);--> statement-breakpoint
ALTER TABLE `rides` ADD `discount_amount` decimal(10,2) DEFAULT '0.00' NOT NULL;--> statement-breakpoint
ALTER TABLE `rides` ADD `applied_offer_id` int;--> statement-breakpoint
ALTER TABLE `rides` ADD `applied_offer_code` varchar(40);--> statement-breakpoint
ALTER TABLE `fare_settings` ADD CONSTRAINT `fare_settings_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `festival_offers` ADD CONSTRAINT `festival_offers_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_offers_active_dates` ON `festival_offers` (`is_active`,`start_date`,`end_date`);--> statement-breakpoint
CREATE INDEX `idx_offers_festival` ON `festival_offers` (`festival_name`);--> statement-breakpoint
ALTER TABLE `rides` ADD CONSTRAINT `rides_applied_offer_id_festival_offers_id_fk` FOREIGN KEY (`applied_offer_id`) REFERENCES `festival_offers`(`id`) ON DELETE set null ON UPDATE no action;