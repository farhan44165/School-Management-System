import express from 'express';
import { ALL_USER_ROLES, USER_ROLES } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as ctrl from './students.controller.js';

const router = express.Router();
router.get('/next-admission-no', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.previewNextAdmissionNo);
router.get('/next-roll-no', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.previewNextRollNo);
router.get('/', authenticate, authorize(...ALL_USER_ROLES), ctrl.listStudents);
router.get('/:id', authenticate, authorize(...ALL_USER_ROLES), ctrl.getStudent);
router.post('/', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.createStudent);
router.put('/:id', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.updateStudent);
router.patch('/:id/status', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.updateStudentStatus);
router.delete('/:id', authenticate, authorize(USER_ROLES.ADMIN), ctrl.archiveStudent);

export default router;
