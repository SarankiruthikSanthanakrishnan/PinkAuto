import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../config/db.js';
import { drivers, vehicles, rides, passengers, users } from '../model/index.js';
import { AppError } from '../helper/appError.js';
import { asyncHandler } from '../helper/asyncHandler.js';
import { emitRealtimeEvent } from '../helper/realtime.js';
import {
  toRelativeUploadPath,
  removeUploadedFile,
} from '../middleware/upload.middleware.js';
import {
  appendOptimizedTrailPoint,
  optimizeByHaversine,
} from '../helper/fare.js';

export const getDriverProfile = asyncHandler(async (req, res) => {
  const driverVehicles = await db
    .select()
    .from(vehicles)
    .where(eq(vehicles.driverId, req.driver.id))
    .orderBy(desc(vehicles.isPrimary), desc(vehicles.createdAt));

  const hasApprovedRc = driverVehicles.some((v) => v.rcVerificationStatus === 'approved');
  const faceVerified = Boolean(req.user.faceVerified && req.user.faceVerificationStatus === 'verified');
  const driverApproved = req.driver.verificationStatus === 'approved';

  res.status(200).json({
    success: true,
    driver: req.driver,
    vehicles: driverVehicles,
    readiness: {
      faceVerified,
      driverApproved,
      hasApprovedRc,
      canGoOnline: faceVerified && driverApproved && hasApprovedRc,
    },
  });
});

export const updateDriverProfile = asyncHandler(async (req, res) => {
  const { licenseNumber, licenseExpiry } = req.body;
  const licenseFile = req.file;

  if (!licenseNumber && !licenseExpiry && !licenseFile) {
    throw new AppError(
      'Provide at least one field (licenseNumber, licenseExpiry, or licenseDocument).',
      400,
      'NOTHING_TO_UPDATE'
    );
  }

  const updates = {};
  if (licenseNumber !== undefined) updates.licenseNumber = licenseNumber;
  if (licenseExpiry !== undefined) updates.licenseExpiry = licenseExpiry;
  if (licenseFile) {
    updates.licenseDocumentPath = toRelativeUploadPath(licenseFile.path);
  }

  // Re-trigger verification review if license details/doc changed
  updates.verificationStatus = 'pending';
  updates.rejectionReason = null;
  updates.verifiedBy = null;
  updates.verifiedAt = null;
  updates.isOnline = false;

  const oldLicensePath = req.driver.licenseDocumentPath;

  await db.update(drivers).set(updates).where(eq(drivers.id, req.driver.id));

  if (licenseFile && oldLicensePath) {
    removeUploadedFile(oldLicensePath);
  }

  const [updated] = await db
    .select()
    .from(drivers)
    .where(eq(drivers.id, req.driver.id))
    .limit(1);

  emitRealtimeEvent('driver:updated', { driverId: req.driver.id }, { userIds: [req.user.id] });

  res.status(200).json({
    success: true,
    message: 'Driver profile updated and submitted for verification.',
    driver: updated,
  });
});

export const addVehicle = asyncHandler(async (req, res) => {
  const rcFile = req.files?.rcDocument?.[0];
  const vehiclePhotoFile = req.files?.vehiclePhoto?.[0];

  if (!rcFile) {
    throw new AppError(
      'RC document file (field: "rcDocument") is required to register a vehicle.',
      400,
      'RC_DOCUMENT_REQUIRED'
    );
  }

  const {
    vehicleType,
    registrationNumber,
    make,
    model,
    year,
    color,
    rcNumber,
    rcExpiry,
    insuranceNumber,
    insuranceExpiry,
    isPrimary,
  } = req.body;

  const shouldBePrimary = isPrimary ?? true;

  const createdVehicle = await db.transaction(async (tx) => {
    if (shouldBePrimary) {
      await tx
        .update(vehicles)
        .set({ isPrimary: false })
        .where(eq(vehicles.driverId, req.driver.id));
    }

    const [inserted] = await tx.insert(vehicles).values({
      driverId: req.driver.id,
      vehicleType,
      registrationNumber,
      make,
      model,
      year,
      color,
      rcNumber,
      rcExpiry: rcExpiry || null,
      rcDocumentPath: toRelativeUploadPath(rcFile.path),
      vehiclePhotoPath: vehiclePhotoFile ? toRelativeUploadPath(vehiclePhotoFile.path) : null,
      insuranceNumber: insuranceNumber || null,
      insuranceExpiry: insuranceExpiry || null,
      rcVerificationStatus: 'pending',
      isPrimary: shouldBePrimary,
    });

    const [vehicle] = await tx
      .select()
      .from(vehicles)
      .where(eq(vehicles.id, inserted.insertId))
      .limit(1);

    return vehicle;
  });

  emitRealtimeEvent(
    'vehicle:updated',
    { vehicleId: createdVehicle.id, driverId: req.driver.id },
    { userIds: [req.user.id] }
  );

  res.status(201).json({
    success: true,
    message: 'Vehicle and RC document uploaded successfully. Pending admin verification.',
    vehicle: createdVehicle,
  });
});

