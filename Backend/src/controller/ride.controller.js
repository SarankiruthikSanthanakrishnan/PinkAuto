import { and, desc, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { db } from '../config/db.js';
import {
  rides,
  rideStatusHistory,
  passengers,
  drivers,
  vehicles,
  users,
  festivalOffers,
} from '../model/index.js';
import { AppError } from '../helper/appError.js';
import { asyncHandler } from '../helper/asyncHandler.js';
import {
  calculateDistanceKm,
  calculatePolylineDistanceKm,
  appendOptimizedTrailPoint,
  generateRideCode,
  generateStartOtp,
  canTransitionRideStatus,
} from '../helper/fare.js';
import {
  computeAutoFare,
  evaluateOfferDiscount,
  getActiveFareConfig,
} from '../helper/pricing.js';
import { emitRealtimeEvent } from '../helper/realtime.js';
import { generateOrSyncRideInvoice } from '../helper/invoice.js';
import { validateBookingWithinZones } from '../helper/zones.js';

const OTP_VISIBLE_STATUSES = new Set(['requested', 'accepted', 'arrived']);

function shouldExposeOtp(status) {
  return OTP_VISIBLE_STATUSES.has(status);
}

function sanitizeRideOtp(ride, { hideForDriver = false } = {}) {
  const copy = { ...ride };
  if (hideForDriver || !shouldExposeOtp(ride.status)) {
    delete copy.otp;
  }
  return copy;
}

export const bookRide = asyncHandler(async (req, res) => {
  if (!req.passenger) {
    throw new AppError('Passenger profile not found.', 404, 'PASSENGER_PROFILE_MISSING');
  }

  const {
    pickupAddress,
    pickupLat,
    pickupLng,
    dropoffAddress,
    dropoffLat,
    dropoffLng,
    vehicleType,
    coPassengerCount,
    paymentMethod,
    offerCode,
    notes,
    scheduledAt,
  } = req.body;

  const zoneCheck = await validateBookingWithinZones(
    pickupLat,
    pickupLng,
    dropoffLat,
    dropoffLng
  );
  if (!zoneCheck.allowed) {
    throw new AppError(zoneCheck.message, 403, 'OUTSIDE_SERVICE_ZONE', {
      reasonField: zoneCheck.reasonField,
      activeZones: zoneCheck.activeZones.map((z) => ({
        id: z.id,
        name: z.name,
        city: z.city,
        radiusKm: z.radiusKm,
      })),
    });
  }

  const distanceKm = calculateDistanceKm(pickupLat, pickupLng, dropoffLat, dropoffLng);
  const fareConfig = await getActiveFareConfig();
  const baseFareAmount = computeAutoFare(distanceKm, coPassengerCount ?? 0, fareConfig);
  const rideCode = generateRideCode();

  // Generate a fresh random 4-digit OTP that doesn't repeat the passenger's recent or active OTPs
  const recentRows = await db
    .select({ otp: rides.otp })
    .from(rides)
    .where(
      or(
        eq(rides.passengerId, req.passenger.id),
        inArray(rides.status, ['requested', 'accepted', 'arrived'])
      )
    )
    .orderBy(desc(rides.createdAt))
    .limit(20);
  const usedOtps = new Set(recentRows.map((r) => r.otp).filter(Boolean));

  let otp = generateStartOtp();
  for (let i = 0; i < 20 && usedOtps.has(otp); i += 1) {
    otp = generateStartOtp();
  }

  const ride = await db.transaction(async (tx) => {
    let appliedOfferId = null;
    let appliedOfferCode = null;
    let discountAmount = 0;
    let finalEstimatedFare = baseFareAmount;

    if (offerCode) {
      const [offer] = await tx
        .select()
        .from(festivalOffers)
        .where(eq(festivalOffers.code, offerCode))
        .limit(1);

      const check = evaluateOfferDiscount(offer, baseFareAmount);
      if (!check.valid) {
        throw new AppError(check.reason, 400, 'INVALID_OFFER');
      }

      const [usageUpdate] = await tx
        .update(festivalOffers)
        .set({ usedCount: sql`${festivalOffers.usedCount} + 1` })
        .where(
          and(
            eq(festivalOffers.id, offer.id),
            or(
              isNull(festivalOffers.usageLimit),
              lt(festivalOffers.usedCount, festivalOffers.usageLimit)
            )
          )
        );

      if (usageUpdate.affectedRows === 0) {
        throw new AppError('This festival offer usage limit has been reached.', 400, 'OFFER_EXHAUSTED');
      }

      appliedOfferId = offer.id;
      appliedOfferCode = offer.code;
      discountAmount = check.discountAmount;
      finalEstimatedFare = check.finalFare;
    }

    const [inserted] = await tx.insert(rides).values({
      rideCode,
      passengerId: req.passenger.id,
      pickupAddress,
      pickupLat,
      pickupLng,
      dropoffAddress,
      dropoffLat,
      dropoffLng,
      vehicleType: vehicleType || 'auto',
      coPassengerCount: coPassengerCount ?? 0,
      distanceKm,
      baseFareAmount: baseFareAmount.toFixed(2),
      discountAmount: discountAmount.toFixed(2),
      appliedOfferId,
      appliedOfferCode,
      estimatedFare: finalEstimatedFare.toFixed(2),
      status: 'requested',
      paymentMethod,
      paymentStatus: 'pending',
      otp,
      notes: notes || null,
      scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
    });

    await tx.insert(rideStatusHistory).values({
      rideId: inserted.insertId,
      fromStatus: null,
      toStatus: 'requested',
      changedBy: req.user.id,
      note: 'Ride booked by passenger',
    });

    const [createdRide] = await tx
      .select()
      .from(rides)
      .where(eq(rides.id, inserted.insertId))
      .limit(1);

    return createdRide;
  });

  emitRealtimeEvent(
    'ride:created',
    { rideId: ride.id, rideCode: ride.rideCode, status: ride.status },
    { roles: ['driver'], userIds: [req.user.id] }
  );

  res.status(201).json({
    success: true,
    message: 'Ride booked successfully. Share the OTP with your driver only at pickup.',
    ride,
  });
});

export const getMyRides = asyncHandler(async (req, res) => {
  const { status, page, limit } = req.validated.query;
  const offset = (page - 1) * limit;

  const conditions = [eq(rides.passengerId, req.passenger.id)];
  if (status) {
    conditions.push(eq(rides.status, status));
  }

  const whereClause = and(...conditions);

  const [{ total }] = await db
    .select({ total: sql`count(*)` })
    .from(rides)
    .where(whereClause);

  const rows = await db
    .select({
      ride: rides,
      driverName: users.fullName,
      driverPhone: users.phone,
      driverRating: drivers.rating,
      vehicleNumber: vehicles.registrationNumber,
      vehicleMake: vehicles.make,
      vehicleModel: vehicles.model,
      vehicleColor: vehicles.color,
    })
    .from(rides)
    .leftJoin(drivers, eq(rides.driverId, drivers.id))
    .leftJoin(users, eq(drivers.userId, users.id))
    .leftJoin(vehicles, eq(rides.vehicleId, vehicles.id))
    .where(whereClause)
    .orderBy(desc(rides.createdAt))
    .limit(limit)
    .offset(offset);

  res.status(200).json({
    success: true,
    pagination: {
      page,
      limit,
      total: Number(total),
      totalPages: Math.ceil(Number(total) / limit),
    },
    rides: rows.map((row) => ({
      ...sanitizeRideOtp(row.ride),
      driver: row.ride.driverId
        ? {
            id: row.ride.driverId,
            fullName: row.driverName,
            phone: row.driverPhone,
            rating: row.driverRating,
          }
        : null,
      vehicle: row.ride.vehicleId
        ? {
            id: row.ride.vehicleId,
            registrationNumber: row.vehicleNumber,
            make: row.vehicleMake,
            model: row.vehicleModel,
            color: row.vehicleColor,
          }
        : null,
    })),
  });
});

export const getRideById = asyncHandler(async (req, res) => {
  const { rideId } = req.validated.params;

  const [ride] = await db.select().from(rides).where(eq(rides.id, rideId)).limit(1);

  if (!ride) {
    throw new AppError('Ride not found.', 404, 'RIDE_NOT_FOUND');
  }

  const isOwningPassenger = req.passenger && ride.passengerId === req.passenger.id;
  const isAssignedDriver = req.driver && ride.driverId === req.driver.id;
  const isAdmin = req.user.userType === 'admin';

  if (!isOwningPassenger && !isAssignedDriver && !isAdmin) {
    throw new AppError('You are not authorized to view this ride.', 403, 'FORBIDDEN');
  }

  const history = await db
    .select()
    .from(rideStatusHistory)
    .where(eq(rideStatusHistory.rideId, ride.id))
    .orderBy(desc(rideStatusHistory.createdAt));

  let passengerInfo = null;
  const [pRow] = await db
    .select({
      id: passengers.id,
      fullName: users.fullName,
      phone: users.phone,
      rating: passengers.rating,
    })
    .from(passengers)
    .innerJoin(users, eq(passengers.userId, users.id))
    .where(eq(passengers.id, ride.passengerId))
    .limit(1);
  if (pRow) passengerInfo = pRow;

  let driverInfo = null;
  if (ride.driverId) {
    const [dRow] = await db
      .select({
        id: drivers.id,
        fullName: users.fullName,
        phone: users.phone,
        rating: drivers.rating,
        isOnline: drivers.isOnline,
        currentLat: drivers.currentLat,
        currentLng: drivers.currentLng,
        locationUpdatedAt: drivers.locationUpdatedAt,
      })
      .from(drivers)
      .innerJoin(users, eq(drivers.userId, users.id))
      .where(eq(drivers.id, ride.driverId))
      .limit(1);
    if (dRow) driverInfo = dRow;
  }

  let vehicleInfo = null;
  if (ride.vehicleId) {
    const [vRow] = await db
      .select({
        id: vehicles.id,
        vehicleType: vehicles.vehicleType,
        registrationNumber: vehicles.registrationNumber,
        make: vehicles.make,
        model: vehicles.model,
        color: vehicles.color,
      })
      .from(vehicles)
      .where(eq(vehicles.id, ride.vehicleId))
      .limit(1);
    if (vRow) vehicleInfo = vRow;
  }

  const responseRide = sanitizeRideOtp(ride, { hideForDriver: isAssignedDriver && !isAdmin });

  res.status(200).json({
    success: true,
    ride: responseRide,
    passenger: passengerInfo,
    driver: driverInfo,
    vehicle: vehicleInfo,
    statusHistory: history,
  });
});

export const acceptRide = asyncHandler(async (req, res) => {
  const { rideId } = req.validated.params;
  const requestedVehicleId = req.body?.vehicleId;

  if (!req.driver.isOnline) {
    throw new AppError(
      'You must go online before accepting a ride.',
      400,
      'DRIVER_OFFLINE'
    );
  }

  const [ride] = await db.select().from(rides).where(eq(rides.id, rideId)).limit(1);
  if (!ride) {
    throw new AppError('Ride not found.', 404, 'RIDE_NOT_FOUND');
  }

  if (ride.status !== 'requested') {
    throw new AppError(
      `Ride cannot be accepted because its current status is "${ride.status}".`,
      409,
      'RIDE_NOT_AVAILABLE'
    );
  }

  // Pick approved vehicle matching the ride's vehicleType
  let selectedVehicle = null;
  if (requestedVehicleId) {
    const [v] = await db
      .select()
      .from(vehicles)
      .where(
        and(
          eq(vehicles.id, requestedVehicleId),
          eq(vehicles.driverId, req.driver.id),
          eq(vehicles.rcVerificationStatus, 'approved')
        )
      )
      .limit(1);
    if (!v) {
      throw new AppError(
        'Selected vehicle was not found or its RC is not approved.',
        400,
        'INVALID_VEHICLE'
      );
    }
    selectedVehicle = v;
  } else {
    const [v] = await db
      .select()
      .from(vehicles)
      .where(
        and(
          eq(vehicles.driverId, req.driver.id),
          eq(vehicles.rcVerificationStatus, 'approved'),
          eq(vehicles.vehicleType, ride.vehicleType)
        )
      )
      .orderBy(desc(vehicles.isPrimary))
      .limit(1);
    selectedVehicle = v;
  }

  if (!selectedVehicle) {
    throw new AppError(
      `No approved ${ride.vehicleType} vehicle found on your account.`,
      400,
      'VEHICLE_TYPE_MISMATCH'
    );
  }

  if (selectedVehicle.vehicleType !== ride.vehicleType) {
    throw new AppError(
      `This ride requires a "${ride.vehicleType}", but selected vehicle is "${selectedVehicle.vehicleType}".`,
      400,
      'VEHICLE_TYPE_MISMATCH'
    );
  }

  const acceptedRide = await db.transaction(async (tx) => {
    const initialTrail =
      req.driver.currentLat !== null && req.driver.currentLng !== null
        ? appendOptimizedTrailPoint([], {
            lat: req.driver.currentLat,
            lng: req.driver.currentLng,
          })
        : [];

    const [updateResult] = await tx
      .update(rides)
      .set({
        driverId: req.driver.id,
        vehicleId: selectedVehicle.id,
        status: 'accepted',
        acceptedAt: new Date(),
        ...(initialTrail.length > 0 ? { routePath: initialTrail } : {}),
      })
      .where(and(eq(rides.id, rideId), eq(rides.status, 'requested')));

    if (updateResult.affectedRows === 0) {
      throw new AppError(
        'Ride was already accepted or cancelled by someone else.',
        409,
        'RIDE_ALREADY_TAKEN'
      );
    }

    await tx.insert(rideStatusHistory).values({
      rideId,
      fromStatus: 'requested',
      toStatus: 'accepted',
      changedBy: req.user.id,
      note: `Accepted by driver #${req.driver.id} with vehicle ${selectedVehicle.registrationNumber}`,
    });

    const [updated] = await tx.select().from(rides).where(eq(rides.id, rideId)).limit(1);
    return updated;
  });

  const safeRide = { ...acceptedRide };
  delete safeRide.otp;

  const [passengerOwner] = await db
    .select({ userId: passengers.userId })
    .from(passengers)
    .where(eq(passengers.id, acceptedRide.passengerId))
    .limit(1);

  emitRealtimeEvent(
    'ride:updated',
    { rideId: acceptedRide.id, rideCode: acceptedRide.rideCode, status: acceptedRide.status },
    {
      roles: ['driver'],
      userIds: [req.user.id, passengerOwner?.userId].filter(Boolean),
    }
  );

  res.status(200).json({
    success: true,
    message: 'Ride accepted successfully.',
    ride: safeRide,
    vehicle: selectedVehicle,
  });
});

export const updateRideStatus = asyncHandler(async (req, res) => {
  const { rideId } = req.validated.params;
  const { status: nextStatus, otp, finalFare, paymentStatus, reason, note } = req.body;

  const [ride] = await db.select().from(rides).where(eq(rides.id, rideId)).limit(1);
  if (!ride) {
    throw new AppError('Ride not found.', 404, 'RIDE_NOT_FOUND');
  }

  const isOwningPassenger = req.passenger && ride.passengerId === req.passenger.id;
  const isAssignedDriver = req.driver && ride.driverId === req.driver.id;
  const isAdmin = req.user.userType === 'admin';

  if (!isOwningPassenger && !isAssignedDriver && !isAdmin) {
    throw new AppError('You are not authorized to update this ride.', 403, 'FORBIDDEN');
  }

  if (!canTransitionRideStatus(ride.status, nextStatus)) {
    throw new AppError(
      `Invalid status transition from "${ride.status}" to "${nextStatus}".`,
      400,
      'INVALID_STATUS_TRANSITION'
    );
  }

  if (isOwningPassenger && !isAdmin) {
    if (nextStatus !== 'cancelled') {
      throw new AppError('Passengers can only cancel their rides.', 403, 'FORBIDDEN');
    }
  }

  if (nextStatus === 'started' && !isAdmin) {
    if (!otp || otp !== ride.otp) {
      throw new AppError(
        'Valid 4-digit pickup OTP from the passenger is required to start the ride.',
        400,
        'INVALID_RIDE_OTP'
      );
    }
  }

  if (nextStatus === 'cancelled' && !reason?.trim()) {
    throw new AppError(
      'A cancellation reason is required.',
      400,
      'CANCELLATION_REASON_REQUIRED'
    );
  }

  const updates = { status: nextStatus };
  const now = new Date();

  if (nextStatus === 'arrived') updates.arrivedAt = now;
  if (nextStatus === 'started') updates.startedAt = now;
  if (nextStatus === 'completed') {
    updates.completedAt = now;
    updates.finalFare = finalFare !== undefined ? finalFare.toFixed(2) : ride.estimatedFare;
    if (paymentStatus) updates.paymentStatus = paymentStatus;

    // Finalize & permanently store completed ride route snapshot using Haversine formula
    const existingTrail = Array.isArray(ride.routePath) ? ride.routePath : [];
    const trailWithEndpoints = appendOptimizedTrailPoint(
      appendOptimizedTrailPoint(
        existingTrail.length > 0 ? existingTrail : [{ lat: ride.pickupLat, lng: ride.pickupLng, t: Date.now() }],
        { lat: ride.dropoffLat, lng: ride.dropoffLng },
        0
      ),
      { lat: ride.dropoffLat, lng: ride.dropoffLng },
      1000
    );
    const trailDistanceKm = calculatePolylineDistanceKm(trailWithEndpoints);
    const actualDistanceKm = trailDistanceKm > 0 ? trailDistanceKm : ride.distanceKm;

    updates.actualDistanceKm = actualDistanceKm;
    updates.routePath = trailWithEndpoints;
    updates.routeSnapshot = {
      pickup: { address: ride.pickupAddress, lat: ride.pickupLat, lng: ride.pickupLng },
      dropoff: { address: ride.dropoffAddress, lat: ride.dropoffLat, lng: ride.dropoffLng },
      plannedDistanceKm: ride.distanceKm,
      actualDistanceKm,
      pointsCount: trailWithEndpoints.length,
      completedAt: now.toISOString(),
    };
  }
  if (nextStatus === 'cancelled') {
    updates.cancelledAt = now;
    updates.cancelledBy = req.user.id;
    updates.cancellationReason = reason;
  }

  let generatedInvoice = null;

  const updatedRide = await db.transaction(async (tx) => {
    const [result] = await tx
      .update(rides)
      .set(updates)
      .where(and(eq(rides.id, rideId), eq(rides.status, ride.status)));

    if (result.affectedRows === 0) {
      throw new AppError(
        'Ride status was modified concurrently. Please retry.',
        409,
        'CONCURRENT_UPDATE'
      );
    }

    if (nextStatus === 'completed') {
      await tx
        .update(passengers)
        .set({ totalRides: sql`${passengers.totalRides} + 1` })
        .where(eq(passengers.id, ride.passengerId));

      if (ride.driverId) {
        await tx
          .update(drivers)
          .set({ totalRides: sql`${drivers.totalRides} + 1` })
          .where(eq(drivers.id, ride.driverId));
      }

      const [justCompleted] = await tx.select().from(rides).where(eq(rides.id, rideId)).limit(1);
      generatedInvoice = await generateOrSyncRideInvoice(tx, justCompleted, {
        overrideTotal: isAdmin && finalFare !== undefined ? finalFare : undefined,
      });
    }

    await tx.insert(rideStatusHistory).values({
      rideId,
      fromStatus: ride.status,
      toStatus: nextStatus,
      changedBy: req.user.id,
      note: note || reason || `Status updated to ${nextStatus}`,
    });

    const [fresh] = await tx.select().from(rides).where(eq(rides.id, rideId)).limit(1);
    return fresh;
  });

  const safeRide = sanitizeRideOtp(updatedRide, {
    hideForDriver: isAssignedDriver && !isAdmin,
  });

  const [pOwner] = await db
    .select({ userId: passengers.userId })
    .from(passengers)
    .where(eq(passengers.id, updatedRide.passengerId))
    .limit(1);

  let dOwnerId = null;
  if (updatedRide.driverId) {
    const [dOwner] = await db
      .select({ userId: drivers.userId })
      .from(drivers)
      .where(eq(drivers.id, updatedRide.driverId))
      .limit(1);
    dOwnerId = dOwner?.userId || null;
  }

  emitRealtimeEvent(
    'ride:updated',
    { rideId: updatedRide.id, rideCode: updatedRide.rideCode, status: updatedRide.status },
    {
      roles: ['driver'],
      userIds: [pOwner?.userId, dOwnerId].filter(Boolean),
    }
  );

  if (generatedInvoice) {
    emitRealtimeEvent(
      'invoice:generated',
      {
        rideId: updatedRide.id,
        invoiceId: generatedInvoice.id,
        invoiceNumber: generatedInvoice.invoiceNumber,
        totalAmount: generatedInvoice.totalAmount,
      },
      {
        roles: ['admin'],
        userIds: [pOwner?.userId, dOwnerId].filter(Boolean),
      }
    );
  }

  res.status(200).json({
    success: true,
    message: `Ride status updated from "${ride.status}" to "${nextStatus}".`,
    ride: safeRide,
    invoice: generatedInvoice,
  });
});
