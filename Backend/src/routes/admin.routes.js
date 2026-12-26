import { Router } from 'express';
import {
  getDashboardStats,
  listUsers,
  updateUserStatus,
  listFaceVerifications,
  reviewFaceVerification,
  listDrivers,
  verifyDriver,
  verifyVehicleRc,
  listAllRides,
  adminUpdateRideStatus,
  listAuditLogs,
  createAdmin,
  listSosAlerts,
  updateSosAlertStatus,
} from '../controller/admin.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  idParamSchema,
  userIdParamSchema,
  driverIdParamSchema,
  vehicleIdParamSchema,
  listUsersQuerySchema,
  updateUserStatusSchema,
  listFaceVerificationsQuerySchema,
  reviewFaceVerificationSchema,
  listDriversQuerySchema,
  verifyEntitySchema,
  adminUpdateRideStatusSchema,
  createAdminSchema,
  paginationQuerySchema,
} from '../validators/admin.validator.js';
import { rideIdParamSchema, listRidesQuerySchema } from '../validators/ride.validator.js';
import { listSosQuerySchema, updateSosStatusSchema } from '../validators/sos.validator.js';
import {
  updateFareSettingsSchema,
  createOfferSchema,
  updateOfferSchema,
} from '../validators/pricing.validator.js';
import {
  getFareConfig,
  updateFareConfig,
  adminListOffers,
  adminCreateOffer,
  adminUpdateOffer,
  adminDeleteOffer,
} from '../controller/pricing.controller.js';
import {
  adminListSettlements,
  adminCreateSettlement,
  adminUpdateSettlement,
} from '../controller/settlement.controller.js';
import {
  settlementDateQuerySchema,
  createSettlementSchema,
  updateSettlementSchema,
} from '../validators/settlement.validator.js';

const router = Router();

router.use(authenticate, authorize('admin'));

// Dashboard overview
router.get('/dashboard', getDashboardStats);

// User management
router.get('/users', validate({ query: listUsersQuerySchema }), listUsers);
router.patch(
  '/users/:userId/status',
  validate({ params: userIdParamSchema, body: updateUserStatusSchema }),
  updateUserStatus
);

// Face authentication verification queue
router.get(
  '/face-verifications',
  validate({ query: listFaceVerificationsQuerySchema }),
  listFaceVerifications
);
router.patch(
  '/face-verifications/:id/review',
  validate({ params: idParamSchema, body: reviewFaceVerificationSchema }),
  reviewFaceVerification
);

// Driver & Vehicle RC verification
router.get('/drivers', validate({ query: listDriversQuerySchema }), listDrivers);
router.patch(
  '/drivers/:driverId/verify',
  validate({ params: driverIdParamSchema, body: verifyEntitySchema }),
  verifyDriver
);
router.patch(
  '/vehicles/:vehicleId/verify',
  validate({ params: vehicleIdParamSchema, body: verifyEntitySchema }),
  verifyVehicleRc
);

// Ride oversight
router.get('/rides', validate({ query: listRidesQuerySchema }), listAllRides);
router.patch(
  '/rides/:rideId/status',
  validate({ params: rideIdParamSchema, body: adminUpdateRideStatusSchema }),
  adminUpdateRideStatus
);

// SOS emergency alerts
router.get('/sos', validate({ query: listSosQuerySchema }), listSosAlerts);
router.patch(
  '/sos/:id',
  validate({ params: idParamSchema, body: updateSosStatusSchema }),
  updateSosAlertStatus
);

// Fare settings & festival offers (Admin only)
router.get('/fare', getFareConfig);
router.put('/fare', validate({ body: updateFareSettingsSchema }), updateFareConfig);
router.get('/offers', adminListOffers);
router.post('/offers', validate({ body: createOfferSchema }), adminCreateOffer);
router.put(
  '/offers/:id',
  validate({ params: idParamSchema, body: updateOfferSchema }),
  adminUpdateOffer
);
router.delete('/offers/:id', validate({ params: idParamSchema }), adminDeleteOffer);

// Daily driver settlements & commissions
router.get(
  '/settlements',
  validate({ query: settlementDateQuerySchema }),
  adminListSettlements
);
router.post(
  '/settlements',
  validate({ body: createSettlementSchema }),
  adminCreateSettlement
);
router.patch(
  '/settlements/:id',
  validate({ params: idParamSchema, body: updateSettlementSchema }),
  adminUpdateSettlement
);

// Audit logs & Admin creation
router.get('/audit-logs', validate({ query: paginationQuerySchema }), listAuditLogs);
router.post('/admins', validate({ body: createAdminSchema }), createAdmin);

export default router;
