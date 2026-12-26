import { Router } from 'express';
import {
  getFareConfig,
  listActiveOffers,
  validateOfferCode,
  getRoadRoute,
} from '../controller/pricing.controller.js';
import { validate } from '../middleware/validate.middleware.js';
import { validateOfferSchema } from '../validators/pricing.validator.js';

const router = Router();

router.get('/fare', getFareConfig);
router.get('/offers', listActiveOffers);
router.get('/route', getRoadRoute);
router.post('/offers/validate', validate({ body: validateOfferSchema }), validateOfferCode);

export default router;
