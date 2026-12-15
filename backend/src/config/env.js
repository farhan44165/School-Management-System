import 'dotenv/config';
import fs from 'fs';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, '../../../');
// SMS_DATA_DIR lets you keep the database elsewhere (tests use a temporary folder).
export const DATA_FOLDER = process.env.SMS_DATA_DIR ? path.resolve(process.env.SMS_DATA_DIR) : path.join(PROJECT_ROOT, 'data');
export const DB_FILE_PATH = path.join(DATA_FOLDER, 'school-db.json');
export const BACKUP_FOLDER = path.join(DATA_FOLDER, 'backups');
export const UPLOADS_FOLDER = path.join(DATA_FOLDER, 'uploads');
export const UPLOAD_CATEGORIES = ['students', 'staff', 'school', 'documents', 'misc'];

export const SERVER_PORT = Number(process.env.PORT) || 5000;

// Signing secret for login tokens. Use the JWT_SECRET environment variable if set; otherwise a random
// secret is generated once and stored in data/.jwt-secret (so logins survive restarts, and the secret
// is unique to this installation instead of a hard-coded, guessable value).
function loadTokenSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  const secretFile = path.join(DATA_FOLDER, '.jwt-secret');
  try {
    const existing = fs.readFileSync(secretFile, 'utf-8').trim();
    if (existing.length >= 32) return existing;
  } catch {
    /* not created yet */
  }
  const fresh = crypto.randomBytes(48).toString('hex');
  try {
    fs.mkdirSync(DATA_FOLDER, { recursive: true });
    fs.writeFileSync(secretFile, fresh, { encoding: 'utf-8', mode: 0o600 });
  } catch {
    /* read-only disk: fall back to an in-memory secret (sessions reset on restart) */
  }
  return fresh;
}
export const TOKEN_SECRET = loadTokenSecret();
export const TOKEN_TTL = '12h';

export const USER_ROLES = {
  ADMIN: 'School Admin',
  PRINCIPAL: 'Principal',
  STAFF: 'Office Staff',
  TEACHER: 'Teacher',
};

export const ALL_USER_ROLES = [USER_ROLES.ADMIN, USER_ROLES.PRINCIPAL, USER_ROLES.STAFF, USER_ROLES.TEACHER];

export const PROVINCES_PK = [
  'Punjab',
  'Sindh',
  'Khyber Pakhtunkhwa',
  'Balochistan',
  'Islamabad Capital Territory',
  'Gilgit-Baltistan',
  'Azad Jammu and Kashmir',
];

export const PAYMENT_CHANNELS_PK = [
  'Cash',
  'Bank Transfer',
  'JazzCash',
  'Easypaisa',
  'Cheque',
  'Card',
];

export const ATTENDANCE_CODES = ['Present', 'Absent', 'Late', 'Leave'];
export const STUDENT_STATES = ['Active', 'Inactive', 'Transferred', 'Alumni'];
export const EVENT_CATEGORIES = ['Event', 'Holiday', 'Meeting', 'Trip', 'Sports Day'];

// ─── Cloudinary ───────────────────────────────────────────────────────────────
export const CLOUDINARY_CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME || '';
export const CLOUDINARY_API_KEY    = process.env.CLOUDINARY_API_KEY    || '';
export const CLOUDINARY_API_SECRET = process.env.CLOUDINARY_API_SECRET || '';

// "cloudinary" | "local"  — controls which storage driver fileStorage uses.
export const FILE_STORAGE_DRIVER = (process.env.FILE_STORAGE_DRIVER || 'local').toLowerCase();

// ─── Supabase ─────────────────────────────────────────────────────────────────
export const SUPABASE_URL             = process.env.SUPABASE_URL              || '';
export const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

// "supabase" | "json" — controls which database driver the app uses.
export const DB_DRIVER = (process.env.DB_DRIVER || 'json').toLowerCase();
