import {
  mysqlTable,
  int,
  varchar,
  boolean,
  json,
  timestamp,
  index,
} from 'drizzle-orm/mysql-core';
import { users } from './user.model.js';

export const admins = mysqlTable('admins', {
  id: int('id').autoincrement().primaryKey(),
  userId: int('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  department: varchar('department', { length: 80 }).default('Operations'),
  designation: varchar('designation', { length: 80 }).default('Admin'),
  isSuperAdmin: boolean('is_super_admin').notNull().default(false),
  permissions: json('permissions').$type(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
});

export const adminAuditLogs = mysqlTable(
  'admin_audit_logs',
  {
    id: int('id').autoincrement().primaryKey(),
    adminId: int('admin_id').references(() => users.id, { onDelete: 'set null' }),
    action: varchar('action', { length: 100 }).notNull(),
    targetType: varchar('target_type', { length: 60 }).notNull(),
    targetId: int('target_id'),
    details: json('details'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_audit_admin_id').on(table.adminId),
    index('idx_audit_target').on(table.targetType, table.targetId),
  ]
);
