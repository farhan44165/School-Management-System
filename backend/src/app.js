import fs from 'fs';
import path from 'path';
import express from 'express';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { errorMiddleware } from './middleware/errorMiddleware.js';
import { timestampKarachi } from './utils/dateKarachi.js';
import { db } from './storage/db.js';
import { PROJECT_ROOT, UPLOADS_FOLDER } from './config/env.js';
import { fileStorage } from './services/fileStorage.js';

import authRoutes from './modules/auth/auth.routes.js';
import usersRoutes from './modules/users/users.routes.js';
import studentsRoutes from './modules/students/students.routes.js';
import academicsRoutes from './modules/academics/academics.routes.js';
import attendanceRoutes from './modules/attendance/attendance.routes.js';
import studentAttendanceRoutes from './modules/studentAttendance/studentAttendance.routes.js';
import feesRoutes from './modules/fees/fees.routes.js';
import financeRoutes from './modules/finance/finance.routes.js';
import staffRoutes from './modules/staff/staff.routes.js';
import examsRoutes from './modules/exams/exams.routes.js';
import timetableRoutes from './modules/timetable/timetable.routes.js';
import eventsRoutes from './modules/events/events.routes.js';
import reportsRoutes from './modules/reports/reports.routes.js';
import recordsRoutes from './modules/records/records.routes.js';
import settingsRoutes from './modules/settings/settings.routes.js';
import communicationRoutes from './modules/communication/communication.routes.js';
import complaintsRoutes from './modules/complaints/complaints.routes.js';
import uploadsRoutes from './modules/uploads/uploads.routes.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// ── CORS ──────────────────────────────────────────────────────────────────────
// Restrict to known client origin(s). Set CLIENT_URL in .env for production
// (supports comma-separated origins). Falls back to the Vite dev server.
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    const corsErr = new Error(`CORS: origin "${origin}" is not allowed.`);
    corsErr.statusCode = 403;
    return callback(corsErr);
  },
  credentials: true,
}));

// ── Body parser ───────────────────────────────────────────────────────────────
// Global limit is intentionally small (2 MB) to prevent memory-exhaustion on
// any ordinary route. /api/settings/restore skips this parser so its own
// 150 MB parser in settings.routes.js applies after admin auth checks.
const defaultJsonParser = express.json({ limit: '2mb' });
app.use((req, res, next) => {
  if (req.path === '/api/settings/restore') return next();
  return defaultJsonParser(req, res, next);
});

// ── Security response headers ─────────────────────────────────────────────────
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// ── General API rate limiter ──────────────────────────────────────────────────
// 200 requests per minute per IP across all /api/* routes. This prevents
// accidental double-clicks on bulk endpoints (fee generation, payroll) and
// limits spam without affecting any real usage pattern. File-upload routes
// have their own multer file-size limits on top of this.
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,         // 1 minute
  max: 200,                    // requests per window per IP
  standardHeaders: true,       // return RateLimit-* headers
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please slow down and try again.' },
  skip: (req) => process.env.NODE_ENV === 'test' || (req.method === 'GET' && req.path === '/health'),
});
app.use('/api', apiLimiter);

// ── Login brute-force protection ──────────────────────────────────────────────
// Only FAILED attempts count (20 per 15 min per IP), so many staff logging in
// successfully from the same school Wi-Fi are never locked out.
const loginAttempts = new Map();
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_FAILURES = 20;
app.use('/api/auth/login', (req, res, next) => {
  if (req.method !== 'POST') return next();
  const ip = req.ip || req.socket?.remoteAddress || 'local';
  const now = Date.now();
  if (loginAttempts.size > 1000) {
    for (const [key, val] of loginAttempts.entries()) {
      if (now > val.resetAt) loginAttempts.delete(key);
    }
  }
  let entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    entry = { count: 0, resetAt: now + LOGIN_WINDOW_MS };
    loginAttempts.set(ip, entry);
  }
  if (entry.count >= LOGIN_MAX_FAILURES) {
    return res.status(429).json({
      success: false,
      message: 'Too many failed login attempts. Please wait a few minutes and try again.',
    });
  }
  res.on('finish', () => {
    if (res.statusCode === 401 || res.statusCode === 400) entry.count += 1;
    else if (res.statusCode < 400) entry.count = 0;
  });
  next();
});

// ── Health & public school info ───────────────────────────────────────────────
app.get('/api/health', async (req, res) => {
  const [databaseConnected, storageConnected] = await Promise.all([
    typeof db.checkConnection === 'function' ? db.checkConnection() : true,
    fileStorage.checkConnection(),
  ]);

  res.json({
    success: true,
    service: 'Pakistani School Management System v2',
    timezone: 'Asia/Karachi',
    timestamp: timestampKarachi(),
    services: {
      database: databaseConnected,
      storage: storageConnected,
    },
  });
});

app.get('/api/school-info', (req, res) => {
  const { schoolName, tagline, city, province, address, phone, registrationNo, logoUrl } = db.read().settings;
  res.json({ success: true, data: { schoolName, tagline, city, province, address, phone, registrationNo, logoUrl: logoUrl || '' } });
});

function sendDynamicManifest(req, res) {
  const { schoolName, tagline } = db.read().settings || {};
  const name = (schoolName || '').trim() || 'My School';
  const manifest = {
    name,
    short_name: name,
    description: (tagline || '').trim() || 'Complete Pakistani School Management System with offline support and background sync.',
    start_url: '/',
    display: 'standalone',
    background_color: '#F4F7FB',
    theme_color: '#11999D',
    orientation: 'any',
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any maskable',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable',
      },
    ],
  };
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.json(manifest);
}

app.get('/api/manifest.webmanifest', sendDynamicManifest);
app.get('/manifest.webmanifest', sendDynamicManifest);

// ── API routes ────────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/students', studentsRoutes);
app.use('/api/academics', academicsRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/student-attendance', studentAttendanceRoutes);
app.use('/api/fees', feesRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/examinations', examsRoutes);
app.use('/api/timetable', timetableRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/records', recordsRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/communication', communicationRoutes);
app.use('/api/complaints', complaintsRoutes);

fileStorage.ensureFolders();
app.use('/api/uploads', (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', 'sandbox');
  next();
}, express.static(UPLOADS_FOLDER, { index: false, dotfiles: 'deny', maxAge: '7d' }));
app.use('/api/uploads', uploadsRoutes);

app.use('/api/*', (req, res) => {
  res.status(404).json({ success: false, message: `Endpoint not found: ${req.method} ${req.originalUrl}` });
});

// ── Production static serving ─────────────────────────────────────────────────
// If the frontend has been built (npm run build), serve it from this same
// server so the whole system runs with one command on a single port (port 5000).
const FRONTEND_DIST = path.join(PROJECT_ROOT, 'frontend', 'dist');
if (fs.existsSync(path.join(FRONTEND_DIST, 'index.html'))) {
  app.use(express.static(FRONTEND_DIST, { index: false, maxAge: '1h' }));
  app.get('*', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
  });
}

app.use(errorMiddleware);
export default app;
