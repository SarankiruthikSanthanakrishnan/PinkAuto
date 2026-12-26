import {
  mysqlTable,
  int,
  varchar,
  text,
  double,
  boolean,
  timestamp,
  index,
} from 'drizzle-orm/mysql-core';
import { users } from './user.model.js';

export const serviceZones = mysqlTable(
  'service_zones',
  {
    id: int('id').autoincrement().primaryKey(),
    name: varchar('name', { length: 120 }).notNull().unique(),
    city: varchar('city', { length: 80 }).notNull().default('Tiruchirappalli'),
    centerLat: double('center_lat').notNull(),
    centerLng: double('center_lng').notNull(),
    radiusKm: double('radius_km').notNull().default(20),
    description: text('description'),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: int('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [index('idx_service_zones_active').on(table.isActive)]
);
