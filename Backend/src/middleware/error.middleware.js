import { env } from '../config/env.js';
import { AppError } from '../helper/appError.js';
import { getDbErrorCode } from '../helper/dbErrors.js';
import { cleanupRequestFiles } from './upload.middleware.js';

export function notFoundHandler(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'ROUTE_NOT_FOUND'));
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  let statusCode = err?.statusCode || 500;
  let code = err?.code || 'INTERNAL_SERVER_ERROR';
  let message = err?.message || 'Internal server error';
  let details = err?.details || null;

  if (statusCode >= 400) {
    cleanupRequestFiles(req);
  }

  const dbCode = getDbErrorCode(err);
  if (dbCode === 'ER_DUP_ENTRY') {
    statusCode = 409;
    code = 'DUPLICATE_ENTRY';
    message = 'A record with this unique value already exists.';
  } else if (dbCode === 'ER_NO_REFERENCED_ROW_2' || dbCode === 'ER_ROW_IS_REFERENCED_2') {
    statusCode = 400;
    code = 'FOREIGN_KEY_CONSTRAINT';
    message = 'Referenced record does not exist or cannot be modified due to existing links.';
  } else if (err?.name === 'JsonWebTokenError') {
    statusCode = 401;
    code = 'INVALID_TOKEN';
    message = 'Invalid authentication token.';
  } else if (err?.name === 'TokenExpiredError') {
    statusCode = 401;
    code = 'TOKEN_EXPIRED';
    message = 'Authentication token has expired.';
  } else if (err?.type === 'entity.parse.failed') {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON in request body.';
  }

  if (statusCode >= 500 && env.isProduction) {
    message = 'Internal server error';
  }

  const payload = {
    success: false,
    code,
    message,
  };

  if (details) {
    payload.details = details;
  }

  if (!env.isProduction && statusCode >= 500) {
    payload.stack = err?.stack;
  }

  res.status(statusCode).json(payload);
}
