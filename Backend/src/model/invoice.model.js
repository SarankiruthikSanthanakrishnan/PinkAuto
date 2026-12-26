import {
  mysqlTable,
  int,
  varchar,
  double,
  decimal,
  boolean,
  timestamp,
  index,
  uniqueIndex,
} from 'drizzle-orm/mysql-core';
import { rides } from './ride.model.js';
import { passengers } from './passenger.model.js';
import { drivers, vehicles } from './driver.model.js';

export const rideInvoices = mysqlTable(
  'ride_invoices',
  {
    id: int('id').autoincrement().primaryKey(),
    invoiceNumber: varchar('invoice_number', { length: 40 }).notNull().unique(),
    rideId: int('ride_id')
      .notNull()
      .references(() => rides.id, { onDelete: 'cascade' }),
    passengerId: int('passenger_id')
      .notNull()
      .references(() => passengers.id, { onDelete: 'restrict' }),
    driverId: int('driver_id').references(() => drivers.id, { onDelete: 'set null' }),
    vehicleId: int('vehicle_id').references(() => vehicles.id, { onDelete: 'set null' }),
    distanceKm: double('distance_km').notNull().default(0),
    coPassengerCount: int('co_passenger_count').notNull().default(0),
    baseFare: decimal('base_fare', { precision: 10, scale: 2 }).notNull(),
    perKmFare: decimal('per_km_fare', { precision: 10, scale: 2 }).notNull(),
    distanceFare: decimal('distance_fare', { precision: 10, scale: 2 }).notNull(),
    coPassengerFeeRate: decimal('co_passenger_fee_rate', { precision: 10, scale: 2 })
      .notNull()
      .default('0.00'),
    coPassengerFeeTotal: decimal('co_passenger_fee_total', { precision: 10, scale: 2 })
      .notNull()
      .default('0.00'),
    minFareApplied: boolean('min_fare_applied').notNull().default(false),
    subtotalFare: decimal('subtotal_fare', { precision: 10, scale: 2 }).notNull(),
    discountAmount: decimal('discount_amount', { precision: 10, scale: 2 })
      .notNull()
      .default('0.00'),
    appliedOfferCode: varchar('applied_offer_code', { length: 40 }),
    totalAmount: decimal('total_amount', { precision: 10, scale: 2 }).notNull(),
    paymentMethod: varchar('payment_method', { length: 20 }).notNull().default('cash'),
    paymentStatus: varchar('payment_status', { length: 20 }).notNull().default('pending'),
    issuedAt: timestamp('issued_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_ride_invoice_ride_id').on(table.rideId),
    index('idx_ride_invoices_passenger_id').on(table.passengerId),
    index('idx_ride_invoices_driver_id').on(table.driverId),
  ]
);
