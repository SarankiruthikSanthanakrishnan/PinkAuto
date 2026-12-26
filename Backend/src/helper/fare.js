import crypto from 'node:crypto';
import { env } from '../config/env.js';

const EARTH_RADIUS_KM = 6371;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

export function calculateDistanceKm(lat1, lng1, lat2, lng2) {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = EARTH_RADIUS_KM * c;

  return Number(distance.toFixed(2));
}

export function calculateEstimatedFare(distanceKm) {
  const pricing = env.fares.auto;
  const rawFare = pricing.base + distanceKm * pricing.perKm;
  return Number(Math.max(pricing.min, rawFare).toFixed(2));
}

export function generateRideCode() {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const random = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `PP-${stamp}-${random}`;
}

export function generateStartOtp() {
  return String(crypto.randomInt(1000, 10000));
}

export const RIDE_STATUS_TRANSITIONS = Object.freeze({
  requested: ['accepted', 'cancelled'],
  accepted: ['arrived', 'cancelled'],
  arrived: ['started', 'cancelled'],
  started: ['completed'],
  completed: [],
  cancelled: [],
});

export function canTransitionRideStatus(fromStatus, toStatus) {
  const allowed = RIDE_STATUS_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

/**
 * Computes total path length in km across an array of { lat, lng } points using Haversine formula.
 */
export function calculatePolylineDistanceKm(points = []) {
  if (!Array.isArray(points) || points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    if (
      Number.isFinite(Number(prev?.lat)) &&
      Number.isFinite(Number(prev?.lng)) &&
      Number.isFinite(Number(curr?.lat)) &&
      Number.isFinite(Number(curr?.lng))
    ) {
      total += calculateDistanceKm(
        Number(prev.lat),
        Number(prev.lng),
        Number(curr.lat),
        Number(curr.lng)
      );
    }
  }
  return Number(total.toFixed(2));
}

/**
 * Ranks items containing lat/lng nearest-first using Haversine formula (route optimization).
 */
export function optimizeByHaversine(targetLat, targetLng, items = []) {
  return items
    .map((item) => {
      const hasCoords =
        Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lng));
      const dist = hasCoords
        ? calculateDistanceKm(Number(targetLat), Number(targetLng), Number(item.lat), Number(item.lng))
        : null;
      return {
        ...item,
        distanceKm: dist,
        etaMinutes: dist !== null ? Math.max(1, Math.round((dist / 22) * 60)) : null,
      };
    })
    .sort((a, b) => {
      if (a.distanceKm === null) return 1;
      if (b.distanceKm === null) return -1;
      return a.distanceKm - b.distanceKm;
    });
}

/**
 * Appends a GPS point only if moved >= minMeters (default 15m) using Haversine distance.
 */
export function appendOptimizedTrailPoint(existingTrail = [], newPoint, minMeters = 15) {
  const trail = Array.isArray(existingTrail) ? [...existingTrail] : [];
  const lat = Number(newPoint.lat);
  const lng = Number(newPoint.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return trail;

  if (trail.length > 0) {
    const last = trail[trail.length - 1];
    const movedKm = calculateDistanceKm(Number(last.lat), Number(last.lng), lat, lng);
    if (movedKm * 1000 < minMeters) {
      return trail;
    }
  }

  trail.push({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), t: Date.now() });
  // Keep trail bounded to avoid oversized rows
  return trail.length > 500 ? trail.slice(trail.length - 500) : trail;
}
