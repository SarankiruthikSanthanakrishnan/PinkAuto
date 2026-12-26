import { Router } from 'express';
import { triggerSos, getMySosAlerts } from '../controller/sos.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { triggerSosSchema } from '../validators/sos.validator.js';

const router = Router();

router.use(authenticate);

router.post('/', validate({ body: triggerSosSchema }), triggerSos);
router.get('/my', getMySosAlerts);

export default router;
