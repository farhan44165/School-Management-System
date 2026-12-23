import fs from 'fs';
import path from 'path';
import { BACKUP_FOLDER, DB_FILE_PATH, UPLOADS_FOLDER } from '../config/env.js';
import { buildInitialSeed } from './initialSeed.js';
import { compactDateParts, timestampKarachi, uid } from '../utils/dateKarachi.js';
import { ensureRollNumbers } from '../utils/rollNo.js';

/**
 * Build a completely blank system state from the current settings.
 * Keeps only: the Admin account, school settings, classes, subjects,
 * fee structures, and academic sessions — everything else is wiped to zero.
 * No dummy students, no dummy staff, no demo data whatsoever.
 */
function buildBlankState(currentState) {
  const seed = buildInitialSeed();
  // Keep the current admin user if it exists, otherwise use the seed admin
  const currentAdmin = (currentState?.users || []).find((u) => u.role === 'School Admin');
  const adminUser = currentAdmin || seed.users.find((u) => u.role === 'School Admin');

  return {
    meta: {
      schemaVersion: 2,
      schoolCode:    currentState?.meta?.schoolCode || 'MY-SCHOOL',
      lastUpdated:   timestampKarachi(),
      nextAdmissionSeq: 1,
      nextInvoiceSeq:   1001,
      nextReceiptSeq:   5001,
      lastAutoBillingMonth: null,
      lastAutoPayrollMonth: null,
    },
    // Keep current school settings (name, address etc.) but clear logoUrl and
    // timetableSlots — the logo file is deleted separately by the controller,
    // and the timetable itself is wiped so stale slot config would cause UI issues.
    settings: currentState?.settings
      ? { ...currentState.settings, logoUrl: '', timetableSlots: [] }
      : seed.settings,
    users:    adminUser ? [adminUser] : [],
    // Keep structural/reference data so the school doesn't have to recreate everything
    academicSessions: currentState?.academicSessions || seed.academicSessions,
    classes:          currentState?.classes          || seed.classes,
    subjects:         currentState?.subjects         || seed.subjects,
    feeStructures:    currentState?.feeStructures    || seed.feeStructures,
    // Wipe all transactional data
    staff:             [],
    students:          [],
    attendance:        [],
    studentAttendance: [],
    feeInvoices:       [],
    feePayments:       [],
    finance: {
      expenses:          [],
      incomes:           [],
      expenseCategories: ['Utilities', 'Maintenance', 'Salaries', 'Supplies', 'Events', 'Other'],
      budgets:           [],
    },
    examinations:      [],
    examMarks:         [],
    timetable:         [],
    events:            [],
    messages:          [],
    complaints:        [],
    leaveRequests:     [],
    payrolls:          [],
    deletedStudents:   [],
    deletedUsers:      [],
    documentLogs:      [],
    deletedDocuments:  [],
    resultCards:       [],
    savedResultCards:  [],
    deletedResultCards:[],
    archivedSessions:  [],
    auditLogs:         [],
  };
}

const REQUIRED_KEYS = [
  'meta',
  'settings',
  'users',
  'academicSessions',
  'classes',
  'subjects',
  'staff',
  'students',
  'attendance',
  'feeStructures',
  'feeInvoices',
  'feePayments',
  'finance',
  'examinations',
  'examMarks',
  'timetable',
  'events',
  'auditLogs',
];

export function validateDatabaseSchema(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valid: false, error: 'Root JSON must be an object.' };
  }
  for (const key of REQUIRED_KEYS) {
    if (!(key in payload)) {
      return { valid: false, error: `Missing required key "${key}".` };
    }
  }
  if (!Array.isArray(payload.users) || payload.users.length === 0) {
    return { valid: false, error: 'Users collection must be a non-empty array.' };
  }
  if (!Array.isArray(payload.students) || !Array.isArray(payload.classes) || !Array.isArray(payload.staff)) {
    return { valid: false, error: 'Students, classes, and staff must be arrays.' };
  }
  if (!payload.finance || !Array.isArray(payload.finance.expenses) || !Array.isArray(payload.finance.incomes)) {
    return { valid: false, error: 'Finance object must include expenses and incomes arrays.' };
  }
  return { valid: true };
}

const OPTIONAL_ARRAY_KEYS = [
  'deletedStudents',
  'deletedUsers',
  'messages',
  'studentAttendance',
  'archivedSessions',
  'complaints',
  'documentLogs',
  'deletedDocuments',
  'resultCards',
  'savedResultCards',
  'deletedResultCards',
  'leaveRequests',
  'payrolls',
];

export function normalizeDatabaseCollections(state) {
  for (const key of OPTIONAL_ARRAY_KEYS) {
    if (!Array.isArray(state[key])) state[key] = [];
  }
  return state;
}

export class JsonDatabase {
  constructor(dbPath = DB_FILE_PATH, backupDir = BACKUP_FOLDER) {
    this.dbPath = dbPath;
    this.backupDir = backupDir;
    this.queue = Promise.resolve();
    this.state = null;
    this.boot();
  }

