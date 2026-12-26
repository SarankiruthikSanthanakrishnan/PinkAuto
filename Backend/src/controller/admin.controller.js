import bcrypt from 'bcryptjs';
import { and, desc, eq, inArray, like, or, sql } from 'drizzle-orm';
import { db } from '../config/db.js';
import {
  users,
  faceVerifications,
  passengers,
  drivers,
  vehicles,
  admins,
  adminAuditLogs,
  rides,
  rideStatusHistory,
  sosAlerts,
  festivalOffers,
} from '../model/index.js';
import { AppError } from '../helper/appError.js';
import { asyncHandler } from '../helper/asyncHandler.js';
import { sanitizeUser } from '../helper/jwt.js';
import { emitRealtimeEvent } from '../helper/realtime.js';
import { generateOrSyncRideInvoice } from '../helper/invoice.js';

async function logAdminAction(tx, adminUserId, action, targetType, targetId, details = null) {
  await tx.insert(adminAuditLogs).values({
    adminId: adminUserId,
    action,
    targetType,
    targetId,
    details,
  });
}

export const getDashboardStats = asyncHandler(async (req, res) => {
  const userCountsByType = await db
    .select({
      userType: users.userType,
      count: sql`count(*)`,
    })
    .from(users)
    .groupBy(users.userType);

  const driverCountsByStatus = await db
    .select({
      status: drivers.verificationStatus,
      count: sql`count(*)`,
    })
    .from(drivers)
    .groupBy(drivers.verificationStatus);

  const [{ pendingVehicles }] = await db
    .select({ pendingVehicles: sql`count(*)` })
    .from(vehicles)
    .where(eq(vehicles.rcVerificationStatus, 'pending'));

  const [{ pendingFaceVerifications }] = await db
    .select({ pendingFaceVerifications: sql`count(*)` })
    .from(faceVerifications)
    .where(eq(faceVerifications.status, 'pending'));

  const [{ onlineDrivers }] = await db
    .select({ onlineDrivers: sql`count(*)` })
    .from(drivers)
    .where(eq(drivers.isOnline, true));

  const [{ activeSosAlerts }] = await db
    .select({ activeSosAlerts: sql`count(*)` })
    .from(sosAlerts)
    .where(eq(sosAlerts.status, 'active'));

  const rideCountsByStatus = await db
    .select({
      status: rides.status,
      count: sql`count(*)`,
    })
    .from(rides)
    .groupBy(rides.status);

  const [{ totalRevenue }] = await db
    .select({
      totalRevenue: sql`COALESCE(SUM(COALESCE(${rides.finalFare}, ${rides.estimatedFare})), 0)`,
    })
    .from(rides)
    .where(eq(rides.status, 'completed'));

  const [{ totalDiscounts }] = await db
    .select({
      totalDiscounts: sql`COALESCE(SUM(COALESCE(${rides.discountAmount}, 0)), 0)`,
    })
    .from(rides)
    .where(eq(rides.status, 'completed'));

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [{ todayRides, todayRevenue }] = await db
    .select({
      todayRides: sql`count(*)`,
      todayRevenue: sql`COALESCE(SUM(CASE WHEN ${rides.status} = 'completed' THEN COALESCE(${rides.finalFare}, ${rides.estimatedFare}) ELSE 0 END), 0)`,
    })
    .from(rides)
    .where(sql`${rides.createdAt} >= ${startOfToday}`);

  const [{ activeOffersCount }] = await db
    .select({ activeOffersCount: sql`count(*)` })
    .from(festivalOffers)
    .where(eq(festivalOffers.isActive, true));

  const recentRideRows = await db
    .select({
      id: rides.id,
      rideCode: rides.rideCode,
      pickupAddress: rides.pickupAddress,
      dropoffAddress: rides.dropoffAddress,
      status: rides.status,
      estimatedFare: rides.estimatedFare,
      finalFare: rides.finalFare,
      discountAmount: rides.discountAmount,
      appliedOfferCode: rides.appliedOfferCode,
      coPassengerCount: rides.coPassengerCount,
      createdAt: rides.createdAt,
      passengerName: users.fullName,
    })
    .from(rides)
    .innerJoin(passengers, eq(rides.passengerId, passengers.id))
    .innerJoin(users, eq(passengers.userId, users.id))
    .orderBy(desc(rides.createdAt))
    .limit(6);

  const recentSosRows = await db
    .select({
      id: sosAlerts.id,
      status: sosAlerts.status,
      message: sosAlerts.message,
      lat: sosAlerts.lat,
      lng: sosAlerts.lng,
      createdAt: sosAlerts.createdAt,
      userName: users.fullName,
      userPhone: users.phone,
      userType: users.userType,
    })
    .from(sosAlerts)
    .innerJoin(users, eq(sosAlerts.userId, users.id))
    .orderBy(desc(sosAlerts.createdAt))
    .limit(5);

  const toCountMap = (rows, key) =>
    rows.reduce((acc, row) => {
      acc[row[key]] = Number(row.count);
      return acc;
    }, {});

  const driverStatusMap = toCountMap(driverCountsByStatus, 'status');
  const ridesStatusMap = toCountMap(rideCountsByStatus, 'status');
  const totalRides = Object.values(ridesStatusMap).reduce((a, b) => a + b, 0);
  const activeRidesCount =
    (ridesStatusMap.requested || 0) +
    (ridesStatusMap.accepted || 0) +
    (ridesStatusMap.arrived || 0) +
    (ridesStatusMap.started || 0);

  res.status(200).json({
    success: true,
    stats: {
      usersByType: toCountMap(userCountsByType, 'userType'),
      driversByVerificationStatus: driverStatusMap,
      pendingDrivers: driverStatusMap.pending || 0,
      onlineDrivers: Number(onlineDrivers),
      activeSosAlerts: Number(activeSosAlerts),
      pendingRcVerifications: Number(pendingVehicles),
      pendingFaceVerifications: Number(pendingFaceVerifications),
      activeOffersCount: Number(activeOffersCount),
      ridesByStatus: ridesStatusMap,
      totalRides,
      activeRidesCount,
      todayRides: Number(todayRides),
      todayRevenue: Number(Number(todayRevenue).toFixed(2)),
      totalDiscountsGiven: Number(Number(totalDiscounts).toFixed(2)),
      totalCompletedRevenue: Number(Number(totalRevenue).toFixed(2)),
      recentRides: recentRideRows,
      recentSosAlerts: recentSosRows,
    },
  });
});

