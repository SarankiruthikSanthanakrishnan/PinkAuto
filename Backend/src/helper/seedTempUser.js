import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { db, closeDbConnection } from '../config/db.js';
import { BACKEND_ROOT } from '../config/env.js';
import { users, passengers, drivers, vehicles, admins } from '../model/index.js';

const TEMP_PASSENGER = {
  fullName: 'Sowndharya',
  email: (process.env.TEMP_USER_EMAIL || 'sowndharya9883@gmail.com').trim().toLowerCase(),
  phone: process.env.TEMP_USER_PHONE || '9883000001',
  password: process.env.TEMP_USER_PASSWORD || '12345678',
};

const TEMP_DRIVER = {
  fullName: 'Kavitha Driver',
  email: (process.env.TEMP_DRIVER_EMAIL || 'driver@pinkpath.com').trim().toLowerCase(),
  phone: process.env.TEMP_DRIVER_PHONE || '9883000010',
  password: process.env.TEMP_DRIVER_PASSWORD || '12345678',
  licenseNumber: 'TN01 20240011223',
  licenseExpiry: '2030-12-31',
  vehicle: {
    registrationNumber: 'TN01PA1234',
    make: 'Bajaj',
    model: 'RE Compact',
    year: 2024,
    color: 'Pink',
    rcNumber: 'RC-PINK-2024-001',
    rcExpiry: '2032-12-31',
    rcDocumentPath: 'uploads/rc/temp-driver-rc.txt',
  },
};

const TEMP_ADMIN = {
  fullName: 'PinkPath Admin',
  email: (process.env.TEMP_ADMIN_EMAIL || 'admin@pinkpath.com').trim().toLowerCase(),
  phone: process.env.TEMP_ADMIN_PHONE || '9883000099',
  password: process.env.TEMP_ADMIN_PASSWORD || '12345678',
};

async function upsertBaseUser({ fullName, email, phone, password, userType }) {
  const passwordHash = await bcrypt.hash(password, 12);
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing) {
    await db
      .update(users)
      .set({
        fullName,
        passwordHash,
        userType,
        gender: 'female',
        faceVerified: true,
        faceVerificationStatus: 'verified',
        isActive: true,
      })
      .where(eq(users.id, existing.id));
    return existing.id;
  }

  const [inserted] = await db.insert(users).values({
    fullName,
    email,
    phone,
    passwordHash,
    userType,
    gender: 'female',
    faceVerified: true,
    faceVerificationStatus: 'verified',
    isActive: true,
  });
  return inserted.insertId;
}

async function seedTempPassenger() {
  const userId = await upsertBaseUser({ ...TEMP_PASSENGER, userType: 'passenger' });
  const [existingProfile] = await db
    .select({ id: passengers.id })
    .from(passengers)
    .where(eq(passengers.userId, userId))
    .limit(1);

  if (!existingProfile) {
    await db.insert(passengers).values({
      userId,
      emergencyContactName: 'Emergency Contact',
      emergencyContactPhone: '9883000002',
      preferredPickupAddress: 'T. Nagar, Chennai',
    });
  }
  console.log(`Ready temp passenger: ${TEMP_PASSENGER.email} (userId: ${userId})`);
}

function ensureTempDriverRcFile() {
  const fullPath = path.resolve(BACKEND_ROOT, TEMP_DRIVER.vehicle.rcDocumentPath);
  if (!fs.existsSync(fullPath)) {
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(
      fullPath,
      [
        'PINKPATH - SAMPLE VEHICLE REGISTRATION CERTIFICATE (RC)',
        '========================================================',
        'This is a seeded sample RC document for the temporary driver account.',
        '',
        'Vehicle Type      : Auto-Rickshaw (Pink Auto)',
        `Registration No   : ${TEMP_DRIVER.vehicle.registrationNumber}`,
        `Make / Model      : ${TEMP_DRIVER.vehicle.make} ${TEMP_DRIVER.vehicle.model} (${TEMP_DRIVER.vehicle.year})`,
        `Color             : ${TEMP_DRIVER.vehicle.color}`,
        `RC Number         : ${TEMP_DRIVER.vehicle.rcNumber}`,
        `RC Expiry Date    : ${TEMP_DRIVER.vehicle.rcExpiry}`,
        `Owner / Driver    : ${TEMP_DRIVER.fullName}`,
        `Email             : ${TEMP_DRIVER.email}`,
        `Phone             : ${TEMP_DRIVER.phone}`,
        'Verification      : Approved (Seeded Temp Account)',
        '',
      ].join('\n'),
      'utf8'
    );
  }
}

