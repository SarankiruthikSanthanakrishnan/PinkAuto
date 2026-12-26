import { eq } from 'drizzle-orm';
import { db } from '../config/db.js';
import { env } from '../config/env.js';
import { fareSettings } from '../model/index.js';

export async function getActiveFareConfig(executor = db) {
  const [row] = await executor
    .select()
    .from(fareSettings)
    .where(eq(fareSettings.vehicleType, 'auto'))
    .limit(1);

  if (!row) {
    return {
      vehicleType: 'auto',
      baseFare: env.fares.auto.base,
      perKmFare: env.fares.auto.perKm,
      minFare: env.fares.auto.min,
      coPassengerFee: 0,
      updatedAt: null,
    };
  }

  return {
    id: row.id,
    vehicleType: row.vehicleType,
    baseFare: Number(row.baseFare),
    perKmFare: Number(row.perKmFare),
    minFare: Number(row.minFare),
    coPassengerFee: Number(row.coPassengerFee),
    updatedAt: row.updatedAt,
  };
}

export function computeDetailedFareBreakdown(
  distanceKm,
  coPassengerCount = 0,
  fareConfig = null,
  discountAmount = 0
) {
  const cfg = fareConfig || {
    baseFare: env.fares.auto.base,
    perKmFare: env.fares.auto.perKm,
    minFare: env.fares.auto.min,
    coPassengerFee: 0,
  };

  const dist = Math.max(0, Number(distanceKm || 0));
  const coCount = Math.max(0, Number(coPassengerCount || 0));
  const baseFare = Number(Number(cfg.baseFare || 0).toFixed(2));
  const perKmFare = Number(Number(cfg.perKmFare || 0).toFixed(2));
  const minFare = Number(Number(cfg.minFare || 0).toFixed(2));
  const coPassengerFeeRate = Number(Number(cfg.coPassengerFee || 0).toFixed(2));

  const distanceFare = Number((dist * perKmFare).toFixed(2));
  const basePlusDistance = Number((baseFare + distanceFare).toFixed(2));
  const minFareApplied = basePlusDistance < minFare;
  const effectiveRideBase = minFareApplied ? minFare : basePlusDistance;
  const coPassengerFeeTotal = Number((coCount * coPassengerFeeRate).toFixed(2));
  const subtotalFare = Number((effectiveRideBase + coPassengerFeeTotal).toFixed(2));

  const safeDiscount = Number(Math.min(subtotalFare, Math.max(0, Number(discountAmount || 0))).toFixed(2));
  const totalAmount = Number(Math.max(0, subtotalFare - safeDiscount).toFixed(2));

  return {
    distanceKm: Number(dist.toFixed(2)),
    coPassengerCount: coCount,
    baseFare,
    perKmFare,
    distanceFare,
    minFare,
    minFareApplied,
    coPassengerFeeRate,
    coPassengerFeeTotal,
    subtotalFare,
    discountAmount: safeDiscount,
    totalAmount,
  };
}

export function computeAutoFare(distanceKm, coPassengerCount = 0, fareConfig = null) {
  return computeDetailedFareBreakdown(distanceKm, coPassengerCount, fareConfig, 0).totalAmount;
}

export function evaluateOfferDiscount(offer, rideFare, now = new Date()) {
  if (!offer) {
    return { valid: false, reason: 'Offer code not found.' };
  }
  if (!offer.isActive) {
    return { valid: false, reason: 'This offer is currently inactive.' };
  }
  const start = new Date(offer.startDate);
  const end = new Date(offer.endDate);
  if (now < start) {
    return { valid: false, reason: 'This festival offer has not started yet.' };
  }
  if (now > end) {
    return { valid: false, reason: 'This festival offer has expired.' };
  }
  if (offer.usageLimit !== null && offer.usageLimit !== undefined && offer.usedCount >= offer.usageLimit) {
    return { valid: false, reason: 'This festival offer usage limit has been reached.' };
  }

  const fare = Number(rideFare || 0);
  const minFare = Number(offer.minRideFare || 0);
  if (fare < minFare) {
    return {
      valid: false,
      reason: `Minimum ride fare of ₹${minFare.toFixed(0)} is required for code ${offer.code}.`,
    };
  }

  const val = Number(offer.discountValue || 0);
  let discount = 0;
  if (offer.discountType === 'percentage') {
    discount = (fare * val) / 100;
    if (offer.maxDiscount !== null && offer.maxDiscount !== undefined) {
      discount = Math.min(discount, Number(offer.maxDiscount));
    }
  } else {
    discount = val;
  }

  discount = Number(Math.min(discount, fare).toFixed(2));
  const finalFare = Number(Math.max(0, fare - discount).toFixed(2));

  return {
    valid: true,
    discountAmount: discount,
    finalFare,
    originalFare: Number(fare.toFixed(2)),
  };
}
