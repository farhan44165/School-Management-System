import express from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import * as ctrl from './auth.controller.js';

const router = express.Router();
router.post('/login', ctrl.login);
router.post('/logout', authenticate, ctrl.logout);
router.get('/me', authenticate, ctrl.getMe);
router.post('/change-password', authenticate, ctrl.changePassword);

export default router;
