import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../config/db.js';
import {
  contactMessages,
  drivers,
  reviews,
  rides,
  users,
} from '../model/index.js';
import { AppError } from '../helper/appError.js';
import { asyncHandler } from '../helper/asyncHandler.js';
import { emitRealtimeEvent } from '../helper/realtime.js';

/**
 * Public: Featured rider reviews + aggregate PinkPath rating for Landing Page
 */
export const getPublicReviews = asyncHandler(async (req, res) => {
  const rows = await db
    .select({
      id: reviews.id,
      reviewType: reviews.reviewType,
      rating: reviews.rating,
      comment: reviews.comment,
      createdAt: reviews.createdAt,
      authorName: users.fullName,
    })
    .from(reviews)
    .innerJoin(users, eq(reviews.userId, users.id))
    .where(eq(reviews.isFeatured, true))
    .orderBy(desc(reviews.createdAt))
    .limit(12);

  const [stats] = await db
    .select({
      totalReviews: sql`COUNT(*)`,
      avgRating: sql`COALESCE(AVG(${reviews.rating}), 0)`,
    })
    .from(reviews);

  res.status(200).json({
    success: true,
    summary: {
      totalReviews: Number(stats?.totalReviews || 0),
      averageRating: Number(Number(stats?.avgRating || 0).toFixed(1)),
    },
    reviews: rows,
  });
});

/**
 * Public: Submit Contact Us message from Landing Page
 */
export const submitContactMessage = asyncHandler(async (req, res) => {
  const { fullName, email, phone, subject, message } = req.body;

  const [inserted] = await db.insert(contactMessages).values({
    fullName,
    email,
    phone: phone || null,
    subject,
    message,
    status: 'new',
  });

  emitRealtimeEvent(
    'feedback:updated',
    { kind: 'contact', contactId: inserted.insertId },
    { roles: ['admin'] }
  );

  res.status(201).json({
    success: true,
    message: 'Thank you for reaching out! The PinkPath team will contact you shortly.',
  });
});

/**
 * Passenger: Submit a review for a completed ride OR general PinkPath feedback
 */
export const createReview = asyncHandler(async (req, res) => {
  const { reviewType, rideId, rating, comment } = req.body;

  if (req.user.userType === 'admin') {
    throw new AppError('Admin accounts cannot submit passenger reviews.', 403, 'FORBIDDEN');
  }

  let targetDriverId = null;
  let targetRideId = null;

  if (reviewType === 'ride') {
    if (!req.passenger) {
      throw new AppError('Only passengers can review a completed ride.', 403, 'PASSENGER_ONLY');
    }

    const [ride] = await db.select().from(rides).where(eq(rides.id, rideId)).limit(1);
    if (!ride) {
      throw new AppError('Ride not found.', 404, 'RIDE_NOT_FOUND');
    }
    if (ride.passengerId !== req.passenger.id) {
      throw new AppError('You can only review your own rides.', 403, 'FORBIDDEN');
    }
    if (ride.status !== 'completed') {
      throw new AppError('You can submit a review only after the ride is completed.', 400, 'RIDE_NOT_COMPLETED');
    }

    const [existing] = await db
      .select({ id: reviews.id })
      .from(reviews)
      .where(eq(reviews.rideId, rideId))
      .limit(1);
    if (existing) {
      throw new AppError('You have already reviewed this ride.', 409, 'ALREADY_REVIEWED');
    }

    targetRideId = ride.id;
    targetDriverId = ride.driverId || null;
  }

  const created = await db.transaction(async (tx) => {
    const [inserted] = await tx.insert(reviews).values({
      userId: req.user.id,
      rideId: targetRideId,
      driverId: targetDriverId,
      reviewType,
      rating,
      comment: comment || null,
      isFeatured: true,
    });

    // Update driver's live average rating when a ride review is added
    if (targetDriverId) {
      const [agg] = await tx
        .select({ avg: sql`COALESCE(AVG(${reviews.rating}), 5)` })
        .from(reviews)
        .where(eq(reviews.driverId, targetDriverId));
      const newRating = Number(Number(agg?.avg || 5).toFixed(2));
      await tx
        .update(drivers)
        .set({ rating: newRating })
        .where(eq(drivers.id, targetDriverId));
    }

    const [fresh] = await tx
      .select()
      .from(reviews)
      .where(eq(reviews.id, inserted.insertId))
      .limit(1);
    return fresh;
  });

  emitRealtimeEvent(
    'feedback:updated',
    { kind: 'review', reviewId: created.id, rideId: targetRideId },
    { publicEvent: true }
  );

  res.status(201).json({
    success: true,
    message:
      reviewType === 'ride'
        ? 'Thank you for rating your Pink Auto ride!'
        : 'Thank you for sharing your PinkPath feedback!',
    review: created,
  });
});

