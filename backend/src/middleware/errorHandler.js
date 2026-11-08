import { sendError } from '../utils/apiResponse.js';

/**
 * 404 handler for undefined API routes
 */
export const notFoundHandler = (req, res) => {
  return sendError(res, 404, `Endpoint not found: ${req.method} ${req.originalUrl}`);
};

/**
 * Global centralized error-handling middleware
 */
export const errorHandler = (err, req, res, next) => {
  // Always log detailed errors to server console/logging system
  console.error('[ChargeNear Server Error]', {
    method: req.method,
    url: req.originalUrl,
    name: err.name,
    message: err.message,
    statusCode: err.statusCode || (err.message?.includes('CORS blocked') ? 403 : 500)
  });

  // CORS Origin Blocked error -> 403 Forbidden
  if (err.message && err.message.includes('CORS blocked')) {
    return sendError(res, 403, err.message);
  }

  // Mongoose Validation Error (client error -> 400)
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors || {}).map((e) => e.message);
    return sendError(res, 400, 'Validation Error', messages);
  }

  // Mongoose CastError (e.g. invalid type or ID -> 400)
  if (err.name === 'CastError') {
    return sendError(res, 400, `Invalid value provided for field: ${err.path}`);
  }

  // Duplicate Key Error (MongoDB E11000 -> 409)
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    return sendError(res, 409, `Duplicate value for ${field}. A record with this value already exists.`);
  }

  // Explicit client error status codes (400-499)
  if (err.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
    return sendError(res, err.statusCode, err.message);
  }

  // Internal Server Errors (500): sanitize in production to avoid leaking internal system details
  const isProduction = process.env.NODE_ENV === 'production';
  const errorMessage = isProduction
    ? 'An unexpected internal server error occurred. Please try again later.'
    : (err.message || 'An unexpected internal server error occurred.');

  return sendError(res, 500, errorMessage);
};
