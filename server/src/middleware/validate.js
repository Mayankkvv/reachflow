import { AppError } from '../utils/AppError.js';

// Check req.body against a schema before the controller runs
export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});

    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || 'body',
        message: issue.message,
      }));
      return next(new AppError(400, 'Validation failed', errors));
    }

    req.body = result.data; // cleaned values (trimmed, lowercased)
    next();
  };
}