/**
 * Cloudinary storage driver.
 *
 * Implements the same interface as the local fileStorage so controllers
 * never need to know which driver is active:
 *
 *   saveFile({ buffer, originalName, mimeType, category, prefix })
 *     → { url, storageKey, fileName, mimeType, size }
 *
 *   deleteByUrl(publicUrl)
 *     → boolean
 *
 * Files are organised into Cloudinary folders matching the upload category
 * (students, staff, school, documents, misc) so the Media Library stays tidy.
 *
 * The returned `url` is the Cloudinary secure HTTPS URL.
 * `storageKey` is the Cloudinary public_id (used for deletion).
 */

import { v2 as cloudinary } from 'cloudinary';
import crypto from 'crypto';
import { Readable } from 'stream';
import {
  CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET,
  UPLOAD_CATEGORIES,
} from '../config/env.js';

// ── Configure once ────────────────────────────────────────────────────────────
cloudinary.config({
  cloud_name: CLOUDINARY_CLOUD_NAME,
  api_key:    CLOUDINARY_API_KEY,
  api_secret: CLOUDINARY_API_SECRET,
  secure:     true,
});

// ── Helpers ───────────────────────────────────────────────────────────────────

import path from 'path';

/**
 * Maps every supported MIME type to:
 *   ext          – canonical file extension
 *   resourceType – Cloudinary upload resource_type
 *                  'image' | 'video' | 'raw'
 */
const MIME_MAP = {
  // ── Images ────────────────────────────────────────────────
  'image/jpeg':         { ext: '.jpg',  resourceType: 'image' },
  'image/jpg':          { ext: '.jpg',  resourceType: 'image' },
  'image/png':          { ext: '.png',  resourceType: 'image' },
  'image/webp':         { ext: '.webp', resourceType: 'image' },
  'image/gif':          { ext: '.gif',  resourceType: 'image' },
  'image/bmp':          { ext: '.bmp',  resourceType: 'image' },
  'image/tiff':         { ext: '.tiff', resourceType: 'image' },
  'image/heic':         { ext: '.heic', resourceType: 'image' },
  'image/heif':         { ext: '.heif', resourceType: 'image' },
  // ── Videos ────────────────────────────────────────────────
  'video/mp4':          { ext: '.mp4',  resourceType: 'video' },
  'video/webm':         { ext: '.webm', resourceType: 'video' },
  'video/ogg':          { ext: '.ogv',  resourceType: 'video' },
  'video/quicktime':    { ext: '.mov',  resourceType: 'video' },
  'video/x-msvideo':   { ext: '.avi',  resourceType: 'video' },
  'video/x-matroska':  { ext: '.mkv',  resourceType: 'video' },
  'video/3gpp':         { ext: '.3gp',  resourceType: 'video' },
  // ── Documents / Raw ───────────────────────────────────────
  'application/pdf':                                                           { ext: '.pdf',  resourceType: 'raw' },
  'application/msword':                                                        { ext: '.doc',  resourceType: 'raw' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':  { ext: '.docx', resourceType: 'raw' },
  'application/vnd.ms-excel':                                                  { ext: '.xls',  resourceType: 'raw' },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':        { ext: '.xlsx', resourceType: 'raw' },
  'application/vnd.ms-powerpoint':                                             { ext: '.ppt',  resourceType: 'raw' },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation':{ ext: '.pptx', resourceType: 'raw' },
  'text/plain':         { ext: '.txt',  resourceType: 'raw' },
  'text/csv':           { ext: '.csv',  resourceType: 'raw' },
  'application/zip':    { ext: '.zip',  resourceType: 'raw' },
  'application/x-zip-compressed': { ext: '.zip', resourceType: 'raw' },
};

// Extension → MIME fallback (when mimeType is missing/wrong)
const EXT_TO_MIME = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.gif': 'image/gif',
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

const SUPPORTED_TYPES = Object.keys(MIME_MAP)
  .map((m) => MIME_MAP[m].ext.slice(1).toUpperCase())
  .filter((v, i, a) => a.indexOf(v) === i)
  .join(', ');

function resolveExtension(mimeType, originalName = '') {
  const lowerMime = String(mimeType || '').toLowerCase().split(';')[0].trim();
  if (MIME_MAP[lowerMime]) {
    const { ext, resourceType } = MIME_MAP[lowerMime];
    return { ext, resourceType, mimeType: lowerMime === 'image/jpg' ? 'image/jpeg' : lowerMime };
  }
  // Fall back to file extension
  const ext = path.extname(String(originalName || '')).toLowerCase();
  const fallbackMime = EXT_TO_MIME[ext];
  if (fallbackMime && MIME_MAP[fallbackMime]) {
    return { ext, resourceType: MIME_MAP[fallbackMime].resourceType, mimeType: fallbackMime };
  }
  throw Object.assign(
    new Error(`Unsupported file type. Allowed: ${SUPPORTED_TYPES}.`),
    { statusCode: 400 },
  );
}

function normalizeCategory(category) {
  const clean = String(category || 'misc').trim().toLowerCase();
  if (!UPLOAD_CATEGORIES.includes(clean)) {
    throw Object.assign(
      new Error(`Invalid upload category "${category}".`),
      { statusCode: 400 },
    );
  }
  return clean;
}

function sanitizePrefix(prefix) {
  return String(prefix || 'file').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'file';
}

/** Upload a Buffer to Cloudinary via an upload_stream. */
function uploadBuffer(buffer, options) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (err, result) => {
      if (err) return reject(err);
      resolve(result);
    });
    Readable.from(buffer).pipe(stream);
  });
}