export const listUsers = asyncHandler(async (req, res) => {
  const { userType, faceVerificationStatus, isActive, search, page, limit } = req.validated.query;
  const offset = (page - 1) * limit;

  const conditions = [];
  if (userType) conditions.push(eq(users.userType, userType));
  if (faceVerificationStatus) {
    conditions.push(eq(users.faceVerificationStatus, faceVerificationStatus));
  }
  if (isActive !== undefined) conditions.push(eq(users.isActive, isActive));
  if (search) {
    const pattern = `%${search}%`;
    conditions.push(
      or(like(users.fullName, pattern), like(users.email, pattern), like(users.phone, pattern))
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [{ total }] = await db
    .select({ total: sql`count(*)` })
    .from(users)
    .where(whereClause);

  const rows = await db
    .select()
    .from(users)
    .where(whereClause)
    .orderBy(desc(users.createdAt))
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
    users: rows.map(sanitizeUser),
  });
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const { userId } = req.validated.params;
  const { isActive, reason } = req.body;

  if (userId === req.user.id && isActive === false) {
    throw new AppError('You cannot deactivate your own admin account.', 400, 'SELF_DEACTIVATE');
  }

  const [target] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!target) {
    throw new AppError('User not found.', 404, 'USER_NOT_FOUND');
  }

  await db.transaction(async (tx) => {
    await tx.update(users).set({ isActive }).where(eq(users.id, userId));

    if (!isActive && target.userType === 'driver') {
      await tx.update(drivers).set({ isOnline: false }).where(eq(drivers.userId, userId));
    }

    await logAdminAction(
      tx,
      req.user.id,
      isActive ? 'ACTIVATE_USER' : 'DEACTIVATE_USER',
      'user',
      userId,
      { reason: reason || null }
    );
  });

  const [updated] = await db.select().from(users).where(eq(users.id, userId)).limit(1);

  emitRealtimeEvent('user:updated', { userId, isActive }, { userIds: [userId] });

  res.status(200).json({
    success: true,
    message: `User account ${isActive ? 'activated' : 'deactivated'} successfully.`,
    user: sanitizeUser(updated),
  });
});

