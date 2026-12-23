-- =============================================================================
-- alter_tables.sql — Add missing columns to existing tables
-- Run this ONLY if you already ran schema.sql on an older version.
-- Each statement uses IF NOT EXISTS / is safe to re-run.
-- =============================================================================

-- ── students: roll number per class & section ─────────────────────────────
ALTER TABLE students ADD COLUMN IF NOT EXISTS roll_no INTEGER;

-- ── examinations: publish support + sections ──────────────────────────────
ALTER TABLE examinations ADD COLUMN IF NOT EXISTS published    BOOLEAN DEFAULT FALSE;
ALTER TABLE examinations ADD COLUMN IF NOT EXISTS published_by TEXT;
ALTER TABLE examinations ADD COLUMN IF NOT EXISTS sections     JSONB DEFAULT '[]';

-- ── exam_marks: extra tracking fields ────────────────────────────────────
ALTER TABLE exam_marks ADD COLUMN IF NOT EXISTS is_absent      BOOLEAN DEFAULT FALSE;
ALTER TABLE exam_marks ADD COLUMN IF NOT EXISTS submitted_at   TEXT;
ALTER TABLE exam_marks ADD COLUMN IF NOT EXISTS submitted_by   TEXT;
ALTER TABLE exam_marks ADD COLUMN IF NOT EXISTS updated_by     TEXT;
ALTER TABLE exam_marks ADD COLUMN IF NOT EXISTS unlocked_until TEXT;

-- ── timetable: room ───────────────────────────────────────────────────────
ALTER TABLE timetable ADD COLUMN IF NOT EXISTS room TEXT;

-- ── events: location + budget ────────────────────────────────────────────
ALTER TABLE events ADD COLUMN IF NOT EXISTS location TEXT;
ALTER TABLE events ADD COLUMN IF NOT EXISTS budget   NUMERIC DEFAULT 0;

-- ── messages: full channel/role fields ───────────────────────────────────
ALTER TABLE messages ADD COLUMN IF NOT EXISTS channel     TEXT DEFAULT 'general';
ALTER TABLE messages ADD COLUMN IF NOT EXISTS sender_role TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS text        TEXT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS attachment  JSONB;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS timestamp   TEXT;

-- ── complaints: ticket + richer fields ───────────────────────────────────
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS ticket_no             TEXT;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS submitted_by_name     TEXT;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS submitted_by_role     TEXT;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS submitted_by_staff_id TEXT;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS recipient_role        TEXT;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS recipient_user_id     TEXT;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS recipient_name        TEXT;
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS priority              TEXT DEFAULT 'Normal';
ALTER TABLE complaints ADD COLUMN IF NOT EXISTS replies               JSONB DEFAULT '[]';

-- ── finance_expenses: vendor + status + approval ─────────────────────────
ALTER TABLE finance_expenses ADD COLUMN IF NOT EXISTS vendor      TEXT;
ALTER TABLE finance_expenses ADD COLUMN IF NOT EXISTS created_by  TEXT;
ALTER TABLE finance_expenses ADD COLUMN IF NOT EXISTS status      TEXT DEFAULT 'Pending';
ALTER TABLE finance_expenses ADD COLUMN IF NOT EXISTS approved_by TEXT;
ALTER TABLE finance_expenses ADD COLUMN IF NOT EXISTS notes       TEXT;

-- ── finance_incomes: notes ────────────────────────────────────────────────
ALTER TABLE finance_incomes ADD COLUMN IF NOT EXISTS notes TEXT;

-- ── document_logs: full rich fields ──────────────────────────────────────
ALTER TABLE document_logs ADD COLUMN IF NOT EXISTS doc_type       TEXT;
ALTER TABLE document_logs ADD COLUMN IF NOT EXISTS doc_title      TEXT;
ALTER TABLE document_logs ADD COLUMN IF NOT EXISTS cert_no        TEXT;
ALTER TABLE document_logs ADD COLUMN IF NOT EXISTS student_id     TEXT;
ALTER TABLE document_logs ADD COLUMN IF NOT EXISTS student_name   TEXT;
ALTER TABLE document_logs ADD COLUMN IF NOT EXISTS admission_no   TEXT;
ALTER TABLE document_logs ADD COLUMN IF NOT EXISTS class_id       TEXT;
ALTER TABLE document_logs ADD COLUMN IF NOT EXISTS class_name     TEXT;
ALTER TABLE document_logs ADD COLUMN IF NOT EXISTS section        TEXT;
ALTER TABLE document_logs ADD COLUMN IF NOT EXISTS cert_fields    JSONB;
ALTER TABLE document_logs ADD COLUMN IF NOT EXISTS invoice_id     TEXT;
ALTER TABLE document_logs ADD COLUMN IF NOT EXISTS issued_by      TEXT;
ALTER TABLE document_logs ADD COLUMN IF NOT EXISTS issued_by_role TEXT;
ALTER TABLE document_logs ADD COLUMN IF NOT EXISTS issued_at      TEXT;

-- ── settings: timetable slots ─────────────────────────────────────────────
ALTER TABLE settings ADD COLUMN IF NOT EXISTS timetable_slots JSONB DEFAULT '[]';

-- ── finance_budgets, deleted_documents, deleted_result_cards ──────────────
CREATE TABLE IF NOT EXISTS finance_budgets (
  id        TEXT PRIMARY KEY,
  month     TEXT NOT NULL,
  category  TEXT NOT NULL,
  allocated NUMERIC DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_finance_budgets_month ON finance_budgets(month);

CREATE TABLE IF NOT EXISTS deleted_documents (
  id              TEXT PRIMARY KEY,
  deleted_at      TEXT,
  deleted_by      TEXT,
  deleted_by_role TEXT,
  data            JSONB DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS deleted_result_cards (
  id              TEXT PRIMARY KEY,
  exam_id         TEXT,
  student_id      TEXT,
  deleted_at      TEXT,
  deleted_by      TEXT,
  deleted_by_role TEXT,
  data            JSONB DEFAULT '{}'
);
