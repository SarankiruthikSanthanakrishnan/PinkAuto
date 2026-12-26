import { desc, eq } from 'drizzle-orm';
import { db } from '../config/db.js';
import { adminAuditLogs, serviceZones } from '../model/index.js';
import { AppError } from '../helper/appError.js';
import { asyncHandler } from '../helper/asyncHandler.js';
import { emitRealtimeEvent } from '../helper/realtime.js';
import { getActiveZones, matchPointToZones, serializeZone } from '../helper/zones.js';

// Public / Passenger: get active service zones
export const listActiveZones = asyncHandler(async (req, res) => {
  const zones = await getActiveZones();
  res.status(200).json({
    success: true,
    zones,
  });
});

// Public / Passenger: check if a single coordinate falls within an active zone
export const checkPointInZone = asyncHandler(async (req, res) => {
  const { lat, lng } = req.validated.query;
  const zones = await getActiveZones();
  if (zones.length === 0) {
    return res.status(200).json({
      success: true,
      inside: true,
      zone: null,
      activeZonesCount: 0,
    });
  }
  const match = matchPointToZones(lat, lng, zones);
  return res.status(200).json({
    success: true,
    ...match,
    activeZonesCount: zones.length,
  });
});

// Admin: list all zones
export const adminListZones = asyncHandler(async (req, res) => {
  const rows = await db.select().from(serviceZones).orderBy(desc(serviceZones.createdAt));
  res.status(200).json({
    success: true,
    zones: rows.map(serializeZone),
  });
});

// Admin: create a service zone
export const adminCreateZone = asyncHandler(async (req, res) => {
  const { name, city, centerLat, centerLng, radiusKm, description, isActive } = req.body;

  const [dup] = await db
    .select({ id: serviceZones.id })
    .from(serviceZones)
    .where(eq(serviceZones.name, name))
    .limit(1);
  if (dup) {
    throw new AppError(`Zone "${name}" already exists.`, 409, 'ZONE_EXISTS');
  }

  const created = await db.transaction(async (tx) => {
    const [inserted] = await tx.insert(serviceZones).values({
      name,
      city,
      centerLat,
      centerLng,
      radiusKm,
      description: description || null,
      isActive,
      createdBy: req.user.id,
    });

    await tx.insert(adminAuditLogs).values({
      adminId: req.user.id,
      action: 'CREATE_SERVICE_ZONE',
      targetType: 'service_zone',
      targetId: inserted.insertId,
      details: { name, city, centerLat, centerLng, radiusKm, isActive },
    });

    const [fresh] = await tx
      .select()
      .from(serviceZones)
      .where(eq(serviceZones.id, inserted.insertId))
      .limit(1);
    return fresh;
  });

  emitRealtimeEvent('zones:updated', { zoneId: created.id, action: 'created' }, { publicEvent: true });

  res.status(201).json({
    success: true,
    message: `Service zone "${created.name}" created.`,
    zone: serializeZone(created),
  });
});

// Admin: update or toggle a service zone
export const adminUpdateZone = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [existing] = await db
    .select()
    .from(serviceZones)
    .where(eq(serviceZones.id, id))
    .limit(1);
  if (!existing) {
    throw new AppError('Service zone not found.', 404, 'ZONE_NOT_FOUND');
  }

  const updates = {};
  if (req.body.name !== undefined) updates.name = req.body.name;
  if (req.body.city !== undefined) updates.city = req.body.city;
  if (req.body.centerLat !== undefined) updates.centerLat = req.body.centerLat;
  if (req.body.centerLng !== undefined) updates.centerLng = req.body.centerLng;
  if (req.body.radiusKm !== undefined) updates.radiusKm = req.body.radiusKm;
  if (req.body.description !== undefined) updates.description = req.body.description;
  if (req.body.isActive !== undefined) updates.isActive = req.body.isActive;

  await db.transaction(async (tx) => {
    await tx.update(serviceZones).set(updates).where(eq(serviceZones.id, id));
    await tx.insert(adminAuditLogs).values({
      adminId: req.user.id,
      action: 'UPDATE_SERVICE_ZONE',
      targetType: 'service_zone',
      targetId: id,
      details: { name: updates.name || existing.name, ...updates },
    });
  });

  const [updated] = await db
    .select()
    .from(serviceZones)
    .where(eq(serviceZones.id, id))
    .limit(1);

  emitRealtimeEvent('zones:updated', { zoneId: id, action: 'updated' }, { publicEvent: true });

  res.status(200).json({
    success: true,
    message: `Service zone "${updated.name}" updated.`,
    zone: serializeZone(updated),
  });
});

// Admin: delete a service zone
export const adminDeleteZone = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const [existing] = await db
    .select({ id: serviceZones.id, name: serviceZones.name })
    .from(serviceZones)
    .where(eq(serviceZones.id, id))
    .limit(1);
  if (!existing) {
    throw new AppError('Service zone not found.', 404, 'ZONE_NOT_FOUND');
  }

  await db.transaction(async (tx) => {
    await tx.delete(serviceZones).where(eq(serviceZones.id, id));
    await tx.insert(adminAuditLogs).values({
      adminId: req.user.id,
      action: 'DELETE_SERVICE_ZONE',
      targetType: 'service_zone',
      targetId: id,
      details: { name: existing.name },
    });
  });

  emitRealtimeEvent('zones:updated', { zoneId: id, action: 'deleted' }, { publicEvent: true });

  res.status(200).json({
    success: true,
    message: `Service zone "${existing.name}" deleted.`,
  });
});
