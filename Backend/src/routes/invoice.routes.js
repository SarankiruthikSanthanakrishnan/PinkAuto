import { Router } from 'express';
import {
  getRidesAndInvoicesOverview,
  getInvoiceByRideId,
} from '../controller/invoice.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate, authorize('admin', 'passenger', 'driver'));

router.get('/overview', getRidesAndInvoicesOverview);
router.get('/ride/:rideId', getInvoiceByRideId);

export default router;
