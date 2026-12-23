import bcrypt from 'bcryptjs';
import { db } from '../../storage/db.js';
import { USER_ROLES } from '../../config/env.js';
import { timestampKarachi, uid } from '../../utils/dateKarachi.js';
import { matchesSearch } from '../../utils/inputCheck.js';
import { fileStorage } from '../../services/fileStorage.js';

export function listRecords(req, res) {
  const { search = '', module = '' } = req.query;
  const state = db.read();
  let deletedStudents = Array.isArray(state.deletedStudents) ? [...state.deletedStudents] : [];
  let deletedUsers = Array.isArray(state.deletedUsers)
    ? state.deletedUsers.map((u) => {
        if (!u.userSnapshot) return u;
        const { passwordHash, ...safeUser } = u.userSnapshot;
        return { ...u, userSnapshot: safeUser };
      })
    : [];
  let auditLogs = Array.isArray(state.auditLogs) ? [...state.auditLogs] : [];

  if (search) {
    const q = String(search).toLowerCase().trim();
    deletedStudents = deletedStudents.filter((r) =>
      matchesSearch(search, r.name, r.admissionNo, r.fatherName, r.phone, r.className)
    );
    deletedUsers = deletedUsers.filter(
      (u) =>
        (u.name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q) ||
        (u.employeeCode || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q)
    );
    auditLogs = auditLogs.filter(
      (a) =>
        (a.details || '').toLowerCase().includes(q) ||
        (a.userName || '').toLowerCase().includes(q) ||
        (a.action || '').toLowerCase().includes(q) ||
        (a.module || '').toLowerCase().includes(q)
    );
  }

  if (module) {
    auditLogs = auditLogs.filter((a) => a.module === module);
  }

  let deletedDocuments = Array.isArray(state.deletedDocuments) ? [...state.deletedDocuments] : [];
  let deletedResultCards = Array.isArray(state.deletedResultCards) ? [...state.deletedResultCards] : [];
  let complaints = Array.isArray(state.complaints) ? [...state.complaints] : [];
  if (search) {
    const q = String(search).toLowerCase().trim();
    deletedDocuments = deletedDocuments.filter(
      (d) =>
        (d.studentName || '').toLowerCase().includes(q) ||
        (d.docTitle || '').toLowerCase().includes(q) ||
        (d.certNo || '').toLowerCase().includes(q)
    );
    deletedResultCards = deletedResultCards.filter(
      (c) =>
        (c.studentName || '').toLowerCase().includes(q) ||
        (c.examName || '').toLowerCase().includes(q) ||
        (c.admissionNo || '').toLowerCase().includes(q)
    );
    complaints = complaints.filter(
      (c) =>
        (c.ticketNo || '').toLowerCase().includes(q) ||
        (c.subject || '').toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q) ||
        (c.submittedByName || '').toLowerCase().includes(q) ||
        (c.recipientName || '').toLowerCase().includes(q)
    );
  }
  complaints.sort((a, b) => (String(a.updatedAt || '') < String(b.updatedAt || '') ? 1 : -1));

  res.json({
    success: true,
    data: {
      deletedStudents,
      deletedUsers,
      deletedDocuments,
      deletedResultCards,
      complaints,
      archivedSessions: Array.isArray(state.archivedSessions) ? state.archivedSessions : [],
      auditLogs: auditLogs.slice(0, 300),
      stats: {
        archivedStudentsCount: (state.deletedStudents || []).length,
        archivedUsersCount: (state.deletedUsers || []).length,
        archivedDocumentsCount: (state.deletedDocuments || []).length,
        archivedResultCardsCount: (state.deletedResultCards || []).length,
        archivedSessionsCount: (state.archivedSessions || []).length,
        complaintsCount: (state.complaints || []).length,
        activeStudentsCount: state.students.filter((s) => s.status === 'Active').length,
        totalAuditCount: (state.auditLogs || []).length,
      },
    },
  });
}

