import express from 'express';
import { USER_ROLES } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as ctrl from './users.controller.js';

const router = express.Router();
router.get('/', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.listUsers);
router.post('/', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.createUser);
router.put('/:id', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.updateUser);
router.patch('/:id/status', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.toggleStatus);
router.post('/:id/reset-password', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.resetPassword);
router.delete('/:id', authenticate, authorize(USER_ROLES.ADMIN), ctrl.archiveUser);

export default router;
