import express from 'express';
import { ALL_USER_ROLES, USER_ROLES } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as ctrl from './reports.controller.js';

const router = express.Router();
router.get('/dashboard', authenticate, authorize(...ALL_USER_ROLES), ctrl.getDashboard);
router.get('/outstanding-fees', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.getOutstandingFees);

export default router;
