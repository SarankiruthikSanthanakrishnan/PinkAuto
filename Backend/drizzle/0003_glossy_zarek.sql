ALTER TABLE `drivers` ADD `location_updated_at` timestamp;--> statement-breakpoint
ALTER TABLE `rides` ADD `actual_distance_km` double;--> statement-breakpoint
ALTER TABLE `rides` ADD `route_path` json;--> statement-breakpoint
ALTER TABLE `rides` ADD `route_snapshot` json;