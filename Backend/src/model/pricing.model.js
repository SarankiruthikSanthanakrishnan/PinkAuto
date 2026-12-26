import {
  mysqlTable,
  mysqlEnum,
  int,
  varchar,
  text,
  boolean,
  decimal,
  timestamp,
  index,
} from 'drizzle-orm/mysql-core';
import { users } from './user.model.js';

export const pricingVehicleTypeEnum = mysqlEnum('vehicle_type', ['auto']);
export const discountTypeEnum = mysqlEnum('discount_type', ['percentage', 'flat']);

export const fareSettings = mysqlTable('fare_settings', {
  id: int('id').autoincrement().primaryKey(),
  vehicleType: pricingVehicleTypeEnum.notNull().default('auto').unique(),
  baseFare: decimal('base_fare', { precision: 10, scale: 2 }).notNull().default('30.00'),
  perKmFare: decimal('per_km_fare', { precision: 10, scale: 2 }).notNull().default('15.00'),
  minFare: decimal('min_fare', { precision: 10, scale: 2 }).notNull().default('40.00'),
  coPassengerFee: decimal('co_passenger_fee', { precision: 10, scale: 2 }).notNull().default('0.00'),
  updatedBy: int('updated_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
});

export const festivalOffers = mysqlTable(
  'festival_offers',
  {
    id: int('id').autoincrement().primaryKey(),
    code: varchar('code', { length: 40 }).notNull().unique(),
    title: varchar('title', { length: 120 }).notNull(),
    festivalName: varchar('festival_name', { length: 80 }).notNull(),
    description: text('description'),
    discountType: discountTypeEnum.notNull().default('percentage'),
    discountValue: decimal('discount_value', { precision: 10, scale: 2 }).notNull(),
    maxDiscount: decimal('max_discount', { precision: 10, scale: 2 }),
    minRideFare: decimal('min_ride_fare', { precision: 10, scale: 2 }).notNull().default('0.00'),
    startDate: timestamp('start_date').notNull(),
    endDate: timestamp('end_date').notNull(),
    usageLimit: int('usage_limit'),
    usedCount: int('used_count').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdBy: int('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index('idx_offers_active_dates').on(table.isActive, table.startDate, table.endDate),
    index('idx_offers_festival').on(table.festivalName),
  ]
);
