import express from 'express';
import { ALL_USER_ROLES, USER_ROLES } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as ctrl from './studentAttendance.controller.js';

const router = express.Router();
router.get('/', authenticate, authorize(...ALL_USER_ROLES), ctrl.listStudentAttendance);
router.get('/summary', authenticate, authorize(...ALL_USER_ROLES), ctrl.getStudentAttendanceSummary);
router.post('/mark', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.TEACHER), ctrl.markStudentAttendance);
router.post('/absent-alert', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.TEACHER), ctrl.sendAbsentAlert);

export default router;
