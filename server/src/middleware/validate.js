import { AppError } from '../utils/AppError.js';

// Returns the cleaned values, or throws a 400 that lists every problem
function parse(schema, input) {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const errors = result.error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
  throw new AppError(400, 'Validation failed', errors);
}

// Check req.body against a schema before the controller runs
export function validate(schema) {
  return (req, res, next) => {
    req.body = parse(schema, req.body ?? {}); // trimmed, lowercased
    next();
  };
}

// The same for "?page=2". req.query is read-only in Express 5,
// so the cleaned values go into res.locals instead
export function validateQuery(schema) {
  return (req, res, next) => {
    res.locals.query = parse(schema, req.query);
    next();
  };
}