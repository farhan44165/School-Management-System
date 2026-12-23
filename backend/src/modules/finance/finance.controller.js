import { PAYMENT_CHANNELS_PK } from '../../config/env.js';
import { db } from '../../storage/db.js';
import { monthKarachiKey, todayKarachiISO, uid } from '../../utils/dateKarachi.js';
import { hasText, nonNegativeAmount, positiveAmount } from '../../utils/inputCheck.js';

export function getSummary(req, res) {
  const { month = monthKarachiKey() } = req.query;
  const state = db.read();
  const feeCollections = state.feePayments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const otherIncome = state.finance.incomes.reduce((s, i) => s + Number(i.amount || 0), 0);
  const totalIncome = feeCollections + otherIncome;
  const approvedExpenses = state.finance.expenses.filter((e) => e.status === 'Approved').reduce((s, e) => s + Number(e.amount || 0), 0);
  const pendingExpenses = state.finance.expenses.filter((e) => e.status === 'Pending').reduce((s, e) => s + Number(e.amount || 0), 0);
  const payrollTotal = state.payrolls.filter((p) => p.status === 'Paid').reduce((s, p) => s + Number(p.netSalary || 0), 0);
  const totalOutflow = approvedExpenses + payrollTotal;

  let cashIn = 0; let bankIn = 0; let cashOut = 0; let bankOut = 0;
  for (const p of state.feePayments) p.method === 'Cash' ? (cashIn += Number(p.amount)) : (bankIn += Number(p.amount));
  for (const i of state.finance.incomes) i.method === 'Cash' ? (cashIn += Number(i.amount)) : (bankIn += Number(i.amount));
  for (const e of state.finance.expenses.filter((x) => x.status === 'Approved')) e.method === 'Cash' ? (cashOut += Number(e.amount)) : (bankOut += Number(e.amount));
  for (const p of state.payrolls.filter((x) => x.status === 'Paid')) p.paymentMethod === 'Cash' ? (cashOut += Number(p.netSalary)) : (bankOut += Number(p.netSalary));

  const budgets = (state.finance.budgets || [])
    .filter((b) => b.month === month)
    .map((b) => {
      const spent = state.finance.expenses
        .filter((e) => e.status === 'Approved' && e.category === b.category && e.date.startsWith(month))
        .reduce((s, e) => s + Number(e.amount || 0), 0);
      return { ...b, spent, remaining: b.allocated - spent };
    });

  res.json({
    success: true,
    data: {
      feeCollections,
      otherIncome,
      totalIncome,
      approvedExpenses,
      pendingExpenses,
      payrollTotal,
      totalOutflow,
      netBalance: totalIncome - totalOutflow,
      cashBalance: cashIn - cashOut,
      bankBalance: bankIn - bankOut,
      expenseCategories: state.finance.expenseCategories,
      budgets,
    },
  });
}

export function listIncomes(req, res) {
  res.json({ success: true, data: [...db.read().finance.incomes].reverse() });
}

export async function createIncome(req, res, next) {
  try {
    const { title, category = 'Other Income', amount, method = 'Cash', date, notes = '' } = req.body || {};
    if (!hasText(title) || !positiveAmount(amount) || !PAYMENT_CHANNELS_PK.includes(method)) {
      return res.status(400).json({ success: false, message: 'Title, positive amount, and valid method required.' });
    }
    const created = await db.commit((draft) => {
      const inc = {
        id: uid('inc'),
        title: title.trim(),
        category: category.trim(),
        amount: Number(amount),
        method,
        date: date || todayKarachiISO(),
        notes: notes.trim(),
        recordedBy: req.user.id,
      };
      draft.finance.incomes.push(inc);
      db.appendAudit(draft, { user: req.user, action: 'INCOME_RECORDED', module: 'Finance', details: `Recorded income "${inc.title}" (Rs. ${inc.amount}).` });
      return inc;
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export function listExpenses(req, res) {
  const { status = '', category = '' } = req.query;
  let list = [...db.read().finance.expenses];
  if (status) list = list.filter((e) => e.status === status);
  if (category) list = list.filter((e) => e.category === category);
  res.json({ success: true, data: list.reverse() });
}

export async function createExpense(req, res, next) {
  try {
    const { title, category, amount, method = 'Cash', date, vendor = '', notes = '' } = req.body || {};
    if (!hasText(title) || !hasText(category) || !positiveAmount(amount)) {
      return res.status(400).json({ success: false, message: 'Title, category, and positive amount required.' });
    }
    const created = await db.commit((draft) => {
      const exp = {
        id: uid('exp'),
        title: title.trim(),
        category: category.trim(),
        amount: Number(amount),
        method,
        date: date || todayKarachiISO(),
        vendor: vendor.trim(),
        status: 'Pending',
        approvedBy: null,
        createdBy: req.user.id,
        notes: notes.trim(),
      };
      draft.finance.expenses.push(exp);
      db.appendAudit(draft, { user: req.user, action: 'EXPENSE_SUBMITTED', module: 'Finance', details: `Submitted "${exp.title}" (Rs. ${exp.amount}).` });
      return exp;
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function approveExpense(req, res, next) {
  try {
    const updated = await db.commit((draft) => {
      const exp = draft.finance.expenses.find((e) => e.id === req.params.id);
      if (!exp) throw Object.assign(new Error('Expense not found.'), { statusCode: 404 });
      exp.status = 'Approved';
      exp.approvedBy = req.user.id;
      db.appendAudit(draft, { user: req.user, action: 'EXPENSE_APPROVED', module: 'Finance', details: `Approved "${exp.title}" (Rs. ${exp.amount}).` });
      return exp;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function rejectExpense(req, res, next) {
  try {
    const { reason = '' } = req.body || {};
    const updated = await db.commit((draft) => {
      const exp = draft.finance.expenses.find((e) => e.id === req.params.id);
      if (!exp) throw Object.assign(new Error('Expense not found.'), { statusCode: 404 });
      exp.status = 'Rejected';
      exp.approvedBy = req.user.id;
      if (reason) exp.notes = `${exp.notes ? exp.notes + ' | ' : ''}Rejected: ${reason}`;
      db.appendAudit(draft, { user: req.user, action: 'EXPENSE_REJECTED', module: 'Finance', details: `Rejected "${exp.title}".` });
      return exp;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function saveBudget(req, res, next) {
  try {
    const { month = monthKarachiKey(), category, allocated } = req.body || {};
    if (!hasText(category) || !nonNegativeAmount(allocated)) {
      return res.status(400).json({ success: false, message: 'Category and non-negative amount required.' });
    }
    const saved = await db.commit((draft) => {
      if (!Array.isArray(draft.finance.budgets)) draft.finance.budgets = [];
      let b = draft.finance.budgets.find((x) => x.month === month && x.category === category);
      if (b) b.allocated = Number(allocated);
      else {
        b = { id: uid('bdg'), month, category, allocated: Number(allocated) };
        draft.finance.budgets.push(b);
      }
      return b;
    });
    res.json({ success: true, data: saved });
  } catch (err) {
    next(err);
  }
}
