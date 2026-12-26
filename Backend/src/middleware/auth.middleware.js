import { and, eq } from 'drizzle-orm';
import { db } from '../config/db.js';
import { users, passengers, drivers, vehicles, admins } from '../model/index.js';
import { AppError } from '../helper/appError.js';
import { asyncHandler } from '../helper/asyncHandler.js';
import { verifyToken, sanitizeUser } from '../helper/jwt.js';

function extractToken(req) {
  if (req.cookies?.token) {
    return req.cookies.token;
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export const authenticate = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) {
    throw new AppError('Authentication required. Please log in.', 401, 'AUTH_REQUIRED');
  }

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch {
    throw new AppError('Invalid or expired authentication token.', 401, 'INVALID_TOKEN');
  }

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, decoded.id))
    .limit(1);

  if (!user) {
    throw new AppError('User account no longer exists.', 401, 'USER_NOT_FOUND');
  }

  if (!user.isActive) {
    throw new AppError('Your account has been deactivated. Contact support.', 403, 'ACCOUNT_INACTIVE');
  }

  req.user = sanitizeUser(user);

  if (user.userType === 'passenger') {
    const [passenger] = await db
      .select()
      .from(passengers)
      .where(eq(passengers.userId, user.id))
      .limit(1);
    req.passenger = passenger || null;
  } else if (user.userType === 'driver') {
    const [driver] = await db
      .select()
      .from(drivers)
      .where(eq(drivers.userId, user.id))
      .limit(1);
    req.driver = driver || null;
  } else if (user.userType === 'admin') {
    const [admin] = await db
      .select()
      .from(admins)
      .where(eq(admins.userId, user.id))
      .limit(1);
    req.admin = admin || null;
  }

  next();
});

export function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401, 'AUTH_REQUIRED'));
    }
    if (!allowedRoles.includes(req.user.userType)) {
      return next(
        new AppError(
          `Access denied. Allowed role(s): ${allowedRoles.join(', ')}.`,
          403,
          'FORBIDDEN'
        )
      );
    }
    return next();
  };
}

export function requireFemaleVerified(req, res, next) {
  if (!req.user) {
    return next(new AppError('Authentication required.', 401, 'AUTH_REQUIRED'));
  }

  if (req.user.userType === 'admin') {
    return next();
  }

  if (req.user.gender !== 'female') {
    return next(
      new AppError('Only female users are permitted on PinkPath.', 403, 'FEMALE_ONLY_PLATFORM')
    );
  }

  if (!req.user.faceVerified || req.user.faceVerificationStatus !== 'verified') {
    return next(
      new AppError(
        `Face authentication required before using ride features (current status: ${req.user.faceVerificationStatus}).`,
        403,
        'FACE_VERIFICATION_REQUIRED'
      )
    );
  }

  return next();
}

export const requireApprovedDriver = asyncHandler(async (req, res, next) => {
  if (!req.user || req.user.userType !== 'driver') {
    throw new AppError('Driver access required.', 403, 'DRIVER_ONLY');
  }

  if (!req.driver) {
    throw new AppError('Driver profile not found.', 404, 'DRIVER_PROFILE_MISSING');
  }

  if (req.driver.verificationStatus !== 'approved') {
    throw new AppError(
      `Driver account is not approved yet (current status: ${req.driver.verificationStatus}).`,
      403,
      'DRIVER_NOT_APPROVED'
    );
  }

  const [approvedVehicle] = await db
    .select()
    .from(vehicles)
    .where(
      and(
        eq(vehicles.driverId, req.driver.id),
        eq(vehicles.rcVerificationStatus, 'approved')
      )
    )
    .limit(1);

  if (!approvedVehicle) {
    throw new AppError(
      'At least one vehicle with an approved RC document is required.',
      403,
      'RC_NOT_APPROVED'
    );
  }

  req.approvedVehicle = approvedVehicle;
  next();
});
