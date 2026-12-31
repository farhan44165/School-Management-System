import { db } from '../../storage/db.js';
import { normalizeDatabaseCollections, validateDatabaseSchema } from '../../storage/jsonDatabase.js';
import { fileStorage } from '../../services/fileStorage.js';

export function getSettings(req, res) {
  const state = db.read();
  res.json({ success: true, data: { settings: state.settings, meta: state.meta } });
}

export async function updateSettings(req, res, next) {
  try {
    const b = req.body || {};
    const prevLogoUrl = db.read().settings?.logoUrl || '';
    const nextLogoUrl = b.logoUrl !== undefined
      ? await fileStorage.persistDataUrlIfNeeded(b.logoUrl, { category: 'school', prefix: 'logo' })
      : undefined;
    const updated = await db.commit((draft) => {
      const fields = ['schoolName', 'tagline', 'registrationNo', 'address', 'city', 'province', 'phone', 'mobile', 'email', 'website', 'feeSettings', 'attendanceSettings', 'gradingRules'];
      for (const f of fields) {
        if (b[f] !== undefined) draft.settings[f] = b[f];
      }
      if (nextLogoUrl !== undefined) draft.settings.logoUrl = nextLogoUrl;
      db.appendAudit(draft, { user: req.user, action: 'SETTINGS_UPDATED', module: 'Settings', details: 'Updated school settings.' });
      return draft.settings;
    });
    if (prevLogoUrl && prevLogoUrl !== updated.logoUrl) {
      fileStorage.deleteIfUnreferenced(prevLogoUrl, db.read());
    }
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export function getAuditLogs(req, res) {
  const { limit = 100 } = req.query;
  res.json({ success: true, data: db.read().auditLogs.slice(0, Number(limit) || 100) });
}

// ── Helpers ───────────────────────────────────────────────────────────────────

// Returns true if the active driver is JsonDatabase (has snapshot methods).
function isJsonDriver() {
  return typeof db.listSnapshots === 'function';
}

// ── Backup / restore endpoints ────────────────────────────────────────────────
// Snapshot files (create/list/restore from file) only exist on the JSON driver.
// All other backup operations (export, restore from JSON body) work on both drivers.

export function listBackups(req, res) {
  if (!isJsonDriver()) {
    // Supabase driver: no server-side snapshot files; direct the admin to Supabase's
    // built-in backup tools and remind them they can still export a portable JSON file.
    return res.json({
      success: true,
      data: [],
      message: 'Server-side snapshot files are not available with the Supabase driver. Use "Export Current Data" to download a portable JSON backup, or manage backups via your Supabase project dashboard.',
    });
  }
  res.json({ success: true, data: db.listSnapshots() });
}

export async function createBackup(req, res, next) {
  if (!isJsonDriver()) {
    return res.status(501).json({
      success: false,
      message: 'Server-side snapshot creation is only available with the JSON database driver. Use "Export Current Data" to download a portable JSON backup.',
    });
  }
  try {
    const snap = db.createSnapshot('manual');
    await db.commit((draft) => {
      db.appendAudit(draft, { user: req.user, action: 'BACKUP_CREATED', module: 'Settings', details: `Created snapshot ${snap.fileName}.` });
    });
    res.status(201).json({ success: true, data: snap });
  } catch (err) {
    next(err);
  }
}

// exportCurrent works on both drivers — it serialises the in-memory state.
export function exportCurrent(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="school-backup-${new Date().toISOString().slice(0, 10)}.json"`);
  res.send(JSON.stringify(db.read(), null, 2));
}

export async function restoreData(req, res, next) {
  try {
    const { backupData, fileName } = req.body || {};
    let parsed = backupData;

    // fileName-based restore requires the JSON driver (snapshot files live on disk).
    if (!parsed && fileName) {
      if (!isJsonDriver()) {
        return res.status(501).json({
          success: false,
          message: 'Restoring from a snapshot file is only available with the JSON database driver. Upload the JSON file contents as backupData instead.',
        });
      }
      parsed = JSON.parse(db.readSnapshot(fileName));
    }

    if (!parsed) return res.status(400).json({ success: false, message: 'Provide backupData or fileName.' });

    const check = validateDatabaseSchema(parsed);
    if (!check.valid) return res.status(400).json({ success: false, message: `Invalid backup: ${check.error}` });

    if (isJsonDriver()) {
      // JSON driver: atomic file swap + pre-restore snapshot.
      const result = await db.restore(parsed, req.user);
      return res.json({ success: true, message: 'Data restored safely.', safetySnapshot: result.safetySnapshot });
    }

    // Supabase driver: commit the parsed payload as the new state.
    // The diff engine in persistDiff will upsert / delete accordingly.
    const normalized = normalizeDatabaseCollections({ ...parsed });
    if (!normalized.finance.budgets) normalized.finance.budgets = [];
    await db.commit((draft) => {
      Object.assign(draft, normalized);
      db.appendAudit(draft, {
        user: req.user,
        action: 'DATA_RESTORED',
        module: 'Settings',
        details: 'Restored data from uploaded JSON backup.',
      });
    });
    res.json({ success: true, message: 'Data restored successfully into Supabase.' });
  } catch (err) {
    next(err);
  }
}

export async function resetDemo(req, res, next) {
  try {
    const { confirmText } = req.body || {};
    if (confirmText !== 'RESET') {
      return res.status(400).json({ success: false, message: 'Type RESET to confirm.' });
    }

    // Collect all uploaded file URLs before wiping — we'll delete them from
    // Cloudinary / local disk after the DB reset succeeds.
    const stateBefore = db.read();
    const urlsToDelete = collectUploadedUrls(stateBefore);

    await db.resetToSeed(req.user);

    // Fire-and-forget cleanup of uploaded files — non-fatal if any fail.
    deleteUploadedUrls(urlsToDelete);

    res.json({
      success: true,
      message: 'Done. All data has been permanently deleted. The system is now completely blank and ready to use.',
    });
  } catch (err) {
    next(err);
  }
}

export async function clearAllData(req, res, next) {
  try {
    const { confirmText, password } = req.body || {};
    if (confirmText !== 'DELETE ALL') {
      return res.status(400).json({ success: false, message: 'Type DELETE ALL to confirm.' });
    }
    if (!password) {
      return res.status(400).json({ success: false, message: 'Admin password is required to delete all data.' });
    }
    const bcrypt = await import('bcryptjs');
    const state = db.read();
    const adminUser = state.users.find((u) => u.id === req.user.id);
    const passwordMatch = adminUser ? await bcrypt.default.compare(String(password), adminUser.passwordHash) : false;
    if (!passwordMatch) {
      return res.status(403).json({ success: false, message: 'Incorrect password. Deletion denied.' });
    }

    // Same as resetDemo — collect URLs before wiping.
    const urlsToDelete = collectUploadedUrls(state);

    await db.clearAll(req.user);

    deleteUploadedUrls(urlsToDelete);

    res.json({
      success: true,
      message: 'Done. All data has been permanently deleted. The system is now completely blank and ready to use.',
    });
  } catch (err) {
    next(err);
  }
}

// ── Helpers for upload cleanup on reset ───────────────────────────────────────

/**
 * Collect every uploaded file URL from the current DB state:
 * school logo, all student photos + documents, all staff photos + documents.
 */
function collectUploadedUrls(state) {
  const urls = new Set();
  const prefix = fileStorage.publicPrefix;

  const addUrl = (u) => {
    if (typeof u === 'string' && u && u.startsWith(prefix)) urls.add(u);
  };

  // School logo
  addUrl(state.settings?.logoUrl);

  // Students
  for (const s of state.students || []) {
    addUrl(s.photoUrl);
    for (const d of s.documents || []) addUrl(d?.url);
  }

  // Staff
  for (const s of state.staff || []) {
    addUrl(s.photoUrl);
    for (const d of s.documents || []) addUrl(d?.url);
  }

  // Deleted students (archive)
  for (const ds of state.deletedStudents || []) {
    addUrl(ds.studentSnapshot?.photoUrl);
    for (const d of ds.studentSnapshot?.documents || []) addUrl(d?.url);
  }

  // Deleted users / staff (archive)
  for (const du of state.deletedUsers || []) {
    addUrl(du.staffSnapshot?.photoUrl);
    for (const d of du.staffSnapshot?.documents || []) addUrl(d?.url);
  }

  return urls;
}

/**
 * Delete all collected URLs from storage. Fire-and-forget — errors are logged
 * but do not affect the already-completed DB reset.
 */
function deleteUploadedUrls(urls) {
  for (const url of urls) {
    Promise.resolve(fileStorage.deleteByUrl(url)).catch((err) => {
      console.warn(`[reset] Could not delete uploaded file ${url}:`, err?.message);
    });
  }
}