export const listMyVehicles = asyncHandler(async (req, res) => {
  const driverVehicles = await db
    .select()
    .from(vehicles)
    .where(eq(vehicles.driverId, req.driver.id))
    .orderBy(desc(vehicles.isPrimary), desc(vehicles.createdAt));

  res.status(200).json({
    success: true,
    count: driverVehicles.length,
    vehicles: driverVehicles,
  });
});

export const updateVehicle = asyncHandler(async (req, res) => {
  const { vehicleId } = req.validated.params;
  const rcFile = req.files?.rcDocument?.[0];
  const vehiclePhotoFile = req.files?.vehiclePhoto?.[0];

  const [existing] = await db
    .select()
    .from(vehicles)
    .where(and(eq(vehicles.id, vehicleId), eq(vehicles.driverId, req.driver.id)))
    .limit(1);

  if (!existing) {
    throw new AppError('Vehicle not found for this driver.', 404, 'VEHICLE_NOT_FOUND');
  }

  const updates = {};
  const fields = [
    'vehicleType',
    'registrationNumber',
    'make',
    'model',
    'year',
    'color',
    'rcNumber',
    'rcExpiry',
    'insuranceNumber',
    'insuranceExpiry',
    'isPrimary',
  ];

  for (const field of fields) {
    if (req.body[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  if (rcFile) {
    updates.rcDocumentPath = toRelativeUploadPath(rcFile.path);
  }
  if (vehiclePhotoFile) {
    updates.vehiclePhotoPath = toRelativeUploadPath(vehiclePhotoFile.path);
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError('No fields provided to update.', 400, 'NOTHING_TO_UPDATE');
  }

  const rcChanged =
    Boolean(rcFile) ||
    updates.rcNumber !== undefined ||
    updates.rcExpiry !== undefined ||
    updates.registrationNumber !== undefined;

  if (rcChanged) {
    updates.rcVerificationStatus = 'pending';
    updates.rejectionReason = null;
    updates.verifiedBy = null;
    updates.verifiedAt = null;
  }

  await db.transaction(async (tx) => {
    if (updates.isPrimary === true) {
      await tx
        .update(vehicles)
        .set({ isPrimary: false })
        .where(eq(vehicles.driverId, req.driver.id));
    }

    await tx
      .update(vehicles)
      .set(updates)
      .where(and(eq(vehicles.id, vehicleId), eq(vehicles.driverId, req.driver.id)));
  });

  if (rcFile && existing.rcDocumentPath) {
    removeUploadedFile(existing.rcDocumentPath);
  }
  if (vehiclePhotoFile && existing.vehiclePhotoPath) {
    removeUploadedFile(existing.vehiclePhotoPath);
  }

  const [updated] = await db
    .select()
    .from(vehicles)
    .where(eq(vehicles.id, vehicleId))
    .limit(1);

  emitRealtimeEvent(
    'vehicle:updated',
    { vehicleId: updated.id, driverId: req.driver.id },
    { userIds: [req.user.id] }
  );

  res.status(200).json({
    success: true,
    message: rcChanged
      ? 'Vehicle updated and re-submitted for RC verification.'
      : 'Vehicle details updated successfully.',
    vehicle: updated,
  });
});

export const updateAvailability = asyncHandler(async (req, res) => {
  const { isOnline, currentLat, currentLng } = req.body;

  const updates = { isOnline };
  if (currentLat !== undefined) {
    updates.currentLat = currentLat;
    updates.locationUpdatedAt = new Date();
  }
  if (currentLng !== undefined) {
    updates.currentLng = currentLng;
    updates.locationUpdatedAt = new Date();
  }

  await db.update(drivers).set(updates).where(eq(drivers.id, req.driver.id));

  const [updated] = await db
    .select()
    .from(drivers)
    .where(eq(drivers.id, req.driver.id))
    .limit(1);

  emitRealtimeEvent(
    'driver:updated',
    { driverId: req.driver.id, isOnline: updated.isOnline },
    { roles: ['passenger'], userIds: [req.user.id] }
  );

  emitRealtimeEvent(
    'driver:location',
    {
      driverId: req.driver.id,
      fullName: req.user.fullName,
      isOnline: updated.isOnline,
      lat: updated.currentLat,
      lng: updated.currentLng,
      updatedAt: updated.locationUpdatedAt || new Date().toISOString(),
    },
    { roles: ['passenger'], userIds: [req.user.id] }
  );

  res.status(200).json({
    success: true,
    message: isOnline ? 'Driver is now online.' : 'Driver is now offline.',
    driver: updated,
  });
});

export const updateDriverLocation = asyncHandler(async (req, res) => {
  const { lat, lng } = req.body;
  const now = new Date();

  await db
    .update(drivers)
    .set({
      currentLat: lat,
      currentLng: lng,
      locationUpdatedAt: now,
    })
    .where(eq(drivers.id, req.driver.id));

  // If driver has an active ride, append optimized trail point (Haversine >= 15m filter)
  const [activeRide] = await db
    .select({
      id: rides.id,
      rideCode: rides.rideCode,
      passengerId: rides.passengerId,
      routePath: rides.routePath,
    })
    .from(rides)
    .where(
      and(
        eq(rides.driverId, req.driver.id),
        inArray(rides.status, ['accepted', 'arrived', 'started'])
      )
    )
    .orderBy(desc(rides.updatedAt))
    .limit(1);

  let trailUpdated = false;
  if (activeRide) {
    const prevTrail = Array.isArray(activeRide.routePath) ? activeRide.routePath : [];
    const nextTrail = appendOptimizedTrailPoint(prevTrail, { lat, lng }, 15);
    if (nextTrail.length !== prevTrail.length) {
      trailUpdated = true;
      await db
        .update(rides)
        .set({ routePath: nextTrail })
        .where(eq(rides.id, activeRide.id));
    }
  }

  emitRealtimeEvent(
    'driver:location',
    {
      driverId: req.driver.id,
      fullName: req.user.fullName,
      isOnline: req.driver.isOnline,
      lat,
      lng,
      activeRideId: activeRide?.id || null,
      trailUpdated,
      updatedAt: now.toISOString(),
    },
    { roles: ['passenger'], userIds: [req.user.id] }
  );

  res.status(200).json({
    success: true,
    location: { lat, lng, updatedAt: now.toISOString() },
    activeRideId: activeRide?.id || null,
  });
});

export const getOnlineDrivers = asyncHandler(async (req, res) => {
  const { pickupLat, pickupLng } = req.validated?.query || {};

  const rows = await db
    .select({
      driverId: drivers.id,
      userId: drivers.userId,
      fullName: users.fullName,
      phone: users.phone,
      rating: drivers.rating,
      isOnline: drivers.isOnline,
      lat: drivers.currentLat,
      lng: drivers.currentLng,
      locationUpdatedAt: drivers.locationUpdatedAt,
    })
    .from(drivers)
    .innerJoin(users, eq(drivers.userId, users.id))
    .where(
      and(
        eq(drivers.isOnline, true),
        eq(drivers.verificationStatus, 'approved'),
        eq(users.faceVerified, true),
        eq(users.isActive, true)
      )
    );

  const driverIds = rows.map((r) => r.driverId);
  const vehicleMap = new Map();
  if (driverIds.length > 0) {
    const vRows = await db
      .select({
        driverId: vehicles.driverId,
        registrationNumber: vehicles.registrationNumber,
        make: vehicles.make,
        model: vehicles.model,
        color: vehicles.color,
      })
      .from(vehicles)
      .where(
        and(
          inArray(vehicles.driverId, driverIds),
          eq(vehicles.rcVerificationStatus, 'approved')
        )
      )
      .orderBy(desc(vehicles.isPrimary));
    for (const v of vRows) {
      if (!vehicleMap.has(v.driverId)) vehicleMap.set(v.driverId, v);
    }
  }

  let list = rows
    .filter((r) => r.lat !== null && r.lng !== null)
    .map((r) => ({
      ...r,
      vehicle: vehicleMap.get(r.driverId) || null,
    }));

  if (Number.isFinite(pickupLat) && Number.isFinite(pickupLng)) {
    list = optimizeByHaversine(pickupLat, pickupLng, list);
  }

  res.status(200).json({
    success: true,
    count: list.length,
    drivers: list,
  });
});

export const getAvailableRides = asyncHandler(async (req, res) => {
  const approvedVehicles = await db
    .select({ vehicleType: vehicles.vehicleType })
    .from(vehicles)
    .where(
      and(
        eq(vehicles.driverId, req.driver.id),
        eq(vehicles.rcVerificationStatus, 'approved')
      )
    );

  const types = [...new Set(approvedVehicles.map((v) => v.vehicleType))];

  const rows = await db
    .select({
      id: rides.id,
      rideCode: rides.rideCode,
      pickupAddress: rides.pickupAddress,
      pickupLat: rides.pickupLat,
      pickupLng: rides.pickupLng,
      dropoffAddress: rides.dropoffAddress,
      dropoffLat: rides.dropoffLat,
      dropoffLng: rides.dropoffLng,
      vehicleType: rides.vehicleType,
      coPassengerCount: rides.coPassengerCount,
      distanceKm: rides.distanceKm,
      estimatedFare: rides.estimatedFare,
      paymentMethod: rides.paymentMethod,
      notes: rides.notes,
      scheduledAt: rides.scheduledAt,
      createdAt: rides.createdAt,
      passengerName: users.fullName,
      passengerRating: passengers.rating,
    })
    .from(rides)
    .innerJoin(passengers, eq(rides.passengerId, passengers.id))
    .innerJoin(users, eq(passengers.userId, users.id))
    .where(
      and(eq(rides.status, 'requested'), inArray(rides.vehicleType, types))
    )
    .orderBy(desc(rides.createdAt))
    .limit(50);

  res.status(200).json({
    success: true,
    count: rows.length,
    rides: rows,
  });
});

export const getDriverRides = asyncHandler(async (req, res) => {
  const { status, page, limit } = req.validated.query;
  const offset = (page - 1) * limit;

  const conditions = [eq(rides.driverId, req.driver.id)];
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
      id: rides.id,
      rideCode: rides.rideCode,
      pickupAddress: rides.pickupAddress,
      pickupLat: rides.pickupLat,
      pickupLng: rides.pickupLng,
      dropoffAddress: rides.dropoffAddress,
      dropoffLat: rides.dropoffLat,
      dropoffLng: rides.dropoffLng,
      vehicleType: rides.vehicleType,
      coPassengerCount: rides.coPassengerCount,
      distanceKm: rides.distanceKm,
      estimatedFare: rides.estimatedFare,
      finalFare: rides.finalFare,
      status: rides.status,
      paymentMethod: rides.paymentMethod,
      paymentStatus: rides.paymentStatus,
      notes: rides.notes,
      acceptedAt: rides.acceptedAt,
      arrivedAt: rides.arrivedAt,
      startedAt: rides.startedAt,
      completedAt: rides.completedAt,
      cancelledAt: rides.cancelledAt,
      createdAt: rides.createdAt,
      passengerName: users.fullName,
      passengerPhone: users.phone,
    })
    .from(rides)
    .innerJoin(passengers, eq(rides.passengerId, passengers.id))
    .innerJoin(users, eq(passengers.userId, users.id))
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
    rides: rows,
  });
});
