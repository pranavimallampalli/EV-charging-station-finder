import crypto from 'crypto';
import { sendError } from '../utils/apiResponse.js';

/**
 * Middleware to protect administrative mutation routes using a secure API key.
 *
 * Reads ADMIN_API_KEY exclusively from backend process environment.
 * Rejects requests without the key (401) or with an invalid key (403)
 * using constant-time comparison to prevent timing side-channel attacks.
 */
export const requireAdminKey = (req, res, next) => {
  const expectedKey = process.env.ADMIN_API_KEY;

  if (!expectedKey) {
    return sendError(
      res,
      403,
      'Forbidden: Administrative operations are not configured on this server.'
    );
  }

  const providedKey = req.headers['x-admin-key'];

  if (!providedKey) {
    return sendError(
      res,
      401,
      'Unauthorized: Missing required x-admin-key header.'
    );
  }

  const expectedBuffer = Buffer.from(expectedKey);
  const providedBuffer = Buffer.from(String(providedKey));

  if (
    expectedBuffer.length !== providedBuffer.length ||
    !crypto.timingSafeEqual(expectedBuffer, providedBuffer)
  ) {
    return sendError(res, 403, 'Forbidden: Invalid admin API key.');
  }

  next();
};

