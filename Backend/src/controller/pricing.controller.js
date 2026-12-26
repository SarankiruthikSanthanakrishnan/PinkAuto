import { and, desc, eq, gte, isNull, lte, or, sql } from 'drizzle-orm';
import { db } from '../config/db.js';
import { adminAuditLogs, fareSettings, festivalOffers } from '../model/index.js';
import { AppError } from '../helper/appError.js';
import { asyncHandler } from '../helper/asyncHandler.js';
import { evaluateOfferDiscount, getActiveFareConfig } from '../helper/pricing.js';
import { calculateDistanceKm } from '../helper/fare.js';
import { emitRealtimeEvent } from '../helper/realtime.js';

async function logAudit(tx, adminUserId, action, targetType, targetId, details = null) {
  await tx.insert(adminAuditLogs).values({
    adminId: adminUserId,
    action,
    targetType,
    targetId,
    details,
  });
}

function serializeOffer(offer) {
  if (!offer) return null;
  return {
    ...offer,
    discountValue: Number(offer.discountValue),
    maxDiscount: offer.maxDiscount !== null && offer.maxDiscount !== undefined ? Number(offer.maxDiscount) : null,
    minRideFare: Number(offer.minRideFare || 0),
  };
}

// Public: get current Pink Auto fare config
export const getFareConfig = asyncHandler(async (req, res) => {
  const fare = await getActiveFareConfig();
  res.status(200).json({
    success: true,
    fare,
  });
});

// Public: list currently active festival offers for passengers
export const listActiveOffers = asyncHandler(async (req, res) => {
  const now = new Date();
  const rows = await db
    .select()
    .from(festivalOffers)
    .where(
      and(
        eq(festivalOffers.isActive, true),
        lte(festivalOffers.startDate, now),
        gte(festivalOffers.endDate, now),
        or(
          isNull(festivalOffers.usageLimit),
          sql`${festivalOffers.usedCount} < ${festivalOffers.usageLimit}`
        )
      )
    )
    .orderBy(desc(festivalOffers.createdAt));

  res.status(200).json({
    success: true,
    offers: rows.map(serializeOffer),
  });
});

// Public / Authenticated: validate an offer code against a fare amount
export const validateOfferCode = asyncHandler(async (req, res) => {
  const { code, rideFare } = req.body;
  const [offer] = await db
    .select()
    .from(festivalOffers)
    .where(eq(festivalOffers.code, code))
    .limit(1);

  const check = evaluateOfferDiscount(offer, rideFare);
  if (!check.valid) {
    throw new AppError(check.reason, 400, 'INVALID_OFFER');
  }

  res.status(200).json({
    success: true,
    offer: serializeOffer(offer),
    originalFare: check.originalFare,
    discountAmount: check.discountAmount,
    finalFare: check.finalFare,
  });
});

// Admin only: update Pink Auto fare settings
export const updateFareConfig = asyncHandler(async (req, res) => {
  const { baseFare, perKmFare, minFare, coPassengerFee } = req.body;

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: fareSettings.id })
      .from(fareSettings)
      .where(eq(fareSettings.vehicleType, 'auto'))
      .limit(1);

    let targetId;
    if (existing) {
      targetId = existing.id;
      await tx
        .update(fareSettings)
        .set({
          baseFare: baseFare.toFixed(2),
          perKmFare: perKmFare.toFixed(2),
          minFare: minFare.toFixed(2),
          coPassengerFee: coPassengerFee.toFixed(2),
          updatedBy: req.user.id,
        })
        .where(eq(fareSettings.id, existing.id));
    } else {
      const [inserted] = await tx.insert(fareSettings).values({
        vehicleType: 'auto',
        baseFare: baseFare.toFixed(2),
        perKmFare: perKmFare.toFixed(2),
        minFare: minFare.toFixed(2),
        coPassengerFee: coPassengerFee.toFixed(2),
        updatedBy: req.user.id,
      });
      targetId = inserted.insertId;
    }

    await logAudit(tx, req.user.id, 'UPDATE_FARE_SETTINGS', 'fare_settings', targetId, {
      baseFare,
      perKmFare,
      minFare,
      coPassengerFee,
    });
  });

  const updated = await getActiveFareConfig();
  emitRealtimeEvent('pricing:updated', { kind: 'fare', fare: updated }, { publicEvent: true });

  res.status(200).json({
    success: true,
    message: 'Pink Auto fare settings updated.',
    fare: updated,
  });
});

