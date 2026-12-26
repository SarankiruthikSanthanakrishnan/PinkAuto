import { Router } from 'express';
import {
  bookRide,
  getMyRides,
  getRideById,
  acceptRide,
  updateRideStatus,
} from '../controller/ride.controller.js';
import {
  authenticate,
  authorize,
  requireFemaleVerified,
  requireApprovedDriver,
} from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  createRideSchema,
  rideIdParamSchema,
  acceptRideSchema,
  updateRideStatusSchema,
  listRidesQuerySchema,
} from '../validators/ride.validator.js';

const router = Router();

router.use(authenticate);

// Passenger ride booking & listing
router.post(
  '/',
  authorize('passenger'),
  requireFemaleVerified,
  validate({ body: createRideSchema }),
  bookRide
);
router.get(
  '/my',
  authorize('passenger'),
  validate({ query: listRidesQuerySchema }),
  getMyRides
);

// Single ride detail (passenger owner, assigned driver, or admin)
router.get('/:rideId', validate({ params: rideIdParamSchema }), getRideById);

// Driver accepts ride
router.post(
  '/:rideId/accept',
  authorize('driver'),
  requireFemaleVerified,
  requireApprovedDriver,
  validate({ params: rideIdParamSchema, body: acceptRideSchema }),
  acceptRide
);

// Ride status updation (passenger cancel, assigned driver advance/cancel, admin)
router.patch(
  '/:rideId/status',
  validate({ params: rideIdParamSchema, body: updateRideStatusSchema }),
  updateRideStatus
);

export default router;
