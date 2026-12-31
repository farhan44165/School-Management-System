import bcrypt from 'bcryptjs';
import { USER_ROLES } from '../../config/env.js';
import { db } from '../../storage/db.js';
import { toDDMMYYYY, timestampKarachi, todayKarachiISO, uid } from '../../utils/dateKarachi.js';
import { hasText, nonNegativeAmount, validCnic, validPakPhone } from '../../utils/inputCheck.js';
import { fileStorage } from '../../services/fileStorage.js';

function resolveOwnStaff(user, db) {
  return (db.staff || []).find(
    (st) => st.id === user.staffId || (st.email && st.email.toLowerCase() === (user.email || '').toLowerCase())
  );
}

export function listStaff(req, res) {
  const { search = '', isTeacher = '', status = '' } = req.query;
  const state = db.read();
  let list = [...state.staff];
  if (req.user.role === USER_ROLES.TEACHER) {
    const own = resolveOwnStaff(req.user, state);
    list = own ? [own] : [];
  }
  if (search) {
    const q = String(search).toLowerCase();
    list = list.filter((s) => s.name.toLowerCase().includes(q) || s.employeeCode.toLowerCase().includes(q) || s.designation.toLowerCase().includes(q));
  }
  if (isTeacher === 'true') list = list.filter((s) => s.isTeacher);
  if (status) list = list.filter((s) => s.status === status);
  res.json({ success: true, data: list });
}

