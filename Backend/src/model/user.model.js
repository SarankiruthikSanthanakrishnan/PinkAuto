import {
  mysqlTable,
  mysqlEnum,
  int,
  varchar,
  text,
  boolean,
  double,
  json,
  timestamp,
  index,
} from 'drizzle-orm/mysql-core';

export const userTypeEnum = mysqlEnum('user_type', ['passenger', 'driver', 'admin']);
export const genderEnum = mysqlEnum('gender', ['female', 'male', 'other']);
export const faceVerificationStatusEnum = mysqlEnum('face_verification_status', [
  'pending',
  'verified',
  'rejected',
]);
export const verificationReviewStatusEnum = mysqlEnum('status', [
  'pending',
  'approved',
  'rejected',
]);

export const users = mysqlTable(
  'users',
  {
    id: int('id').autoincrement().primaryKey(),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    email: varchar('email', { length: 160 }).notNull().unique(),
    phone: varchar('phone', { length: 20 }).notNull().unique(),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    userType: userTypeEnum.notNull(),
    gender: genderEnum.notNull(),
    profilePhotoPath: varchar('profile_photo_path', { length: 255 }),
    faceVerified: boolean('face_verified').notNull().default(false),
    faceVerificationStatus: faceVerificationStatusEnum.notNull().default('pending'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index('idx_users_user_type').on(table.userType),
    index('idx_users_face_status').on(table.faceVerificationStatus),
  ]
);

export const faceVerifications = mysqlTable(
  'face_verifications',
  {
    id: int('id').autoincrement().primaryKey(),
    userId: int('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    imagePath: varchar('image_path', { length: 255 }).notNull(),
    provider: varchar('provider', { length: 40 }).notNull(),
    faceDetected: boolean('face_detected').notNull().default(false),
    multipleFaces: boolean('multiple_faces').notNull().default(false),
    detectedGender: varchar('detected_gender', { length: 20 }),
    confidenceScore: double('confidence_score'),
    status: verificationReviewStatusEnum.notNull().default('pending'),
    rejectionReason: text('rejection_reason'),
    rawResponse: json('raw_response'),
    reviewedBy: int('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_face_verifications_user_id').on(table.userId),
    index('idx_face_verifications_status').on(table.status),
  ]
);
