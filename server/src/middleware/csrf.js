import { AppError } from '../utils/AppError.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Stops other websites from making requests with the user's cookie
export function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();

  // Modern browsers say where a request came from
  const site = req.get('sec-fetch-site');
  if (site === 'cross-site' || site === 'same-site') {
    return next(new AppError(403, 'Cross-site request blocked'));
  }

  // Another website cannot add a custom header without CORS permission
  if (!req.get('x-reachflow-client')) {
    return next(new AppError(403, 'Missing X-ReachFlow-Client header'));
  }

  next();
}