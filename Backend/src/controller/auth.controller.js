import bcrypt from 'bcryptjs';
import { desc, eq, or } from 'drizzle-orm';
import { db } from '../config/db.js';
import {
  users,
  faceVerifications,
  passengers,
  drivers,
  vehicles,
  admins,
} from '../model/index.js';
import { AppError } from '../helper/appError.js';
import { asyncHandler } from '../helper/asyncHandler.js';
import { signToken, sendAuthCookie, clearAuthCookie, sanitizeUser } from '../helper/jwt.js';
import { verifyFemaleFace } from '../helper/faceAuth.js';
import { emitRealtimeEvent } from '../helper/realtime.js';
import {
  toRelativeUploadPath,
  removeUploadedFile,
} from '../middleware/upload.middleware.js';

function readMockHintFromHeaders(req) {
  return {
    gender: req.headers['x-mock-face-gender'],
    confidence: req.headers['x-mock-face-confidence'],
    faceCount: req.headers['x-mock-face-count'],
  };
}

async function loadRoleProfile(user) {
  if (user.userType === 'passenger') {
    const [profile] = await db
      .select()
      .from(passengers)
      .where(eq(passengers.userId, user.id))
      .limit(1);
    return profile || null;
  }

  if (user.userType === 'driver') {
    const [driver] = await db
      .select()
      .from(drivers)
      .where(eq(drivers.userId, user.id))
      .limit(1);
    if (!driver) return null;

    const driverVehicles = await db
      .select()
      .from(vehicles)
      .where(eq(vehicles.driverId, driver.id))
      .orderBy(desc(vehicles.isPrimary), desc(vehicles.createdAt));

    return { ...driver, vehicles: driverVehicles };
  }

  if (user.userType === 'admin') {
    const [admin] = await db
      .select()
      .from(admins)
      .where(eq(admins.userId, user.id))
      .limit(1);
    return admin || null;
  }

  return null;
}

