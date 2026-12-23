import express from 'express';
import { ALL_USER_ROLES, USER_ROLES } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as ctrl from './exams.controller.js';

const router = express.Router();
router.get('/', authenticate, authorize(...ALL_USER_ROLES), ctrl.listExams);
router.post('/', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.createExam);
router.put('/:id', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.updateExam);
router.get('/:id/results', authenticate, authorize(...ALL_USER_ROLES), ctrl.getExamResults);
router.post('/:id/marks', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF, USER_ROLES.TEACHER), ctrl.saveMarks);
router.post('/:id/unlock-marks', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.unlockMarks);
router.patch('/:id/publish', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.togglePublish);
router.delete('/:id', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.deleteExam);

export default router;

