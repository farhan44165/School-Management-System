import express from 'express';
import { ALL_USER_ROLES, USER_ROLES } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as ctrl from './attendance.controller.js';

const router = express.Router();
router.get('/', authenticate, authorize(...ALL_USER_ROLES), ctrl.listAttendance);
router.post('/mark', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.markAttendance);
router.post('/self-check', authenticate, authorize(...ALL_USER_ROLES), ctrl.selfCheckAttendance);
router.get('/report', authenticate, authorize(...ALL_USER_ROLES), ctrl.attendanceReport);

export default router;
