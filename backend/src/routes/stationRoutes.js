import express from 'express';
import {
  getStations,
  getStationById,
  getLiveHyderabadStations,
  createStation,
  updateStation,
  deleteStation
} from '../controllers/stationController.js';
import {
  requireDB,
  validateObjectId,
  validateCreateStation
} from '../middleware/validate.js';
import { requireAdminKey } from '../middleware/auth.js';

const router = express.Router();

// Public routes for station discovery
router.get('/live/hyderabad', getLiveHyderabadStations);
router.get('/', requireDB, getStations);
router.get('/:id', validateObjectId('id'), getStationById);

// Protected station mutations (Admin API Key required)
router.post('/', requireAdminKey, validateCreateStation, requireDB, createStation);
router.put('/:id', requireAdminKey, validateObjectId('id'), requireDB, updateStation);
router.delete('/:id', requireAdminKey, validateObjectId('id'), requireDB, deleteStation);

export default router;
