import { desc, eq, inArray } from 'drizzle-orm';
import { db } from '../config/db.js';
import {
  drivers,
  passengers,
  rideInvoices,
  rides,
  users,
  vehicles,
} from '../model/index.js';
import { AppError } from '../helper/appError.js';
import { asyncHandler } from '../helper/asyncHandler.js';
import { generateOrSyncRideInvoice, serializeRideInvoice } from '../helper/invoice.js';
import { computeDetailedFareBreakdown, getActiveFareConfig } from '../helper/pricing.js';

const LIVE_STATUSES = ['requested', 'accepted', 'arrived', 'started'];

async function hydrateRidesWithInvoices(rideRows, fareConfig) {
  if (!rideRows.length) return [];

  const rideIds = rideRows.map((r) => r.id);
  const passengerIds = [...new Set(rideRows.map((r) => r.passengerId).filter(Boolean))];
  const driverIds = [...new Set(rideRows.map((r) => r.driverId).filter(Boolean))];
  const vehicleIds = [...new Set(rideRows.map((r) => r.vehicleId).filter(Boolean))];

  const [invoiceRows, passengerRows, driverRows, vehicleRows] = await Promise.all([
    db.select().from(rideInvoices).where(inArray(rideInvoices.rideId, rideIds)),
    passengerIds.length
      ? db
          .select({
            id: passengers.id,
            userId: passengers.userId,
            fullName: users.fullName,
            email: users.email,
            phone: users.phone,
          })
          .from(passengers)
          .innerJoin(users, eq(passengers.userId, users.id))
          .where(inArray(passengers.id, passengerIds))
      : [],
    driverIds.length
      ? db
          .select({
            id: drivers.id,
            userId: drivers.userId,
            fullName: users.fullName,
            email: users.email,
            phone: users.phone,
          })
          .from(drivers)
          .innerJoin(users, eq(drivers.userId, users.id))
          .where(inArray(drivers.id, driverIds))
      : [],
    vehicleIds.length
      ? db
          .select({
            id: vehicles.id,
            registrationNumber: vehicles.registrationNumber,
            make: vehicles.make,
            model: vehicles.model,
            color: vehicles.color,
            vehicleType: vehicles.vehicleType,
          })
          .from(vehicles)
          .where(inArray(vehicles.id, vehicleIds))
      : [],
  ]);

  const invoiceMap = new Map(invoiceRows.map((inv) => [inv.rideId, serializeRideInvoice(inv)]));
  const passengerMap = new Map(passengerRows.map((p) => [p.id, p]));
  const driverMap = new Map(driverRows.map((d) => [d.id, d]));
  const vehicleMap = new Map(vehicleRows.map((v) => [v.id, v]));

  const results = [];
  for (const ride of rideRows) {
    let invoice = invoiceMap.get(ride.id) || null;
    // Guarantee every completed ride always has an auto-generated invoice synced with fare_settings
    if (ride.status === 'completed' && !invoice) {
      invoice = await generateOrSyncRideInvoice(db, ride, { fareConfig });
    }

    const passenger = passengerMap.get(ride.passengerId) || null;
    const driver = ride.driverId ? driverMap.get(ride.driverId) || null : null;
    const vehicle = ride.vehicleId ? vehicleMap.get(ride.vehicleId) || null : null;

    // Consistent fare breakdown & total across every screen
    const breakdown = invoice
      ? {
          distanceKm: invoice.distanceKm,
          coPassengerCount: invoice.coPassengerCount,
          baseFare: invoice.baseFare,
          perKmFare: invoice.perKmFare,
          distanceFare: invoice.distanceFare,
          coPassengerFeeRate: invoice.coPassengerFeeRate,
          coPassengerFeeTotal: invoice.coPassengerFeeTotal,
          minFareApplied: invoice.minFareApplied,
          subtotalFare: invoice.subtotalFare,
          discountAmount: invoice.discountAmount,
          totalAmount: invoice.totalAmount,
        }
      : computeDetailedFareBreakdown(
          ride.distanceKm,
          ride.coPassengerCount,
          fareConfig,
          Number(ride.discountAmount || 0)
        );

    const canonicalTotal = invoice
      ? invoice.totalAmount
      : Number(ride.finalFare ?? ride.estimatedFare ?? breakdown.totalAmount);

    results.push({
      id: ride.id,
      rideCode: ride.rideCode,
      status: ride.status,
      pickupAddress: ride.pickupAddress,
      dropoffAddress: ride.dropoffAddress,
      distanceKm: Number(ride.distanceKm || 0),
      actualDistanceKm: ride.actualDistanceKm ? Number(ride.actualDistanceKm) : null,
      coPassengerCount: Number(ride.coPassengerCount || 0),
      vehicleType: ride.vehicleType,
      estimatedFare: Number(ride.estimatedFare || 0),
      finalFare: ride.finalFare !== null ? Number(ride.finalFare) : canonicalTotal,
      totalFare: canonicalTotal,
      invoiceValue: invoice ? invoice.totalAmount : null,
      discountAmount: Number(ride.discountAmount || 0),
      appliedOfferCode: ride.appliedOfferCode || null,
      paymentMethod: ride.paymentMethod,
      paymentStatus: ride.paymentStatus,
      otp: ride.otp,
      createdAt: ride.createdAt,
      startedAt: ride.startedAt,
      completedAt: ride.completedAt,
      cancelledAt: ride.cancelledAt,
      passenger,
      driver,
      vehicle,
      fareBreakdown: breakdown,
      invoice: invoice
        ? {
            ...invoice,
            rideCode: ride.rideCode,
            pickupAddress: ride.pickupAddress,
            dropoffAddress: ride.dropoffAddress,
            completedAt: ride.completedAt,
            passenger,
            driver,
            vehicle,
          }
        : null,
    });
  }

  return results;
}

