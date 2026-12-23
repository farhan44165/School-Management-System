import express from 'express';
import { ALL_USER_ROLES, USER_ROLES } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as ctrl from './staff.controller.js';

const router = express.Router();
router.get('/', authenticate, authorize(...ALL_USER_ROLES), ctrl.listStaff);
router.post('/', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.createStaff);
router.put('/:id', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.updateStaff);
router.get('/leaves', authenticate, authorize(...ALL_USER_ROLES), ctrl.listLeaves);
router.post('/leaves', authenticate, authorize(...ALL_USER_ROLES), ctrl.createLeave);
router.patch('/leaves/:id/review', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.reviewLeave);
router.get('/payroll', authenticate, authorize(...ALL_USER_ROLES), ctrl.listPayroll);
router.post('/payroll/generate', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.generatePayroll);
router.patch('/payroll/bulk-status', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.bulkUpdatePayrollStatus);
router.patch('/payroll/:id', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.updatePayroll);

export default router;