export const listFaceVerifications = asyncHandler(async (req, res) => {
  const { status, page, limit } = req.validated.query;
  const offset = (page - 1) * limit;

  const whereClause = status ? eq(faceVerifications.status, status) : undefined;

  const [{ total }] = await db
    .select({ total: sql`count(*)` })
    .from(faceVerifications)
    .where(whereClause);

  const rows = await db
    .select({
      verification: faceVerifications,
      userFullName: users.fullName,
      userEmail: users.email,
      userPhone: users.phone,
      userType: users.userType,
      userGender: users.gender,
    })
    .from(faceVerifications)
    .innerJoin(users, eq(faceVerifications.userId, users.id))
    .where(whereClause)
    .orderBy(desc(faceVerifications.createdAt))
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
    faceVerifications: rows.map((row) => ({
      ...row.verification,
      user: {
        id: row.verification.userId,
        fullName: row.userFullName,
        email: row.userEmail,
        phone: row.userPhone,
        userType: row.userType,
        gender: row.userGender,
      },
    })),
  });
});

export const reviewFaceVerification = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { status, detectedGender, rejectionReason } = req.body;

  if (status === 'approved' && detectedGender && detectedGender !== 'female') {
    throw new AppError(
      'Cannot approve face verification for a non-female user.',
      400,
      'FEMALE_ONLY_PLATFORM'
    );
  }

  const [record] = await db
    .select()
    .from(faceVerifications)
    .where(eq(faceVerifications.id, id))
    .limit(1);

  if (!record) {
    throw new AppError('Face verification record not found.', 404, 'VERIFICATION_NOT_FOUND');
  }

  const updated = await db.transaction(async (tx) => {
    const isApproved = status === 'approved';
    await tx
      .update(faceVerifications)
      .set({
        status,
        detectedGender: detectedGender || (isApproved ? 'female' : record.detectedGender),
        rejectionReason: isApproved ? null : rejectionReason,
        reviewedBy: req.user.id,
        reviewedAt: new Date(),
      })
      .where(eq(faceVerifications.id, id));

    await tx
      .update(users)
      .set({
        faceVerified: isApproved,
        faceVerificationStatus: isApproved ? 'verified' : 'rejected',
      })
      .where(eq(users.id, record.userId));

    if (!isApproved) {
      await tx.update(drivers).set({ isOnline: false }).where(eq(drivers.userId, record.userId));
    }

    await logAdminAction(
      tx,
      req.user.id,
      isApproved ? 'APPROVE_FACE_VERIFICATION' : 'REJECT_FACE_VERIFICATION',
      'face_verification',
      id,
      { userId: record.userId, rejectionReason: rejectionReason || null }
    );

    const [fresh] = await tx
      .select()
      .from(faceVerifications)
      .where(eq(faceVerifications.id, id))
      .limit(1);
    return fresh;
  });

  emitRealtimeEvent('face:updated', { userId: record.userId, status }, { userIds: [record.userId] });

  res.status(200).json({
    success: true,
    message: `Face verification ${status}.`,
    faceVerification: updated,
  });
});

