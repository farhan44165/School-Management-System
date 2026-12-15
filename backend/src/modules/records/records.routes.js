import express from 'express';
import { ALL_USER_ROLES, USER_ROLES } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as ctrl from './records.controller.js';

const router = express.Router();
router.get('/', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.listRecords);
router.post('/students/:id/restore', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.restoreStudent);
router.delete('/students/:id/permanent', authenticate, authorize(USER_ROLES.ADMIN), ctrl.permanentDeleteStudent);
router.post('/users/:id/restore', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.restoreUser);
router.delete('/users/:id/permanent', authenticate, authorize(USER_ROLES.ADMIN), ctrl.permanentDeleteUser);
router.post('/history/clear', authenticate, authorize(USER_ROLES.ADMIN), ctrl.clearHistory);

// Issued Documents History (View, Save, Delete -> Archive -> Restore)
router.get('/documents', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.listDocumentLogs);
router.post('/documents', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.logDocument);
router.delete('/documents/:id', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.deleteDocumentLog);
router.post('/documents/clear', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.clearDocumentLogs);
router.post('/documents/:id/restore', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.restoreDocumentLog);
router.delete('/documents/:id/permanent', authenticate, authorize(USER_ROLES.ADMIN), ctrl.permanentDeleteDocumentLog);

// Saved Result Cards (Create/Save, View, Delete with Principal Password or Admin direct -> Archive -> Restore)
router.get('/result-cards', authenticate, authorize(...ALL_USER_ROLES), ctrl.listResultCards);
router.post('/result-cards', authenticate, authorize(...ALL_USER_ROLES), ctrl.saveResultCard);
router.delete('/result-cards/:id', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.deleteResultCard);
router.post('/result-cards/:id/restore', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.restoreResultCard);
router.delete('/result-cards/:id/permanent', authenticate, authorize(USER_ROLES.ADMIN), ctrl.permanentDeleteResultCard);

export default router;
