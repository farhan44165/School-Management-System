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

export async function updateIncome(req, res, next) {
  try {
    const { title, category, amount, method, date, notes } = req.body || {};
    const updated = await db.commit((draft) => {
      const inc = draft.finance.incomes.find((i) => i.id === req.params.id);
      if (!inc) throw Object.assign(new Error('Income record not found.'), { statusCode: 404 });

      const nextTitle = title !== undefined ? String(title).trim() : inc.title;
      const nextAmount = amount !== undefined ? Number(amount) : inc.amount;
      const nextMethod = method !== undefined ? String(method).trim() : inc.method;
      if (!hasText(nextTitle) || !positiveAmount(nextAmount) || !PAYMENT_CHANNELS_PK.includes(nextMethod)) {
        throw Object.assign(new Error('Title, positive amount, and valid payment method are required.'), { statusCode: 400 });
      }
      inc.title = nextTitle;
      inc.category = category !== undefined ? String(category).trim() : inc.category;
      inc.amount = nextAmount;
      inc.method = nextMethod;
      if (hasText(date)) inc.date = String(date).trim();
      if (notes !== undefined) inc.notes = String(notes).trim();

      db.appendAudit(draft, { user: req.user, action: 'INCOME_UPDATED', module: 'Finance', details: `Updated income "${inc.title}" (Rs. ${inc.amount}).` });
      return inc;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteIncome(req, res, next) {
  try {
    await db.commit((draft) => {
      const idx = draft.finance.incomes.findIndex((i) => i.id === req.params.id);
      if (idx === -1) throw Object.assign(new Error('Income record not found.'), { statusCode: 404 });
      const [removed] = draft.finance.incomes.splice(idx, 1);
      db.appendAudit(draft, { user: req.user, action: 'INCOME_DELETED', module: 'Finance', details: `Deleted income "${removed.title}" (Rs. ${removed.amount}).` });
    });
    res.json({ success: true, message: 'Income deleted.' });
  } catch (err) {
    next(err);
  }
}

export async function bulkDeleteIncomes(req, res, next) {
  try {
    const { ids = [], all = false } = req.body || {};
    const count = await db.commit((draft) => {
      if (all) {
        const n = draft.finance.incomes.length;
        draft.finance.incomes = [];
        if (n > 0) db.appendAudit(draft, { user: req.user, action: 'INCOMES_CLEARED', module: 'Finance', details: `Cleared all ${n} income record(s).` });
        return n;
      }
      if (!Array.isArray(ids) || !ids.length) {
        throw Object.assign(new Error('Select at least one income record to delete.'), { statusCode: 400 });
      }
      const idSet = new Set(ids);
      const before = draft.finance.incomes.length;
      draft.finance.incomes = draft.finance.incomes.filter((i) => !idSet.has(i.id));
      const removed = before - draft.finance.incomes.length;
      if (removed > 0) db.appendAudit(draft, { user: req.user, action: 'INCOMES_BULK_DELETED', module: 'Finance', details: `Deleted ${removed} selected income record(s).` });
      return removed;
    });
    res.json({ success: true, deletedCount: count, message: `${count} income record(s) deleted.` });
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

export async function updateExpense(req, res, next) {
  try {
    const { title, category, amount, method, date, vendor, notes } = req.body || {};
    const updated = await db.commit((draft) => {
      const exp = draft.finance.expenses.find((e) => e.id === req.params.id);
      if (!exp) throw Object.assign(new Error('Expense not found.'), { statusCode: 404 });
      if (req.user.role === 'Office Staff' && exp.status !== 'Pending') {
        throw Object.assign(new Error('Only Principal or School Admin can edit processed expenses.'), { statusCode: 403 });
      }

      const nextTitle = title !== undefined ? String(title).trim() : exp.title;
      const nextCategory = category !== undefined ? String(category).trim() : exp.category;
      const nextAmount = amount !== undefined ? Number(amount) : exp.amount;
      const nextMethod = method !== undefined ? String(method).trim() : exp.method;
      if (!hasText(nextTitle) || !hasText(nextCategory) || !positiveAmount(nextAmount)) {
        throw Object.assign(new Error('Title, category, and positive amount are required.'), { statusCode: 400 });
      }
      if (!PAYMENT_CHANNELS_PK.includes(nextMethod)) {
        throw Object.assign(new Error('Invalid payment method.'), { statusCode: 400 });
      }

      exp.title = nextTitle;
      exp.category = nextCategory;
      exp.amount = nextAmount;
      exp.method = nextMethod;
      if (hasText(date)) exp.date = String(date).trim();
      if (vendor !== undefined) exp.vendor = String(vendor).trim();
      if (notes !== undefined) exp.notes = String(notes).trim();

      db.appendAudit(draft, { user: req.user, action: 'EXPENSE_UPDATED', module: 'Finance', details: `Updated expense "${exp.title}" (Rs. ${exp.amount}).` });
      return exp;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteExpense(req, res, next) {
  try {
    await db.commit((draft) => {
      const idx = draft.finance.expenses.findIndex((e) => e.id === req.params.id);
      if (idx === -1) throw Object.assign(new Error('Expense not found.'), { statusCode: 404 });
      const [removed] = draft.finance.expenses.splice(idx, 1);
      db.appendAudit(draft, { user: req.user, action: 'EXPENSE_DELETED', module: 'Finance', details: `Deleted expense "${removed.title}" (Rs. ${removed.amount}).` });
    });
    res.json({ success: true, message: 'Expense deleted.' });
  } catch (err) {
    next(err);
  }
}

export async function bulkDeleteExpenses(req, res, next) {
  try {
    const { ids = [], all = false } = req.body || {};
    const count = await db.commit((draft) => {
      if (all) {
        const n = draft.finance.expenses.length;
        draft.finance.expenses = [];
        if (n > 0) db.appendAudit(draft, { user: req.user, action: 'EXPENSES_CLEARED', module: 'Finance', details: `Cleared all ${n} expense record(s).` });
        return n;
      }
      if (!Array.isArray(ids) || !ids.length) {
        throw Object.assign(new Error('Select at least one expense to delete.'), { statusCode: 400 });
      }
      const idSet = new Set(ids);
      const before = draft.finance.expenses.length;
      draft.finance.expenses = draft.finance.expenses.filter((e) => !idSet.has(e.id));
      const removed = before - draft.finance.expenses.length;
      if (removed > 0) db.appendAudit(draft, { user: req.user, action: 'EXPENSES_BULK_DELETED', module: 'Finance', details: `Deleted ${removed} selected expense record(s).` });
      return removed;
    });
    res.json({ success: true, deletedCount: count, message: `${count} expense(s) deleted.` });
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
