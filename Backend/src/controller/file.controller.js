import fs from 'node:fs';
import { eq, or } from 'drizzle-orm';
import { db } from '../config/db.js';
import { users, faceVerifications, drivers, vehicles } from '../model/index.js';
import { AppError } from '../helper/appError.js';
import { asyncHandler } from '../helper/asyncHandler.js';
import { env } from '../config/env.js';
import { resolveSafeUploadPath } from '../middleware/upload.middleware.js';

export const getUploadedFile = asyncHandler(async (req, res) => {
  const { folder, filename } = req.params;
  const fullPath = resolveSafeUploadPath(folder, filename);

  if (!fullPath) {
    throw new AppError('Invalid file path.', 400, 'INVALID_FILE_PATH');
  }

  if (!fs.existsSync(fullPath)) {
    throw new AppError(
      `File not found at ${env.upload.dir}/${folder}/${filename}.`,
      404,
      'FILE_NOT_FOUND'
    );
  }

  // Admins can view all verification documents; others can only view their own files.
  if (req.user.userType !== 'admin') {
    const relativePath = `${env.upload.dir}/${folder}/${filename}`.replace(/\\/g, '/');
    let authorized = req.user.profilePhotoPath === relativePath;

    if (!authorized && folder === 'faces') {
      const [fv] = await db
        .select({ userId: faceVerifications.userId })
        .from(faceVerifications)
        .where(eq(faceVerifications.imagePath, relativePath))
        .limit(1);
      authorized = Boolean(fv && fv.userId === req.user.id);
    }

    if (!authorized && req.driver) {
      if (folder === 'licenses') {
        authorized = req.driver.licenseDocumentPath === relativePath;
      } else if (folder === 'rc' || folder === 'vehicles') {
        const [v] = await db
          .select({ driverId: vehicles.driverId })
          .from(vehicles)
          .where(
            or(
              eq(vehicles.rcDocumentPath, relativePath),
              eq(vehicles.vehiclePhotoPath, relativePath)
            )
          )
          .limit(1);
        authorized = Boolean(v && v.driverId === req.driver.id);
      }
    }

    if (!authorized) {
      throw new AppError('You are not authorized to access this file.', 403, 'FORBIDDEN');
    }
  }

  res.sendFile(fullPath);
});
