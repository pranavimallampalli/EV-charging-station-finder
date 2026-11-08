import dotenv from 'dotenv';
dotenv.config();

import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import app from './src/app.js';
import { connectDB } from './src/config/db.js';

const PORT = process.env.PORT || 5000;

export let server = null;

// Graceful process shutdown handling
let isShuttingDown = false;

export const gracefulShutdown = async (signal = 'SIGTERM') => {
  if (isShuttingDown) {
    console.log(`⚠️ [Shutdown] Shutdown already in progress. Ignoring duplicate signal: ${signal}`);
    return;
  }
  isShuttingDown = true;
  console.log(`\n🛑 [Shutdown] ${signal} signal received: closing HTTP server and database connections...`);

  // Force exit if cleanup hangs longer than 10 seconds
  const forceExitTimer = setTimeout(() => {
    console.error('⚠️ [Shutdown] Forced shutdown timed out after 10s. Exiting immediately.');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  let hasError = false;

  // 1. Safely close HTTP server (handles shutdown before or after server starts)
  if (server && server.listening) {
    try {
      await new Promise((resolve, reject) => {
        server.close((err) => {
          if (err) return reject(err);
          resolve();
        });
      });
      console.log('✅ [Shutdown] HTTP server closed cleanly.');
    } catch (httpErr) {
      hasError = true;
      console.error(`❌ [Shutdown] Error closing HTTP server: ${httpErr.message}`);
    }
  } else {
    console.log('ℹ️ [Shutdown] HTTP server was not active or already closed.');
  }

  // 2. Safely close MongoDB connection pool (independent of HTTP close result)
  try {
    if (mongoose.connection && mongoose.connection.readyState !== 0) {
      await mongoose.connection.close(false);
      console.log('✅ [Shutdown] MongoDB connection closed cleanly.');
    }
  } catch (dbErr) {
    hasError = true;
    console.error(`❌ [Shutdown] Error closing MongoDB connection: ${dbErr.message}`);
  }

  clearTimeout(forceExitTimer);

  if (hasError) {
    console.error('⚠️ [Shutdown] Completed with one or more errors.');
    process.exit(1);
  } else {
    console.log('🏁 [Shutdown] Graceful shutdown completed cleanly.');
    process.exit(0);
  }
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

export const startServer = async () => {
  await connectDB();

  server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 [ChargeNear Server] Running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
    console.log(`📡 [Health Check] Available at http://localhost:${PORT}/api/health`);
    console.log(`⚡ [Stations API] Available at http://localhost:${PORT}/api/stations`);
  });

  return server;
};

// Auto-start when executed as the main entry point
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  await startServer();
}