  ensureDirectories() {
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    fs.mkdirSync(this.backupDir, { recursive: true });
    fs.mkdirSync(UPLOADS_FOLDER, { recursive: true });
  }

  ready() {
    return Promise.resolve();
  }
  boot() {
    this.ensureDirectories();
    if (fs.existsSync(this.dbPath)) {
      const raw = fs.readFileSync(this.dbPath, 'utf-8');
      const parsed = JSON.parse(raw);
      const check = validateDatabaseSchema(parsed);
      if (!check.valid) throw new Error(check.error);
      this.state = normalizeDatabaseCollections(parsed);
      if (ensureRollNumbers(this.state.students)) {
        this.writeAtomicallySync(this.state);
      }
    } else {
      this.state = buildInitialSeed();
      ensureRollNumbers(this.state.students);
      this.writeAtomicallySync(this.state);
    }
  }

  writeAtomicallySync(dataObj) {
    this.ensureDirectories();
    const check = validateDatabaseSchema(dataObj);
    if (!check.valid) {
      throw new Error(`Invalid database state: ${check.error}`);
    }
    dataObj.meta.lastUpdated = timestampKarachi();
    const serialized = JSON.stringify(dataObj, null, 2);
    JSON.parse(serialized);
    const tmpPath = `${this.dbPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, serialized, 'utf-8');
    fs.renameSync(tmpPath, this.dbPath);
  }

  read() {
    return this.state;
  }

  async commit(mutator) {
    const job = this.queue.then(async () => {
      const draft = structuredClone(this.state);
      const result = await mutator(draft);
      this.writeAtomicallySync(draft);
      this.state = draft;
      return result;
    });
    this.queue = job.catch(() => {});
    return job;
  }

  appendAudit(draft, { user, action, module, details, targetStaffId = '', targetUserId = '', meta = null }) {
    if (!Array.isArray(draft.auditLogs)) draft.auditLogs = [];
    draft.auditLogs.unshift({
      id: uid('aud'),
      timestamp: timestampKarachi(),
      userId: user?.id || 'system',
      userName: user?.name || 'System',
      role: user?.role || 'System',
      action,
      module,
      details,
      ...(targetStaffId ? { targetStaffId } : {}),
      ...(targetUserId ? { targetUserId } : {}),
      ...(meta ? { meta } : {}),
    });
    if (draft.auditLogs.length > 2000) {
      draft.auditLogs = draft.auditLogs.slice(0, 2000);
    }
  }

  createSnapshot(tag = 'manual') {
    this.ensureDirectories();
    const p = compactDateParts();
    const cleanTag = String(tag).replace(/[^a-zA-Z0-9_-]/g, '');
    const fileName = `snapshot-${p.year}${p.month}${p.day}-${p.hour}${p.minute}${p.second}-${cleanTag}.json`;
    const filePath = path.join(this.backupDir, fileName);
    fs.writeFileSync(filePath, JSON.stringify(this.state, null, 2), 'utf-8');
    const stat = fs.statSync(filePath);
    return { fileName, sizeBytes: stat.size, createdAt: timestampKarachi() };
  }

  listSnapshots() {
    this.ensureDirectories();
    return fs
      .readdirSync(this.backupDir)
      .filter((f) => f.endsWith('.json'))
      .map((fileName) => {
        const stat = fs.statSync(path.join(this.backupDir, fileName));
        return {
          fileName,
          sizeBytes: stat.size,
          modifiedAt: timestampKarachi(stat.mtime),
          mtimeMs: stat.mtimeMs,
        };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
  }

  readSnapshot(fileName) {
    const safe = path.basename(fileName);
    const full = path.join(this.backupDir, safe);
    if (!fs.existsSync(full)) throw new Error('Backup snapshot not found.');
    return fs.readFileSync(full, 'utf-8');
  }

  async restore(payload, user) {
    const check = validateDatabaseSchema(payload);
    if (!check.valid) throw new Error(`Backup validation failed: ${check.error}`);
    const safetySnapshot = this.createSnapshot('pre-restore');
    const job = this.queue.then(async () => {
      const nextState = normalizeDatabaseCollections(structuredClone(payload));
      this.appendAudit(nextState, {
        user,
        action: 'DATA_RESTORED',
        module: 'Settings',
        details: `Restored data from backup. Pre-restore snapshot: ${safetySnapshot.fileName}`,
      });
      this.writeAtomicallySync(nextState);
      this.state = nextState;
      return { safetySnapshot };
    });
    this.queue = job.catch(() => {});
    return job;
  }

  async resetToSeed(user) {
    const safetySnapshot = this.createSnapshot('pre-reset');
    const job = this.queue.then(async () => {
      const blank = buildBlankState(this.state);
      this.appendAudit(blank, {
        user,
        action: 'FULL_RESET',
        module: 'Settings',
        details: `All data wiped. System reset to blank. Pre-reset snapshot: ${safetySnapshot.fileName}`,
      });
      this.writeAtomicallySync(blank);
      this.state = blank;
      return { safetySnapshot };
    });
    this.queue = job.catch(() => {});
    return job;
  }

  async clearAll(user) {
    return this.resetToSeed(user);
  }
}

export const jsonDb = new JsonDatabase();
