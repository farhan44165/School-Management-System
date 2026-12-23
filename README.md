# My School — Pakistani School Management System (v2)

A complete, modular School Management System built for Pakistan (**PKR `Rs.`**, **Asia/Karachi** timezone, **`DD-MM-YYYY`** dates, **`+92`** phone formats, Pakistani provinces, JazzCash/Easypaisa/Bank/Cash) using **React.js + Vite + Tailwind CSS + Redux Toolkit + RTK Query + Node.js + Express.js**.

Supports **pluggable storage** (`json` local file or **Supabase** PostgreSQL) and **pluggable file uploads** (`local` disk or **Cloudinary**), plus **PWA / offline sync** support.

---

## 1. Prerequisites
- **Node.js (v18+ LTS)** from [https://nodejs.org/](https://nodejs.org/)
- Optional: **Supabase** project (for cloud database) and **Cloudinary** account (for cloud media storage)

---

## 2. How to Run

### First time only: install everything
```bash
npm run install:all
```
(or manually: `cd backend && npm install` then `cd ../frontend && npm install`)

### Configure environment variables
Copy `backend/.env.example` to `backend/.env` (and optionally `frontend/.env.example` to `frontend/.env`) and set the values you need:

| Variable | Purpose |
| :--- | :--- |
| `PORT` | Backend port (default `5000`) |
| `CLIENT_URL` | Allowed CORS origin(s), comma-separated (default `http://localhost:5173`) |
| `JWT_SECRET` | Login-token signing secret. If unset, a random secret is generated once and saved in `data/.jwt-secret` |
| `DB_DRIVER` | `json` (default, local file) or `supabase` (PostgreSQL) |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Required when `DB_DRIVER=supabase` |
| `FILE_STORAGE_DRIVER` | `local` (default, `data/uploads/`) or `cloudinary` |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Required when `FILE_STORAGE_DRIVER=cloudinary` |
| `SMS_DATA_DIR` | Store local JSON data somewhere other than `./data` |

### Option A — Development (one command, auto-reload)
```bash
npm run dev
```
Starts the backend (`http://localhost:5000`) **and** the frontend (`http://localhost:5173`) together.  
Open **http://localhost:5173** in your browser.

### Option B — Production / Single port
```bash
npm run build     # builds the frontend once into frontend/dist
npm start         # backend serves both the API and the built app
```
Open **http://localhost:5000**.

### Option C — Two separate terminals
```bash
cd backend && npm start        # Terminal 1 → http://localhost:5000
cd frontend && npm run dev     # Terminal 2 → http://localhost:5173
```

### Run the automated tests
```bash
npm test
```
Tests run against a temporary local JSON database — your real school data is never touched.

---

## 3. Admin Login Credentials

| Role | Email | Password |
| :--- | :--- | :--- |
| **School Admin** | `admin@school.edu.pk` | `Admin@123` |

> Change the default password immediately in **Settings** or via **Change Password** before deploying to production.

---

## 4. Key Features & Modules
- **Core Management**: Dashboard, Students, Admissions, Academics (Sessions, Classes, Sections, Subjects, Promotions/Transfers), Staff & Payroll, Leave Requests
- **Attendance**: Staff Attendance (with self check-in/out) and Student Attendance (with absent SMS alerts)
- **Fees & Finance**: Fee Structures, Monthly Challans (auto-generated on the 1st), Payments/Refunds, Incomes, Expenses (with approval workflow), Budgets
- **Examinations & Timetable**: Exams, Marks Entry/Unlock, Result Cards/DMCs, Timetable with conflict detection
- **Operations & Records**: Events, Communication/Announcements, **Complaints** (submit, reply, edit, delete, status tracking), Documents, Reports, **Records & Archive** (archived students/users/documents/result cards, complaints log, and audit history), Settings & Backups

---

## 5. Security Highlights
- Password hashing with `bcryptjs` and JWT authentication with automatic expiration checks
- Role-Based Access Control (`School Admin`, `Principal`, `Office Staff`, `Teacher`) across API routes and frontend guards
- Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, CSP `sandbox` on uploads)
- Global API rate limiting (`200 req/min/IP`) and failed-attempt-only login throttling (`20 failures/15 min/IP`)
- Restricted JSON body limit (`2 MB` default; separate limit on admin restore route) and `multer` file-upload limits (`15 MB` per file, max `10` files)
- Sensitive data files (`backend/.env`, `data/school-db.json`, `data/uploads/`, `data/.jwt-secret`) are excluded via `.gitignore`

---

## 6. Folder Structure
- `backend/src/modules/` — 18 modular Express.js API features (`academics`, `attendance`, `auth`, `communication`, `complaints`, `events`, `exams`, `fees`, `finance`, `records`, `reports`, `settings`, `staff`, `studentAttendance`, `students`, `timetable`, `uploads`, `users`)
- `backend/src/storage/` — Database switcher (`db.js`), `jsonDatabase.js`, `supabaseDatabase.js`, SQL schema/RLS scripts, and migration tool
- `backend/src/services/` — `fileStorage.js`, `cloudinaryStorage.js`, `monthlyAutomation.js`
- `frontend/src/features/` — Lazy-loaded React feature screens with Redux Toolkit / RTK Query
- `frontend/src/services/` — `smsApi.js` (RTK Query) and `offlineSync.js` (offline mutation queue)
- `data/` — Local JSON database, backups, uploads, and `.jwt-secret` (when using local drivers)
- `tests/` — Automated integration test suite (`npm test`)
