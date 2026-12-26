import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { env, BACKEND_ROOT } from '../config/env.js';
import { AppError } from '../helper/appError.js';

export const UPLOAD_SUBDIRS = Object.freeze({
  faces: 'faces',
  rc: 'rc',
  licenses: 'licenses',
  vehicles: 'vehicles',
  profiles: 'profiles',
});

const FIELD_TO_SUBDIR = Object.freeze({
  faceImage: UPLOAD_SUBDIRS.faces,
  rcDocument: UPLOAD_SUBDIRS.rc,
  licenseDocument: UPLOAD_SUBDIRS.licenses,
  vehiclePhoto: UPLOAD_SUBDIRS.vehicles,
  profilePhoto: UPLOAD_SUBDIRS.profiles,
});

const IMAGE_MIMES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/jpg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

const DOCUMENT_MIMES = new Map([
  ...IMAGE_MIMES,
  ['application/pdf', '.pdf'],
]);

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const DOCUMENT_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf']);

const FIELD_ALLOWED_RULES = Object.freeze({
  faceImage: { mimes: IMAGE_MIMES, exts: IMAGE_EXTENSIONS, label: 'JPG, PNG, or WEBP image' },
  profilePhoto: { mimes: IMAGE_MIMES, exts: IMAGE_EXTENSIONS, label: 'JPG, PNG, or WEBP image' },
  vehiclePhoto: { mimes: IMAGE_MIMES, exts: IMAGE_EXTENSIONS, label: 'JPG, PNG, or WEBP image' },
  rcDocument: {
    mimes: DOCUMENT_MIMES,
    exts: DOCUMENT_EXTENSIONS,
    label: 'JPG, PNG, WEBP image or PDF document',
  },
  licenseDocument: {
    mimes: DOCUMENT_MIMES,
    exts: DOCUMENT_EXTENSIONS,
    label: 'JPG, PNG, WEBP image or PDF document',
  },
});

export function ensureUploadDirectories() {
  fs.mkdirSync(env.upload.rootPath, { recursive: true });
  for (const subdir of Object.values(UPLOAD_SUBDIRS)) {
    fs.mkdirSync(path.join(env.upload.rootPath, subdir), { recursive: true });
  }
}

function getTargetDirectory(fieldname) {
  const subdir = FIELD_TO_SUBDIR[fieldname] || UPLOAD_SUBDIRS.profiles;
  const fullDir = path.join(env.upload.rootPath, subdir);
  fs.mkdirSync(fullDir, { recursive: true });
  return fullDir;
}

const diskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      const targetDir = getTargetDirectory(file.fieldname);
      cb(null, targetDir);
    } catch (err) {
      cb(err);
    }
  },
  filename: (req, file, cb) => {
    const rule = FIELD_ALLOWED_RULES[file.fieldname];
    const origExt = path.extname(file.originalname || '').toLowerCase();
    const safeExt =
      (rule && rule.exts.has(origExt) ? origExt : rule?.mimes.get(file.mimetype)) || '.bin';
    const uniqueName = `${Date.now()}-${crypto.randomUUID()}${safeExt}`;
    cb(null, uniqueName);
  },
});

function fileFilter(req, file, cb) {
  const rule = FIELD_ALLOWED_RULES[file.fieldname];
  if (!rule) {
    return cb(
      new AppError(`Unexpected upload field: ${file.fieldname}`, 400, 'INVALID_UPLOAD_FIELD')
    );
  }

  const origExt = path.extname(file.originalname || '').toLowerCase();
  const mimeAllowed = rule.mimes.has(file.mimetype);
  const extAllowed = !origExt || rule.exts.has(origExt);

  if (!mimeAllowed || !extAllowed) {
    return cb(
      new AppError(
        `Invalid file type for ${file.fieldname}. Allowed types: ${rule.label}.`,
        400,
        'INVALID_FILE_TYPE'
      )
    );
  }

  return cb(null, true);
}

const baseMulter = multer({
  storage: diskStorage,
  fileFilter,
  limits: {
    fileSize: env.upload.maxFileSizeBytes,
    files: 5,
  },
});

function wrapUploadMiddleware(middleware) {
  return (req, res, next) => {
    middleware(req, res, (err) => {
      if (!err) return next();

      cleanupRequestFiles(req);

      if (err instanceof AppError) {
        return next(err);
      }

      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(
            new AppError(
              `File too large. Maximum allowed size is ${env.upload.maxFileSizeMb} MB.`,
              400,
              'FILE_TOO_LARGE'
            )
          );
        }
        if (err.code === 'LIMIT_UNEXPECTED_FILE') {
          return next(
            new AppError(`Unexpected file field: ${err.field}`, 400, 'UNEXPECTED_FILE_FIELD')
          );
        }
        return next(new AppError(err.message, 400, `UPLOAD_${err.code}`));
      }

      return next(err);
    });
  };
}

export const uploadFaceImage = wrapUploadMiddleware(baseMulter.single('faceImage'));
export const uploadProfilePhoto = wrapUploadMiddleware(baseMulter.single('profilePhoto'));
export const uploadLicenseDocument = wrapUploadMiddleware(baseMulter.single('licenseDocument'));
export const uploadVehicleDocuments = wrapUploadMiddleware(
  baseMulter.fields([
    { name: 'rcDocument', maxCount: 1 },
    { name: 'vehiclePhoto', maxCount: 1 },
  ])
);
export const uploadDriverDocuments = wrapUploadMiddleware(
  baseMulter.fields([
    { name: 'rcDocument', maxCount: 1 },
    { name: 'licenseDocument', maxCount: 1 },
    { name: 'vehiclePhoto', maxCount: 1 },
  ])
);

export function toRelativeUploadPath(filePath) {
  if (!filePath) return null;
  const rel = path.relative(BACKEND_ROOT, filePath);
  return rel.split(path.sep).join('/');
}

export function resolveSafeUploadPath(folder, filename) {
  if (!Object.values(UPLOAD_SUBDIRS).includes(folder)) {
    return null;
  }
  const cleanName = path.basename(filename);
  if (cleanName !== filename || cleanName.includes('..')) {
    return null;
  }
  const fullPath = path.resolve(env.upload.rootPath, folder, cleanName);
  const expectedBase = path.resolve(env.upload.rootPath, folder) + path.sep;
  if (!fullPath.startsWith(expectedBase)) {
    return null;
  }
  return fullPath;
}

export function removeUploadedFile(filePathOrRelative) {
  if (!filePathOrRelative) return;
  try {
    const resolved = path.isAbsolute(filePathOrRelative)
      ? filePathOrRelative
      : path.resolve(BACKEND_ROOT, filePathOrRelative);
    const rootWithSep = path.resolve(env.upload.rootPath) + path.sep;
    if (!resolved.startsWith(rootWithSep)) return;
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
  } catch {
    // Best-effort cleanup
  }
}

export function getUploadedFilesList(req) {
  const list = [];
  if (req.file) {
    list.push(req.file);
  }
  if (req.files) {
    if (Array.isArray(req.files)) {
      list.push(...req.files);
    } else {
      for (const fieldFiles of Object.values(req.files)) {
        if (Array.isArray(fieldFiles)) {
          list.push(...fieldFiles);
        }
      }
    }
  }
  return list;
}

export function cleanupRequestFiles(req) {
  for (const file of getUploadedFilesList(req)) {
    removeUploadedFile(file.path);
  }
}
