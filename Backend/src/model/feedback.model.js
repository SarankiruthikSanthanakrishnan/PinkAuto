import {
  mysqlTable,
  mysqlEnum,
  int,
  varchar,
  text,
  boolean,
  timestamp,
  index,
  uniqueIndex,
} from 'drizzle-orm/mysql-core';
import { users } from './user.model.js';
import { rides } from './ride.model.js';
import { drivers } from './driver.model.js';

export const reviewTypeEnum = mysqlEnum('review_type', ['ride', 'platform']);
export const contactStatusEnum = mysqlEnum('status', ['new', 'read', 'resolved']);

export const reviews = mysqlTable(
  'reviews',
  {
    id: int('id').autoincrement().primaryKey(),
    userId: int('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    rideId: int('ride_id').references(() => rides.id, { onDelete: 'cascade' }),
    driverId: int('driver_id').references(() => drivers.id, { onDelete: 'set null' }),
    reviewType: reviewTypeEnum.notNull().default('ride'),
    rating: int('rating').notNull(),
    comment: text('comment'),
    isFeatured: boolean('is_featured').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex('uq_review_ride_id').on(table.rideId),
    index('idx_reviews_user_id').on(table.userId),
    index('idx_reviews_driver_id').on(table.driverId),
    index('idx_reviews_type').on(table.reviewType),
  ]
);

export const contactMessages = mysqlTable(
  'contact_messages',
  {
    id: int('id').autoincrement().primaryKey(),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    email: varchar('email', { length: 160 }).notNull(),
    phone: varchar('phone', { length: 24 }),
    subject: varchar('subject', { length: 160 }).notNull(),
    message: text('message').notNull(),
    status: contactStatusEnum.notNull().default('new'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [index('idx_contact_status').on(table.status)]
);
