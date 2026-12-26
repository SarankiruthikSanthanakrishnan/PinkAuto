CREATE TABLE `ride_invoices` (
	`id` int AUTO_INCREMENT NOT NULL,
	`invoice_number` varchar(40) NOT NULL,
	`ride_id` int NOT NULL,
	`passenger_id` int NOT NULL,
	`driver_id` int,
	`vehicle_id` int,
	`distance_km` double NOT NULL DEFAULT 0,
	`co_passenger_count` int NOT NULL DEFAULT 0,
	`base_fare` decimal(10,2) NOT NULL,
	`per_km_fare` decimal(10,2) NOT NULL,
	`distance_fare` decimal(10,2) NOT NULL,
	`co_passenger_fee_rate` decimal(10,2) NOT NULL DEFAULT '0.00',
	`co_passenger_fee_total` decimal(10,2) NOT NULL DEFAULT '0.00',
	`min_fare_applied` boolean NOT NULL DEFAULT false,
	`subtotal_fare` decimal(10,2) NOT NULL,
	`discount_amount` decimal(10,2) NOT NULL DEFAULT '0.00',
	`applied_offer_code` varchar(40),
	`total_amount` decimal(10,2) NOT NULL,
	`payment_method` varchar(20) NOT NULL DEFAULT 'cash',
	`payment_status` varchar(20) NOT NULL DEFAULT 'pending',
	`issued_at` timestamp NOT NULL DEFAULT (now()),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `ride_invoices_id` PRIMARY KEY(`id`),
	CONSTRAINT `ride_invoices_invoice_number_unique` UNIQUE(`invoice_number`),
	CONSTRAINT `uq_ride_invoice_ride_id` UNIQUE(`ride_id`)
);
--> statement-breakpoint
ALTER TABLE `ride_invoices` ADD CONSTRAINT `ride_invoices_ride_id_rides_id_fk` FOREIGN KEY (`ride_id`) REFERENCES `rides`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ride_invoices` ADD CONSTRAINT `ride_invoices_passenger_id_passengers_id_fk` FOREIGN KEY (`passenger_id`) REFERENCES `passengers`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ride_invoices` ADD CONSTRAINT `ride_invoices_driver_id_drivers_id_fk` FOREIGN KEY (`driver_id`) REFERENCES `drivers`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ride_invoices` ADD CONSTRAINT `ride_invoices_vehicle_id_vehicles_id_fk` FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_ride_invoices_passenger_id` ON `ride_invoices` (`passenger_id`);--> statement-breakpoint
CREATE INDEX `idx_ride_invoices_driver_id` ON `ride_invoices` (`driver_id`);