export async function restoreStudent(req, res, next) {
  try {
    const { id } = req.params;
    const restored = await db.commit((draft) => {
      if (!Array.isArray(draft.deletedStudents)) draft.deletedStudents = [];
      const idx = draft.deletedStudents.findIndex((r) => r.id === id);
      if (idx === -1) throw Object.assign(new Error('Archived student record not found.'), { statusCode: 404 });
      const rec = draft.deletedStudents[idx];
      if (draft.students.some((s) => s.admissionNo.toUpperCase() === rec.admissionNo.toUpperCase())) {
        throw Object.assign(new Error(`Admission number ${rec.admissionNo} already exists in active students.`), { statusCode: 409 });
      }
      draft.deletedStudents.splice(idx, 1);
      draft.students.push(rec.studentSnapshot);
      db.appendAudit(draft, {
        user: req.user,
        action: 'STUDENT_RESTORED',
        module: 'Records',
        details: `Restored ${rec.name} (${rec.admissionNo}) from Records Archive.`,
      });
      return rec.studentSnapshot;
    });
    res.json({ success: true, data: restored, message: `${restored.name} restored to active students.` });
  } catch (err) {
    next(err);
  }
}

export async function permanentDeleteStudent(req, res, next) {
  try {
    const { id } = req.params;
    const { password = '' } = req.body || {};
    if (!password) {
      return res.status(400).json({ success: false, message: 'Admin password is required to permanently delete a record.' });
    }
    const state = db.read();
    const adminUser = state.users.find((u) => u.id === req.user.id);
    if (!adminUser || !bcrypt.compareSync(String(password), adminUser.passwordHash)) {
      return res.status(403).json({ success: false, message: 'Incorrect Admin password. Permanent deletion denied.' });
    }

    const removed = await db.commit((draft) => {
      if (!Array.isArray(draft.deletedStudents)) draft.deletedStudents = [];
      const idx = draft.deletedStudents.findIndex((r) => r.id === id);
      if (idx === -1) throw Object.assign(new Error('Archived student record not found.'), { statusCode: 404 });
      const [rec] = draft.deletedStudents.splice(idx, 1);
      db.appendAudit(draft, {
        user: req.user,
        action: 'STUDENT_PERMANENTLY_DELETED',
        module: 'Records',
        details: `Permanently deleted ${rec.name} (${rec.admissionNo}) from Records Archive.`,
      });
      return rec;
    });
    fileStorage.cleanupRemovedMedia(removed.studentSnapshot, null, db.read());
    res.json({ success: true, message: `Permanently deleted record for ${removed.name} (${removed.admissionNo}).` });
  } catch (err) {
    next(err);
  }
}


export async function clearHistory(req, res, next) {
  try {
    const { adminEmail = '', password = '' } = req.body || {};
    if (!adminEmail || !password) {
      return res.status(400).json({ success: false, message: 'Admin ID (Email) and password are required.' });
    }
    const state = db.read();
    const adminUser = state.users.find((u) => u.id === req.user.id);
    if (!adminUser || adminUser.email.toLowerCase() !== String(adminEmail).trim().toLowerCase()) {
      return res.status(403).json({ success: false, message: 'Admin ID (Email) does not match your logged-in Admin account.' });
    }
    if (!bcrypt.compareSync(String(password), adminUser.passwordHash)) {
      return res.status(403).json({ success: false, message: 'Incorrect Admin password. History clear denied.' });
    }
    await db.commit((draft) => {
      draft.auditLogs = [];
      db.appendAudit(draft, {
        user: req.user,
        action: 'HISTORY_CLEARED',
        module: 'Records',
        details: `School audit history cleared by Admin (${adminUser.email}).`,
      });
    });
    res.json({ success: true, message: 'School audit history cleared.' });
  } catch (err) {
    next(err);
  }
}

