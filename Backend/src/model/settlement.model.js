import {
  mysqlTable,
  mysqlEnum,
  int,
  varchar,
  text,
  decimal,
  timestamp,
  index,
  uniqueIndex,
} from 'drizzle-orm/mysql-core';
import { drivers } from './driver.model.js';
import { users } from './user.model.js';

export const settlementPaymentMethodEnum = mysqlEnum('payment_method', [
  'upi',
  'bank_transfer',
  'cash',
  'other',
]);

export const settlementStatusEnum = mysqlEnum('status', ['pending', 'settled']);

export const driverSettlements = mysqlTable(
  'driver_settlements',
  {
    id: int('id').autoincrement().primaryKey(),
    driverId: int('driver_id')
      .notNull()
      .references(() => drivers.id, { onDelete: 'cascade' }),
    settlementDate: varchar('settlement_date', { length: 10 }).notNull(),
    completedRidesCount: int('completed_rides_count').notNull().default(0),
    grossRevenue: decimal('gross_revenue', { precision: 10, scale: 2 }).notNull(),
    commissionPercent: decimal('commission_percent', { precision: 5, scale: 2 }).notNull(),
    commissionAmount: decimal('commission_amount', { precision: 10, scale: 2 }).notNull(),
    deductions: decimal('deductions', { precision: 10, scale: 2 }).notNull().default('0.00'),
    bonusAmount: decimal('bonus_amount', { precision: 10, scale: 2 }).notNull().default('0.00'),
    netPayout: decimal('net_payout', { precision: 10, scale: 2 }).notNull(),
    paymentMethod: settlementPaymentMethodEnum.notNull().default('upi'),
    paymentReference: varchar('payment_reference', { length: 120 }),
    notes: text('notes'),
    status: settlementStatusEnum.notNull().default('settled'),
    settledBy: int('settled_by').references(() => users.id, { onDelete: 'set null' }),
    settledAt: timestamp('settled_at').defaultNow().notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_driver_settlement_day').on(table.driverId, table.settlementDate),
    index('idx_settlements_date').on(table.settlementDate),
    index('idx_settlements_driver').on(table.driverId),
  ]
);