async function seedTempDriver() {
  ensureTempDriverRcFile();
  const userId = await upsertBaseUser({ ...TEMP_DRIVER, userType: 'driver' });
  const [existingDriver] = await db
    .select({ id: drivers.id })
    .from(drivers)
    .where(eq(drivers.userId, userId))
    .limit(1);

  let driverId;
  if (existingDriver) {
    driverId = existingDriver.id;
    await db
      .update(drivers)
      .set({
        licenseNumber: TEMP_DRIVER.licenseNumber,
        licenseExpiry: TEMP_DRIVER.licenseExpiry,
        verificationStatus: 'approved',
        rejectionReason: null,
        verifiedAt: new Date(),
        isOnline: true,
        currentLat: 13.0418,
        currentLng: 80.2341,
      })
      .where(eq(drivers.id, driverId));
  } else {
    const [inserted] = await db.insert(drivers).values({
      userId,
      licenseNumber: TEMP_DRIVER.licenseNumber,
      licenseExpiry: TEMP_DRIVER.licenseExpiry,
      verificationStatus: 'approved',
      verifiedAt: new Date(),
      isOnline: true,
      currentLat: 13.0418,
      currentLng: 80.2341,
    });
    driverId = inserted.insertId;
  }

  const [existingVehicle] = await db
    .select({ id: vehicles.id })
    .from(vehicles)
    .where(eq(vehicles.registrationNumber, TEMP_DRIVER.vehicle.registrationNumber))
    .limit(1);

  if (existingVehicle) {
    await db
      .update(vehicles)
      .set({
        driverId,
        vehicleType: 'auto',
        rcVerificationStatus: 'approved',
        rejectionReason: null,
        verifiedAt: new Date(),
        isPrimary: true,
      })
      .where(eq(vehicles.id, existingVehicle.id));
  } else {
    await db.insert(vehicles).values({
      driverId,
      vehicleType: 'auto',
      registrationNumber: TEMP_DRIVER.vehicle.registrationNumber,
      make: TEMP_DRIVER.vehicle.make,
      model: TEMP_DRIVER.vehicle.model,
      year: TEMP_DRIVER.vehicle.year,
      color: TEMP_DRIVER.vehicle.color,
      rcNumber: TEMP_DRIVER.vehicle.rcNumber,
      rcExpiry: TEMP_DRIVER.vehicle.rcExpiry,
      rcDocumentPath: TEMP_DRIVER.vehicle.rcDocumentPath,
      rcVerificationStatus: 'approved',
      verifiedAt: new Date(),
      isPrimary: true,
    });
  }

  console.log(`Ready temp driver (approved + Pink Auto RC): ${TEMP_DRIVER.email} (userId: ${userId}, driverId: ${driverId})`);
}

async function seedTempAdmin() {
  const userId = await upsertBaseUser({ ...TEMP_ADMIN, userType: 'admin' });
  const [existingAdmin] = await db
    .select({ id: admins.id })
    .from(admins)
    .where(eq(admins.userId, userId))
    .limit(1);

  if (existingAdmin) {
    await db
      .update(admins)
      .set({
        department: 'Operations',
        designation: 'Super Admin',
        isSuperAdmin: true,
        permissions: ['*'],
      })
      .where(eq(admins.id, existingAdmin.id));
  } else {
    await db.insert(admins).values({
      userId,
      department: 'Operations',
      designation: 'Super Admin',
      isSuperAdmin: true,
      permissions: ['*'],
    });
  }

  console.log(`Ready temp admin: ${TEMP_ADMIN.email} (userId: ${userId})`);
}

async function main() {
  await seedTempPassenger();
  await seedTempDriver();
  await seedTempAdmin();
}

main()
  .catch((err) => {
    console.error('Failed to seed temp accounts:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDbConnection();
  });
