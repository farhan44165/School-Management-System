import jwt from 'jsonwebtoken';
import { TOKEN_SECRET } from '../config/env.js';
import { db } from '../storage/db.js';

export function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Authentication token is missing.' });
  }
  const token = header.slice(7);
  try {
    const payload = jwt.verify(token, TOKEN_SECRET);
    const state = db.read();
    const account = state.users.find((u) => u.id === payload.id);
    if (!account) {
      return res.status(401).json({ success: false, message: 'Account not found.' });
    }
    if (account.status !== 'Active') {
      return res.status(403).json({ success: false, message: 'Account is deactivated.' });
    }
    const matchedStaff = !account.staffId
      ? (state.staff || []).find(
          (s) =>
            (account.email && (s.email || '').toLowerCase() === account.email.toLowerCase()) ||
            (account.name && (s.name || '').trim().toLowerCase() === account.name.trim().toLowerCase())
        )
      : null;
    req.user = {
      id: account.id,
      name: account.name,
      email: account.email,
      role: account.role,
      staffId: account.staffId || matchedStaff?.id || '',
      assignedClasses: account.assignedClasses || [],
      assignedSubjects: account.assignedSubjects || [],
    };
    next();
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid or expired session token.' });
  }
}
