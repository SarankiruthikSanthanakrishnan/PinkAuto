import { eq } from 'drizzle-orm';
import { db } from '../config/db.js';
import { serviceZones } from '../model/index.js';
import { calculateDistanceKm } from './fare.js';

export function serializeZone(row) {
  if (!row) return null;
  return {
    ...row,
    centerLat: Number(row.centerLat),
    centerLng: Number(row.centerLng),
    radiusKm: Number(row.radiusKm),
    isActive: Boolean(row.isActive),
  };
}

export async function getActiveZones(executor = db) {
  const rows = await executor
    .select()
    .from(serviceZones)
    .where(eq(serviceZones.isActive, true));
  return rows.map(serializeZone);
}

/**
 * Checks if a coordinate falls inside any active PinkPath service zone.
 */
export function matchPointToZones(lat, lng, zones = []) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) {
    return { inside: false, zone: null, nearestZone: null, nearestDistanceKm: null };
  }

  let matched = null;
  let matchedDist = Infinity;
  let nearestZone = null;
  let nearestDistanceKm = Infinity;

  for (const z of zones) {
    const dist = calculateDistanceKm(numLat, numLng, Number(z.centerLat), Number(z.centerLng));
    if (dist < nearestDistanceKm) {
      nearestDistanceKm = dist;
      nearestZone = z;
    }
    if (dist <= Number(z.radiusKm) && dist < matchedDist) {
      matched = z;
      matchedDist = dist;
    }
  }

  return {
    inside: Boolean(matched),
    zone: matched,
    distanceKm: matched ? matchedDist : null,
    nearestZone,
    nearestDistanceKm: Number.isFinite(nearestDistanceKm) ? nearestDistanceKm : null,
  };
}

export async function validateBookingWithinZones(
  pickupLat,
  pickupLng,
  dropoffLat,
  dropoffLng,
  executor = db
) {
  const activeZones = await getActiveZones(executor);
  if (activeZones.length === 0) {
    return { allowed: true, activeZones: [], pickupZone: null, dropoffZone: null };
  }

  const pickupCheck = matchPointToZones(pickupLat, pickupLng, activeZones);
  const zoneNames = activeZones.map((z) => z.name).join(', ');

  if (!pickupCheck.inside) {
    return {
      allowed: false,
      reasonField: 'pickup',
      activeZones,
      message: `Pickup location is outside PinkPath service zones. Please choose a pickup inside: ${zoneNames}.`,
      nearestZone: pickupCheck.nearestZone,
      nearestDistanceKm: pickupCheck.nearestDistanceKm,
    };
  }

  const dropoffCheck = matchPointToZones(dropoffLat, dropoffLng, activeZones);
  if (!dropoffCheck.inside) {
    return {
      allowed: false,
      reasonField: 'dropoff',
      activeZones,
      message: `Dropoff location is outside PinkPath service zones. Please choose a drop location inside: ${zoneNames}.`,
      nearestZone: dropoffCheck.nearestZone,
      nearestDistanceKm: dropoffCheck.nearestDistanceKm,
    };
  }

  return {
    allowed: true,
    activeZones,
    pickupZone: pickupCheck.zone,
    dropoffZone: dropoffCheck.zone,
  };
}
