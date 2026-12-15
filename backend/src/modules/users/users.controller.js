import bcrypt from 'bcryptjs';
import { ALL_USER_ROLES, USER_ROLES } from '../../config/env.js';
import { db } from '../../storage/db.js';
import { timestampKarachi, toDDMMYYYY, todayKarachiISO, uid } from '../../utils/dateKarachi.js';
import { hasText, validEmail, validPakPhone } from '../../utils/inputCheck.js';

const stripHash = (u) => {
  const { passwordHash, ...rest } = u;
  return rest;
};

export function listUsers(req, res) {
  res.json({ success: true, data: db.read().users.map(stripHash) });
}

export async function createUser(req, res, next) {
  try {
    const { name, email, phone = '', role, password, staffId = '', assignedClasses = [], assignedSubjects = [] } = req.body || {};
    if (!hasText(name) || !validEmail(email)) {
      return res.status(400).json({ success: false, message: 'Name and valid email are required.' });
    }
    if (phone && !validPakPhone(phone)) {
      return res.status(400).json({ success: false, message: 'Invalid Pakistani phone number.' });
    }
    if (!ALL_USER_ROLES.includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid role.' });
    }
    if (req.user.role === USER_ROLES.PRINCIPAL && role === USER_ROLES.ADMIN) {
      return res.status(403).json({ success: false, message: 'Only School Admin can create another School Admin.' });
    }
    if (!hasText(password) || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
    }
    const norm = email.trim().toLowerCase();
    const state = db.read();
    if (state.users.some((u) => u.email.toLowerCase() === norm)) {
      return res.status(409).json({ success: false, message: 'Email already exists.' });
    }
    const hash = await bcrypt.hash(password, 10);
    const created = await db.commit((draft) => {
      let linkedStaffId = staffId || '';
      if (!linkedStaffId && [USER_ROLES.TEACHER, USER_ROLES.STAFF].includes(role)) {
        const existingStf = (draft.staff || []).find((s) => (s.email || '').toLowerCase() === norm);
        if (existingStf) {
          linkedStaffId = existingStf.id;
        } else {
          let maxEmp = 0;
          for (const s of draft.staff || []) {
            const m = String(s.employeeCode || '').match(/^EMP-(\d+)$/i);
            if (m) maxEmp = Math.max(maxEmp, parseInt(m[1], 10));
          }
          const stfRec = {
            id: uid('stf'),
            employeeCode: `EMP-${String(maxEmp + 1).padStart(3, '0')}`,
            name: name.trim(),
            cnic: '',
            phone: phone.trim(),
            email: norm,
            gender: 'Male',
            designation: role === USER_ROLES.TEACHER ? 'Subject Teacher' : 'Office Staff',
            department: role === USER_ROLES.TEACHER ? 'Academics' : 'Administration',
            isTeacher: role === USER_ROLES.TEACHER,
            qualification: '',
            joiningDate: todayKarachiISO(),
            basicSalary: role === USER_ROLES.TEACHER ? 45000 : 35000,
            allowances: 5000,
            province: 'Punjab',
            address: '',
            photoUrl: '',
            documents: [],
            assignedClasses: Array.isArray(assignedClasses) ? assignedClasses : [],
            assignedSubjects: Array.isArray(assignedSubjects) ? assignedSubjects : [],
            status: 'Active',
          };
          draft.staff.push(stfRec);
          linkedStaffId = stfRec.id;
        }
      }
      const u = {
        id: uid('usr'),
        name: name.trim(),
        email: norm,
        phone: phone.trim(),
        role,
        staffId: linkedStaffId || null,
        assignedClasses: Array.isArray(assignedClasses) ? assignedClasses : [],
        assignedSubjects: Array.isArray(assignedSubjects) ? assignedSubjects : [],
        passwordHash: hash,
        status: 'Active',
        createdAt: toDDMMYYYY(todayKarachiISO()),
        lastLogin: null,
      };
      draft.users.push(u);
      db.appendAudit(draft, {
        user: req.user,
        action: 'USER_CREATED',
        module: 'Users',
        details: `Created user ${u.name} (${u.role}).`,
      });
      return u;
    });
    res.status(201).json({ success: true, data: stripHash(created) });
  } catch (err) {
    next(err);
  }
}

