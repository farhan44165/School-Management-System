# My School — Pakistani School Management System (v2)

A complete, modular School Management System built for Pakistan (**PKR `Rs.`**, **Asia/Karachi** timezone, **`DD-MM-YYYY`** dates, **`+92`** phone formats, Pakistani provinces, JazzCash/Easypaisa/Bank/Cash) using **React.js + Vite + Tailwind CSS + Redux Toolkit + RTK Query + Node.js + Express.js + Local JSON Storage**.

No database, no Docker, and no `.bat` scripts required—frontend and backend run cleanly via two separate commands.

---

## 1. Prerequisites
Install **Node.js (v18+ LTS)** from [https://nodejs.org/](https://nodejs.org/).

---

## 2. How to Run

### First time only: install everything
```bash
npm run install:all
```
(or manually: `cd backend && npm install` then `cd ../frontend && npm install`)

### Option A — Development (one command, auto-reload)
```bash
npm run dev
```
Starts the backend (`http://localhost:5000`) **and** the frontend (`http://localhost:5173`) together.
Open **http://localhost:5173** in your browser.

### Option B — Normal use / production (one command, one port)
```bash
npm run build     # builds the frontend once
npm start         # backend serves the built website
```
Open **http://localhost:5000** — the whole system runs on a single port.

### Option C — Two terminals (original way)
```bash
cd backend && npm start        # Terminal 1 → http://localhost:5000
cd frontend && npm run dev     # Terminal 2 → http://localhost:5173
```

### Run the automated tests
```bash
npm test
```
Tests run against a temporary copy of the database — your real school data is never touched.

### Optional settings
| Variable | Purpose |
| :--- | :--- |
| `PORT` | Backend port (default `5000`) |
| `JWT_SECRET` | Login-token secret. If not set, a random one is generated once and saved in `data/.jwt-secret` |
| `SMS_DATA_DIR` | Store the database somewhere other than `./data` |

---

## 3. Demo Login Credentials

| Role | Email | Password |
| :--- | :--- | :--- |
| **School Admin** | `admin@school.edu.pk` | `Admin@123` |
| **Principal** | `principal@school.edu.pk` | `Principal@123` |
| **Office Staff** | `office@school.edu.pk` | `Office@123` |
| **Teacher** | `teacher@school.edu.pk` | `teacher@123` |


---

## 4. Folder Structure
- `backend/` — Modular Express.js API (`routes`, `controllers`, `middleware`, `storage`, `utils`)
- `frontend/` — Modular React + Vite + Tailwind + RTK Query app (`features`, `components`, `services`, `hooks`, `utils`)
- `data/school-db.json` — Local persistent JSON storage with atomic writes & schema validation
- `data/backups/` — Manual and pre-restore/pre-reset snapshots
- `tests/` — Automated integration test suite (`npm test`)