export const listDrivers = asyncHandler(async (req, res) => {
  const { verificationStatus, isOnline, page, limit } = req.validated.query;
  const offset = (page - 1) * limit;

  const conditions = [];
  if (verificationStatus) {
    conditions.push(eq(drivers.verificationStatus, verificationStatus));
  }
  if (isOnline !== undefined) {
    conditions.push(eq(drivers.isOnline, isOnline));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [{ total }] = await db
    .select({ total: sql`count(*)` })
    .from(drivers)
    .where(whereClause);

  const driverRows = await db
    .select({
      driver: drivers,
      userFullName: users.fullName,
      userEmail: users.email,
      userPhone: users.phone,
      userIsActive: users.isActive,
      userFaceVerified: users.faceVerified,
      userFaceStatus: users.faceVerificationStatus,
    })
    .from(drivers)
    .innerJoin(users, eq(drivers.userId, users.id))
    .where(whereClause)
    .orderBy(desc(drivers.createdAt))
    .limit(limit)
    .offset(offset);

  const driverIds = driverRows.map((row) => row.driver.id);
  let vehiclesByDriver = new Map();

  if (driverIds.length > 0) {
    const vehicleRows = await db
      .select()
      .from(vehicles)
      .where(inArray(vehicles.driverId, driverIds))
      .orderBy(desc(vehicles.isPrimary), desc(vehicles.createdAt));

    for (const v of vehicleRows) {
      const list = vehiclesByDriver.get(v.driverId) || [];
      list.push(v);
      vehiclesByDriver.set(v.driverId, list);
    }
  }

  res.status(200).json({
    success: true,
    pagination: {
      page,
      limit,
      total: Number(total),
      totalPages: Math.ceil(Number(total) / limit),
    },
    drivers: driverRows.map((row) => ({
      ...row.driver,
      user: {
        id: row.driver.userId,
        fullName: row.userFullName,
        email: row.userEmail,
        phone: row.userPhone,
        isActive: row.userIsActive,
        faceVerified: row.userFaceVerified,
        faceVerificationStatus: row.userFaceStatus,
      },
      vehicles: vehiclesByDriver.get(row.driver.id) || [],
    })),
  });
});

export const verifyDriver = asyncHandler(async (req, res) => {
  const { driverId } = req.validated.params;
  const { status, rejectionReason } = req.body;

  const [driver] = await db.select().from(drivers).where(eq(drivers.id, driverId)).limit(1);
  if (!driver) {
    throw new AppError('Driver not found.', 404, 'DRIVER_NOT_FOUND');
  }

  const [driverUser] = await db.select().from(users).where(eq(users.id, driver.userId)).limit(1);
  if (status === 'approved' && (!driverUser || driverUser.gender !== 'female')) {
    throw new AppError('Only female drivers can be approved.', 400, 'FEMALE_ONLY_PLATFORM');
  }

  const isApproved = status === 'approved';

  await db.transaction(async (tx) => {
    await tx
      .update(drivers)
      .set({
        verificationStatus: status,
        rejectionReason: isApproved ? null : rejectionReason,
        verifiedBy: req.user.id,
        verifiedAt: new Date(),
        ...(isApproved ? {} : { isOnline: false }),
      })
      .where(eq(drivers.id, driverId));

    await logAdminAction(
      tx,
      req.user.id,
      isApproved ? 'APPROVE_DRIVER' : 'REJECT_DRIVER',
      'driver',
      driverId,
      { rejectionReason: rejectionReason || null }
    );
  });

  const [updated] = await db.select().from(drivers).where(eq(drivers.id, driverId)).limit(1);

  emitRealtimeEvent('driver:updated', { driverId, status }, { userIds: [driver.userId] });

  res.status(200).json({
    success: true,
    message: `Driver verification ${status}.`,
    driver: updated,
  });
});

export const verifyVehicleRc = asyncHandler(async (req, res) => {
  const { vehicleId } = req.validated.params;
  const { status, rejectionReason } = req.body;

  const [vehicle] = await db.select().from(vehicles).where(eq(vehicles.id, vehicleId)).limit(1);
  if (!vehicle) {
    throw new AppError('Vehicle not found.', 404, 'VEHICLE_NOT_FOUND');
  }

  const isApproved = status === 'approved';

  await db.transaction(async (tx) => {
    await tx
      .update(vehicles)
      .set({
        rcVerificationStatus: status,
        rejectionReason: isApproved ? null : rejectionReason,
        verifiedBy: req.user.id,
        verifiedAt: new Date(),
      })
      .where(eq(vehicles.id, vehicleId));

    await logAdminAction(
      tx,
      req.user.id,
      isApproved ? 'APPROVE_VEHICLE_RC' : 'REJECT_VEHICLE_RC',
      'vehicle',
      vehicleId,
      {
        driverId: vehicle.driverId,
        rcNumber: vehicle.rcNumber,
        rejectionReason: rejectionReason || null,
      }
    );
  });

  const [updated] = await db.select().from(vehicles).where(eq(vehicles.id, vehicleId)).limit(1);

  const [vehOwner] = await db
    .select({ userId: drivers.userId })
    .from(drivers)
    .where(eq(drivers.id, vehicle.driverId))
    .limit(1);

  emitRealtimeEvent(
    'vehicle:updated',
    { vehicleId, driverId: vehicle.driverId, status },
    { userIds: vehOwner?.userId ? [vehOwner.userId] : [] }
  );

  res.status(200).json({
    success: true,
    message: `Vehicle RC verification ${status}.`,
    vehicle: updated,
  });
});

export const listAllRides = asyncHandler(async (req, res) => {
  const { status, page, limit } = req.validated.query;
  const offset = (page - 1) * limit;

  const whereClause = status ? eq(rides.status, status) : undefined;

  const [{ total }] = await db
    .select({ total: sql`count(*)` })
    .from(rides)
    .where(whereClause);

  const rows = await db
    .select({
      ride: rides,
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

  const driverIds = [...new Set(rows.map((r) => r.ride.driverId).filter(Boolean))];
  const driverMap = new Map();
  if (driverIds.length > 0) {
    const dRows = await db
      .select({
        id: drivers.id,
        fullName: users.fullName,
        phone: users.phone,
      })
      .from(drivers)
      .innerJoin(users, eq(drivers.userId, users.id))
      .where(inArray(drivers.id, driverIds));
    for (const d of dRows) {
      driverMap.set(d.id, d);
    }
  }

  res.status(200).json({
    success: true,
    pagination: {
      page,
      limit,
      total: Number(total),
      totalPages: Math.ceil(Number(total) / limit),
    },
    rides: rows.map((row) => ({
      ...row.ride,
      passenger: {
        id: row.ride.passengerId,
        fullName: row.passengerName,
        phone: row.passengerPhone,
      },
      driver: row.ride.driverId ? driverMap.get(row.ride.driverId) || null : null,
    })),
  });
});

export const adminUpdateRideStatus = asyncHandler(async (req, res) => {
  const { rideId } = req.validated.params;
  const { status, driverId, vehicleId, finalFare, paymentStatus, reason } = req.body;

  const [ride] = await db.select().from(rides).where(eq(rides.id, rideId)).limit(1);
  if (!ride) {
    throw new AppError('Ride not found.', 404, 'RIDE_NOT_FOUND');
  }

  const now = new Date();
  const updates = { status };

  if (driverId !== undefined) updates.driverId = driverId;
  if (vehicleId !== undefined) updates.vehicleId = vehicleId;
  if (finalFare !== undefined) updates.finalFare = finalFare.toFixed(2);
  if (paymentStatus !== undefined) updates.paymentStatus = paymentStatus;

  if (status === 'accepted' && !ride.acceptedAt) updates.acceptedAt = now;
  if (status === 'arrived' && !ride.arrivedAt) updates.arrivedAt = now;
  if (status === 'started' && !ride.startedAt) updates.startedAt = now;
  if (status === 'completed' && !ride.completedAt) {
    updates.completedAt = now;
    if (!updates.finalFare) updates.finalFare = ride.estimatedFare;
  }
  if (status === 'cancelled') {
    updates.cancelledAt = now;
    updates.cancelledBy = req.user.id;
    updates.cancellationReason = reason || 'Cancelled by admin';
  }

  let generatedInvoice = null;

  await db.transaction(async (tx) => {
    await tx.update(rides).set(updates).where(eq(rides.id, rideId));

    if (status === 'completed') {
      const [justCompleted] = await tx.select().from(rides).where(eq(rides.id, rideId)).limit(1);
      generatedInvoice = await generateOrSyncRideInvoice(tx, justCompleted, {
        overrideTotal: finalFare !== undefined ? finalFare : undefined,
      });
    }

    await tx.insert(rideStatusHistory).values({
      rideId,
      fromStatus: ride.status,
      toStatus: status,
      changedBy: req.user.id,
      note: reason || `Admin override: ${ride.status} -> ${status}`,
    });

    await logAdminAction(tx, req.user.id, 'OVERRIDE_RIDE_STATUS', 'ride', rideId, {
      fromStatus: ride.status,
      toStatus: status,
      driverId: driverId ?? ride.driverId,
      reason: reason || null,
    });
  });

  const [updated] = await db.select().from(rides).where(eq(rides.id, rideId)).limit(1);

  const [rPassenger] = await db
    .select({ userId: passengers.userId })
    .from(passengers)
    .where(eq(passengers.id, updated.passengerId))
    .limit(1);
  let rDriverUserId = null;
  if (updated.driverId) {
    const [rDriver] = await db
      .select({ userId: drivers.userId })
      .from(drivers)
      .where(eq(drivers.id, updated.driverId))
      .limit(1);
    rDriverUserId = rDriver?.userId || null;
  }

  emitRealtimeEvent(
    'ride:updated',
    { rideId: updated.id, rideCode: updated.rideCode, status: updated.status },
    { roles: ['driver'], userIds: [rPassenger?.userId, rDriverUserId].filter(Boolean) }
  );

  if (generatedInvoice) {
    emitRealtimeEvent(
      'invoice:generated',
      {
        rideId: updated.id,
        invoiceId: generatedInvoice.id,
        invoiceNumber: generatedInvoice.invoiceNumber,
        totalAmount: generatedInvoice.totalAmount,
      },
      { roles: ['admin'], userIds: [rPassenger?.userId, rDriverUserId].filter(Boolean) }
    );
  }

  res.status(200).json({
    success: true,
    message: 'Ride updated by admin.',
    ride: updated,
    invoice: generatedInvoice,
  });
});

export const listAuditLogs = asyncHandler(async (req, res) => {
  const { page, limit } = req.validated.query;
  const offset = (page - 1) * limit;

  const [{ total }] = await db
    .select({ total: sql`count(*)` })
    .from(adminAuditLogs);

  const logs = await db
    .select({
      log: adminAuditLogs,
      adminName: users.fullName,
      adminEmail: users.email,
    })
    .from(adminAuditLogs)
    .leftJoin(users, eq(adminAuditLogs.adminId, users.id))
    .orderBy(desc(adminAuditLogs.createdAt))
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
    auditLogs: logs.map((row) => ({
      ...row.log,
      admin: row.log.adminId
        ? { id: row.log.adminId, fullName: row.adminName, email: row.adminEmail }
        : null,
    })),
  });
});

export const createAdmin = asyncHandler(async (req, res) => {
  if (!req.admin?.isSuperAdmin) {
    throw new AppError(
      'Only a super admin can create new admin accounts.',
      403,
      'SUPER_ADMIN_REQUIRED'
    );
  }

  const { fullName, email, phone, password, department, designation, isSuperAdmin, permissions } =
    req.body;

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(or(eq(users.email, email), eq(users.phone, phone)))
    .limit(1);

  if (existing.length > 0) {
    throw new AppError('An account with this email or phone already exists.', 409, 'USER_EXISTS');
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const created = await db.transaction(async (tx) => {
    const [uInsert] = await tx.insert(users).values({
      fullName,
      email,
      phone,
      passwordHash,
      userType: 'admin',
      gender: 'female',
      faceVerified: true,
      faceVerificationStatus: 'verified',
      isActive: true,
    });

    await tx.insert(admins).values({
      userId: uInsert.insertId,
      department,
      designation,
      isSuperAdmin,
      permissions,
    });

    await logAdminAction(tx, req.user.id, 'CREATE_ADMIN', 'user', uInsert.insertId, {
      email,
      department,
      designation,
      isSuperAdmin,
    });

    const [newUser] = await tx.select().from(users).where(eq(users.id, uInsert.insertId)).limit(1);
    const [adminProfile] = await tx
      .select()
      .from(admins)
      .where(eq(admins.userId, uInsert.insertId))
      .limit(1);

    return { user: sanitizeUser(newUser), profile: adminProfile };
  });

  res.status(201).json({
    success: true,
    message: 'Admin account created successfully.',
    user: created.user,
    profile: created.profile,
  });
});

export const listSosAlerts = asyncHandler(async (req, res) => {
  const { status, page, limit } = req.validated.query;
  const offset = (page - 1) * limit;

  const whereClause = status ? eq(sosAlerts.status, status) : undefined;

  const [{ total }] = await db
    .select({ total: sql`count(*)` })
    .from(sosAlerts)
    .where(whereClause);

  const rows = await db
    .select({
      alert: sosAlerts,
      userFullName: users.fullName,
      userPhone: users.phone,
      userType: users.userType,
      rideCode: rides.rideCode,
      pickupAddress: rides.pickupAddress,
      dropoffAddress: rides.dropoffAddress,
    })
    .from(sosAlerts)
    .innerJoin(users, eq(sosAlerts.userId, users.id))
    .leftJoin(rides, eq(sosAlerts.rideId, rides.id))
    .where(whereClause)
    .orderBy(desc(sosAlerts.createdAt))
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
    sosAlerts: rows.map((row) => ({
      ...row.alert,
      user: {
        id: row.alert.userId,
        fullName: row.userFullName,
        phone: row.userPhone,
        userType: row.userType,
      },
      ride: row.alert.rideId
        ? {
            id: row.alert.rideId,
            rideCode: row.rideCode,
            pickupAddress: row.pickupAddress,
            dropoffAddress: row.dropoffAddress,
          }
        : null,
    })),
  });
});

