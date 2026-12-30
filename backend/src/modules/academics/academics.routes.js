import express from 'express';
import { ALL_USER_ROLES, USER_ROLES } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as ctrl from './academics.controller.js';

const router = express.Router();
router.get('/sessions', authenticate, authorize(...ALL_USER_ROLES), ctrl.listSessions);
router.post('/sessions', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.createSession);
router.put('/sessions/:id', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.updateSession);
router.patch('/sessions/:id/activate', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.activateSession);

router.get('/classes', authenticate, authorize(...ALL_USER_ROLES), ctrl.listClasses);
router.post('/classes', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.createClass);
router.put('/classes/:id', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.editClass);
router.delete('/classes/:id', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.deleteClass);
router.post('/classes/:id/sections', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.addSectionToClass);
router.put('/classes/:id/assignments', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.updateClassAssignments);

router.get('/subjects', authenticate, authorize(...ALL_USER_ROLES), ctrl.listSubjects);
router.post('/subjects', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.createSubject);
router.put('/subjects/:id', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.updateSubject);

router.get('/promotion-preview', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.getPromotionPreview);
router.post('/promote', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.promoteStudents);
router.post('/transfer', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.transferStudent);

export default router;
