import { AppError } from '../helper/appError.js';
import { cleanupRequestFiles } from './upload.middleware.js';

function formatZodIssues(issues = []) {
  return issues.map((issue) => ({
    field: issue.path.join('.') || 'root',
    message: issue.message,
  }));
}

export function validate(schemas = {}) {
  return (req, res, next) => {
    const validated = {};

    for (const source of ['params', 'query', 'body']) {
      const schema = schemas[source];
      if (!schema) continue;

      const parsed = schema.safeParse(req[source] ?? {});
      if (!parsed.success) {
        cleanupRequestFiles(req);
        return next(
          new AppError('Validation failed', 400, 'VALIDATION_ERROR', formatZodIssues(parsed.error.issues))
        );
      }

      validated[source] = parsed.data;
      if (source === 'body') {
        req.body = parsed.data;
      }
    }

    req.validated = { ...(req.validated || {}), ...validated };
    return next();
  };
}