export const updateSosAlertStatus = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const { status, resolutionNote } = req.body;

  const [existing] = await db.select().from(sosAlerts).where(eq(sosAlerts.id, id)).limit(1);
  if (!existing) {
    throw new AppError('SOS alert not found.', 404, 'SOS_NOT_FOUND');
  }

  const now = new Date();
  const updates = { status };
  if (status === 'acknowledged') {
    updates.acknowledgedBy = req.user.id;
    updates.acknowledgedAt = existing.acknowledgedAt || now;
  }
  if (status === 'resolved') {
    updates.acknowledgedBy = existing.acknowledgedBy || req.user.id;
    updates.acknowledgedAt = existing.acknowledgedAt || now;
    updates.resolvedAt = now;
  }
  if (resolutionNote !== undefined) {
    updates.resolutionNote = resolutionNote;
  }

  await db.transaction(async (tx) => {
    await tx.update(sosAlerts).set(updates).where(eq(sosAlerts.id, id));
    await logAdminAction(
      tx,
      req.user.id,
      status === 'resolved' ? 'RESOLVE_SOS_ALERT' : 'ACKNOWLEDGE_SOS_ALERT',
      'sos_alert',
      id,
      { resolutionNote: resolutionNote || null }
    );
  });

  const [updated] = await db.select().from(sosAlerts).where(eq(sosAlerts.id, id)).limit(1);

  emitRealtimeEvent('sos:updated', { alertId: id, status }, { userIds: [existing.userId] });

  res.status(200).json({
    success: true,
    message: `SOS alert marked as ${status}.`,
    alert: updated,
  });
});
