import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import express from 'express';
import cors from 'cors';
import stationRoutes from './routes/stationRoutes.js';
import { getDBStatus, isDBConnected } from './config/db.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDistPath = path.resolve(__dirname, '../../frontend/dist');

const app = express();

// CORS Configuration: strict origin matching supporting comma-separated origins & local dev
const defaultOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:5000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:3000'
];

const configuredOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((url) => url.trim().replace(/\/$/, ''))
  .filter(Boolean);

const renderOrigins = process.env.RENDER_EXTERNAL_URL
  ? [process.env.RENDER_EXTERNAL_URL.trim().replace(/\/$/, '')]
  : [];

const allowedOrigins = Array.from(
  new Set([...configuredOrigins, ...defaultOrigins, ...renderOrigins])
);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, Postman, server-to-server)
      if (!origin) {
        return callback(null, true);
      }

      const normalizedOrigin = origin.replace(/\/$/, '');

      if (allowedOrigins.includes(normalizedOrigin)) {
        return callback(null, true);
      }

      return callback(new Error(`CORS blocked: Origin '${origin}' is not authorized.`));
    },
    credentials: true
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

/**
 * Health check endpoint
 * GET /api/health
 */
app.get('/api/health', (req, res) => {
  const dbStatus = getDBStatus();
  const dbConnected = isDBConnected();

  return res.status(200).json({
    success: true,
    message: 'ChargeNear Backend API is operational',
    timestamp: new Date().toISOString(),
    database: {
      status: dbStatus,
      connected: dbConnected
    },
    environment: process.env.NODE_ENV || 'development',
    version: '1.0.0'
  });
});

// Primary application routes
app.use('/api/stations', stationRoutes);

// Explicit 404 handler for unknown /api/* routes (must return JSON error, not HTML)
app.all(/^\/api(\/.*)?$/, notFoundHandler);

// Serve compiled frontend and SPA fallback when frontend/dist is present
if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath));

  // Catch-all for non-API GET requests: deliver index.html for client-side routing
  app.get('*', (req, res) => {
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  });
}

// Catch-all 404 handler for non-GET requests or when frontend is not built
app.use(notFoundHandler);

// Centralized error-handling middleware
app.use(errorHandler);

export default app;
