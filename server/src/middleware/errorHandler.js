import { AppError } from '../utils/AppError.js';

export function notFound(req, res) {
  res.status(404).json({ success: false, message: 'Route not found' });
}

// Express recognises an error handler by its 4 arguments
export function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      success: false,
      message: err.message,
      errors: err.errors,
    });
  }

  // Only log server faults: a bad request body may contain a password
  const status = err.status || 500;
  if (status >= 500) console.error(err);

  res.status(status).json({
    success: false,
    message: status < 500 ? 'Invalid request' : 'Something went wrong',
  });
}