import { USER_ROLES } from '../../config/env.js';
import { db } from '../../storage/db.js';
import { timestampKarachi, uid } from '../../utils/dateKarachi.js';
import { hasText } from '../../utils/inputCheck.js';

function parseSortableTime(val) {
  if (!val) return 0;
  const iso = Date.parse(val);
  if (!Number.isNaN(iso)) return iso;
  const m = String(val).match(/^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/);
  if (m) return Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6]));
  return 0;
}

export function listMessages(req, res) {
  const { channel, search } = req.query;
  const state = db.read();
  let rows = [...(state.messages || [])];
  if (channel && channel !== 'all') {
    rows = rows.filter((m) => m.channel === channel);
  }
  if (hasText(search)) {
    const q = search.trim().toLowerCase();
    rows = rows.filter(
      (m) =>
        (m.text || '').toLowerCase().includes(q) ||
        (m.senderName || '').toLowerCase().includes(q) ||
        (m.attachment?.title || '').toLowerCase().includes(q)
    );
  }
  res.json({ success: true, data: rows.sort((a, b) => parseSortableTime(b.createdAt || b.timestamp) - parseSortableTime(a.createdAt || a.timestamp)) });
}

export async function createMessage(req, res, next) {
  try {
    const { channel = 'general', text = '', attachment = null } = req.body || {};
    if (!hasText(text) && !attachment) {
      return res.status(400).json({ success: false, message: 'Message text or a shared report attachment is required.' });
    }
    const created = await db.commit((draft) => {
      if (!Array.isArray(draft.messages)) draft.messages = [];
      const msg = {
        id: uid('msg'),
        channel,
        senderId: req.user.id,
        senderName: req.user.name,
        senderRole: req.user.role,
        text: String(text || '').trim(),
        attachment: attachment && attachment.title ? attachment : null,
        timestamp: timestampKarachi(),
        createdAt: new Date().toISOString(),
      };
      draft.messages.push(msg);
      db.appendAudit(draft, {
        user: req.user,
        action: 'MESSAGE_POSTED',
        module: 'Communication',
        details: `${req.user.name} posted in ${channel}${attachment?.title ? ` with report "${attachment.title}"` : ''}.`,
      });
      return msg;
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function deleteMessage(req, res, next) {
  try {
    const { id } = req.params;
    const state = db.read();
    const msg = (state.messages || []).find((m) => m.id === id);
    if (!msg) return res.status(404).json({ success: false, message: 'Message not found.' });
    const canDelete =
      msg.senderId === req.user.id ||
      req.user.role === USER_ROLES.ADMIN ||
      req.user.role === USER_ROLES.PRINCIPAL;
    if (!canDelete) {
      return res.status(403).json({ success: false, message: 'You can only delete your own messages.' });
    }
    await db.commit((draft) => {
      draft.messages = (draft.messages || []).filter((m) => m.id !== id);
    });
    res.json({ success: true, message: 'Message deleted.' });
  } catch (err) {
    next(err);
  }
}

export async function bulkDeleteMessages(req, res, next) {
  try {
    const ids = Array.isArray(req.body?.ids) ? [...new Set(req.body.ids.filter(Boolean))] : [];
    if (ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Select at least one message to delete.' });
    }
    const idSet = new Set(ids);
    const isAdminOrPrincipal = req.user.role === USER_ROLES.ADMIN || req.user.role === USER_ROLES.PRINCIPAL;
    const deletedCount = await db.commit((draft) => {
      const before = (draft.messages || []).length;
      draft.messages = (draft.messages || []).filter((m) => {
        if (!idSet.has(m.id)) return true;
        const canDelete = m.senderId === req.user.id || isAdminOrPrincipal;
        return !canDelete;
      });
      const removed = before - draft.messages.length;
      if (removed > 0) {
        db.appendAudit(draft, {
          user: req.user,
          action: 'MESSAGES_BULK_DELETED',
          module: 'Communication',
          details: `${req.user.name} deleted ${removed} selected message(s).`,
        });
      }
      return removed;
    });
    if (deletedCount === 0) {
      return res.status(403).json({ success: false, message: 'No matching messages you have permission to delete.' });
    }
    res.json({ success: true, deletedCount, message: `Deleted ${deletedCount} message(s).` });
  } catch (err) {
    next(err);
  }
}

export async function clearMessages(req, res, next) {
  try {
    const isAdminOrPrincipal = req.user.role === USER_ROLES.ADMIN || req.user.role === USER_ROLES.PRINCIPAL;
    if (!isAdminOrPrincipal) {
      return res.status(403).json({ success: false, message: 'Only School Admin or Principal can clear messages.' });
    }
    const channel = String(req.body?.channel || 'all');
    const deletedCount = await db.commit((draft) => {
      const before = (draft.messages || []).length;
      draft.messages = channel === 'all'
        ? []
        : (draft.messages || []).filter((m) => m.channel !== channel);
      const removed = before - draft.messages.length;
      if (removed > 0) {
        db.appendAudit(draft, {
          user: req.user,
          action: 'MESSAGES_CLEARED',
          module: 'Communication',
          details: `${req.user.name} cleared ${removed} message(s) from ${channel === 'all' ? 'all channels' : channel}.`,
        });
      }
      return removed;
    });
    res.json({ success: true, deletedCount, message: `Cleared ${deletedCount} message(s).` });
  } catch (err) {
    next(err);
  }
}
