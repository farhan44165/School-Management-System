import express from 'express';
import { USER_ROLES } from '../../config/env.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize } from '../../middleware/authorize.js';
import * as ctrl from './finance.controller.js';

const router = express.Router();
router.get('/summary', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.getSummary);
router.get('/incomes', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.listIncomes);
router.post('/incomes', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.createIncome);
router.put('/incomes/:id', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.updateIncome);
router.delete('/incomes/:id', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.deleteIncome);
router.post('/incomes/bulk-delete', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.bulkDeleteIncomes);
router.get('/expenses', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.listExpenses);
router.post('/expenses', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.createExpense);
router.put('/expenses/:id', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF), ctrl.updateExpense);
router.delete('/expenses/:id', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.deleteExpense);
router.post('/expenses/bulk-delete', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.bulkDeleteExpenses);
router.patch('/expenses/:id/approve', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.approveExpense);
router.patch('/expenses/:id/reject', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.rejectExpense);
router.post('/budgets', authenticate, authorize(USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL), ctrl.saveBudget);

export default router;
