import { Router } from 'express';
import {
  getPublicReviews,
  submitContactMessage,
  createReview,
  getMyReviews,
  getRideReview,
  adminListReviews,
  adminListContacts,
  adminUpdateContactStatus,
} from '../controller/feedback.controller.js';
import { authenticate, authorize } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  createReviewSchema,
  contactMessageSchema,
  updateContactStatusSchema,
} from '../validators/feedback.validator.js';

const router = Router();

// Public landing page endpoints
router.get('/reviews/public', getPublicReviews);
router.post('/contact', validate({ body: contactMessageSchema }), submitContactMessage);

// Authenticated review endpoints
router.post('/reviews', authenticate, validate({ body: createReviewSchema }), createReview);
router.get('/reviews/my', authenticate, getMyReviews);
router.get('/reviews/ride/:rideId', authenticate, getRideReview);

// Admin oversight endpoints
router.get('/admin/reviews', authenticate, authorize('admin'), adminListReviews);
router.get('/admin/contact', authenticate, authorize('admin'), adminListContacts);
router.patch(
  '/admin/contact/:id',
  authenticate,
  authorize('admin'),
  validate({ body: updateContactStatusSchema }),
  adminUpdateContactStatus
);

export default router;