/**
 * Extract the Cloudinary public_id from a secure URL.
 *
 * URL format: https://res.cloudinary.com/<cloud>/image/upload/v<ver>/<folder>/<name>.<ext>
 * or for raw:  https://res.cloudinary.com/<cloud>/raw/upload/v<ver>/<folder>/<name>.<ext>
 *
 * We strip the version segment and extension to get the public_id.
 */
function publicIdFromUrl(url) {
  if (typeof url !== 'string') return null;
  try {
    const u = new URL(url);
    // pathname: /<cloud>/<resource_type>/upload/v<version>/<public_id>.<ext>
    const parts = u.pathname.split('/');
    // Find the 'upload' segment index
    const uploadIdx = parts.indexOf('upload');
    if (uploadIdx === -1) return null;
    // Everything after the version segment (v12345) is the public_id + extension
    const afterUpload = parts.slice(uploadIdx + 1);
    // Skip version token (starts with 'v' followed by digits)
    const start = /^v\d+$/.test(afterUpload[0] || '') ? 1 : 0;
    const withExt = afterUpload.slice(start).join('/');
    // Cloudinary preserves the file extension in public_id for raw assets
    if (u.pathname.includes('/raw/upload/')) return withExt;
    const dotIdx = withExt.lastIndexOf('.');
    return dotIdx !== -1 ? withExt.slice(0, dotIdx) : withExt;
  } catch {
    return null;
  }
}

// ── Driver ────────────────────────────────────────────────────────────────────

export const cloudinaryStorage = {

  /** Satisfy the same ensureFolders() call made in app.js — no-op for Cloudinary. */
  ensureFolders() { /* Cloudinary folders are created on first upload */ },

  async checkConnection() {
    try {
      await cloudinary.api.ping();
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Upload a Buffer and return a descriptor compatible with the local driver.
   *
   * @param {{ buffer: Buffer, originalName?: string, mimeType?: string, category?: string, prefix?: string }} opts
   * @returns {{ url: string, storageKey: string, fileName: string, mimeType: string, size: number }}
   */
  async saveFile({ buffer, originalName = '', mimeType = '', category = 'misc', prefix = 'file' }) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      throw Object.assign(new Error('Uploaded file is empty.'), { statusCode: 400 });
    }

    const safeCat    = normalizeCategory(category);
    const safePrefix = sanitizePrefix(prefix);
    const { resourceType, mimeType: normalizedMime } = resolveExtension(mimeType, originalName);

    // public_id = sms/<category>/<prefix>_<timestamp>_<random>
    const publicId = `sms/${safeCat}/${safePrefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    const isImage = resourceType === 'image';

    const result = await uploadBuffer(buffer, {
      public_id:     publicId,
      resource_type: resourceType,
      overwrite:     false,
      // Auto quality/format only for images (not video or raw)
      ...(isImage ? { fetch_format: 'auto', quality: 'auto' } : {}),
    });

    return {
      url:        result.secure_url,
      storageKey: result.public_id,
      fileName:   result.public_id.split('/').pop(),
      mimeType:   normalizedMime,
      size:       result.bytes,
    };
  },

  /**
   * Delete a file from Cloudinary by its secure URL.
   * Returns true if deleted, false if not found / not a Cloudinary URL.
   */
  async deleteByUrl(fileUrl) {
    if (typeof fileUrl !== 'string' || !fileUrl.includes('cloudinary.com')) return false;
    const publicId = publicIdFromUrl(fileUrl);
    if (!publicId) return false;

    // Determine resource type from the URL path segment
    let resourceType = 'image';
    if (fileUrl.includes('/raw/upload/'))   resourceType = 'raw';
    if (fileUrl.includes('/video/upload/')) resourceType = 'video';

    try {
      const result = await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
      return result.result === 'ok';
    } catch {
      return false;
    }
  },

  /**
   * deleteIfUnreferenced — called by cleanupRemovedMedia.
   * On Cloudinary we always delete if the URL is no longer referenced
   * (the ref-check is handled by the caller in fileStorage.js).
   */
  async deleteIfUnreferenced(fileUrl, _db) {
    return this.deleteByUrl(fileUrl);
  },
};
