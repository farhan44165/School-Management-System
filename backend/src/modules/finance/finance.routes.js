import express from 'express';
import { USER_ROLES } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as ctrl from './finance.controller.js';

const router = express.Router();
router.get('/summary', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.getSummary);
router.get('/incomes', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.listIncomes);
router.post('/incomes', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.createIncome);
router.get('/expenses', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.listExpenses);
router.post('/expenses', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.createExpense);
router.patch('/expenses/:id/approve', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.approveExpense);
router.patch('/expenses/:id/reject', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.rejectExpense);
router.post('/budgets', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.saveBudget);

export default router;
