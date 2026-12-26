CREATE TABLE `driver_settlements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`driver_id` int NOT NULL,
	`settlement_date` varchar(10) NOT NULL,
	`completed_rides_count` int NOT NULL DEFAULT 0,
	`gross_revenue` decimal(10,2) NOT NULL,
	`commission_percent` decimal(5,2) NOT NULL,
	`commission_amount` decimal(10,2) NOT NULL,
	`deductions` decimal(10,2) NOT NULL DEFAULT '0.00',
	`bonus_amount` decimal(10,2) NOT NULL DEFAULT '0.00',
	`net_payout` decimal(10,2) NOT NULL,
	`payment_method` enum('upi','bank_transfer','cash','other') NOT NULL DEFAULT 'upi',
	`payment_reference` varchar(120),
	`notes` text,
	`status` enum('pending','settled') NOT NULL DEFAULT 'settled',
	`settled_by` int,
	`settled_at` timestamp NOT NULL DEFAULT (now()),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `driver_settlements_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_driver_settlement_day` UNIQUE(`driver_id`,`settlement_date`)
);
--> statement-breakpoint
ALTER TABLE `drivers` ADD `bank_account_name` varchar(120);--> statement-breakpoint
ALTER TABLE `drivers` ADD `bank_account_number` varchar(40);--> statement-breakpoint
ALTER TABLE `drivers` ADD `bank_ifsc_code` varchar(20);--> statement-breakpoint
ALTER TABLE `drivers` ADD `bank_name` varchar(120);--> statement-breakpoint
ALTER TABLE `drivers` ADD `upi_id` varchar(120);--> statement-breakpoint
ALTER TABLE `driver_settlements` ADD CONSTRAINT `driver_settlements_driver_id_drivers_id_fk` FOREIGN KEY (`driver_id`) REFERENCES `drivers`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `driver_settlements` ADD CONSTRAINT `driver_settlements_settled_by_users_id_fk` FOREIGN KEY (`settled_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_settlements_date` ON `driver_settlements` (`settlement_date`);--> statement-breakpoint
CREATE INDEX `idx_settlements_driver` ON `driver_settlements` (`driver_id`);