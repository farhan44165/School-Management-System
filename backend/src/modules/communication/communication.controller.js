import { USER_ROLES } from '../../config/env.js';
import { db } from '../../storage/db.js';
import { timestampKarachi, uid } from '../../utils/dateKarachi.js';
import { hasText } from '../../utils/inputCheck.js';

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
  res.json({ success: true, data: rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)) });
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
        createdAt: timestampKarachi(),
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
