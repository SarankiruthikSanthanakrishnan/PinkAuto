import { eq } from 'drizzle-orm';
import { db } from '../config/db.js';
import { rideInvoices, rides } from '../model/index.js';
import { computeDetailedFareBreakdown, getActiveFareConfig } from './pricing.js';

function getIstCompactDate(dateValue) {
  const dt = dateValue ? new Date(dateValue) : new Date();
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(dt)
    .replace(/-/g, '');
}

export function buildRideInvoiceNumber(rideId, issuedDate) {
  return `INV-RIDE-${getIstCompactDate(issuedDate)}-${String(rideId).padStart(4, '0')}`;
}

export function serializeRideInvoice(row) {
  if (!row) return null;
  return {
    ...row,
    distanceKm: Number(row.distanceKm || 0),
    coPassengerCount: Number(row.coPassengerCount || 0),
    baseFare: Number(row.baseFare || 0),
    perKmFare: Number(row.perKmFare || 0),
    distanceFare: Number(row.distanceFare || 0),
    coPassengerFeeRate: Number(row.coPassengerFeeRate || 0),
    coPassengerFeeTotal: Number(row.coPassengerFeeTotal || 0),
    minFareApplied: Boolean(row.minFareApplied),
    subtotalFare: Number(row.subtotalFare || 0),
    discountAmount: Number(row.discountAmount || 0),
    totalAmount: Number(row.totalAmount || 0),
  };
}

/**
 * Generates (or updates) a customer invoice for a completed ride using the Admin fare_settings config,
 * and keeps rides.baseFareAmount, rides.finalFare, and ride_invoices.totalAmount identical.
 */
export async function generateOrSyncRideInvoice(executor = db, ride, options = {}) {
  const fareConfig = options.fareConfig || (await getActiveFareConfig(executor));
  const discountAmount = Number(ride.discountAmount || 0);
  const breakdown = computeDetailedFareBreakdown(
    ride.distanceKm,
    ride.coPassengerCount,
    fareConfig,
    discountAmount
  );

  // Use admin override if explicitly supplied; otherwise strictly follow admin fare_settings formula
  const hasExplicitOverride =
    options.overrideTotal !== undefined &&
    options.overrideTotal !== null &&
    Number.isFinite(Number(options.overrideTotal)) &&
    Number(options.overrideTotal) >= 0;

  const totalAmount = hasExplicitOverride
    ? Number(Number(options.overrideTotal).toFixed(2))
    : breakdown.totalAmount;

  const issuedAt = ride.completedAt ? new Date(ride.completedAt) : new Date();
  const invoiceNumber = buildRideInvoiceNumber(ride.id, issuedAt);

  const [existing] = await executor
    .select()
    .from(rideInvoices)
    .where(eq(rideInvoices.rideId, ride.id))
    .limit(1);

  const invoicePayload = {
    passengerId: ride.passengerId,
    driverId: ride.driverId || null,
    vehicleId: ride.vehicleId || null,
    distanceKm: breakdown.distanceKm,
    coPassengerCount: breakdown.coPassengerCount,
    baseFare: breakdown.baseFare.toFixed(2),
    perKmFare: breakdown.perKmFare.toFixed(2),
    distanceFare: breakdown.distanceFare.toFixed(2),
    coPassengerFeeRate: breakdown.coPassengerFeeRate.toFixed(2),
    coPassengerFeeTotal: breakdown.coPassengerFeeTotal.toFixed(2),
    minFareApplied: breakdown.minFareApplied,
    subtotalFare: breakdown.subtotalFare.toFixed(2),
    discountAmount: breakdown.discountAmount.toFixed(2),
    appliedOfferCode: ride.appliedOfferCode || null,
    totalAmount: totalAmount.toFixed(2),
    paymentMethod: ride.paymentMethod || 'cash',
    paymentStatus: ride.paymentStatus || 'pending',
    issuedAt,
  };

  let savedInvoice;
  if (existing) {
    await executor
      .update(rideInvoices)
      .set(invoicePayload)
      .where(eq(rideInvoices.id, existing.id));
    const [fresh] = await executor
      .select()
      .from(rideInvoices)
      .where(eq(rideInvoices.id, existing.id))
      .limit(1);
    savedInvoice = fresh;
  } else {
    const [inserted] = await executor.insert(rideInvoices).values({
      invoiceNumber,
      rideId: ride.id,
      ...invoicePayload,
    });
    const [fresh] = await executor
      .select()
      .from(rideInvoices)
      .where(eq(rideInvoices.id, inserted.insertId))
      .limit(1);
    savedInvoice = fresh;
  }

  // Keep ride total fare strictly synchronized with invoice value
  await executor
    .update(rides)
    .set({
      baseFareAmount: breakdown.subtotalFare.toFixed(2),
      discountAmount: breakdown.discountAmount.toFixed(2),
      finalFare: totalAmount.toFixed(2),
    })
    .where(eq(rides.id, ride.id));

  return serializeRideInvoice(savedInvoice);
}
