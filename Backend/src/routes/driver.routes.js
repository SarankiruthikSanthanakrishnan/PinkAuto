import { Router } from 'express';
import {
  getDriverProfile,
  updateDriverProfile,
  addVehicle,
  listMyVehicles,
  updateVehicle,
  updateAvailability,
  updateDriverLocation,
  getOnlineDrivers,
  getAvailableRides,
  getDriverRides,
} from '../controller/driver.controller.js';
import {
  authenticate,
  authorize,
  requireFemaleVerified,
  requireApprovedDriver,
} from '../middleware/auth.middleware.js';
import {
  uploadLicenseDocument,
  uploadVehicleDocuments,
} from '../middleware/upload.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  updateDriverProfileSchema,
  createVehicleSchema,
  updateVehicleSchema,
  vehicleIdParamSchema,
  availabilitySchema,
  updateLocationSchema,
  onlineDriversQuerySchema,
} from '../validators/driver.validator.js';
import { listRidesQuerySchema } from '../validators/ride.validator.js';
import {
  updateMyFinancialDetails,
  getMySettlements,
} from '../controller/settlement.controller.js';
import {
  updateFinancialDetailsSchema,
  settlementDateQuerySchema,
} from '../validators/settlement.validator.js';

const router = Router();

router.use(authenticate);

// Live online drivers map feed (passengers & admins + drivers)
router.get(
  '/online',
  authorize('passenger', 'admin', 'driver'),
  validate({ query: onlineDriversQuerySchema }),
  getOnlineDrivers
);

router.use(authorize('driver'));

// Driver profile & license upload (allowed while pending verification)
router.get('/me/profile', getDriverProfile);
router.put(
  '/me/profile',
  uploadLicenseDocument,
  validate({ body: updateDriverProfileSchema }),
  updateDriverProfile
);

// Vehicle details & RC upload (allowed while pending verification)
router.get('/me/vehicles', listMyVehicles);
router.post(
  '/me/vehicles',
  uploadVehicleDocuments,
  validate({ body: createVehicleSchema }),
  addVehicle
);
router.put(
  '/me/vehicles/:vehicleId',
  uploadVehicleDocuments,
  validate({ params: vehicleIdParamSchema, body: updateVehicleSchema }),
  updateVehicle
);

// Online toggle & ride discovery (requires female face verified + approved driver + approved RC)
router.patch(
  '/me/availability',
  requireFemaleVerified,
  requireApprovedDriver,
  validate({ body: availabilitySchema }),
  updateAvailability
);
router.patch(
  '/me/location',
  requireFemaleVerified,
  requireApprovedDriver,
  validate({ body: updateLocationSchema }),
  updateDriverLocation
);
router.get(
  '/me/rides/available',
  requireFemaleVerified,
  requireApprovedDriver,
  getAvailableRides
);
router.get(
  '/me/rides',
  validate({ query: listRidesQuerySchema }),
  getDriverRides
);

// Driver financial / payout details & daily settlements
router.patch(
  '/me/financial-details',
  validate({ body: updateFinancialDetailsSchema }),
  updateMyFinancialDetails
);
router.get(
  '/me/settlements',
  validate({ query: settlementDateQuerySchema }),
  getMySettlements
);

export default router;