export const signup = asyncHandler(async (req, res) => {
  const {
    fullName,
    email,
    phone,
    password,
    userType,
    gender,
    emergencyContactName,
    emergencyContactPhone,
    preferredPickupAddress,
    licenseNumber,
    licenseExpiry,
  } = req.body;

  if (!req.file) {
    throw new AppError(
      'Face authentication image (field: "faceImage") is required for signup.',
      400,
      'FACE_IMAGE_REQUIRED'
    );
  }

  // Only female users are allowed for passenger and driver accounts
  if (gender !== 'female') {
    removeUploadedFile(req.file.path);
    throw new AppError(
      'Registration denied: only female users are allowed to register on PinkPath.',
      403,
      'FEMALE_ONLY_PLATFORM'
    );
  }

  // Check duplicates before calling face authentication provider
  const existing = await db
    .select({ id: users.id, email: users.email, phone: users.phone })
    .from(users)
    .where(or(eq(users.email, email), eq(users.phone, phone)))
    .limit(1);

  if (existing.length > 0) {
    removeUploadedFile(req.file.path);
    const conflictField = existing[0].email === email ? 'email' : 'phone number';
    throw new AppError(`An account with this ${conflictField} already exists.`, 409, 'USER_EXISTS');
  }

  const faceResult = await verifyFemaleFace(req.file.path, {
    mockHint: readMockHintFromHeaders(req),
  });

  emitRealtimeEvent(
    'face:updated',
    { userId: req.user.id, status: result.user.faceVerificationStatus },
    { userIds: [req.user.id] }
  );

  if (faceResult.status === 'rejected') {
    removeUploadedFile(req.file.path);
    throw new AppError(
      faceResult.rejectionReason || 'Face authentication failed: only female users are allowed.',
      403,
      'FACE_VERIFICATION_FAILED',
      {
        provider: faceResult.provider,
        faceDetected: faceResult.faceDetected,
        multipleFaces: faceResult.multipleFaces,
        detectedGender: faceResult.detectedGender,
        confidenceScore: faceResult.confidenceScore,
      }
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const relativeFacePath = toRelativeUploadPath(req.file.path);
  const isVerified = faceResult.status === 'approved';
  const userFaceStatus = isVerified ? 'verified' : 'pending';

  const created = await db.transaction(async (tx) => {
    const [userInsert] = await tx.insert(users).values({
      fullName,
      email,
      phone,
      passwordHash,
      userType,
      gender: 'female',
      profilePhotoPath: relativeFacePath,
      faceVerified: isVerified,
      faceVerificationStatus: userFaceStatus,
      isActive: true,
    });

    const userId = userInsert.insertId;

    let profile = null;
    if (userType === 'passenger') {
      const [passengerInsert] = await tx.insert(passengers).values({
        userId,
        emergencyContactName: emergencyContactName || null,
        emergencyContactPhone: emergencyContactPhone || null,
        preferredPickupAddress: preferredPickupAddress || null,
      });
      const [row] = await tx
        .select()
        .from(passengers)
        .where(eq(passengers.id, passengerInsert.insertId))
        .limit(1);
      profile = row;
    } else if (userType === 'driver') {
      const [driverInsert] = await tx.insert(drivers).values({
        userId,
        licenseNumber: licenseNumber || null,
        licenseExpiry: licenseExpiry || null,
        verificationStatus: 'pending',
      });
      const [row] = await tx
        .select()
        .from(drivers)
        .where(eq(drivers.id, driverInsert.insertId))
        .limit(1);
      profile = { ...row, vehicles: [] };
    }

    const [faceInsert] = await tx.insert(faceVerifications).values({
      userId,
      imagePath: relativeFacePath,
      provider: faceResult.provider,
      faceDetected: faceResult.faceDetected,
      multipleFaces: faceResult.multipleFaces,
      detectedGender: faceResult.detectedGender,
      confidenceScore: faceResult.confidenceScore,
      status: faceResult.status,
      rejectionReason: faceResult.rejectionReason,
      rawResponse: faceResult.rawResponse,
    });

    const [newUser] = await tx.select().from(users).where(eq(users.id, userId)).limit(1);
    const [verification] = await tx
      .select()
      .from(faceVerifications)
      .where(eq(faceVerifications.id, faceInsert.insertId))
      .limit(1);

    return { user: sanitizeUser(newUser), profile, faceVerification: verification };
  });

  const token = signToken({ id: created.user.id, userType: created.user.userType });
  sendAuthCookie(res, token);

  const statusCode = isVerified ? 201 : 202;
  const message = isVerified
    ? 'Account created and female face authentication verified successfully.'
    : 'Account created. Face authentication is pending review before ride features are enabled.';

  emitRealtimeEvent(
    'face:updated',
    { userId: created.user.id, status: created.user.faceVerificationStatus },
    { userIds: [created.user.id] }
  );

  res.status(statusCode).json({
    success: true,
    message,
    token,
    user: created.user,
    profile: created.profile,
    faceVerification: created.faceVerification,
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, phone, password, userType } = req.body;

  const condition = email ? eq(users.email, email) : eq(users.phone, phone);
  const [user] = await db.select().from(users).where(condition).limit(1);

  if (!user) {
    throw new AppError('Invalid credentials.', 401, 'INVALID_CREDENTIALS');
  }

  if (userType && user.userType !== userType) {
    throw new AppError(
      `This account is registered as "${user.userType}", not "${userType}".`,
      403,
      'ROLE_MISMATCH'
    );
  }

  const passwordValid = await bcrypt.compare(password, user.passwordHash);
  if (!passwordValid) {
    throw new AppError('Invalid credentials.', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new AppError('Your account has been deactivated. Contact support.', 403, 'ACCOUNT_INACTIVE');
  }

  if (user.userType !== 'admin' && user.gender !== 'female') {
    throw new AppError(
      'Access denied: only female users are allowed on PinkPath.',
      403,
      'FEMALE_ONLY_PLATFORM'
    );
  }

  const profile = await loadRoleProfile(user);
  const token = signToken({ id: user.id, userType: user.userType });
  sendAuthCookie(res, token);

  res.status(200).json({
    success: true,
    message: 'Login successful.',
    token,
    user: sanitizeUser(user),
    profile,
  });
});

export const reverifyFace = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('Face image file (field: "faceImage") is required.', 400, 'FACE_IMAGE_REQUIRED');
  }

  if (req.user.userType === 'admin') {
    removeUploadedFile(req.file.path);
    throw new AppError('Admin accounts do not require face verification.', 400, 'NOT_APPLICABLE');
  }

  const faceResult = await verifyFemaleFace(req.file.path, {
    mockHint: readMockHintFromHeaders(req),
  });

  const relativeFacePath = toRelativeUploadPath(req.file.path);
  const isVerified = faceResult.status === 'approved';
  const nextUserStatus =
    faceResult.status === 'approved'
      ? 'verified'
      : faceResult.status === 'rejected'
      ? 'rejected'
      : 'pending';

  const result = await db.transaction(async (tx) => {
    const [inserted] = await tx.insert(faceVerifications).values({
      userId: req.user.id,
      imagePath: relativeFacePath,
      provider: faceResult.provider,
      faceDetected: faceResult.faceDetected,
      multipleFaces: faceResult.multipleFaces,
      detectedGender: faceResult.detectedGender,
      confidenceScore: faceResult.confidenceScore,
      status: faceResult.status,
      rejectionReason: faceResult.rejectionReason,
      rawResponse: faceResult.rawResponse,
    });

    await tx
      .update(users)
      .set({
        faceVerified: isVerified,
        faceVerificationStatus: nextUserStatus,
        ...(isVerified ? { profilePhotoPath: relativeFacePath } : {}),
      })
      .where(eq(users.id, req.user.id));

    const [verification] = await tx
      .select()
      .from(faceVerifications)
      .where(eq(faceVerifications.id, inserted.insertId))
      .limit(1);

    const [updatedUser] = await tx.select().from(users).where(eq(users.id, req.user.id)).limit(1);

    return { verification, user: sanitizeUser(updatedUser) };
  });

  emitRealtimeEvent(
    'face:updated',
    { userId: req.user.id, status: result.user.faceVerificationStatus },
    { userIds: [req.user.id] }
  );

  if (faceResult.status === 'rejected') {
    return res.status(403).json({
      success: false,
      code: 'FACE_VERIFICATION_FAILED',
      message: faceResult.rejectionReason || 'Face verification failed.',
      user: result.user,
      faceVerification: result.verification,
    });
  }

  return res.status(200).json({
    success: true,
    message: isVerified
      ? 'Face authentication verified successfully.'
      : 'Face photo submitted and pending admin review.',
    user: result.user,
    faceVerification: result.verification,
  });
});

export const getMe = asyncHandler(async (req, res) => {
  const profile = await loadRoleProfile(req.user);

  const [latestFaceVerification] = await db
    .select()
    .from(faceVerifications)
    .where(eq(faceVerifications.userId, req.user.id))
    .orderBy(desc(faceVerifications.createdAt))
    .limit(1);

  res.status(200).json({
    success: true,
    user: req.user,
    profile,
    latestFaceVerification: latestFaceVerification || null,
  });
});

export const logout = asyncHandler(async (req, res) => {
  clearAuthCookie(res);
  res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
});