function nextEmployeeCode(staffList) {
  let maxNum = 0;
  for (const s of staffList || []) {
    const m = String(s.employeeCode || '').match(/^EMP-(\d+)$/i);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  return `EMP-${String(maxNum + 1).padStart(3, '0')}`;
}

function getSchoolEmailDomain(draft) {
  const raw = String(draft.settings?.email || '').trim().toLowerCase();
  const parts = raw.split('@');
  if (parts.length === 2 && parts[1] && parts[1].includes('.')) {
    return parts[1];
  }
  return 'school.edu.pk';
}

function generateUniqueEmail(name, draft) {
  const domain = getSchoolEmailDomain(draft);
  const slug = String(name || 'staff')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .join('.') || 'staff';
  const taken = new Set([
    ...(draft.users || []).map((u) => (u.email || '').toLowerCase()),
    ...(draft.staff || []).map((s) => (s.email || '').toLowerCase()),
    ...(draft.deletedUsers || []).map((u) => (u.email || '').toLowerCase()),
  ]);
  let candidate = `${slug}@${domain}`;
  let idx = 2;
  while (taken.has(candidate)) {
    candidate = `${slug}${idx}@${domain}`;
    idx++;
  }
  return candidate;
}

const normStr = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
const normDigits = (v) => String(v || '').replace(/\D/g, '');

export async function createStaff(req, res, next) {
  try {
    const b = req.body || {};
    if (!hasText(b.name) || !hasText(b.designation) || !validPakPhone(b.phone)) {
      return res.status(400).json({ success: false, message: 'Name, designation, and valid Pakistani phone required.' });
    }
    if (!validCnic(b.cnic)) return res.status(400).json({ success: false, message: 'Invalid CNIC.' });
    if (b.dob && String(b.dob).trim() > todayKarachiISO()) return res.status(400).json({ success: false, message: 'Date of birth cannot be a future date.' });
    if (b.secondaryPhone && !validPakPhone(b.secondaryPhone)) {
      return res.status(400).json({ success: false, message: 'Invalid secondary Pakistani phone number.' });
    }
    if (!nonNegativeAmount(b.basicSalary ?? 0) || !nonNegativeAmount(b.allowances ?? 0)) {
      return res.status(400).json({ success: false, message: 'Invalid salary or allowances.' });
    }

    const isTeacher = Boolean(b.isTeacher);
    const tempPassword = hasText(b.password) && String(b.password).length >= 6
      ? String(b.password)
      : (isTeacher ? 'Teacher@123' : 'Staff@123');
    const passwordHash = await bcrypt.hash(tempPassword, 10);

    // Resolve media uploads before entering the synchronous commit mutator
    const resolvedPhotoUrl  = await fileStorage.persistDataUrlIfNeeded(b.photoUrl || '', { category: 'staff', prefix: 'stf' });
    const resolvedDocuments = await fileStorage.normalizeDocuments(b.documents, { category: 'staff', prefix: 'stfdoc' });

    const created = await db.commit((draft) => {
      let employeeCode = nextEmployeeCode(draft.staff);
      if (req.user.role === USER_ROLES.ADMIN && hasText(b.employeeCode)) {
        const customCode = String(b.employeeCode).trim().toUpperCase();
        if (draft.staff.some((s) => String(s.employeeCode || '').toUpperCase() === customCode)) {
          throw Object.assign(new Error(`Employee code ${customCode} already exists.`), { statusCode: 409 });
        }
        employeeCode = customCode;
      }

      const email = hasText(b.email)
        ? String(b.email).trim().toLowerCase()
        : generateUniqueEmail(b.name, draft);

      if ((draft.users || []).some((u) => (u.email || '').toLowerCase() === email)) {
        throw Object.assign(new Error(`Login email ${email} already exists.`), { statusCode: 409 });
      }

      const nName = normStr(b.name);
      const nPhone = normDigits(b.phone).slice(-10);
      const nCnic = normDigits(b.cnic);
      const dupStaff = (draft.staff || []).find((s) => {
        if (nCnic && normDigits(s.cnic) && normDigits(s.cnic) === nCnic) return true;
        if (normStr(s.name) === nName && nPhone && normDigits(s.phone).slice(-10) === nPhone) return true;
        return false;
      });
      if (dupStaff) {
        throw Object.assign(
          new Error(`Duplicate staff/teacher blocked: ${dupStaff.name} (${dupStaff.employeeCode}) already exists with the same phone/CNIC.`),
          { statusCode: 409 }
        );
      }

      const calcAge = (dobStr) => {
        if (!dobStr) return '';
        const d = new Date(dobStr);
        if (Number.isNaN(d.getTime())) return '';
        const diff = Date.now() - d.getTime();
        return Math.max(0, Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000)));
      };
      const rec = {
        id: uid('stf'),
        employeeCode,
        name: b.name.trim(),
        fatherName: (b.fatherName || '').trim(),
        cnic: (b.cnic || '').trim(),
        phone: b.phone.trim(),
        secondaryPhone: (b.secondaryPhone || '').trim(),
        email,
        gender: b.gender || 'Male',
        dob: (b.dob || '').trim(),
        age: b.age !== undefined && b.age !== '' ? Number(b.age) : calcAge(b.dob),
        designation: b.designation.trim(),
        department: (b.department || 'Academics').trim(),
        isTeacher,
        qualification: (b.qualification || '').trim(),
        joiningDate: b.joiningDate || todayKarachiISO(),
        basicSalary: b.basicSalary !== undefined && b.basicSalary !== '' ? Number(b.basicSalary) : 35000,
        allowances: Number(b.allowances) || 0,
        province: b.province || 'Punjab',
        address: (b.address || '').trim(),
        photoUrl:  resolvedPhotoUrl,
        documents: resolvedDocuments,
        assignedClasses: Array.isArray(b.assignedClasses) ? b.assignedClasses : [],
        assignedSubjects: Array.isArray(b.assignedSubjects) ? b.assignedSubjects : [],
        status: 'Active',
      };
      draft.staff.push(rec);

      const portalRole = isTeacher
        ? USER_ROLES.TEACHER
        : ([USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL].includes(req.user.role) && b.portalRole === USER_ROLES.PRINCIPAL ? USER_ROLES.PRINCIPAL : USER_ROLES.STAFF);
      const portalUser = {
        id: uid('usr'),
        name: rec.name,
        email,
        phone: rec.phone,
        role: portalRole,
        staffId: rec.id,
        assignedClasses: rec.assignedClasses,
        assignedSubjects: rec.assignedSubjects,
        passwordHash,
        status: 'Active',
        createdAt: toDDMMYYYY(todayKarachiISO()),
        lastLogin: null,
      };
      draft.users.push(portalUser);

      db.appendAudit(draft, {
        user: req.user,
        action: 'STAFF_CREATED',
        module: 'Staff',
        details: `Added ${rec.name} (${rec.employeeCode}) with portal login ${email}.`,
      });
      return {
        ...rec,
        portalCredentials: { email, password: tempPassword, role: portalRole },
      };
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function updateStaff(req, res, next) {
  try {
    const { id } = req.params;
    const b = req.body || {};
    if (b.dob && String(b.dob).trim() > todayKarachiISO()) return res.status(400).json({ success: false, message: 'Date of birth cannot be a future date.' });
    const state = db.read();
    if (!state.staff.some((s) => s.id === id)) {
      return res.status(404).json({ success: false, message: 'Staff member not found.' });
    }
    if (b.phone && !validPakPhone(b.phone)) {
      return res.status(400).json({ success: false, message: 'Invalid Pakistani phone number.' });
    }
    if (b.secondaryPhone && !validPakPhone(b.secondaryPhone)) {
      return res.status(400).json({ success: false, message: 'Invalid secondary Pakistani phone number.' });
    }
    if (b.cnic !== undefined && !validCnic(b.cnic)) {
      return res.status(400).json({ success: false, message: 'Invalid CNIC format.' });
    }
    const existingStaff = state.staff.find((s) => s.id === id);
    const prevSnapshot = {
      photoUrl: existingStaff.photoUrl || '',
      documents: Array.isArray(existingStaff.documents) ? [...existingStaff.documents] : [],
    };
    const nextPhotoUrl = b.photoUrl !== undefined
      ? await fileStorage.persistDataUrlIfNeeded(b.photoUrl, { category: 'staff', prefix: 'stf' })
      : undefined;
    const nextDocuments = Array.isArray(b.documents)
      ? await fileStorage.normalizeDocuments(b.documents, { category: 'staff', prefix: 'stfdoc' })
      : undefined;

    const updated = await db.commit((draft) => {
      const target = draft.staff.find((s) => s.id === id);
      const prevEmail = (target.email || '').toLowerCase();
      const prevName = (target.name || '').trim().toLowerCase();
      const fields = ['name', 'fatherName', 'cnic', 'phone', 'secondaryPhone', 'email', 'gender', 'dob', 'age', 'designation', 'department', 'isTeacher', 'qualification', 'address', 'province', 'joiningDate', 'basicSalary', 'allowances', 'status'];
      if (nextDocuments !== undefined) target.documents = nextDocuments;
      for (const f of fields) {
        if (b[f] !== undefined) target[f] = typeof b[f] === 'string' ? b[f].trim() : b[f];
      }
      if (nextPhotoUrl !== undefined) target.photoUrl = nextPhotoUrl;
      const userMatch = (draft.users || []).find(
        (u) =>
          (target.id && u.staffId === target.id) ||
          (prevEmail && (u.email || '').toLowerCase() === prevEmail) ||
          (prevName && (u.name || '').trim().toLowerCase() === prevName)
      );
      if (Array.isArray(b.assignedSubjects)) target.assignedSubjects = b.assignedSubjects;
      if (Array.isArray(b.assignedClasses)) target.assignedClasses = b.assignedClasses;
      if (userMatch) {
        if (b.name !== undefined && target.name) userMatch.name = target.name;
        if (b.email !== undefined && target.email) userMatch.email = target.email.toLowerCase();
        if (b.phone !== undefined && target.phone) userMatch.phone = target.phone;
        if (b.status !== undefined && target.status) userMatch.status = target.status;
        if (Array.isArray(b.assignedSubjects)) userMatch.assignedSubjects = target.assignedSubjects;
        if (Array.isArray(b.assignedClasses)) userMatch.assignedClasses = target.assignedClasses;
      }
      if (b.basicSalary !== undefined) target.basicSalary = Math.max(0, Number(b.basicSalary) || 0);
      if (b.allowances !== undefined) target.allowances = Math.max(0, Number(b.allowances) || 0);
      db.appendAudit(draft, { user: req.user, action: 'STAFF_UPDATED', module: 'Staff', details: `Updated ${target.name} (${target.employeeCode}).` });
      return target;
    });
    fileStorage.cleanupRemovedMedia(prevSnapshot, updated, db.read());
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export function listLeaves(req, res) {
  const state = db.read();
  const sMap = Object.fromEntries(state.staff.map((s) => [s.id, s]));
  const ownStaff = req.user.role === USER_ROLES.TEACHER ? state.staff.find((st) => st.id === req.user.staffId || (st.email && st.email.toLowerCase() === (req.user.email || '').toLowerCase())) : null;
  let leaves = state.leaveRequests.filter((l) => Boolean(sMap[l.staffId]));
  if (req.user.role === USER_ROLES.TEACHER) leaves = ownStaff ? leaves.filter((l) => l.staffId === ownStaff.id) : [];
  const rows = leaves.map((l) => ({
    ...l,
    staffName: sMap[l.staffId].name,
    designation: sMap[l.staffId].designation || '',
  }));
  res.json({ success: true, data: [...rows].reverse() });
}

export async function createLeave(req, res, next) {
  try {
    let { staffId, leaveType = 'Casual Leave', fromDate, toDate, reason } = req.body || {};
    if (req.user.role === USER_ROLES.TEACHER) {
      const state = db.read();
      const ownStaff = state.staff.find((st) => st.id === req.user.staffId || (st.email && st.email.toLowerCase() === (req.user.email || '').toLowerCase()));
      if (ownStaff) staffId = ownStaff.id;
    }
    if (!hasText(staffId) || !hasText(fromDate) || !hasText(toDate) || !hasText(reason)) {
      return res.status(400).json({ success: false, message: 'All leave fields are required.' });
    }
    const created = await db.commit((draft) => {
      const lv = { id: uid('lv'), staffId, leaveType, fromDate, toDate, reason: reason.trim(), status: 'Pending', reviewedBy: null, createdAt: timestampKarachi() };
      draft.leaveRequests.push(lv);
      const stf = (draft.staff || []).find((s) => s.id === staffId);
      db.appendAudit(draft, {
        user: req.user,
        action: 'LEAVE_SUBMITTED',
        module: 'Staff',
        targetStaffId: staffId,
        details: `${stf?.name || req.user.name} submitted a ${leaveType} request (${fromDate} to ${toDate}).`,
      });
      return lv;
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function reviewLeave(req, res, next) {
  try {
    const { status } = req.body || {};
    if (!['Approved', 'Rejected'].includes(status)) return res.status(400).json({ success: false, message: 'Invalid status.' });
    const updated = await db.commit((draft) => {
      const lv = draft.leaveRequests.find((l) => l.id === req.params.id);
      if (!lv) throw Object.assign(new Error('Leave request not found.'), { statusCode: 404 });
      lv.status = status;
      lv.reviewedBy = req.user.id;
      const stf = (draft.staff || []).find((s) => s.id === lv.staffId);
      db.appendAudit(draft, {
        user: req.user,
        action: `LEAVE_${status.toUpperCase()}`,
        module: 'Staff',
        targetStaffId: lv.staffId,
        details: `${status} leave for ${stf?.name || 'Staff'} (${lv.fromDate}).`,
      });
      return lv;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}