/**
 * Unified single-page feed: Live Rides, Completed Rides (+ auto-generated invoices), Cancelled Rides
 * Scoped automatically by user role (admin = all, passenger = own, driver = assigned).
 */
export const getRidesAndInvoicesOverview = asyncHandler(async (req, res) => {
  const search = String(req.query.search || '').trim().toLowerCase();
  const fareConfig = await getActiveFareConfig();

  let roleFilter;
  if (req.user.userType === 'passenger') {
    if (!req.passenger) {
      throw new AppError('Passenger profile not found.', 404, 'PASSENGER_PROFILE_MISSING');
    }
    roleFilter = eq(rides.passengerId, req.passenger.id);
  } else if (req.user.userType === 'driver') {
    if (!req.driver) {
      throw new AppError('Driver profile not found.', 404, 'DRIVER_PROFILE_MISSING');
    }
    roleFilter = eq(rides.driverId, req.driver.id);
  }

  const rideRows = await db
    .select()
    .from(rides)
    .where(roleFilter)
    .orderBy(desc(rides.createdAt), desc(rides.id))
    .limit(200);

  let hydrated = await hydrateRidesWithInvoices(rideRows, fareConfig);

  // Hide OTP from drivers and hide OTP once a ride is no longer awaiting pickup start
  hydrated = hydrated.map((r) => {
    const canShowOtp =
      req.user.userType !== 'driver' &&
      ['requested', 'accepted', 'arrived'].includes(r.status);
    if (canShowOtp) return r;
    const { otp: _otp, ...rest } = r;
    return rest;
  });

  if (search) {
    hydrated = hydrated.filter((r) => {
      const hay = [
        r.rideCode,
        r.invoice?.invoiceNumber,
        r.pickupAddress,
        r.dropoffAddress,
        r.passenger?.fullName,
        r.passenger?.phone,
        r.driver?.fullName,
        r.driver?.phone,
        r.vehicle?.registrationNumber,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(search);
    });
  }

  const liveRides = hydrated.filter((r) => LIVE_STATUSES.includes(r.status));
  const completedRides = hydrated.filter((r) => r.status === 'completed');
  const cancelledRides = hydrated.filter((r) => r.status === 'cancelled');

  const totalCompletedFare = Number(
    completedRides.reduce((sum, r) => sum + Number(r.totalFare || 0), 0).toFixed(2)
  );
  const totalInvoiceValue = Number(
    completedRides.reduce((sum, r) => sum + Number(r.invoice?.totalAmount || 0), 0).toFixed(2)
  );
  const totalDiscounts = Number(
    completedRides.reduce((sum, r) => sum + Number(r.discountAmount || 0), 0).toFixed(2)
  );

  res.status(200).json({
    success: true,
    fareConfig,
    summary: {
      totalRides: hydrated.length,
      liveCount: liveRides.length,
      completedCount: completedRides.length,
      cancelledCount: cancelledRides.length,
      invoicesCount: completedRides.filter((r) => Boolean(r.invoice)).length,
      totalCompletedFare,
      totalInvoiceValue,
      totalDiscounts,
    },
    liveRides,
    completedRides,
    cancelledRides,
  });
});

/**
 * Fetch (or auto-generate for completed ride) a single customer invoice by rideId
 */
export const getInvoiceByRideId = asyncHandler(async (req, res) => {
  const rideId = Number(req.params.rideId);
  if (!Number.isInteger(rideId) || rideId <= 0) {
    throw new AppError('Invalid rideId.', 400, 'INVALID_RIDE_ID');
  }

  const [ride] = await db.select().from(rides).where(eq(rides.id, rideId)).limit(1);
  if (!ride) {
    throw new AppError('Ride not found.', 404, 'RIDE_NOT_FOUND');
  }

  const isAdmin = req.user.userType === 'admin';
  const isPassenger = req.passenger && ride.passengerId === req.passenger.id;
  const isDriver = req.driver && ride.driverId === req.driver.id;
  if (!isAdmin && !isPassenger && !isDriver) {
    throw new AppError('You are not authorized to view this invoice.', 403, 'FORBIDDEN');
  }

  if (ride.status !== 'completed') {
    throw new AppError(
      'Invoice is automatically generated once the ride is completed.',
      400,
      'RIDE_NOT_COMPLETED'
    );
  }

  const fareConfig = await getActiveFareConfig();
  const [hydrated] = await hydrateRidesWithInvoices([ride], fareConfig);

  res.status(200).json({
    success: true,
    fareConfig,
    invoice: hydrated.invoice,
    totalFare: hydrated.totalFare,
  });
});
