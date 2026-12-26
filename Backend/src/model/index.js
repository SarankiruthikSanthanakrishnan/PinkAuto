import { relations } from 'drizzle-orm';
import { users, faceVerifications } from './user.model.js';
import { passengers } from './passenger.model.js';
import { drivers, vehicles } from './driver.model.js';
import { admins, adminAuditLogs } from './admin.model.js';
import { rides, rideStatusHistory, sosAlerts } from './ride.model.js';
import { fareSettings, festivalOffers } from './pricing.model.js';
import { driverSettlements } from './settlement.model.js';
import { rideInvoices } from './invoice.model.js';
import { reviews, contactMessages } from './feedback.model.js';
import { serviceZones } from './zone.model.js';

export const usersRelations = relations(users, ({ one, many }) => ({
  passengerProfile: one(passengers, {
    fields: [users.id],
    references: [passengers.userId],
  }),
  driverProfile: one(drivers, {
    fields: [users.id],
    references: [drivers.userId],
  }),
  adminProfile: one(admins, {
    fields: [users.id],
    references: [admins.userId],
  }),
  faceVerifications: many(faceVerifications, {
    relationName: 'userFaceVerifications',
  }),
  reviewedFaceVerifications: many(faceVerifications, {
    relationName: 'reviewerFaceVerifications',
  }),
  auditLogs: many(adminAuditLogs),
}));

export const faceVerificationsRelations = relations(faceVerifications, ({ one }) => ({
  user: one(users, {
    fields: [faceVerifications.userId],
    references: [users.id],
    relationName: 'userFaceVerifications',
  }),
  reviewer: one(users, {
    fields: [faceVerifications.reviewedBy],
    references: [users.id],
    relationName: 'reviewerFaceVerifications',
  }),
}));

export const passengersRelations = relations(passengers, ({ one, many }) => ({
  user: one(users, {
    fields: [passengers.userId],
    references: [users.id],
  }),
  rides: many(rides),
}));

export const driversRelations = relations(drivers, ({ one, many }) => ({
  user: one(users, {
    fields: [drivers.userId],
    references: [users.id],
  }),
  verifier: one(users, {
    fields: [drivers.verifiedBy],
    references: [users.id],
  }),
  vehicles: many(vehicles),
  rides: many(rides),
  settlements: many(driverSettlements),
}));

export const vehiclesRelations = relations(vehicles, ({ one, many }) => ({
  driver: one(drivers, {
    fields: [vehicles.driverId],
    references: [drivers.id],
  }),
  verifier: one(users, {
    fields: [vehicles.verifiedBy],
    references: [users.id],
  }),
  rides: many(rides),
}));

export const adminsRelations = relations(admins, ({ one }) => ({
  user: one(users, {
    fields: [admins.userId],
    references: [users.id],
  }),
}));

export const adminAuditLogsRelations = relations(adminAuditLogs, ({ one }) => ({
  admin: one(users, {
    fields: [adminAuditLogs.adminId],
    references: [users.id],
  }),
}));

export const ridesRelations = relations(rides, ({ one, many }) => ({
  passenger: one(passengers, {
    fields: [rides.passengerId],
    references: [passengers.id],
  }),
  driver: one(drivers, {
    fields: [rides.driverId],
    references: [drivers.id],
  }),
  vehicle: one(vehicles, {
    fields: [rides.vehicleId],
    references: [vehicles.id],
  }),
  cancelledByUser: one(users, {
    fields: [rides.cancelledBy],
    references: [users.id],
  }),
  statusHistory: many(rideStatusHistory),
}));

export const rideStatusHistoryRelations = relations(rideStatusHistory, ({ one }) => ({
  ride: one(rides, {
    fields: [rideStatusHistory.rideId],
    references: [rides.id],
  }),
  changedByUser: one(users, {
    fields: [rideStatusHistory.changedBy],
    references: [users.id],
  }),
}));

export const sosAlertsRelations = relations(sosAlerts, ({ one }) => ({
  user: one(users, {
    fields: [sosAlerts.userId],
    references: [users.id],
  }),
  ride: one(rides, {
    fields: [sosAlerts.rideId],
    references: [rides.id],
  }),
  acknowledgedByUser: one(users, {
    fields: [sosAlerts.acknowledgedBy],
    references: [users.id],
  }),
}));

export const driverSettlementsRelations = relations(driverSettlements, ({ one }) => ({
  driver: one(drivers, {
    fields: [driverSettlements.driverId],
    references: [drivers.id],
  }),
  settledByUser: one(users, {
    fields: [driverSettlements.settledBy],
    references: [users.id],
  }),
}));

export const rideInvoicesRelations = relations(rideInvoices, ({ one }) => ({
  ride: one(rides, {
    fields: [rideInvoices.rideId],
    references: [rides.id],
  }),
  passenger: one(passengers, {
    fields: [rideInvoices.passengerId],
    references: [passengers.id],
  }),
  driver: one(drivers, {
    fields: [rideInvoices.driverId],
    references: [drivers.id],
  }),
  vehicle: one(vehicles, {
    fields: [rideInvoices.vehicleId],
    references: [vehicles.id],
  }),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  user: one(users, {
    fields: [reviews.userId],
    references: [users.id],
  }),
  ride: one(rides, {
    fields: [reviews.rideId],
    references: [rides.id],
  }),
  driver: one(drivers, {
    fields: [reviews.driverId],
    references: [drivers.id],
  }),
}));

export {
  users,
  faceVerifications,
  passengers,
  drivers,
  vehicles,
  admins,
  adminAuditLogs,
  rides,
  rideStatusHistory,
  sosAlerts,
  fareSettings,
  festivalOffers,
  driverSettlements,
  rideInvoices,
  reviews,
  contactMessages,
  serviceZones,
};
