import { desc, eq } from 'drizzle-orm';
import { db } from '../config/db.js';
import { sosAlerts, rides, passengers } from '../model/index.js';
import { AppError } from '../helper/appError.js';
import { asyncHandler } from '../helper/asyncHandler.js';
import { emitRealtimeEvent } from '../helper/realtime.js';

const HELPLINES = Object.freeze([
  { label: 'Emergency', number: '112' },
  { label: 'Women Helpline', number: '1091' },
  { label: 'Police', number: '100' },
]);

export const triggerSos = asyncHandler(async (req, res) => {
  const { rideId, lat, lng, address, message } = req.body;

  if (rideId) {
    const [ride] = await db.select({ id: rides.id }).from(rides).where(eq(rides.id, rideId)).limit(1);
    if (!ride) {
      throw new AppError('Referenced ride not found.', 404, 'RIDE_NOT_FOUND');
    }
  }

  const [inserted] = await db.insert(sosAlerts).values({
    userId: req.user.id,
    rideId: rideId || null,
    lat: lat ?? null,
    lng: lng ?? null,
    address: address || null,
    message: message || 'Emergency SOS triggered from PinkPath app.',
    status: 'active',
  });

  const [alert] = await db
    .select()
    .from(sosAlerts)
    .where(eq(sosAlerts.id, inserted.insertId))
    .limit(1);

  let emergencyContact = null;
  if (req.user.userType === 'passenger') {
    const [p] = await db
      .select({
        name: passengers.emergencyContactName,
        phone: passengers.emergencyContactPhone,
      })
      .from(passengers)
      .where(eq(passengers.userId, req.user.id))
      .limit(1);
    if (p?.phone) {
      emergencyContact = p;
    }
  }

  emitRealtimeEvent(
    'sos:created',
    { alertId: alert.id, rideId: alert.rideId, status: alert.status },
    { userIds: [req.user.id] }
  );

  res.status(201).json({
    success: true,
    message:
      'SOS alert sent to PinkPath Safety Team. Please call emergency services if you are in immediate danger.',
    alert,
    emergencyContact,
    helplines: HELPLINES,
  });
});

export const getMySosAlerts = asyncHandler(async (req, res) => {
  const rows = await db
    .select()
    .from(sosAlerts)
    .where(eq(sosAlerts.userId, req.user.id))
    .orderBy(desc(sosAlerts.createdAt))
    .limit(20);

  res.status(200).json({
    success: true,
    alerts: rows,
    helplines: HELPLINES,
  });
});
