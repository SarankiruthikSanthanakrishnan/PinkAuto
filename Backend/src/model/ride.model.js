import {
  mysqlTable,
  mysqlEnum,
  int,
  varchar,
  text,
  double,
  decimal,
  json,
  timestamp,
  index,
} from 'drizzle-orm/mysql-core';
import { users } from './user.model.js';
import { passengers } from './passenger.model.js';
import { drivers, vehicles } from './driver.model.js';
import { festivalOffers } from './pricing.model.js';

export const rideStatusEnum = mysqlEnum('status', [
  'requested',
  'accepted',
  'arrived',
  'started',
  'completed',
  'cancelled',
]);

export const rideVehicleTypeEnum = mysqlEnum('vehicle_type', ['auto']);

export const sosStatusEnum = mysqlEnum('status', ['active', 'acknowledged', 'resolved']);

export const paymentStatusEnum = mysqlEnum('payment_status', [
  'pending',
  'paid',
  'refunded',
]);

export const paymentMethodEnum = mysqlEnum('payment_method', [
  'cash',
  'upi',
  'card',
  'wallet',
]);

export const rides = mysqlTable(
  'rides',
  {
    id: int('id').autoincrement().primaryKey(),
    rideCode: varchar('ride_code', { length: 32 }).notNull().unique(),
    passengerId: int('passenger_id')
      .notNull()
      .references(() => passengers.id, { onDelete: 'restrict' }),
    driverId: int('driver_id').references(() => drivers.id, { onDelete: 'set null' }),
    vehicleId: int('vehicle_id').references(() => vehicles.id, { onDelete: 'set null' }),
    pickupAddress: varchar('pickup_address', { length: 255 }).notNull(),
    pickupLat: double('pickup_lat').notNull(),
    pickupLng: double('pickup_lng').notNull(),
    dropoffAddress: varchar('dropoff_address', { length: 255 }).notNull(),
    dropoffLat: double('dropoff_lat').notNull(),
    dropoffLng: double('dropoff_lng').notNull(),
    vehicleType: rideVehicleTypeEnum.notNull().default('auto'),
    coPassengerCount: int('co_passenger_count').notNull().default(0),
    distanceKm: double('distance_km').notNull(),
    actualDistanceKm: double('actual_distance_km'),
    routePath: json('route_path').$type(),
    routeSnapshot: json('route_snapshot').$type(),
    baseFareAmount: decimal('base_fare_amount', { precision: 10, scale: 2 }),
    discountAmount: decimal('discount_amount', { precision: 10, scale: 2 }).notNull().default('0.00'),
    appliedOfferId: int('applied_offer_id').references(() => festivalOffers.id, {
      onDelete: 'set null',
    }),
    appliedOfferCode: varchar('applied_offer_code', { length: 40 }),
    estimatedFare: decimal('estimated_fare', { precision: 10, scale: 2 }).notNull(),
    finalFare: decimal('final_fare', { precision: 10, scale: 2 }),
    status: rideStatusEnum.notNull().default('requested'),
    paymentMethod: paymentMethodEnum.notNull().default('cash'),
    paymentStatus: paymentStatusEnum.notNull().default('pending'),
    otp: varchar('otp', { length: 6 }).notNull(),
    notes: text('notes'),
    scheduledAt: timestamp('scheduled_at'),
    acceptedAt: timestamp('accepted_at'),
    arrivedAt: timestamp('arrived_at'),
    startedAt: timestamp('started_at'),
    completedAt: timestamp('completed_at'),
    cancelledAt: timestamp('cancelled_at'),
    cancelledBy: int('cancelled_by').references(() => users.id, { onDelete: 'set null' }),
    cancellationReason: text('cancellation_reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index('idx_rides_passenger_id').on(table.passengerId),
    index('idx_rides_driver_id').on(table.driverId),
    index('idx_rides_status').on(table.status),
  ]
);

export const rideStatusHistory = mysqlTable(
  'ride_status_history',
  {
    id: int('id').autoincrement().primaryKey(),
    rideId: int('ride_id')
      .notNull()
      .references(() => rides.id, { onDelete: 'cascade' }),
    fromStatus: varchar('from_status', { length: 30 }),
    toStatus: varchar('to_status', { length: 30 }).notNull(),
    changedBy: int('changed_by').references(() => users.id, { onDelete: 'set null' }),
    note: text('note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_ride_history_ride_id').on(table.rideId)]
);

export const sosAlerts = mysqlTable(
  'sos_alerts',
  {
    id: int('id').autoincrement().primaryKey(),
    userId: int('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    rideId: int('ride_id').references(() => rides.id, { onDelete: 'set null' }),
    lat: double('lat'),
    lng: double('lng'),
    address: varchar('address', { length: 255 }),
    message: text('message'),
    status: sosStatusEnum.notNull().default('active'),
    acknowledgedBy: int('acknowledged_by').references(() => users.id, { onDelete: 'set null' }),
    acknowledgedAt: timestamp('acknowledged_at'),
    resolvedAt: timestamp('resolved_at'),
    resolutionNote: text('resolution_note'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index('idx_sos_user_id').on(table.userId),
    index('idx_sos_ride_id').on(table.rideId),
    index('idx_sos_status').on(table.status),
  ]
);
