import { PROVINCES_PK, STUDENT_STATES, USER_ROLES } from '../../config/env.js';
import { db } from '../../storage/db.js';
import { timestampKarachi, todayKarachiISO, uid } from '../../utils/dateKarachi.js';
import { hasText, matchesSearch, nonNegativeAmount, validCity, validCnic, validPakPhone, validPersonName } from '../../utils/inputCheck.js';
import { compareByRollNo, computeNextRollNo, isRollNoTaken } from '../../utils/rollNo.js';
import { fileStorage } from '../../services/fileStorage.js';

const nextAdmFormat = (seq) => `IPG-${todayKarachiISO().slice(0, 4)}-${String(seq).padStart(3, '0')}`;

function computeNextSeq(state) {
  const yr = todayKarachiISO().slice(0, 4);
  const prefix = `IPG-${yr}-`;
  let maxSeq = (state.meta?.nextAdmissionSeq || 1) - 1;
  const all = [...(state.students || []), ...(state.deletedStudents || [])];
  for (const s of all) {
    const adm = String(s.admissionNo || '').toUpperCase();
    if (adm.startsWith(prefix)) {
      const n = parseInt(adm.slice(prefix.length), 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return maxSeq + 1;
}

const normText = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
const normCnic = (v) => String(v || '').replace(/\D/g, '');

function findDuplicateIdentity(state, { name, fatherName, fatherCnic }, excludeId = null) {
  const nName = normText(name);
  const nFather = normText(fatherName);
  const nCnic = normCnic(fatherCnic);
  return (state.students || []).find((s) => {
    if (excludeId && s.id === excludeId) return false;
    if (normText(s.name) !== nName || normText(s.fatherName) !== nFather) return false;
    const sCnic = normCnic(s.fatherCnic);
    if (nCnic && sCnic) return sCnic === nCnic;
    if (!nCnic && !sCnic) return true;
    return false;
  });
}

export function previewNextAdmissionNo(req, res) {
  const seq = computeNextSeq(db.read());
  res.json({ success: true, admissionNo: nextAdmFormat(seq) });
}

export function previewNextRollNo(req, res) {
  const { classId = '', section = 'A' } = req.query;
  const state = db.read();
  const rollNo = classId ? computeNextRollNo(state.students || [], classId, section || 'A') : 1;
  res.json({ success: true, rollNo });
}

export function listStudents(req, res) {
  const { search = '', classId = '', section = '', status = '', province = '', sortBy = 'admissionNo', sortDir = 'asc', recent = '', page = 1, limit = 20 } = req.query;
  const state = db.read();
  const classNames = Object.fromEntries(state.classes.map((c) => [c.id, c.name]));

  let rows = state.students.map((s) => ({ ...s, className: classNames[s.classId] || s.classId }));
  if (req.user.role === USER_ROLES.TEACHER) {
    const stf = state.staff.find((st) => st.id === req.user.staffId || (st.email && st.email.toLowerCase() === (req.user.email || '').toLowerCase()));
    const staffId = stf?.id || req.user.staffId || '';
    const inchargePairs = [];
    for (const c of state.classes || []) {
      for (const [sec, tid] of Object.entries(c.sectionTeachers || {})) {
        if (tid === staffId) inchargePairs.push({ classId: c.id, section: sec });
      }
    }
    if (inchargePairs.length > 0) {
      rows = rows.filter((s) => inchargePairs.some((p) => p.classId === s.classId && p.section === s.section));
    } else {
      rows = [];
    }
  }
  if (search) {
    rows = rows.filter((s) => matchesSearch(search, s.name, s.admissionNo, String(s.rollNo || ''), s.fatherName, s.phone));
  }
  if (classId) rows = rows.filter((s) => s.classId === classId);
  if (section) rows = rows.filter((s) => s.section === section);
  if (status) rows = rows.filter((s) => s.status === status);
  if (province) rows = rows.filter((s) => s.province === province);

  if (recent === 'true' || recent === '1') {
    rows.sort((a, b) => {
      const dA = String(a.admissionDate || '');
      const dB = String(b.admissionDate || '');
      if (dA !== dB) return dB.localeCompare(dA);
      return String(b.id || '').localeCompare(String(a.id || ''));
    });
  } else if (sortBy === 'rollNo') {
    rows.sort((a, b) => (sortDir === 'desc' ? -compareByRollNo(a, b) : compareByRollNo(a, b)));
  } else {
    rows.sort((a, b) => {
      const x = String(a[sortBy] || '').toLowerCase();
      const y = String(b[sortBy] || '').toLowerCase();
      return sortDir === 'desc' ? (x < y ? 1 : x > y ? -1 : 0) : (x < y ? -1 : x > y ? 1 : 0);
    });
  }

  const p = Math.max(1, Number(page) || 1);
  const lim = Math.min(2000, Math.max(1, Number(limit) || 20));
  const total = rows.length;
  res.json({
    success: true,
    data: rows.slice((p - 1) * lim, p * lim),
    pagination: { total, page: p, limit: lim, totalPages: Math.max(1, Math.ceil(total / lim)) },
  });
}

export function getStudent(req, res) {
  const state = db.read();
  const student = state.students.find((s) => s.id === req.params.id);
  if (!student) return res.status(404).json({ success: false, message: 'Student not found.' });
  const isTeacher = req.user.role === USER_ROLES.TEACHER;
  if (isTeacher) {
    const stf = state.staff.find((st) => st.id === req.user.staffId || (st.email && st.email.toLowerCase() === (req.user.email || '').toLowerCase()));
    const staffId = stf?.id || req.user.staffId || '';
    const inchargePairs = [];
    for (const c of state.classes || []) {
      for (const [sec, tid] of Object.entries(c.sectionTeachers || {})) {
        if (tid === staffId) inchargePairs.push({ classId: c.id, section: sec });
      }
    }
    if (!inchargePairs.some((p) => p.classId === student.classId && p.section === student.section)) {
      return res.status(403).json({ success: false, message: 'You can only view students in your own assigned class.' });
    }
  }
  const cls = state.classes.find((c) => c.id === student.classId);
  res.json({
    success: true,
    data: {
      ...student,
      className: cls ? cls.name : student.classId,
      invoices: isTeacher ? [] : state.feeInvoices.filter((i) => i.studentId === student.id),
      payments: isTeacher ? [] : state.feePayments.filter((p) => p.studentId === student.id),
      attendance: (state.studentAttendance || []).filter((a) => a.studentId === student.id).slice(-30),
    },
  });
}

export async function createStudent(req, res, next) {
  try {
    const b = req.body || {};
    if (!hasText(b.name) || !hasText(b.fatherName) || !hasText(b.classId) || !hasText(b.address)) {
      return res.status(400).json({ success: false, message: 'Name, father name, class, and address are required.' });
    }
    if (!validPersonName(b.name) || !validPersonName(b.fatherName)) {
      return res.status(400).json({ success: false, message: 'Student name and father name must contain letters.' });
    }
    if (!validCity(b.city)) {
      return res.status(400).json({ success: false, message: 'City must contain letters only (e.g. Gujrat, Lahore) — numbers are not allowed.' });
    }
    if (!validPakPhone(b.phone)) {
      return res.status(400).json({ success: false, message: 'Valid Pakistani phone (+92 or 03XX) is required.' });
    }
    if (!validCnic(b.fatherCnic)) {
      return res.status(400).json({ success: false, message: 'Invalid CNIC format.' });
    }
    if (b.dateOfBirth && String(b.dateOfBirth).trim() > todayKarachiISO()) {
      return res.status(400).json({ success: false, message: 'Date of birth cannot be a future date.' });
    }
    const province = b.province || 'Punjab';
    if (!PROVINCES_PK.includes(province)) {
      return res.status(400).json({ success: false, message: 'Invalid province.' });
    }
    if (!nonNegativeAmount(b.monthlyDiscount ?? 0)) {
      return res.status(400).json({ success: false, message: 'Monthly discount must be >= 0.' });
    }

    const state = db.read();
    const cls = state.classes.find((c) => c.id === b.classId);
    if (!cls) return res.status(400).json({ success: false, message: 'Class does not exist.' });

    const dupIdentity = findDuplicateIdentity(state, { name: b.name, fatherName: b.fatherName, fatherCnic: b.fatherCnic });
    if (dupIdentity) {
      const dupCls = state.classes.find((c) => c.id === dupIdentity.classId);
      return res.status(409).json({
        success: false,
        message: `Duplicate admission blocked: ${dupIdentity.name} (Father: ${dupIdentity.fatherName}) is already admitted in ${dupCls?.name || dupIdentity.classId} - Sec ${dupIdentity.section} (${dupIdentity.admissionNo}).`,
      });
    }

    const autoSeq = computeNextSeq(state);
    const autoAdmNo = nextAdmFormat(autoSeq);
    const isAdmin = req.user?.role === USER_ROLES.ADMIN;
    const customProvided = hasText(b.admissionNo) && b.admissionNo.trim().toUpperCase() !== autoAdmNo;
    if (customProvided && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Only School Admin can assign a custom Admission Number.' });
    }
    const admNo = (isAdmin && hasText(b.admissionNo)) ? b.admissionNo.trim().toUpperCase() : autoAdmNo;
    const allExisting = [...(state.students || []), ...(state.deletedStudents || [])];
    if (allExisting.some((s) => String(s.admissionNo || '').toUpperCase() === admNo)) {
      return res.status(409).json({ success: false, message: `Admission number ${admNo} already exists.` });
    }

    const targetSection = b.section || 'A';
    const hasCustomRoll = b.rollNo !== undefined && b.rollNo !== '' && b.rollNo !== null;
    if (hasCustomRoll) {
      const parsedRoll = Number(b.rollNo);
      if (!Number.isInteger(parsedRoll) || parsedRoll < 1) {
        return res.status(400).json({ success: false, message: 'Roll number must be a positive whole number starting from 1.' });
      }
      if (isRollNoTaken(state.students || [], b.classId, targetSection, parsedRoll)) {
        return res.status(409).json({ success: false, message: `Roll No ${parsedRoll} already exists in ${cls.name} - Section ${targetSection}.` });
      }
    }

    // Resolve media before entering the synchronous commit mutator
    const resolvedPhotoUrl = await fileStorage.persistDataUrlIfNeeded(b.photoUrl || '', { category: 'students', prefix: 'std' });
    const resolvedDocuments = await fileStorage.normalizeDocuments(b.documents, { category: 'students', prefix: 'sdoc' });

    const created = await db.commit((draft) => {
      const nextSeqAfter = computeNextSeq(draft) + 1;
      draft.meta.nextAdmissionSeq = Math.max(draft.meta.nextAdmissionSeq || 1, nextSeqAfter);
      const assignedRollNo = hasCustomRoll ? Number(b.rollNo) : computeNextRollNo(draft.students || [], b.classId, targetSection);
      const rec = {
        id: uid('std'),
        admissionNo: admNo,
        rollNo: assignedRollNo,
        name: b.name.trim(),
        gender: b.gender || 'Male',
        dateOfBirth: b.dateOfBirth || '',
        classId: b.classId,
        section: targetSection,
        admissionDate: b.admissionDate || todayKarachiISO(),
        fatherName: b.fatherName.trim(),
        fatherCnic: (b.fatherCnic || '').trim(),
        motherName: (b.motherName || '').trim(),
        guardianName: (b.guardianName || b.fatherName).trim(),
        guardianRelation: b.guardianRelation || 'Father',
        phone: b.phone.trim(),
        alternatePhone: (b.alternatePhone || '').trim(),
        email: (b.email || '').trim(),
        address: b.address.trim(),
        city: (b.city || 'Rawalpindi').trim(),
        province,
        previousSchool: (b.previousSchool || 'None').trim(),
        monthlyDiscount: Math.max(0, Math.min(Number(b.monthlyDiscount) || 0, Number(cls.monthlyFee) || 0)),
        photoUrl: resolvedPhotoUrl,
        documents: resolvedDocuments,
        status: b.status && STUDENT_STATES.includes(b.status) ? b.status : 'Active',
      };
      draft.students.push(rec);
      db.appendAudit(draft, {
        user: req.user,
        action: 'STUDENT_ADMITTED',
        module: 'Students',
        targetStaffId: cls.sectionTeachers?.[rec.section] || '',
        details: `Admitted ${rec.name} (Roll #${rec.rollNo}, ${rec.admissionNo}) in ${cls.name}-${rec.section}.`,
      });
      return rec;
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function updateStudent(req, res, next) {
  try {
    const { id } = req.params;
    const b = req.body || {};
    if (b.dateOfBirth && String(b.dateOfBirth).trim() > todayKarachiISO()) {
      return res.status(400).json({ success: false, message: 'Date of birth cannot be a future date.' });
    }
    const state = db.read();
    if (!state.students.some((s) => s.id === id)) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }
    if (b.name !== undefined && !validPersonName(b.name)) {
      return res.status(400).json({ success: false, message: 'Student name must contain letters.' });
    }
    if (b.fatherName !== undefined && !validPersonName(b.fatherName)) {
      return res.status(400).json({ success: false, message: 'Father name must contain letters.' });
    }
    if (b.city !== undefined && !validCity(b.city)) {
      return res.status(400).json({ success: false, message: 'City must contain letters only (e.g. Gujrat, Lahore) — numbers are not allowed.' });
    }
    if (b.phone && !validPakPhone(b.phone)) {
      return res.status(400).json({ success: false, message: 'Invalid Pakistani phone number.' });
    }
    if (b.fatherCnic !== undefined && !validCnic(b.fatherCnic)) {
      return res.status(400).json({ success: false, message: 'Invalid CNIC format.' });
    }
    if (b.province !== undefined && !PROVINCES_PK.includes(b.province)) {
      return res.status(400).json({ success: false, message: 'Invalid province.' });
    }
    if (b.classId !== undefined && !state.classes.some((c) => c.id === b.classId)) {
      return res.status(400).json({ success: false, message: 'Class does not exist.' });
    }
    const existingTarget = state.students.find((s) => s.id === id);
    if (b.admissionNo && b.admissionNo.trim().toUpperCase() !== String(existingTarget.admissionNo || '').toUpperCase()) {
      if (req.user?.role !== USER_ROLES.ADMIN) {
        return res.status(403).json({ success: false, message: 'Only School Admin can change a student Admission Number.' });
      }
      const allExisting = [...(state.students || []), ...(state.deletedStudents || [])];
      const dup = allExisting.find((s) => s.id !== id && String(s.admissionNo || '').toUpperCase() === b.admissionNo.trim().toUpperCase());
      if (dup) return res.status(409).json({ success: false, message: 'Duplicate admission number.' });
    }
    const nextName = b.name !== undefined ? b.name : existingTarget.name;
    const nextFather = b.fatherName !== undefined ? b.fatherName : existingTarget.fatherName;
    const nextCnic = b.fatherCnic !== undefined ? b.fatherCnic : existingTarget.fatherCnic;
    const dupIdentity = findDuplicateIdentity(state, { name: nextName, fatherName: nextFather, fatherCnic: nextCnic }, id);
    if (dupIdentity) {
      return res.status(409).json({
        success: false,
        message: `Duplicate student blocked: ${dupIdentity.name} (Father: ${dupIdentity.fatherName}) already exists (${dupIdentity.admissionNo}).`,
      });
    }

    const prevSnapshot = {
      photoUrl: existingTarget.photoUrl || '',
      documents: Array.isArray(existingTarget.documents) ? [...existingTarget.documents] : [],
    };
    const nextPhotoUrl = b.photoUrl !== undefined
      ? await fileStorage.persistDataUrlIfNeeded(b.photoUrl, { category: 'students', prefix: 'std' })
      : undefined;
    const nextDocuments = Array.isArray(b.documents)
      ? await fileStorage.normalizeDocuments(b.documents, { category: 'students', prefix: 'sdoc' })
      : undefined;

    const updated = await db.commit((draft) => {
      const target = draft.students.find((s) => s.id === id);
      const prevClassId = target.classId;
      const prevSection = target.section;
      const keys = [
        'admissionNo', 'name', 'gender', 'dateOfBirth', 'classId', 'section', 'admissionDate',
        'fatherName', 'fatherCnic', 'motherName', 'guardianName', 'guardianRelation',
        'phone', 'alternatePhone', 'email', 'address', 'city', 'province', 'previousSchool', 'status',
      ];
      for (const k of keys) {
        if (b[k] !== undefined) target[k] = typeof b[k] === 'string' ? b[k].trim() : b[k];
      }
      const classOrSecChanged = target.classId !== prevClassId || target.section !== prevSection;
      const customRollProvided = b.rollNo !== undefined && b.rollNo !== '' && b.rollNo !== null;
      if (customRollProvided && (!classOrSecChanged || Number(b.rollNo) !== Number(existingTarget.rollNo))) {
        const parsedRoll = Number(b.rollNo);
        if (!Number.isInteger(parsedRoll) || parsedRoll < 1) {
          throw Object.assign(new Error('Roll number must be a positive whole number starting from 1.'), { statusCode: 400 });
        }
        if (isRollNoTaken(draft.students, target.classId, target.section, parsedRoll, id)) {
          throw Object.assign(new Error(`Roll No ${parsedRoll} is already taken in this class and section.`), { statusCode: 409 });
        }
        target.rollNo = parsedRoll;
      } else if (classOrSecChanged || !Number.isInteger(Number(target.rollNo)) || Number(target.rollNo) < 1) {
        target.rollNo = computeNextRollNo(draft.students, target.classId, target.section, id);
      }
      if (nextPhotoUrl !== undefined) target.photoUrl = nextPhotoUrl;
      if (b.monthlyDiscount !== undefined) {
        const clsForFee = (draft.classes || []).find((c) => c.id === target.classId);
        const maxFee = Number(clsForFee?.monthlyFee) || 0;
        target.monthlyDiscount = Math.max(0, Math.min(Number(b.monthlyDiscount) || 0, maxFee));
      }
      if (nextDocuments !== undefined) target.documents = nextDocuments;
      db.appendAudit(draft, {
        user: req.user,
        action: 'STUDENT_UPDATED',
        module: 'Students',
        details: `Updated ${target.name} (${target.admissionNo}).`,
      });
      return target;
    });
    fileStorage.cleanupRemovedMedia(prevSnapshot, updated, db.read());
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function updateStudentStatus(req, res, next) {
  try {
    const { status } = req.body || {};
    if (!STUDENT_STATES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid student status.' });
    }
    const updated = await db.commit((draft) => {
      const target = draft.students.find((s) => s.id === req.params.id);
      if (!target) throw Object.assign(new Error('Student not found.'), { statusCode: 404 });
      target.status = status;
      db.appendAudit(draft, {
        user: req.user,
        action: 'STUDENT_STATUS_CHANGED',
        module: 'Students',
        details: `Changed ${target.name} status to ${status}.`,
      });
      return target;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function archiveStudent(req, res, next) {
  try {
    const { id } = req.params;
    const { reason = 'Deleted from active directory' } = req.body || {};
    const archived = await db.commit((draft) => {
      const idx = draft.students.findIndex((s) => s.id === id);
      if (idx === -1) throw Object.assign(new Error('Student not found.'), { statusCode: 404 });
      const [student] = draft.students.splice(idx, 1);
      const cls = draft.classes.find((c) => c.id === student.classId);
      const invoices = draft.feeInvoices.filter((i) => i.studentId === id);
      const payments = draft.feePayments.filter((p) => p.studentId === id);
      const examMarks = draft.examMarks.filter((m) => m.studentId === id);
      const auditEvents = (draft.auditLogs || []).filter(
        (a) => a.details && (a.details.includes(student.admissionNo) || a.details.includes(student.name))
      );

      if (!Array.isArray(draft.deletedStudents)) draft.deletedStudents = [];
      const record = {
        id: uid('arc'),
        studentId: student.id,
        admissionNo: student.admissionNo,
        name: student.name,
        className: cls ? cls.name : student.classId,
        section: student.section,
        fatherName: student.fatherName,
        phone: student.phone,
        deletedAt: timestampKarachi(),
        deletedBy: { id: req.user.id, name: req.user.name, role: req.user.role },
        reason: String(reason || 'Deleted from active directory').trim(),
        studentSnapshot: student,
        history: {
          invoices,
          payments,
          examMarks,
          auditEvents,
        },
      };
      draft.deletedStudents.unshift(record);
      db.appendAudit(draft, {
        user: req.user,
        action: 'STUDENT_ARCHIVED',
        module: 'Records',
        details: `Moved ${student.name} (${student.admissionNo}) to Records Archive.`,
      });
      return record;
    });
    res.json({ success: true, data: archived, message: 'Student moved to Records Archive with full history.' });
  } catch (err) {
    next(err);
  }
}
