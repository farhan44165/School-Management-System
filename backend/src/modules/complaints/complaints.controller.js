import { USER_ROLES } from '../../config/env.js';
import { db } from '../../storage/db.js';
import { timestampKarachi, todayKarachiISO, uid } from '../../utils/dateKarachi.js';
import { hasText } from '../../utils/inputCheck.js';

const VALID_STATUSES = ['Open', 'In Progress', 'Resolved', 'Closed'];

export function getRecipients(req, res) {
  const state = db.read();
  const stfMap = Object.fromEntries((state.staff || []).map((s) => [s.id, s]));
  const activeUsers = (state.users || []).filter((u) => u.status === 'Active');

  const principals = activeUsers
    .filter((u) => u.role === USER_ROLES.PRINCIPAL)
    .map((u) => ({
      id: u.id,
      name: u.name,
      role: u.role,
      email: u.email,
      designation: stfMap[u.staffId]?.designation || 'Principal',
    }));

  const officeStaff = activeUsers
    .filter((u) => u.role === USER_ROLES.STAFF)
    .map((u) => ({
      id: u.id,
      name: u.name,
      role: u.role,
      email: u.email,
      designation: stfMap[u.staffId]?.designation || 'Office Staff',
    }));

  res.json({ success: true, data: { principals, officeStaff } });
}

function canUserViewComplaint(c, user) {
  if (user.role === USER_ROLES.ADMIN) return true;
  if (c.submittedBy === user.id) return true;
  if (user.role === USER_ROLES.PRINCIPAL && c.recipientRole === USER_ROLES.PRINCIPAL) {
    return !c.recipientUserId || c.recipientUserId === user.id;
  }
  if (user.role === USER_ROLES.STAFF && c.recipientRole === USER_ROLES.STAFF) {
    return !c.recipientUserId || c.recipientUserId === user.id;
  }
  return false;
}

export function listComplaints(req, res) {
  const { status = '', search = '' } = req.query;
  const state = db.read();
  let rows = (state.complaints || []).filter((c) => canUserViewComplaint(c, req.user));

  if (status) rows = rows.filter((c) => c.status === status);
  if (hasText(search)) {
    const q = search.trim().toLowerCase();
    rows = rows.filter(
      (c) =>
        (c.ticketNo || '').toLowerCase().includes(q) ||
        (c.subject || '').toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q) ||
        (c.submittedByName || '').toLowerCase().includes(q) ||
        (c.recipientName || '').toLowerCase().includes(q)
    );
  }

  rows.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  res.json({ success: true, data: rows });
}