/**
 * Authenticated: List current user's submitted reviews
 */
export const getMyReviews = asyncHandler(async (req, res) => {
  const rows = await db
    .select()
    .from(reviews)
    .where(eq(reviews.userId, req.user.id))
    .orderBy(desc(reviews.createdAt));

  res.status(200).json({
    success: true,
    reviews: rows,
    reviewedRideIds: rows.map((r) => r.rideId).filter(Boolean),
  });
});

/**
 * Authenticated: Get review for a specific ride
 */
export const getRideReview = asyncHandler(async (req, res) => {
  const rideId = Number(req.params.rideId);
  if (!Number.isInteger(rideId) || rideId <= 0) {
    throw new AppError('Invalid rideId.', 400, 'INVALID_RIDE_ID');
  }

  const [row] = await db
    .select({
      id: reviews.id,
      userId: reviews.userId,
      rideId: reviews.rideId,
      driverId: reviews.driverId,
      reviewType: reviews.reviewType,
      rating: reviews.rating,
      comment: reviews.comment,
      createdAt: reviews.createdAt,
      authorName: users.fullName,
    })
    .from(reviews)
    .innerJoin(users, eq(reviews.userId, users.id))
    .where(eq(reviews.rideId, rideId))
    .limit(1);

  res.status(200).json({
    success: true,
    review: row || null,
  });
});

/**
 * Admin: List all reviews & ratings
 */
export const adminListReviews = asyncHandler(async (req, res) => {
  const rows = await db
    .select({
      id: reviews.id,
      reviewType: reviews.reviewType,
      rating: reviews.rating,
      comment: reviews.comment,
      createdAt: reviews.createdAt,
      rideId: reviews.rideId,
      rideCode: rides.rideCode,
      authorName: users.fullName,
      authorEmail: users.email,
      authorRole: users.userType,
    })
    .from(reviews)
    .innerJoin(users, eq(reviews.userId, users.id))
    .leftJoin(rides, eq(reviews.rideId, rides.id))
    .orderBy(desc(reviews.createdAt))
    .limit(100);

  res.status(200).json({
    success: true,
    reviews: rows,
  });
});

/**
 * Admin: List all landing page contact messages
 */
export const adminListContacts = asyncHandler(async (req, res) => {
  const rows = await db
    .select()
    .from(contactMessages)
    .orderBy(desc(contactMessages.createdAt))
    .limit(100);

  res.status(200).json({
    success: true,
    messages: rows,
  });
});

/**
 * Admin: Update contact message status
 */
export const adminUpdateContactStatus = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body;

  const [existing] = await db
    .select({ id: contactMessages.id })
    .from(contactMessages)
    .where(eq(contactMessages.id, id))
    .limit(1);
  if (!existing) {
    throw new AppError('Contact message not found.', 404, 'CONTACT_NOT_FOUND');
  }

  await db
    .update(contactMessages)
    .set({ status })
    .where(eq(contactMessages.id, id));

  emitRealtimeEvent('feedback:updated', { kind: 'contact', contactId: id, status }, { roles: ['admin'] });

  res.status(200).json({
    success: true,
    message: `Message marked as ${status}.`,
  });
});
