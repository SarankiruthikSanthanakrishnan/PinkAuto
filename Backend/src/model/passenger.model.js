import {
  mysqlTable,
  int,
  varchar,
  double,
  timestamp,
} from 'drizzle-orm/mysql-core';
import { users } from './user.model.js';

export const passengers = mysqlTable('passengers', {
  id: int('id').autoincrement().primaryKey(),
  userId: int('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  emergencyContactName: varchar('emergency_contact_name', { length: 120 }),
  emergencyContactPhone: varchar('emergency_contact_phone', { length: 20 }),
  preferredPickupAddress: varchar('preferred_pickup_address', { length: 255 }),
  totalRides: int('total_rides').notNull().default(0),
  rating: double('rating').notNull().default(5.0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
});