export function listDocumentLogs(req, res) {
  const { search = '', docType = '', classId = '' } = req.query;
  const state = db.read();
  let logs = Array.isArray(state.documentLogs) ? [...state.documentLogs] : [];
  if (docType) logs = logs.filter((d) => d.docType === docType);
  if (classId) logs = logs.filter((d) => d.classId === classId);
  if (search) {
    const q = String(search).toLowerCase().trim();
    logs = logs.filter(
      (d) =>
        (d.studentName || '').toLowerCase().includes(q) ||
        (d.admissionNo || '').toLowerCase().includes(q) ||
        (d.docTitle || '').toLowerCase().includes(q) ||
        (d.certNo || '').toLowerCase().includes(q)
    );
  }
  res.json({ success: true, data: logs });
}

export async function logDocument(req, res, next) {
  try {
    const { docType, docTitle, certNo = '', studentId, studentName, admissionNo, classId = '', className = '', section = '', certFields = null, invoiceId = '' } = req.body || {};
    if (!docType || !studentId || !studentName) {
      return res.status(400).json({ success: false, message: 'Document type and student details are required.' });
    }
    const created = await db.commit((draft) => {
      if (!Array.isArray(draft.documentLogs)) draft.documentLogs = [];
      const entry = {
        id: uid('doc'),
        docType,
        docTitle: docTitle || docType,
        certNo,
        studentId,
        studentName,
        admissionNo: admissionNo || '',
        classId,
        className,
        section,
        certFields,
        invoiceId,
        issuedBy: req.user.name,
        issuedByRole: req.user.role,
        issuedAt: timestampKarachi(),
      };
      draft.documentLogs.unshift(entry);
      if (draft.documentLogs.length > 500) draft.documentLogs.length = 500;
      db.appendAudit(draft, {
        user: req.user,
        action: 'DOCUMENT_ISSUED',
        module: 'Documents',
        details: `Issued ${entry.docTitle} for ${entry.studentName} (${entry.admissionNo}).`,
      });
      return entry;
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function restoreUser(req, res, next) {
  try {
    const { id } = req.params;
    const restored = await db.commit((draft) => {
      if (!Array.isArray(draft.deletedUsers)) draft.deletedUsers = [];
      const idx = draft.deletedUsers.findIndex((r) => r.id === id);
      if (idx === -1) throw Object.assign(new Error('Archived user record not found.'), { statusCode: 404 });
      const rec = draft.deletedUsers[idx];
      if (draft.users.some((u) => (u.email || '').toLowerCase() === (rec.email || '').toLowerCase())) {
        throw Object.assign(new Error(`Email ${rec.email} already exists in active users.`), { statusCode: 409 });
      }
      draft.deletedUsers.splice(idx, 1);
      draft.users.push(rec.userSnapshot);
      if (rec.staffSnapshot && Array.isArray(draft.staff)) {
        const dupStaff = draft.staff.some(
          (s) => s.id === rec.staffSnapshot.id || (rec.staffSnapshot.employeeCode && s.employeeCode === rec.staffSnapshot.employeeCode)
        );
        if (!dupStaff) draft.staff.push(rec.staffSnapshot);
      }
      db.appendAudit(draft, {
        user: req.user,
        action: 'USER_RESTORED',
        module: 'Records',
        details: `Restored user ${rec.name} (${rec.role}) from Records Archive.`,
      });
      const { passwordHash, ...safeUser } = rec.userSnapshot;
      return safeUser;
    });
    res.json({ success: true, data: restored, message: `${restored.name} restored to active users.` });
  } catch (err) {
    next(err);
  }
}

export async function permanentDeleteUser(req, res, next) {
  try {
    const { id } = req.params;
    const { password = '' } = req.body || {};
    if (!password) {
      return res.status(400).json({ success: false, message: 'Admin password is required to permanently delete a user record.' });
    }
    const state = db.read();
    const adminUser = state.users.find((u) => u.id === req.user.id);
    if (!adminUser || !bcrypt.compareSync(String(password), adminUser.passwordHash)) {
      return res.status(403).json({ success: false, message: 'Incorrect Admin password. Permanent deletion denied.' });
    }
    const removed = await db.commit((draft) => {
      if (!Array.isArray(draft.deletedUsers)) draft.deletedUsers = [];
      const idx = draft.deletedUsers.findIndex((r) => r.id === id);
      if (idx === -1) throw Object.assign(new Error('Archived user record not found.'), { statusCode: 404 });
      const [rec] = draft.deletedUsers.splice(idx, 1);
      db.appendAudit(draft, {
        user: req.user,
        action: 'USER_PERMANENTLY_DELETED',
        module: 'Records',
        details: `Permanently deleted user ${rec.name} (${rec.email}) from Records Archive.`,
      });
      return rec;
    });
    fileStorage.cleanupRemovedMedia(removed.staffSnapshot, null, db.read());
    res.json({ success: true, message: `Permanently deleted user record for ${removed.name}.` });
  } catch (err) {
    next(err);
  }
}


export async function deleteDocumentLog(req, res, next) {
  try {
    const { id } = req.params;
    const removed = await db.commit((draft) => {
      if (!Array.isArray(draft.documentLogs)) draft.documentLogs = [];
      if (!Array.isArray(draft.deletedDocuments)) draft.deletedDocuments = [];
      const idx = draft.documentLogs.findIndex((d) => d.id === id);
      if (idx === -1) throw Object.assign(new Error('Document record not found.'), { statusCode: 404 });
      const [doc] = draft.documentLogs.splice(idx, 1);
      draft.deletedDocuments.unshift({
        ...doc,
        deletedAt: timestampKarachi(),
        deletedBy: req.user.name,
        deletedByRole: req.user.role,
        docSnapshot: doc,
      });
      db.appendAudit(draft, {
        user: req.user,
        action: 'DOCUMENT_LOG_ARCHIVED',
        module: 'Documents',
        details: `Archived issued document ${doc.docTitle} (${doc.certNo || doc.studentName}).`,
      });
      return doc;
    });
    res.json({ success: true, message: `Moved "${removed.docTitle}" record to Records Archive.` });
  } catch (err) {
    next(err);
  }
}

export async function clearDocumentLogs(req, res, next) {
  try {
    const count = await db.commit((draft) => {
      if (!Array.isArray(draft.documentLogs)) draft.documentLogs = [];
      if (!Array.isArray(draft.deletedDocuments)) draft.deletedDocuments = [];
      const n = draft.documentLogs.length;
      if (n === 0) return 0;
      const now = timestampKarachi();
      const archived = draft.documentLogs.map((doc) => ({
        ...doc,
        deletedAt: now,
        deletedBy: req.user.name,
        deletedByRole: req.user.role,
        docSnapshot: doc,
      }));
      draft.deletedDocuments.unshift(...archived);
      draft.documentLogs = [];
      db.appendAudit(draft, {
        user: req.user,
        action: 'DOCUMENT_LOGS_CLEARED',
        module: 'Documents',
        details: `Cleared ${n} issued document record(s) into Records Archive.`,
      });
      return n;
    });
    res.json({ success: true, message: count ? `Moved ${count} document record(s) to Records Archive.` : 'No document records to clear.' });
  } catch (err) {
    next(err);
  }
}

export async function restoreDocumentLog(req, res, next) {
  try {
    const { id } = req.params;
    const restored = await db.commit((draft) => {
      if (!Array.isArray(draft.deletedDocuments)) draft.deletedDocuments = [];
      if (!Array.isArray(draft.documentLogs)) draft.documentLogs = [];
      const idx = draft.deletedDocuments.findIndex((d) => d.id === id);
      if (idx === -1) throw Object.assign(new Error('Archived document record not found.'), { statusCode: 404 });
      const [rec] = draft.deletedDocuments.splice(idx, 1);
      const snap = rec.docSnapshot || rec;
      draft.documentLogs.unshift(snap);
      db.appendAudit(draft, {
        user: req.user,
        action: 'DOCUMENT_LOG_RESTORED',
        module: 'Records',
        details: `Restored document ${snap.docTitle} for ${snap.studentName}.`,
      });
      return snap;
    });
    res.json({ success: true, data: restored, message: `Restored "${restored.docTitle}" to Issued Documents.` });
  } catch (err) {
    next(err);
  }
}

export async function permanentDeleteDocumentLog(req, res, next) {
  try {
    const { id } = req.params;
    const removed = await db.commit((draft) => {
      if (!Array.isArray(draft.deletedDocuments)) draft.deletedDocuments = [];
      const idx = draft.deletedDocuments.findIndex((d) => d.id === id);
      if (idx === -1) throw Object.assign(new Error('Archived document record not found.'), { statusCode: 404 });
      const [rec] = draft.deletedDocuments.splice(idx, 1);
      db.appendAudit(draft, {
        user: req.user,
        action: 'DOCUMENT_LOG_PERMANENTLY_DELETED',
        module: 'Documents',
        details: `Permanently deleted document record ${rec.docTitle} for ${rec.studentName}.`,
      });
      return rec;
    });
    res.json({ success: true, message: `Permanently deleted "${removed.docTitle}".` });
  } catch (err) {
    next(err);
  }
}

export function listResultCards(req, res) {
  const { examId = '', search = '' } = req.query;
  const state = db.read();
  let cards = Array.isArray(state.savedResultCards) ? [...state.savedResultCards] : (Array.isArray(state.resultCards) ? [...state.resultCards] : []);
  if (req.user.role === USER_ROLES.TEACHER) {
    const stf = (state.staff || []).find(
      (st) => st.id === req.user.staffId || (st.email && st.email.toLowerCase() === (req.user.email || '').toLowerCase())
    );
    const staffId = stf?.id || req.user.staffId || '';
    const inchargePairs = [];
    for (const c of state.classes || []) {
      for (const [sec, tid] of Object.entries(c.sectionTeachers || {})) {
        if (tid === staffId) inchargePairs.push({ classId: c.id, section: sec });
      }
    }
    cards = cards.filter((card) => inchargePairs.some((p) => p.classId === card.classId && p.section === card.section));
  }
  if (examId) cards = cards.filter((c) => c.examId === examId);
  if (search) {
    const q = String(search).toLowerCase().trim();
    cards = cards.filter(
      (c) =>
        (c.studentName || '').toLowerCase().includes(q) ||
        (c.admissionNo || '').toLowerCase().includes(q) ||
        (c.examName || '').toLowerCase().includes(q)
    );
  }
  res.json({ success: true, data: cards });
}

export async function saveResultCard(req, res, next) {
  try {
    const b = req.body || {};
    if (!b.examId || !b.studentId || !b.studentName) {
      return res.status(400).json({ success: false, message: 'Exam and student details are required to save Result Card.' });
    }
    const created = await db.commit((draft) => {
      if (!Array.isArray(draft.savedResultCards)) draft.savedResultCards = [];
      const entry = {
        id: uid('rcard'),
        examId: b.examId,
        examName: b.examName || '',
        studentId: b.studentId,
        studentName: b.studentName,
        admissionNo: b.admissionNo || '',
        fatherName: b.fatherName || '',
        classId: b.classId || '',
        className: b.className || '',
        section: b.section || '',
        totalObtained: Number(b.totalObtained) || 0,
        totalMax: Number(b.totalMax) || 0,
        percentage: Number(b.percentage) || 0,
        grade: b.grade || '',
        resultStatus: b.resultStatus || 'Pass',
        cardSnapshot: b.cardSnapshot || null,
        savedBy: req.user.name,
        savedByRole: req.user.role,
        savedAt: timestampKarachi(),
      };
      // Replace existing card for same examId + studentId to keep latest clean, or keep history
      const existingIdx = draft.savedResultCards.findIndex((c) => c.examId === entry.examId && c.studentId === entry.studentId);
      if (existingIdx !== -1) {
        draft.savedResultCards.splice(existingIdx, 1);
      }
      draft.savedResultCards.unshift(entry);
      if (draft.savedResultCards.length > 1000) draft.savedResultCards.length = 1000;
      db.appendAudit(draft, {
        user: req.user,
        action: 'RESULT_CARD_SAVED',
        module: 'Examinations',
        details: `Saved Result Card for ${entry.studentName} (${entry.admissionNo}) — ${entry.examName}.`,
      });
      return entry;
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function deleteResultCard(req, res, next) {
  try {
    const { id } = req.params;
    const { password = '' } = req.body || {};
    const state = db.read();

    // Admin has full access without needing any password/approval; Principal & Office Staff require Principal password
    if (req.user.role !== USER_ROLES.ADMIN) {
      if (!password) {
        return res.status(400).json({ success: false, message: 'Principal password is required to delete a saved Result Card.' });
      }
      const principals = (state.users || []).filter((u) => u.role === USER_ROLES.PRINCIPAL && u.status !== 'Inactive');
      const validPrincipal = principals.some((p) => p.passwordHash && bcrypt.compareSync(String(password), p.passwordHash));
      if (!validPrincipal) {
        return res.status(403).json({ success: false, message: 'Incorrect Principal password. Deletion denied.' });
      }
    }

    const removed = await db.commit((draft) => {
      if (!Array.isArray(draft.savedResultCards)) draft.savedResultCards = [];
      if (!Array.isArray(draft.deletedResultCards)) draft.deletedResultCards = [];
      const idx = draft.savedResultCards.findIndex((c) => c.id === id);
      if (idx === -1) throw Object.assign(new Error('Saved Result Card not found.'), { statusCode: 404 });
      const [card] = draft.savedResultCards.splice(idx, 1);
      draft.deletedResultCards.unshift({
        ...card,
        deletedAt: timestampKarachi(),
        deletedBy: req.user.name,
        deletedByRole: req.user.role,
        cardRecord: card,
      });
      db.appendAudit(draft, {
        user: req.user,
        action: 'RESULT_CARD_ARCHIVED',
        module: 'Examinations',
        details: `Archived Result Card for ${card.studentName} (${card.examName}) by ${req.user.name}.`,
      });
      return card;
    });
    res.json({ success: true, message: `Result Card for ${removed.studentName} moved to Records Archive.` });
  } catch (err) {
    next(err);
  }
}

export async function restoreResultCard(req, res, next) {
  try {
    const { id } = req.params;
    const restored = await db.commit((draft) => {
      if (!Array.isArray(draft.deletedResultCards)) draft.deletedResultCards = [];
      if (!Array.isArray(draft.savedResultCards)) draft.savedResultCards = [];
      const idx = draft.deletedResultCards.findIndex((c) => c.id === id);
      if (idx === -1) throw Object.assign(new Error('Archived Result Card not found.'), { statusCode: 404 });
      const [rec] = draft.deletedResultCards.splice(idx, 1);
      const snap = rec.cardRecord || rec;
      draft.savedResultCards.unshift(snap);
      db.appendAudit(draft, {
        user: req.user,
        action: 'RESULT_CARD_RESTORED',
        module: 'Records',
        details: `Restored Result Card for ${snap.studentName} (${snap.examName}).`,
      });
      return snap;
    });
    res.json({ success: true, data: restored, message: `Restored Result Card for ${restored.studentName}.` });
  } catch (err) {
    next(err);
  }
}

export async function permanentDeleteResultCard(req, res, next) {
  try {
    const { id } = req.params;
    const removed = await db.commit((draft) => {
      if (!Array.isArray(draft.deletedResultCards)) draft.deletedResultCards = [];
      const idx = draft.deletedResultCards.findIndex((c) => c.id === id);
      if (idx === -1) throw Object.assign(new Error('Archived Result Card not found.'), { statusCode: 404 });
      const [rec] = draft.deletedResultCards.splice(idx, 1);
      db.appendAudit(draft, {
        user: req.user,
        action: 'RESULT_CARD_PERMANENTLY_DELETED',
        module: 'Records',
        details: `Permanently deleted Result Card for ${rec.studentName} (${rec.examName}).`,
      });
      return rec;
    });
    res.json({ success: true, message: `Permanently deleted Result Card for ${removed.studentName}.` });
  } catch (err) {
    next(err);
  }
}
