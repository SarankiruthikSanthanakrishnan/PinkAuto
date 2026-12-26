import {
  mysqlTable,
  mysqlEnum,
  int,
  varchar,
  text,
  boolean,
  double,
  timestamp,
  index,
} from 'drizzle-orm/mysql-core';
import { users } from './user.model.js';

export const driverVerificationStatusEnum = mysqlEnum('verification_status', [
  'pending',
  'approved',
  'rejected',
]);

export const vehicleTypeEnum = mysqlEnum('vehicle_type', ['auto']);

export const rcVerificationStatusEnum = mysqlEnum('rc_verification_status', [
  'pending',
  'approved',
  'rejected',
]);

export const drivers = mysqlTable(
  'drivers',
  {
    id: int('id').autoincrement().primaryKey(),
    userId: int('user_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    licenseNumber: varchar('license_number', { length: 64 }).unique(),
    licenseExpiry: varchar('license_expiry', { length: 20 }),
    licenseDocumentPath: varchar('license_document_path', { length: 255 }),
    verificationStatus: driverVerificationStatusEnum.notNull().default('pending'),
    rejectionReason: text('rejection_reason'),
    verifiedBy: int('verified_by').references(() => users.id, { onDelete: 'set null' }),
    verifiedAt: timestamp('verified_at'),
    isOnline: boolean('is_online').notNull().default(false),
    currentLat: double('current_lat'),
    currentLng: double('current_lng'),
    locationUpdatedAt: timestamp('location_updated_at'),
    totalRides: int('total_rides').notNull().default(0),
    rating: double('rating').notNull().default(5.0),
    bankAccountName: varchar('bank_account_name', { length: 120 }),
    bankAccountNumber: varchar('bank_account_number', { length: 40 }),
    bankIfscCode: varchar('bank_ifsc_code', { length: 20 }),
    bankName: varchar('bank_name', { length: 120 }),
    upiId: varchar('upi_id', { length: 120 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index('idx_drivers_verification_status').on(table.verificationStatus),
    index('idx_drivers_is_online').on(table.isOnline),
  ]
);

export const vehicles = mysqlTable(
  'vehicles',
  {
    id: int('id').autoincrement().primaryKey(),
    driverId: int('driver_id')
      .notNull()
      .references(() => drivers.id, { onDelete: 'cascade' }),
    vehicleType: vehicleTypeEnum.notNull().default('auto'),
    registrationNumber: varchar('registration_number', { length: 32 }).notNull().unique(),
    make: varchar('make', { length: 64 }).notNull(),
    model: varchar('model', { length: 64 }).notNull(),
    year: int('year').notNull(),
    color: varchar('color', { length: 40 }).notNull(),
    rcNumber: varchar('rc_number', { length: 64 }).notNull().unique(),
    rcExpiry: varchar('rc_expiry', { length: 20 }),
    rcDocumentPath: varchar('rc_document_path', { length: 255 }).notNull(),
    vehiclePhotoPath: varchar('vehicle_photo_path', { length: 255 }),
    insuranceNumber: varchar('insurance_number', { length: 64 }),
    insuranceExpiry: varchar('insurance_expiry', { length: 20 }),
    rcVerificationStatus: rcVerificationStatusEnum.notNull().default('pending'),
    rejectionReason: text('rejection_reason'),
    verifiedBy: int('verified_by').references(() => users.id, { onDelete: 'set null' }),
    verifiedAt: timestamp('verified_at'),
    isPrimary: boolean('is_primary').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index('idx_vehicles_driver_id').on(table.driverId),
    index('idx_vehicles_rc_status').on(table.rcVerificationStatus),
  ]
);
