import express from 'express';
import { ALL_USER_ROLES, USER_ROLES } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as ctrl from './settings.controller.js';

const router = express.Router();

// Large body parser scoped to the restore route only.
// Every other route inherits the global 2 MB limit from app.js.
const restoreBodyParser = express.json({ limit: '150mb' });

router.get('/', authenticate, authorize(...ALL_USER_ROLES), ctrl.getSettings);
router.put('/', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.updateSettings);
router.get('/audit-logs', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.getAuditLogs);
router.get('/backups', authenticate, authorize(USER_ROLES.ADMIN), ctrl.listBackups);
router.post('/backups', authenticate, authorize(USER_ROLES.ADMIN), ctrl.createBackup);
router.get('/backups/export-current', authenticate, authorize(USER_ROLES.ADMIN), ctrl.exportCurrent);
router.post('/restore', authenticate, authorize(USER_ROLES.ADMIN), restoreBodyParser, ctrl.restoreData);
router.post('/reset-demo', authenticate, authorize(USER_ROLES.ADMIN), (req, res, next) => {
  // Reset can take several seconds on Supabase (25 table truncations).
  // Extend the socket timeout for this route so the connection isn't dropped mid-operation.
  req.socket.setTimeout(120_000);
  next();
}, ctrl.resetDemo);
router.post('/clear-all', authenticate, authorize(USER_ROLES.ADMIN), (req, res, next) => {
  req.socket.setTimeout(120_000);
  next();
}, ctrl.clearAllData);

export default router;
