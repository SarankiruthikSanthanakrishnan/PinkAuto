CREATE TABLE `admin_audit_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`admin_id` int,
	`action` varchar(100) NOT NULL,
	`target_type` varchar(60) NOT NULL,
	`target_id` int,
	`details` json,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `admin_audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `admins` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`department` varchar(80) DEFAULT 'Operations',
	`designation` varchar(80) DEFAULT 'Admin',
	`is_super_admin` boolean NOT NULL DEFAULT false,
	`permissions` json,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `admins_id` PRIMARY KEY(`id`),
	CONSTRAINT `admins_user_id_unique` UNIQUE(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `drivers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`license_number` varchar(64),
	`license_expiry` varchar(20),
	`license_document_path` varchar(255),
	`verification_status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`rejection_reason` text,
	`verified_by` int,
	`verified_at` timestamp,
	`is_online` boolean NOT NULL DEFAULT false,
	`current_lat` double,
	`current_lng` double,
	`total_rides` int NOT NULL DEFAULT 0,
	`rating` double NOT NULL DEFAULT 5,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `drivers_id` PRIMARY KEY(`id`),
	CONSTRAINT `drivers_user_id_unique` UNIQUE(`user_id`),
	CONSTRAINT `drivers_license_number_unique` UNIQUE(`license_number`)
);
--> statement-breakpoint
CREATE TABLE `face_verifications` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`image_path` varchar(255) NOT NULL,
	`provider` varchar(40) NOT NULL,
	`face_detected` boolean NOT NULL DEFAULT false,
	`multiple_faces` boolean NOT NULL DEFAULT false,
	`detected_gender` varchar(20),
	`confidence_score` double,
	`status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`rejection_reason` text,
	`raw_response` json,
	`reviewed_by` int,
	`reviewed_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `face_verifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `passengers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`emergency_contact_name` varchar(120),
	`emergency_contact_phone` varchar(20),
	`preferred_pickup_address` varchar(255),
	`total_rides` int NOT NULL DEFAULT 0,
	`rating` double NOT NULL DEFAULT 5,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `passengers_id` PRIMARY KEY(`id`),
	CONSTRAINT `passengers_user_id_unique` UNIQUE(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `ride_status_history` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ride_id` int NOT NULL,
	`from_status` varchar(30),
	`to_status` varchar(30) NOT NULL,
	`changed_by` int,
	`note` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `ride_status_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `rides` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ride_code` varchar(32) NOT NULL,
	`passenger_id` int NOT NULL,
	`driver_id` int,
	`vehicle_id` int,
	`pickup_address` varchar(255) NOT NULL,
	`pickup_lat` double NOT NULL,
	`pickup_lng` double NOT NULL,
	`dropoff_address` varchar(255) NOT NULL,
	`dropoff_lat` double NOT NULL,
	`dropoff_lng` double NOT NULL,
	`vehicle_type` enum('auto','bike','cab') NOT NULL DEFAULT 'auto',
	`distance_km` double NOT NULL,
	`estimated_fare` decimal(10,2) NOT NULL,
	`final_fare` decimal(10,2),
	`status` enum('requested','accepted','arrived','started','completed','cancelled') NOT NULL DEFAULT 'requested',
	`payment_method` enum('cash','upi','card','wallet') NOT NULL DEFAULT 'cash',
	`payment_status` enum('pending','paid','refunded') NOT NULL DEFAULT 'pending',
	`otp` varchar(6) NOT NULL,
	`notes` text,
	`scheduled_at` timestamp,
	`accepted_at` timestamp,
	`arrived_at` timestamp,
	`started_at` timestamp,
	`completed_at` timestamp,
	`cancelled_at` timestamp,
	`cancelled_by` int,
	`cancellation_reason` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `rides_id` PRIMARY KEY(`id`),
	CONSTRAINT `rides_ride_code_unique` UNIQUE(`ride_code`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`full_name` varchar(120) NOT NULL,
	`email` varchar(160) NOT NULL,
	`phone` varchar(20) NOT NULL,
	`password_hash` varchar(255) NOT NULL,
	`user_type` enum('passenger','driver','admin') NOT NULL,
	`gender` enum('female','male','other') NOT NULL,
	`profile_photo_path` varchar(255),
	`face_verified` boolean NOT NULL DEFAULT false,
	`face_verification_status` enum('pending','verified','rejected') NOT NULL DEFAULT 'pending',
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_unique` UNIQUE(`email`),
	CONSTRAINT `users_phone_unique` UNIQUE(`phone`)
);
--> statement-breakpoint
CREATE TABLE `vehicles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`driver_id` int NOT NULL,
	`vehicle_type` enum('auto','bike','cab') NOT NULL DEFAULT 'auto',
	`registration_number` varchar(32) NOT NULL,
	`make` varchar(64) NOT NULL,
	`model` varchar(64) NOT NULL,
	`year` int NOT NULL,
	`color` varchar(40) NOT NULL,
	`rc_number` varchar(64) NOT NULL,
	`rc_expiry` varchar(20),
	`rc_document_path` varchar(255) NOT NULL,
	`vehicle_photo_path` varchar(255),
	`insurance_number` varchar(64),
	`insurance_expiry` varchar(20),
	`rc_verification_status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`rejection_reason` text,
	`verified_by` int,
	`verified_at` timestamp,
	`is_primary` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `vehicles_id` PRIMARY KEY(`id`),
	CONSTRAINT `vehicles_registration_number_unique` UNIQUE(`registration_number`),
	CONSTRAINT `vehicles_rc_number_unique` UNIQUE(`rc_number`)
);
--> statement-breakpoint
ALTER TABLE `admin_audit_logs` ADD CONSTRAINT `admin_audit_logs_admin_id_users_id_fk` FOREIGN KEY (`admin_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `admins` ADD CONSTRAINT `admins_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `drivers` ADD CONSTRAINT `drivers_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `drivers` ADD CONSTRAINT `drivers_verified_by_users_id_fk` FOREIGN KEY (`verified_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `face_verifications` ADD CONSTRAINT `face_verifications_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `face_verifications` ADD CONSTRAINT `face_verifications_reviewed_by_users_id_fk` FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `passengers` ADD CONSTRAINT `passengers_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ride_status_history` ADD CONSTRAINT `ride_status_history_ride_id_rides_id_fk` FOREIGN KEY (`ride_id`) REFERENCES `rides`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `ride_status_history` ADD CONSTRAINT `ride_status_history_changed_by_users_id_fk` FOREIGN KEY (`changed_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `rides` ADD CONSTRAINT `rides_passenger_id_passengers_id_fk` FOREIGN KEY (`passenger_id`) REFERENCES `passengers`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `rides` ADD CONSTRAINT `rides_driver_id_drivers_id_fk` FOREIGN KEY (`driver_id`) REFERENCES `drivers`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `rides` ADD CONSTRAINT `rides_vehicle_id_vehicles_id_fk` FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `rides` ADD CONSTRAINT `rides_cancelled_by_users_id_fk` FOREIGN KEY (`cancelled_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vehicles` ADD CONSTRAINT `vehicles_driver_id_drivers_id_fk` FOREIGN KEY (`driver_id`) REFERENCES `drivers`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `vehicles` ADD CONSTRAINT `vehicles_verified_by_users_id_fk` FOREIGN KEY (`verified_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_audit_admin_id` ON `admin_audit_logs` (`admin_id`);--> statement-breakpoint
CREATE INDEX `idx_audit_target` ON `admin_audit_logs` (`target_type`,`target_id`);--> statement-breakpoint
CREATE INDEX `idx_drivers_verification_status` ON `drivers` (`verification_status`);--> statement-breakpoint
CREATE INDEX `idx_drivers_is_online` ON `drivers` (`is_online`);--> statement-breakpoint
CREATE INDEX `idx_face_verifications_user_id` ON `face_verifications` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_face_verifications_status` ON `face_verifications` (`status`);--> statement-breakpoint
CREATE INDEX `idx_ride_history_ride_id` ON `ride_status_history` (`ride_id`);--> statement-breakpoint
CREATE INDEX `idx_rides_passenger_id` ON `rides` (`passenger_id`);--> statement-breakpoint
CREATE INDEX `idx_rides_driver_id` ON `rides` (`driver_id`);--> statement-breakpoint
CREATE INDEX `idx_rides_status` ON `rides` (`status`);--> statement-breakpoint
CREATE INDEX `idx_users_user_type` ON `users` (`user_type`);--> statement-breakpoint
CREATE INDEX `idx_users_face_status` ON `users` (`face_verification_status`);--> statement-breakpoint
CREATE INDEX `idx_vehicles_driver_id` ON `vehicles` (`driver_id`);--> statement-breakpoint
CREATE INDEX `idx_vehicles_rc_status` ON `vehicles` (`rc_verification_status`);