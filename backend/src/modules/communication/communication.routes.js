import express from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import * as ctrl from './communication.controller.js';

const router = express.Router();
router.get('/', authenticate, ctrl.listMessages);
router.post('/', authenticate, ctrl.createMessage);
router.post('/bulk-delete', authenticate, ctrl.bulkDeleteMessages);
router.post('/clear', authenticate, ctrl.clearMessages);
router.delete('/:id', authenticate, ctrl.deleteMessage);

export default router;