// Admin only: list all festival offers
export const adminListOffers = asyncHandler(async (req, res) => {
  const rows = await db
    .select()
    .from(festivalOffers)
    .orderBy(desc(festivalOffers.createdAt));

  res.status(200).json({
    success: true,
    offers: rows.map(serializeOffer),
  });
});

// Admin only: create a festival offer / discount
export const adminCreateOffer = asyncHandler(async (req, res) => {
  const {
    code,
    title,
    festivalName,
    description,
    discountType,
    discountValue,
    maxDiscount,
    minRideFare,
    startDate,
    endDate,
    usageLimit,
    isActive,
  } = req.body;

  const [dup] = await db
    .select({ id: festivalOffers.id })
    .from(festivalOffers)
    .where(eq(festivalOffers.code, code))
    .limit(1);

  if (dup) {
    throw new AppError(`Offer code "${code}" already exists.`, 409, 'OFFER_EXISTS');
  }

  const created = await db.transaction(async (tx) => {
    const [inserted] = await tx.insert(festivalOffers).values({
      code,
      title,
      festivalName,
      description: description || null,
      discountType,
      discountValue: discountValue.toFixed(2),
      maxDiscount: maxDiscount ? maxDiscount.toFixed(2) : null,
      minRideFare: (minRideFare || 0).toFixed(2),
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      usageLimit: usageLimit || null,
      usedCount: 0,
      isActive,
      createdBy: req.user.id,
    });

    await logAudit(tx, req.user.id, 'CREATE_FESTIVAL_OFFER', 'festival_offer', inserted.insertId, {
      code,
      festivalName,
      discountType,
      discountValue,
    });

    const [fresh] = await tx
      .select()
      .from(festivalOffers)
      .where(eq(festivalOffers.id, inserted.insertId))
      .limit(1);

    return fresh;
  });

  emitRealtimeEvent('pricing:updated', { kind: 'offer', code: created.code }, { publicEvent: true });

  res.status(201).json({
    success: true,
    message: `Festival offer "${created.code}" created.`,
    offer: serializeOffer(created),
  });
});

// Admin only: update / toggle a festival offer
export const adminUpdateOffer = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const [existing] = await db
    .select()
    .from(festivalOffers)
    .where(eq(festivalOffers.id, id))
    .limit(1);

  if (!existing) {
    throw new AppError('Festival offer not found.', 404, 'OFFER_NOT_FOUND');
  }

  const nextType = req.body.discountType ?? existing.discountType;
  const nextVal =
    req.body.discountValue !== undefined ? req.body.discountValue : Number(existing.discountValue);
  if (nextType === 'percentage' && nextVal > 100) {
    throw new AppError('Percentage discount cannot exceed 100%.', 400, 'INVALID_DISCOUNT');
  }

  const nextStart = req.body.startDate ? new Date(req.body.startDate) : new Date(existing.startDate);
  const nextEnd = req.body.endDate ? new Date(req.body.endDate) : new Date(existing.endDate);
  if (nextEnd <= nextStart) {
    throw new AppError('endDate must be after startDate.', 400, 'INVALID_DATES');
  }

  const updates = {};
  if (req.body.code !== undefined) updates.code = req.body.code;
  if (req.body.title !== undefined) updates.title = req.body.title;
  if (req.body.festivalName !== undefined) updates.festivalName = req.body.festivalName;
  if (req.body.description !== undefined) updates.description = req.body.description;
  if (req.body.discountType !== undefined) updates.discountType = req.body.discountType;
  if (req.body.discountValue !== undefined) {
    updates.discountValue = req.body.discountValue.toFixed(2);
  }
  if (req.body.maxDiscount !== undefined) {
    updates.maxDiscount = req.body.maxDiscount ? req.body.maxDiscount.toFixed(2) : null;
  }
  if (req.body.minRideFare !== undefined) {
    updates.minRideFare = req.body.minRideFare.toFixed(2);
  }
  if (req.body.startDate !== undefined) updates.startDate = nextStart;
  if (req.body.endDate !== undefined) updates.endDate = nextEnd;
  if (req.body.usageLimit !== undefined) updates.usageLimit = req.body.usageLimit || null;
  if (req.body.isActive !== undefined) updates.isActive = req.body.isActive;

  await db.transaction(async (tx) => {
    await tx.update(festivalOffers).set(updates).where(eq(festivalOffers.id, id));
    await logAudit(tx, req.user.id, 'UPDATE_FESTIVAL_OFFER', 'festival_offer', id, {
      code: updates.code || existing.code,
      isActive: updates.isActive ?? existing.isActive,
    });
  });

  const [updated] = await db
    .select()
    .from(festivalOffers)
    .where(eq(festivalOffers.id, id))
    .limit(1);

  emitRealtimeEvent('pricing:updated', { kind: 'offer', code: updated.code }, { publicEvent: true });

  res.status(200).json({
    success: true,
    message: 'Festival offer updated.',
    offer: serializeOffer(updated),
  });
});