export async function createComplaint(req, res, next) {
  try {
    const {
      recipientRole = USER_ROLES.PRINCIPAL,
      recipientUserId = '',
      category = 'General',
      priority = 'Normal',
      subject = '',
      description = '',
    } = req.body || {};

    if (![USER_ROLES.PRINCIPAL, USER_ROLES.STAFF].includes(recipientRole)) {
      return res.status(400).json({ success: false, message: 'Recipient must be Principal or Office Staff.' });
    }
    if (!hasText(subject) || !hasText(description)) {
      return res.status(400).json({ success: false, message: 'Subject and description are required.' });
    }

    const state = db.read();
    let recipientName = recipientRole === USER_ROLES.PRINCIPAL ? 'Principal (All)' : 'Office Staff (All)';
    if (recipientUserId) {
      const targetUser = (state.users || []).find((u) => u.id === recipientUserId && u.role === recipientRole && u.status === 'Active');
      if (!targetUser) {
        return res.status(404).json({ success: false, message: 'Selected recipient user not found.' });
      }
      recipientName = targetUser.name;
    }

    const nowTs = timestampKarachi();
    const created = await db.commit((draft) => {
      if (!Array.isArray(draft.complaints)) draft.complaints = [];
      const yr = todayKarachiISO().slice(0, 4);
      let maxSeq = 0;
      for (const c of draft.complaints) {
        const m = String(c.ticketNo || '').match(/^CMP-\d{4}-(\d+)$/i);
        if (m) maxSeq = Math.max(maxSeq, parseInt(m[1], 10));
      }
      const seq = maxSeq + 1;
      const ticketNo = `CMP-${yr}-${String(seq).padStart(3, '0')}`;
      const rec = {
        id: uid('cmp'),
        ticketNo,
        submittedBy: req.user.id,
        submittedByName: req.user.name,
        submittedByRole: req.user.role,
        submittedByStaffId: req.user.staffId || '',
        recipientRole,
        recipientUserId: recipientUserId || '',
        recipientName,
        category: String(category || 'General').trim(),
        priority: ['Normal', 'Urgent'].includes(priority) ? priority : 'Normal',
        subject: subject.trim(),
        description: description.trim(),
        status: 'Open',
        replies: [],
        createdAt: nowTs,
        updatedAt: nowTs,
      };
      draft.complaints.unshift(rec);
      db.appendAudit(draft, {
        user: req.user,
        action: 'COMPLAINT_SUBMITTED',
        module: 'Complaints',
        targetUserId: recipientUserId || '',
        meta: { recipientRole, complaintId: rec.id },
        details: `${req.user.name} submitted complaint "${rec.subject}" to ${recipientName}.`,
      });
      return rec;
    });

    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function replyComplaint(req, res, next) {
  try {
    const { text = '' } = req.body || {};
    if (!hasText(text)) {
      return res.status(400).json({ success: false, message: 'Reply message is required.' });
    }
    const state = db.read();
    const found = (state.complaints || []).find((c) => c.id === req.params.id);
    if (!found) return res.status(404).json({ success: false, message: 'Complaint not found.' });
    if (!canUserViewComplaint(found, req.user)) {
      return res.status(403).json({ success: false, message: 'You do not have access to this complaint thread.' });
    }

    const nowTs = timestampKarachi();
    const updated = await db.commit((draft) => {
      const target = draft.complaints.find((c) => c.id === req.params.id);
      if (!Array.isArray(target.replies)) target.replies = [];
      target.replies.push({
        id: uid('rpl'),
        userId: req.user.id,
        userName: req.user.name,
        userRole: req.user.role,
        text: text.trim(),
        timestamp: nowTs,
      });
      target.updatedAt = nowTs;
      db.appendAudit(draft, {
        user: req.user,
        action: 'COMPLAINT_REPLIED',
        module: 'Complaints',
        targetUserId: target.submittedBy,
        meta: { recipientRole: target.recipientRole, recipientUserId: target.recipientUserId, complaintId: target.id },
        details: `${req.user.name} replied on complaint ${target.ticketNo}: "${target.subject}".`,
      });
      return target;
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function updateComplaintStatus(req, res, next) {
  try {
    const { status } = req.body || {};
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid complaint status.' });
    }
    const state = db.read();
    const found = (state.complaints || []).find((c) => c.id === req.params.id);
    if (!found) return res.status(404).json({ success: false, message: 'Complaint not found.' });

    const canUpdate =
      req.user.role === USER_ROLES.ADMIN ||
      req.user.role === USER_ROLES.PRINCIPAL ||
      (req.user.role === USER_ROLES.STAFF && found.recipientRole === USER_ROLES.STAFF && (!found.recipientUserId || found.recipientUserId === req.user.id));

    if (!canUpdate) {
      return res.status(403).json({ success: false, message: 'Only Admin, Principal, or assigned Office Staff can update status.' });
    }

    const nowTs = timestampKarachi();
    const updated = await db.commit((draft) => {
      const target = draft.complaints.find((c) => c.id === req.params.id);
      target.status = status;
      target.updatedAt = nowTs;
      db.appendAudit(draft, {
        user: req.user,
        action: 'COMPLAINT_STATUS_UPDATED',
        module: 'Complaints',
        targetUserId: target.submittedBy,
        meta: { recipientRole: target.recipientRole, recipientUserId: target.recipientUserId, complaintId: target.id },
        details: `Complaint ${target.ticketNo} marked "${status}" by ${req.user.name}.`,
      });
      return target;
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function updateComplaint(req, res, next) {
  try {
    const { category, priority, subject, description } = req.body || {};
    const state = db.read();
    const found = (state.complaints || []).find((c) => c.id === req.params.id);
    if (!found) return res.status(404).json({ success: false, message: 'Complaint not found.' });

    const canEdit = req.user.role === USER_ROLES.ADMIN || found.submittedBy === req.user.id;
    if (!canEdit) {
      return res.status(403).json({ success: false, message: 'Only the sender or School Admin can edit this complaint.' });
    }
    if (subject !== undefined && !hasText(subject)) {
      return res.status(400).json({ success: false, message: 'Subject cannot be empty.' });
    }
    if (description !== undefined && !hasText(description)) {
      return res.status(400).json({ success: false, message: 'Description cannot be empty.' });
    }

    const nowTs = timestampKarachi();
    const updated = await db.commit((draft) => {
      const target = draft.complaints.find((c) => c.id === req.params.id);
      if (category !== undefined) target.category = String(category).trim() || 'General';
      if (priority !== undefined && ['Normal', 'Urgent'].includes(priority)) target.priority = priority;
      if (subject !== undefined) target.subject = subject.trim();
      if (description !== undefined) target.description = description.trim();
      target.updatedAt = nowTs;
      db.appendAudit(draft, {
        user: req.user,
        action: 'COMPLAINT_UPDATED',
        module: 'Complaints',
        targetUserId: target.submittedBy,
        meta: { recipientRole: target.recipientRole, recipientUserId: target.recipientUserId, complaintId: target.id },
        details: `Updated complaint ${target.ticketNo}: "${target.subject}" by ${req.user.name}.`,
      });
      return target;
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteComplaint(req, res, next) {
  try {
    const state = db.read();
    const found = (state.complaints || []).find((c) => c.id === req.params.id);
    if (!found) return res.status(404).json({ success: false, message: 'Complaint not found.' });

    const isAdmin = req.user.role === USER_ROLES.ADMIN;
    const isOwnerOpen = found.submittedBy === req.user.id && found.status === 'Open';
    if (!isAdmin && !isOwnerOpen) {
      return res.status(403).json({
        success: false,
        message: 'Only School Admin can delete any complaint, or the sender while status is still Open.',
      });
    }

    const deleted = await db.commit((draft) => {
      const idx = draft.complaints.findIndex((c) => c.id === req.params.id);
      const [removed] = draft.complaints.splice(idx, 1);
      db.appendAudit(draft, {
        user: req.user,
        action: 'COMPLAINT_DELETED',
        module: 'Complaints',
        targetUserId: removed.submittedBy,
        meta: { recipientRole: removed.recipientRole, recipientUserId: removed.recipientUserId, complaintId: removed.id },
        details: `Deleted complaint ${removed.ticketNo}: "${removed.subject}" by ${req.user.name}.`,
      });
      return removed;
    });

    res.json({ success: true, data: deleted, message: `Deleted complaint ${deleted.ticketNo}.` });
  } catch (err) {
    next(err);
  }
}
