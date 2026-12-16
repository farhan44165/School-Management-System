/**
 * fileStorage — unified file-storage facade.
 *
 * Reads FILE_STORAGE_DRIVER from env:
 *   "cloudinary"  → uploads go to Cloudinary  (returns https://res.cloudinary.com/... URLs)
 *   "local"       → uploads saved to data/uploads/ on disk  (returns /api/uploads/... URLs)
 *
 * All controllers call fileStorage.saveFile / deleteByUrl / persistDataUrlIfNeeded /
 * normalizeDocuments / cleanupRemovedMedia — none of them need to know the driver.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { FILE_STORAGE_DRIVER, UPLOAD_CATEGORIES, UPLOADS_FOLDER } from '../config/env.js';
import { cloudinaryStorage } from './cloudinaryStorage.js';

// ─────────────────────────────────────────────────────────────────────────────
// Local-disk driver (unchanged from original implementation)
// ─────────────────────────────────────────────────────────────────────────────

const MIME_TO_EXT = {
  'image/jpeg':         '.jpg',
  'image/jpg':          '.jpg',
  'image/png':          '.png',
  'image/webp':         '.webp',
  'image/gif':          '.gif',
  'image/svg+xml':      '.svg',
  'image/bmp':          '.bmp',
  'image/tiff':         '.tiff',
  'image/heic':         '.heic',
  'image/heif':         '.heif',
  'video/mp4':          '.mp4',
  'video/webm':         '.webm',
  'video/ogg':          '.ogv',
  'video/quicktime':    '.mov',
  'video/x-msvideo':   '.avi',
  'video/x-matroska':  '.mkv',
  'video/3gpp':         '.3gp',
  'application/pdf':    '.pdf',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':   '.docx',
  'application/vnd.ms-excel':                                                   '.xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':         '.xlsx',
  'application/vnd.ms-powerpoint':                                              '.ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
  'text/plain':         '.txt',
  'text/csv':           '.csv',
  'application/zip':    '.zip',
  'application/x-zip-compressed': '.zip',
};

const EXT_TO_MIME = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp', '.tiff': 'image/tiff', '.heic': 'image/heic', '.heif': 'image/heif',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.ogv': 'video/ogg',
  '.mov': 'video/quicktime', '.avi': 'video/x-msvideo', '.mkv': 'video/x-matroska', '.3gp': 'video/3gpp',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.txt': 'text/plain', '.csv': 'text/csv',
  '.zip': 'application/zip',
};

const LOCAL_UPLOAD_PREFIX = '/api/uploads/';

function normalizeCategory(category) {
  const clean = String(category || 'misc').trim().toLowerCase();
  if (!UPLOAD_CATEGORIES.includes(clean)) {
    throw Object.assign(new Error(`Invalid upload category "${category}".`), { statusCode: 400 });
  }
  return clean;
}

function sanitizePrefix(prefix) {
  return String(prefix || 'file').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'file';
}

function resolveExtension(mimeType, originalName = '') {
  const lowerMime = String(mimeType || '').toLowerCase().split(';')[0].trim();
  if (MIME_TO_EXT[lowerMime]) {
    return {
      ext:      MIME_TO_EXT[lowerMime],
      mimeType: lowerMime === 'image/jpg' ? 'image/jpeg' : lowerMime,
    };
  }
  const ext = path.extname(String(originalName || '')).toLowerCase();
  if (EXT_TO_MIME[ext]) return { ext, mimeType: EXT_TO_MIME[ext] };
  throw Object.assign(
    new Error('Unsupported file type. Allowed: JPG, PNG, WEBP, GIF, SVG, BMP, TIFF, HEIC, MP4, WEBM, MOV, AVI, MKV, PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, CSV, ZIP.'),
    { statusCode: 400 },
  );
}

function collectReferencedUploadUrls(db) {
  const refs = new Set();
  if (!db) return refs;
  const addMedia = (rec) => {
    if (!rec) return;
    if (typeof rec.photoUrl === 'string' && rec.photoUrl.startsWith(LOCAL_UPLOAD_PREFIX)) {
      refs.add(rec.photoUrl);
    }
    if (Array.isArray(rec.documents)) {
      for (const doc of rec.documents) {
        const u = doc?.url || doc?.dataUrl;
        if (typeof u === 'string' && u.startsWith(LOCAL_UPLOAD_PREFIX)) refs.add(u);
      }
    }
  };
  for (const s  of db.students      || []) addMedia(s);
  for (const arc of db.deletedStudents || []) addMedia(arc.studentSnapshot);
  for (const stf of db.staff         || []) addMedia(stf);
  for (const arc of db.deletedUsers  || []) addMedia(arc.staffSnapshot);
  if (typeof db.settings?.logoUrl === 'string' && db.settings.logoUrl.startsWith(LOCAL_UPLOAD_PREFIX)) {
    refs.add(db.settings.logoUrl);
  }
  return refs;
}

const localDriver = {
  ensureFolders() {
    fs.mkdirSync(UPLOADS_FOLDER, { recursive: true });
    for (const cat of UPLOAD_CATEGORIES) {
      fs.mkdirSync(path.join(UPLOADS_FOLDER, cat), { recursive: true });
    }
  },

  saveFile({ buffer, originalName = '', mimeType = '', category = 'misc', prefix = 'file' }) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw Object.assign(new Error('Uploaded file is empty.'), { statusCode: 400 });
    }
    const safeCat = normalizeCategory(category);
    const { ext, mimeType: normalizedMime } = resolveExtension(mimeType, originalName);
    const dir = path.join(UPLOADS_FOLDER, safeCat);
    fs.mkdirSync(dir, { recursive: true });
    const fileName = `${sanitizePrefix(prefix)}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
    const fullPath = path.join(dir, fileName);
    fs.writeFileSync(fullPath, buffer);
    return {
      url:        `${LOCAL_UPLOAD_PREFIX}${safeCat}/${fileName}`,
      storageKey: `${safeCat}/${fileName}`,
      fileName,
      mimeType:   normalizedMime,
      size:       buffer.length,
    };
  },

  deleteByUrl(fileUrl) {
    if (typeof fileUrl !== 'string' || !fileUrl.startsWith(LOCAL_UPLOAD_PREFIX)) return false;
    const rel = fileUrl.slice(LOCAL_UPLOAD_PREFIX.length).replace(/^\/+/, '');
    if (!rel) return false;
    const baseDir    = path.resolve(UPLOADS_FOLDER);
    const targetPath = path.resolve(baseDir, rel);
    if (!targetPath.startsWith(baseDir + path.sep)) return false;
    try {
      fs.unlinkSync(targetPath);
      return true;
    } catch (err) {
      if (err?.code === 'ENOENT') return false;
      throw err;
    }
  },

  deleteIfUnreferenced(fileUrl, db) {
    if (typeof fileUrl !== 'string' || !fileUrl.startsWith(LOCAL_UPLOAD_PREFIX)) return false;
    const refs = collectReferencedUploadUrls(db);
    if (refs.has(fileUrl)) return false;
    return this.deleteByUrl(fileUrl);
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Decide which driver to use
// ─────────────────────────────────────────────────────────────────────────────

const useCloudinary = FILE_STORAGE_DRIVER === 'cloudinary';
const driver = useCloudinary ? cloudinaryStorage : localDriver;

console.log(`[fileStorage] driver: ${useCloudinary ? 'Cloudinary ☁️' : 'local disk 💾'}`);

// ─────────────────────────────────────────────────────────────────────────────
// Public facade — same API regardless of driver
// ─────────────────────────────────────────────────────────────────────────────

export const fileStorage = {
  /** The URL prefix used by the active driver (useful for reference checks). */
  get publicPrefix() {
    return useCloudinary ? 'https://res.cloudinary.com/' : LOCAL_UPLOAD_PREFIX;
  },

  /** Create category folders (local) or no-op (Cloudinary). */
  ensureFolders() {
    return driver.ensureFolders();
  },

  checkConnection() {
    return useCloudinary ? driver.checkConnection() : Promise.resolve(true);
  },

  /**
   * Save a file buffer and return a descriptor.
   * Returns a Promise for Cloudinary, a plain value for local.
   * Callers that need the URL should await this.
   */
  saveFile(opts) {
    return driver.saveFile(opts);
  },

  /**
   * Delete a file by its URL.
   * May return a Promise (Cloudinary) or boolean (local).
   */
  deleteByUrl(fileUrl) {
    return driver.deleteByUrl(fileUrl);
  },

  /**
   * Delete only if the URL is no longer referenced anywhere in the DB.
   * Local driver does the ref-check itself; Cloudinary driver skips it
   * (the caller already confirmed the file is being removed from the record).
   */
  deleteIfUnreferenced(fileUrl, db) {
    return driver.deleteIfUnreferenced(fileUrl, db);
  },

  /**
   * Shared cleanup called after update operations.
   * Fires-and-forgets async deletes so the HTTP response isn't delayed.
   */
  cleanupRemovedMedia(prevRec, nextRec, db) {
    if (!prevRec) return;

    const oldUrls = [];
    if (prevRec.photoUrl && prevRec.photoUrl !== nextRec?.photoUrl) {
      oldUrls.push(prevRec.photoUrl);
    }
    const nextDocUrls = new Set(
      (nextRec?.documents || []).map((d) => d?.url || d?.dataUrl).filter(Boolean),
    );
    for (const doc of prevRec.documents || []) {
      const u = doc?.url || doc?.dataUrl;
      if (u && !nextDocUrls.has(u)) oldUrls.push(u);
    }
    for (const u of oldUrls) {
      // Fire-and-forget; errors are non-fatal
      Promise.resolve(this.deleteIfUnreferenced(u, db)).catch(() => {});
    }
  },

  /**
   * If `value` is a Base64 data URL, persist it via the active driver and
   * return the resulting URL.  Regular URLs/paths are returned unchanged.
   * Returns a Promise when using Cloudinary, plain string when local.
   */
  async persistDataUrlIfNeeded(value, { category = 'misc', prefix = 'file' } = {}) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!trimmed.startsWith('data:')) return trimmed;

    const match = trimmed.match(/^data:([^;,]+);base64,(.+)$/s);
    if (!match) {
      throw Object.assign(new Error('Invalid Base64 data URL.'), { statusCode: 400 });
    }
    const [, mimeType, b64] = match;
    const buffer = Buffer.from(b64, 'base64');
    const result = await Promise.resolve(
      driver.saveFile({ buffer, mimeType, category, prefix }),
    );
    return result.url;
  },

  /**
   * Normalize a documents array: persist any Base64 data URLs and return
   * clean document descriptors with resolved URLs.
   */
  async normalizeDocuments(documents, { category = 'misc', prefix = 'doc' } = {}) {
    if (!Array.isArray(documents)) return [];
    const results = await Promise.all(
      documents
        .filter((d) => d && typeof d === 'object')
        .map(async (doc) => {
          const rawUrl =
            typeof doc.url === 'string' && doc.url
              ? doc.url
              : typeof doc.dataUrl === 'string'
              ? doc.dataUrl
              : '';
          const resolvedUrl = await this.persistDataUrlIfNeeded(rawUrl, { category, prefix });
          const out = {
            id:   doc.id || `doc_${crypto.randomBytes(4).toString('hex')}`,
            name: String(doc.name || 'Document').trim(),
            url:  resolvedUrl,
          };
          if (doc.mimeType) out.mimeType = doc.mimeType;
          if (doc.size)     out.size     = doc.size;
          return out;
        }),
    );
    return results.filter((d) => Boolean(d.url));
  },
};
