import express from 'express';
import { ALL_USER_ROLES } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as ctrl from './complaints.controller.js';

const router = express.Router();
router.get('/recipients', authenticate, authorize(...ALL_USER_ROLES), ctrl.getRecipients);
router.get('/', authenticate, authorize(...ALL_USER_ROLES), ctrl.listComplaints);
router.post('/', authenticate, authorize(...ALL_USER_ROLES), ctrl.createComplaint);
router.put('/:id', authenticate, authorize(...ALL_USER_ROLES), ctrl.updateComplaint);
router.delete('/:id', authenticate, authorize(...ALL_USER_ROLES), ctrl.deleteComplaint);
router.post('/:id/reply', authenticate, authorize(...ALL_USER_ROLES), ctrl.replyComplaint);
router.patch('/:id/status', authenticate, authorize(...ALL_USER_ROLES), ctrl.updateComplaintStatus);

export default router;
