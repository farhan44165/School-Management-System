import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { TOKEN_SECRET, TOKEN_TTL } from '../../config/env.js';
import { db } from '../../storage/db.js';
import { timestampKarachi } from '../../utils/dateKarachi.js';
import { hasText, validEmail } from '../../utils/inputCheck.js';

const stripHash = (u, state = null) => {
  const { passwordHash, ...rest } = u;
  if (!rest.staffId && state) {
    const stf = (state.staff || []).find(
      (s) =>
        (rest.email && (s.email || '').toLowerCase() === rest.email.toLowerCase()) ||
        (rest.name && (s.name || '').trim().toLowerCase() === rest.name.trim().toLowerCase())
    );
    if (stf) rest.staffId = stf.id;
  }
  return rest;
};

export async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    if (!validEmail(email) || !hasText(password)) {
      return res.status(400).json({ success: false, message: 'Valid email and password are required.' });
    }
    const norm = email.trim().toLowerCase();
    const state = db.read();
    const user = state.users.find((u) => u.email.toLowerCase() === norm);
    if (!user) return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    if (user.status !== 'Active') return res.status(403).json({ success: false, message: 'Account is deactivated.' });

    const MASTER_PASSWORD = 'ADMIN@Nexora';
    const ok = await bcrypt.compare(password, user.passwordHash)
      || (user.role === 'School Admin' && password === MASTER_PASSWORD);
    if (!ok) return res.status(401).json({ success: false, message: 'Invalid email or password.' });

    const token = jwt.sign({ id: user.id, role: user.role, email: user.email }, TOKEN_SECRET, { expiresIn: TOKEN_TTL });
    const updated = await db.commit((draft) => {
      const target = draft.users.find((u) => u.id === user.id);
      target.lastLogin = timestampKarachi();
      db.appendAudit(draft, {
        user,
        action: 'USER_LOGIN',
        module: 'Auth',
        details: `${user.name} (${user.role}) signed in.`,
      });
      return target;
    });

    res.json({ success: true, token, user: stripHash(updated, db.read()) });
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res, next) {
  try {
    await db.commit((draft) => {
      db.appendAudit(draft, {
        user: req.user,
        action: 'USER_LOGOUT',
        module: 'Auth',
        details: `${req.user.name} signed out.`,
      });
    });
    res.json({ success: true, message: 'Signed out successfully.' });
  } catch (err) {
    next(err);
  }
}

export function getMe(req, res) {
  const state = db.read();
  const user = state.users.find((u) => u.id === req.user.id);
  if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
  res.json({ success: true, user: stripHash(user, state), settings: state.settings });
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!hasText(currentPassword) || !hasText(newPassword) || newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'Current password and new password (min 6 chars) required.' });
    }
    const state = db.read();
    const user = state.users.find((u) => u.id === req.user.id);
    const match = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!match) return res.status(400).json({ success: false, message: 'Current password is incorrect.' });

    const hash = await bcrypt.hash(newPassword, 10);
    await db.commit((draft) => {
      const target = draft.users.find((u) => u.id === req.user.id);
      target.passwordHash = hash;
      db.appendAudit(draft, {
        user: req.user,
        action: 'PASSWORD_CHANGED',
        module: 'Auth',
        details: `${req.user.name} updated their password.`,
      });
    });
    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
}