// Admin only: delete a festival offer
export const adminDeleteOffer = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const [existing] = await db
    .select({ id: festivalOffers.id, code: festivalOffers.code })
    .from(festivalOffers)
    .where(eq(festivalOffers.id, id))
    .limit(1);

  if (!existing) {
    throw new AppError('Festival offer not found.', 404, 'OFFER_NOT_FOUND');
  }

  await db.transaction(async (tx) => {
    await tx.delete(festivalOffers).where(eq(festivalOffers.id, id));
    await logAudit(tx, req.user.id, 'DELETE_FESTIVAL_OFFER', 'festival_offer', id, {
      code: existing.code,
    });
  });

  emitRealtimeEvent('pricing:updated', { kind: 'offer', code: existing.code }, { publicEvent: true });

  res.status(200).json({
    success: true,
    message: `Festival offer "${existing.code}" deleted.`,
  });
});

// Public: road-based driving route proxy via OSRM with Haversine distance metadata
export const getRoadRoute = asyncHandler(async (req, res) => {
  const fromLat = Number(req.query.fromLat);
  const fromLng = Number(req.query.fromLng);
  const toLat = Number(req.query.toLat);
  const toLng = Number(req.query.toLng);

  if (![fromLat, fromLng, toLat, toLng].every(Number.isFinite)) {
    throw new AppError('Valid fromLat, fromLng, toLat, toLng query params are required.', 400, 'INVALID_COORDS');
  }

  const haversineKm = calculateDistanceKm(fromLat, fromLng, toLat, toLng);
  const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(osrmUrl, {
      signal: controller.signal,
      headers: { 'User-Agent': 'PinkPath-AutoApp/1.0' },
    });
    clearTimeout(timer);

    if (!response.ok) {
      return res.status(200).json({
        success: true,
        source: 'haversine-fallback',
        haversineKm,
        distanceKm: haversineKm,
        path: [],
      });
    }

    const data = await response.json();
    const route = data?.routes?.[0];
    const coords = route?.geometry?.coordinates;
    if (!route || !Array.isArray(coords) || coords.length < 2) {
      return res.status(200).json({
        success: true,
        source: 'haversine-fallback',
        haversineKm,
        distanceKm: haversineKm,
        path: [],
      });
    }

    const path = coords.map(([lng, lat]) => ({
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
    }));
    const distanceKm = Number((Number(route.distance || 0) / 1000).toFixed(2));
    const seconds = Number(route.duration || 0);
    const totalMins = Math.max(1, Math.round(seconds / 60));
    const durationText =
      totalMins >= 60
        ? `${Math.floor(totalMins / 60)} hr ${totalMins % 60} min`
        : `${totalMins} min`;

    return res.status(200).json({
      success: true,
      source: 'osrm',
      haversineKm,
      distanceKm,
      distanceText: distanceKm >= 1 ? `${distanceKm.toFixed(1)} km` : `${Math.round(distanceKm * 1000)} m`,
      durationText,
      path,
    });
  } catch {
    return res.status(200).json({
      success: true,
      source: 'haversine-fallback',
      haversineKm,
      distanceKm: haversineKm,
      path: [],
    });
  }
});
