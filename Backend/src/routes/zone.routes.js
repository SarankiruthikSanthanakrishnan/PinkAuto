import { Router } from 'express';
import {
  listActiveZones,
  checkPointInZone,
  adminListZones,
  adminCreateZone,
  adminUpdateZone,
  adminDeleteZone,
} from '../controller/zone.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  createZoneSchema,
  updateZoneSchema,
  checkZoneQuerySchema,
} from '../validators/zone.validator.js';

const router = Router();

// Public / Passenger zone feed & point check
router.get('/active', listActiveZones);
router.get('/check', validate({ query: checkZoneQuerySchema }), checkPointInZone);

// Admin zone management
router.get('/', authenticate, authorize('admin'), adminListZones);
router.post(
  '/',
  authenticate,
  authorize('admin'),
  validate({ body: createZoneSchema }),
  adminCreateZone
);
router.put(
  '/:id',
  authenticate,
  authorize('admin'),
  validate({ body: updateZoneSchema }),
  adminUpdateZone
);
router.delete('/:id', authenticate, authorize('admin'), adminDeleteZone);

export default router;
