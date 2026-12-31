import { PAYMENT_CHANNELS_PK } from '../../config/env.js';
import { db } from '../../storage/db.js';
import { monthKarachiKey, timestampKarachi, todayKarachiISO, uid } from '../../utils/dateKarachi.js';
import { ensureMonthlyAutomation } from '../../services/monthlyAutomation.js';
import { hasText, nonNegativeAmount, positiveAmount } from '../../utils/inputCheck.js';

export function listStructures(req, res) {
  const state = db.read();
  const classNames = Object.fromEntries(state.classes.map((c) => [c.id, c.name]));
  res.json({
    success: true,
    data: state.feeStructures.map((fs) => ({ ...fs, className: classNames[fs.classId] || fs.classId })),
  });
}

export async function updateStructure(req, res, next) {
  try {
    const { tuitionFee, admissionFee, examFee, labFee, sportsFee } = req.body || {};
    if (
      !nonNegativeAmount(tuitionFee) ||
      !nonNegativeAmount(admissionFee) ||
      !nonNegativeAmount(examFee) ||
      !nonNegativeAmount(labFee) ||
      !nonNegativeAmount(sportsFee)
    ) {
      return res.status(400).json({ success: false, message: 'Fee amounts must be 0 or greater.' });
    }
    const updated = await db.commit((draft) => {
      let target = draft.feeStructures.find((f) => f.classId === req.params.classId);
      if (!target) {
        target = { id: uid('fs'), classId: req.params.classId };
        draft.feeStructures.push(target);
      }
      Object.assign(target, {
        tuitionFee: Number(tuitionFee),
        admissionFee: Number(admissionFee),
        examFee: Number(examFee),
        labFee: Number(labFee),
        sportsFee: Number(sportsFee),
      });
      const cls = draft.classes.find((c) => c.id === req.params.classId);
      if (cls) cls.monthlyFee = Number(tuitionFee);
      return target;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export function listInvoices(req, res) {
  const { month = '', status = '', classId = '', section = '', search = '' } = req.query;
  const state = db.read();
  const stdMap = Object.fromEntries(state.students.map((s) => [s.id, s]));
  const clsMap = Object.fromEntries(state.classes.map((c) => [c.id, c.name]));

  let list = state.feeInvoices
    .filter((inv) => Boolean(stdMap[inv.studentId]))
    .map((inv) => {
      const s = stdMap[inv.studentId];
      return {
        ...inv,
        studentName: s.name,
        admissionNo: s.admissionNo || '',
        phone: s.phone || '',
        address: s.address || '',
        fatherName: s.fatherName || '',
        section: s.section || '',
        className: clsMap[inv.classId] || inv.classId,
      };
    });
  if (month) list = list.filter((i) => i.month === month);
  if (status) list = list.filter((i) => i.status === status);
  if (classId) list = list.filter((i) => i.classId === classId);
  if (section) list = list.filter((i) => i.section === section);
  if (search) {
    const q = String(search).toLowerCase().trim();
    list = list.filter(
      (i) => i.invoiceNo.toLowerCase().includes(q) || i.studentName.toLowerCase().includes(q) || i.admissionNo.toLowerCase().includes(q)
    );
  }
  list.sort((a, b) => (a.invoiceNo < b.invoiceNo ? 1 : -1));
  res.json({ success: true, data: list });
}

export async function createInvoice(req, res, next) {
  try {
    const { studentId, month, dueDate, items, discount = 0, arrears = 0 } = req.body || {};
    if (!hasText(studentId) || !hasText(month) || !Array.isArray(items) || !items.length) {
      return res.status(400).json({ success: false, message: 'Student, month, and fee items are required.' });
    }
    const state = db.read();
    const student = state.students.find((s) => s.id === studentId);
    if (!student) return res.status(404).json({ success: false, message: 'Student not found.' });
    const dupInv = state.feeInvoices.find((i) => i.studentId === studentId && i.month === month);
    if (dupInv) {
      return res.status(409).json({
        success: false,
        message: `Fee challan for ${student.name} (${month}) is already generated (${dupInv.invoiceNo}). Please edit the existing challan instead.`,
      });
    }

    const gross = items.reduce((s, i) => s + Math.max(0, Number(i.amount) || 0), 0);
    const totalAmount = Math.max(0, gross - Math.max(0, Number(discount) || 0) + Math.max(0, Number(arrears) || 0));
    if (totalAmount <= 0) return res.status(400).json({ success: false, message: 'Total amount must exceed Rs. 0.' });

    const created = await db.commit((draft) => {
      const seq = draft.meta.nextInvoiceSeq || 2001;
      draft.meta.nextInvoiceSeq = seq + 1;
      const inv = {
        id: uid('inv'),
        invoiceNo: `INV-${todayKarachiISO().slice(0,4)}-${seq}`,
        studentId,
        classId: student.classId,
        month,
        dueDate: dueDate || `${month}-10`,
        items: items.map((i) => ({ title: String(i.title).trim(), amount: Number(i.amount) || 0 })),
        grossAmount: gross,
        discount: Math.max(0, Number(discount) || 0),
        arrears: Math.max(0, Number(arrears) || 0),
        totalAmount,
        paidAmount: 0,
        balance: totalAmount,
        status: 'Unpaid',
        createdAt: todayKarachiISO(),
      };
      draft.feeInvoices.push(inv);
      db.appendAudit(draft, {
        user: req.user,
        action: 'INVOICE_CREATED',
        module: 'Fees',
        details: `Created ${inv.invoiceNo} for ${student.name} (Rs. ${inv.totalAmount}).`,
      });
      return inv;
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function generateMonthly(req, res, next) {
  try {
    const { month = monthKarachiKey(), classId = '' } = req.body || {};
    const state = db.read();
    const targets = state.students.filter((s) => s.status === 'Active' && (!classId || s.classId === classId));
    if (!targets.length) return res.status(400).json({ success: false, message: 'No active students found.' });

    const result = await db.commit((draft) => {
      let generated = 0;
      let skipped = 0;
      for (const s of targets) {
        if (draft.feeInvoices.some((i) => i.studentId === s.id && i.month === month)) {
          skipped++;
          continue;
        }
        const fs = draft.feeStructures.find((f) => f.classId === s.classId);
        const tuition = fs ? fs.tuitionFee : 6000;
        const lab = fs && fs.labFee > 0 ? fs.labFee : 0;
        const items = [{ title: 'Monthly Tuition Fee', amount: tuition }];
        if (lab > 0) items.push({ title: 'Lab / Computer Fee', amount: lab });
        const gross = tuition + lab;
        const disc = Math.min(gross, Number(s.monthlyDiscount) || 0);
        const total = Math.max(0, gross - disc);
        const seq = draft.meta.nextInvoiceSeq || 2001;
        draft.meta.nextInvoiceSeq = seq + 1;
        draft.feeInvoices.push({
          id: uid('inv'),
          invoiceNo: `INV-${todayKarachiISO().slice(0,4)}-${seq}`,
          studentId: s.id,
          classId: s.classId,
          month,
          dueDate: `${month}-10`,
          items,
          grossAmount: gross,
          discount: disc,
          arrears: 0,
          totalAmount: total,
          paidAmount: 0,
          balance: total,
          status: 'Unpaid',
          createdAt: todayKarachiISO(),
          autoGenerated: false,
        });
        generated++;
      }
      db.appendAudit(draft, {
        user: req.user,
        action: 'BULK_INVOICES_GENERATED',
        module: 'Fees',
        details: `Generated ${generated} invoices for ${month} (${skipped} skipped).`,
      });
      draft.meta.lastAutoBillingMonth = month;
      return { generated, skipped, month };
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export function listPayments(req, res) {
  const state = db.read();
  const stdMap = Object.fromEntries(state.students.map((s) => [s.id, s]));
  const invMap = Object.fromEntries(state.feeInvoices.map((i) => [i.id, i]));
  const rows = state.feePayments
    .filter((p) => Boolean(stdMap[p.studentId]))
    .map((p) => ({
      ...p,
      studentName: stdMap[p.studentId].name,
      admissionNo: stdMap[p.studentId].admissionNo || '',
      invoiceNo: invMap[p.invoiceId]?.invoiceNo || '',
    }));
  res.json({ success: true, data: [...rows].reverse() });
}

export async function collectPayment(req, res, next) {
  try {
    const { invoiceId, amount, method = 'Cash', referenceNo = '', paymentDate, notes = '' } = req.body || {};
    if (!hasText(invoiceId) || !positiveAmount(amount) || !PAYMENT_CHANNELS_PK.includes(method)) {
      return res.status(400).json({ success: false, message: 'Valid invoice, positive amount, and Pakistani payment method required.' });
    }
    const payAmt = Number(amount);

    const result = await db.commit((draft) => {
      const inv = draft.feeInvoices.find((i) => i.id === invoiceId);
      if (!inv) throw Object.assign(new Error('Invoice not found.'), { statusCode: 404 });
      if (payAmt > inv.balance) {
        throw Object.assign(new Error(`Amount exceeds remaining balance (Rs. ${inv.balance}).`), { statusCode: 400 });
      }
      const seq = draft.meta.nextReceiptSeq || 7001;
      draft.meta.nextReceiptSeq = seq + 1;
      const payment = {
        id: uid('pay'),
        receiptNo: `RCP-${todayKarachiISO().slice(0,4)}-${seq}`,
        invoiceId: inv.id,
        studentId: inv.studentId,
        amount: payAmt,
        method,
        referenceNo: referenceNo.trim(),
        paymentDate: paymentDate || todayKarachiISO(),
        receivedBy: req.user.id,
        type: 'Payment',
        notes: notes.trim(),
        createdAt: timestampKarachi(),
      };
      draft.feePayments.push(payment);
      inv.paidAmount += payAmt;
      inv.balance = Math.max(0, inv.totalAmount - inv.paidAmount);
      inv.status = inv.balance === 0 ? 'Paid' : 'Partial';
      db.appendAudit(draft, {
        user: req.user,
        action: 'FEE_PAYMENT_COLLECTED',
        module: 'Fees',
        details: `Collected Rs. ${payAmt} (${method}) on ${inv.invoiceNo}. Receipt: ${payment.receiptNo}.`,
      });
      return { payment, invoice: inv };
    });
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function recordRefund(req, res, next) {
  try {
    const { invoiceId, amount, method = 'Cash', reason } = req.body || {};
    if (!hasText(invoiceId) || !positiveAmount(amount) || !hasText(reason) || !PAYMENT_CHANNELS_PK.includes(method)) {
      return res.status(400).json({ success: false, message: 'Invoice, positive amount, valid payment method, and reason are required.' });
    }
    const amt = Number(amount);

    const result = await db.commit((draft) => {
      const inv = draft.feeInvoices.find((i) => i.id === invoiceId);
      if (!inv) throw Object.assign(new Error('Invoice not found.'), { statusCode: 404 });
      if (amt > inv.paidAmount) {
        throw Object.assign(new Error(`Refund cannot exceed paid amount (Rs. ${inv.paidAmount}).`), { statusCode: 400 });
      }
      const seq = draft.meta.nextReceiptSeq || 7001;
      draft.meta.nextReceiptSeq = seq + 1;
      const refund = {
        id: uid('ref'),
        receiptNo: `REV-${todayKarachiISO().slice(0,4)}-${seq}`,
        invoiceId: inv.id,
        studentId: inv.studentId,
        amount: -amt,
        method,
        referenceNo: '',
        paymentDate: todayKarachiISO(),
        receivedBy: req.user.id,
        type: 'Refund',
        notes: reason.trim(),
        createdAt: timestampKarachi(),
      };
      draft.feePayments.push(refund);
      inv.paidAmount = Math.max(0, inv.paidAmount - amt);
      inv.balance = inv.totalAmount - inv.paidAmount;
      inv.status = inv.paidAmount === 0 ? 'Unpaid' : inv.balance === 0 ? 'Paid' : 'Partial';
      db.appendAudit(draft, {
        user: req.user,
        action: 'FEE_REFUND_RECORDED',
        module: 'Fees',
        details: `Reversed/refunded Rs. ${amt} on ${inv.invoiceNo}. Reason: ${reason}`,
      });
      return { refund, invoice: inv };
    });
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function updateInvoice(req, res, next) {
  try {
    const { id } = req.params;
    const { month, dueDate, items, discount = 0, arrears = 0 } = req.body || {};
    const state = db.read();
    const existing = state.feeInvoices.find((i) => i.id === id);
    if (!existing) return res.status(404).json({ success: false, message: 'Challan not found.' });
    if (!Array.isArray(items) || !items.length) {
      return res.status(400).json({ success: false, message: 'At least one fee item is required.' });
    }
    const nextMonth = hasText(month) ? month.trim() : existing.month;
    if (nextMonth !== existing.month) {
      const dup = state.feeInvoices.find((i) => i.id !== id && i.studentId === existing.studentId && i.month === nextMonth);
      if (dup) {
        return res.status(409).json({
          success: false,
          message: `A fee challan for ${nextMonth} already exists for this student (${dup.invoiceNo}).`,
        });
      }
    }
    const gross = items.reduce((s, i) => s + Math.max(0, Number(i.amount) || 0), 0);
    const disc = Math.max(0, Number(discount) || 0);
    const arr = Math.max(0, Number(arrears) || 0);
    const totalAmount = Math.max(0, gross - disc + arr);
    if (totalAmount <= 0) return res.status(400).json({ success: false, message: 'Total amount must exceed Rs. 0.' });
    if (totalAmount < existing.paidAmount) {
      return res.status(400).json({
        success: false,
        message: `Total amount (Rs. ${totalAmount}) cannot be less than already paid amount (Rs. ${existing.paidAmount}).`,
      });
    }

    const updated = await db.commit((draft) => {
      const inv = draft.feeInvoices.find((i) => i.id === id);
      inv.month = nextMonth;
      inv.dueDate = dueDate || inv.dueDate;
      inv.items = items.map((i) => ({ title: String(i.title || '').trim() || 'Fee Item', amount: Math.max(0, Number(i.amount) || 0) }));
      inv.grossAmount = gross;
      inv.discount = disc;
      inv.arrears = arr;
      inv.totalAmount = totalAmount;
      inv.balance = Math.max(0, totalAmount - inv.paidAmount);
      inv.status = inv.balance === 0 ? 'Paid' : inv.paidAmount > 0 ? 'Partial' : 'Unpaid';
      db.appendAudit(draft, {
        user: req.user,
        action: 'INVOICE_UPDATED',
        module: 'Fees',
        details: `Updated ${inv.invoiceNo} (${inv.month}) total to Rs. ${inv.totalAmount}.`,
      });
      return inv;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteInvoice(req, res, next) {
  try {
    const { id } = req.params;
    const state = db.read();
    const existing = state.feeInvoices.find((i) => i.id === id);
    if (!existing) return res.status(404).json({ success: false, message: 'Challan not found.' });
    if (existing.paidAmount > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete ${existing.invoiceNo} because Rs. ${existing.paidAmount} has already been paid. Record a refund first.`,
      });
    }
    const removed = await db.commit((draft) => {
      const idx = draft.feeInvoices.findIndex((i) => i.id === id);
      if (idx === -1) throw Object.assign(new Error('Challan not found.'), { statusCode: 404 });
      const [inv] = draft.feeInvoices.splice(idx, 1);
      db.appendAudit(draft, {
        user: req.user,
        action: 'INVOICE_DELETED',
        module: 'Fees',
        details: `Deleted unpaid fee challan ${inv.invoiceNo} (${inv.month}).`,
      });
      return inv;
    });
    res.json({ success: true, data: removed, message: `Deleted fee challan ${removed.invoiceNo}.` });
  } catch (err) {
    next(err);
  }
}