export async function updateUser(req, res, next) {
  try {
    const { id } = req.params;
    const { name, email, phone, role, status, staffId, assignedClasses, assignedSubjects } = req.body || {};
    const state = db.read();
    const existing = state.users.find((u) => u.id === id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    if (req.user.role === USER_ROLES.PRINCIPAL && existing.role === USER_ROLES.ADMIN) {
      return res.status(403).json({ success: false, message: 'Principal cannot modify a School Admin account.' });
    }
    if (id === req.user.id && status === 'Inactive') {
      return res.status(400).json({ success: false, message: 'Cannot deactivate your own account.' });
    }
    if (email !== undefined) {
      if (!validEmail(email)) return res.status(400).json({ success: false, message: 'Invalid email address.' });
      const normEmail = email.trim().toLowerCase();
      if (state.users.some((u) => u.id !== id && (u.email || '').toLowerCase() === normEmail)) {
        return res.status(409).json({ success: false, message: 'Email already exists.' });
      }
    }
    if (phone && !validPakPhone(phone)) {
      return res.status(400).json({ success: false, message: 'Invalid Pakistani phone number.' });
    }
    const updated = await db.commit((draft) => {
      const target = draft.users.find((u) => u.id === id);
      const prevEmail = (target.email || '').toLowerCase();
      const prevName = (target.name || '').trim().toLowerCase();

      if (hasText(name)) target.name = name.trim();
      if (email && validEmail(email)) target.email = email.trim().toLowerCase();
      if (phone !== undefined) target.phone = String(phone).trim();
      if (role && ALL_USER_ROLES.includes(role)) {
        if (!(req.user.role === USER_ROLES.PRINCIPAL && role === USER_ROLES.ADMIN)) {
          target.role = role;
        }
      }
      if (status && ['Active', 'Inactive'].includes(status)) target.status = status;
      if (staffId !== undefined) target.staffId = staffId;
      if (Array.isArray(assignedClasses)) target.assignedClasses = assignedClasses;
      if (Array.isArray(assignedSubjects)) target.assignedSubjects = assignedSubjects;

      // Sync matching Staff & Payroll record by staffId first, then email/name
      const staffMatch = (draft.staff || []).find(
        (s) =>
          (target.staffId && s.id === target.staffId) ||
          (prevEmail && (s.email || '').toLowerCase() === prevEmail) ||
          (prevName && (s.name || '').trim().toLowerCase() === prevName)
      );
      if (staffMatch) {
        if (hasText(name)) staffMatch.name = target.name;
        if (email && validEmail(email)) staffMatch.email = target.email;
        if (phone !== undefined && String(phone).trim()) staffMatch.phone = target.phone;
      }

      db.appendAudit(draft, {
        user: req.user,
        action: 'USER_UPDATED',
        module: 'Users',
        details: `Updated user ${target.name} (${target.role}, ${target.status}).`,
      });
      return target;
    });
    res.json({ success: true, data: stripHash(updated) });
  } catch (err) {
    next(err);
  }
}

export async function toggleStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status } = req.body || {};
    if (!['Active', 'Inactive'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Status must be Active or Inactive.' });
    }
    if (id === req.user.id && status === 'Inactive') {
      return res.status(400).json({ success: false, message: 'Cannot deactivate your own account.' });
    }
    const state = db.read();
    const existing = state.users.find((u) => u.id === id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }
    if (req.user.role === USER_ROLES.PRINCIPAL && existing.role === USER_ROLES.ADMIN) {
      return res.status(403).json({ success: false, message: 'Principal cannot deactivate a School Admin account.' });
    }
    const updated = await db.commit((draft) => {
      const target = draft.users.find((u) => u.id === id);
      if (!target) throw Object.assign(new Error('User not found.'), { statusCode: 404 });
      target.status = status;
      db.appendAudit(draft, {
        user: req.user,
        action: 'USER_STATUS_CHANGED',
        module: 'Users',
        details: `Set ${target.name} status to ${status}.`,
      });
      return target;
    });
    res.json({ success: true, data: stripHash(updated) });
  } catch (err) {
    next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const { id } = req.params;
    const { newPassword } = req.body || {};
    if (!hasText(newPassword) || newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
    }
    const state = db.read();
    const existing = state.users.find((u) => u.id === id);
    if (existing && req.user.role === USER_ROLES.PRINCIPAL && existing.role === USER_ROLES.ADMIN) {
      return res.status(403).json({ success: false, message: 'Principal cannot reset a School Admin password.' });
    }
    const hash = await bcrypt.hash(newPassword, 10);
    await db.commit((draft) => {
      const target = draft.users.find((u) => u.id === id);
      if (!target) throw Object.assign(new Error('User not found.'), { statusCode: 404 });
      target.passwordHash = hash;
      db.appendAudit(draft, {
        user: req.user,
        action: 'USER_PASSWORD_RESET',
        module: 'Users',
        details: `${req.user.role} reset password for ${target.name}.`,
      });
    });
    res.json({ success: true, message: 'Password reset successfully.' });
  } catch (err) {
    next(err);
  }
}

export async function archiveUser(req, res, next) {
  try {
    const { id } = req.params;
    const { reason = 'Deleted by School Admin' } = req.body || {};
    if (id === req.user.id) {
      return res.status(400).json({ success: false, message: 'Cannot delete your own logged-in Admin account.' });
    }
    const archived = await db.commit((draft) => {
      const idx = draft.users.findIndex((u) => u.id === id);
      if (idx === -1) throw Object.assign(new Error('User not found.'), { statusCode: 404 });
      const [user] = draft.users.splice(idx, 1);

      let staffSnapshot = null;
      if (Array.isArray(draft.staff)) {
        const sIdx = draft.staff.findIndex(
          (s) =>
            (user.staffId && s.id === user.staffId) ||
            (user.email && (s.email || '').toLowerCase() === user.email.toLowerCase()) ||
            (user.name && (s.name || '').trim().toLowerCase() === user.name.trim().toLowerCase())
        );
        if (sIdx !== -1) {
          [staffSnapshot] = draft.staff.splice(sIdx, 1);
        }
      }

      if (!Array.isArray(draft.deletedUsers)) draft.deletedUsers = [];
      const record = {
        id: uid('uarc'),
        userId: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone || staffSnapshot?.phone || '',
        role: user.role,
        employeeCode: staffSnapshot?.employeeCode || '',
        deletedAt: timestampKarachi(),
        deletedBy: { id: req.user.id, name: req.user.name, role: req.user.role },
        reason: String(reason || 'Deleted by School Admin').trim(),
        userSnapshot: user,
        staffSnapshot,
      };
      draft.deletedUsers.unshift(record);
      db.appendAudit(draft, {
        user: req.user,
        action: 'USER_ARCHIVED',
        module: 'Records',
        details: `Deleted user ${user.name} (${user.role}) and moved to Records Archive.`,
      });
      const { userSnapshot, ...safeRecord } = record;
      const { passwordHash, ...safeSnap } = userSnapshot;
      return { ...safeRecord, userSnapshot: safeSnap };
    });
    res.json({ success: true, data: archived, message: `${archived.name} deleted and moved to Records Archive.` });
  } catch (err) {
    next(err);
  }
}
