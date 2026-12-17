-- =============================================================================
-- School Management System — Supabase PostgreSQL Schema
-- Run this entire file in Supabase → SQL Editor → New Query → Run
-- =============================================================================

-- ── Meta ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS meta (
  id                      TEXT PRIMARY KEY DEFAULT 'singleton',
  schema_version          INTEGER NOT NULL DEFAULT 2,
  school_code             TEXT NOT NULL DEFAULT 'MS-GRT',
  last_updated            TEXT,
  next_admission_seq      INTEGER NOT NULL DEFAULT 1,
  next_invoice_seq        INTEGER NOT NULL DEFAULT 2001,
  next_receipt_seq        INTEGER NOT NULL DEFAULT 7001,
  last_auto_billing_month TEXT,
  last_auto_payroll_month TEXT
);

-- ── Settings ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS settings (
  id                  TEXT PRIMARY KEY DEFAULT 'singleton',
  school_name         TEXT NOT NULL DEFAULT 'My School',
  tagline             TEXT,
  registration_no     TEXT,
  address             TEXT,
  city                TEXT,
  province            TEXT,
  phone               TEXT,
  mobile              TEXT,
  email               TEXT,
  website             TEXT,
  logo_url            TEXT,
  currency            TEXT DEFAULT 'PKR',
  currency_symbol     TEXT DEFAULT 'Rs.',
  timezone            TEXT DEFAULT 'Asia/Karachi',
  date_format         TEXT DEFAULT 'DD-MM-YYYY',
  active_session_id   TEXT,
  timetable_slots     JSONB DEFAULT '[]',
  fee_settings        JSONB DEFAULT '{}',
  attendance_settings JSONB DEFAULT '{}',
  grading_rules       JSONB DEFAULT '[]'
);

-- ── Users ─────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id                TEXT PRIMARY KEY,
  name              TEXT NOT NULL,
  email             TEXT NOT NULL UNIQUE,
  phone             TEXT,
  role              TEXT NOT NULL,
  staff_id          TEXT,
  assigned_classes  JSONB DEFAULT '[]',
  assigned_subjects JSONB DEFAULT '[]',
  password_hash     TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'Active',
  created_at        TEXT,
  last_login        TEXT
);

-- ── Academic Sessions ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS academic_sessions (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  start_date  TEXT NOT NULL,
  end_date    TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'Upcoming'
);

-- ── Classes ──────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS classes (
  id                  TEXT PRIMARY KEY,
  name                TEXT NOT NULL,
  level               INTEGER DEFAULT 0,
  sections            JSONB DEFAULT '["A"]',
  monthly_fee         NUMERIC DEFAULT 0,
  section_teachers    JSONB DEFAULT '{}',
  subject_assignments JSONB DEFAULT '[]'
);

-- ── Subjects ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS subjects (
  id    TEXT PRIMARY KEY,
  name  TEXT NOT NULL,
  code  TEXT NOT NULL UNIQUE,
  type  TEXT NOT NULL DEFAULT 'Compulsory'
);

-- ── Staff ────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS staff (
  id                TEXT PRIMARY KEY,
  employee_code     TEXT NOT NULL UNIQUE,
  name              TEXT NOT NULL,
  father_name       TEXT,
  cnic              TEXT,
  phone             TEXT,
  secondary_phone   TEXT,
  email             TEXT,
  gender            TEXT DEFAULT 'Male',
  dob               TEXT,
  age               TEXT,
  designation       TEXT,
  department        TEXT,
  is_teacher        BOOLEAN DEFAULT FALSE,
  qualification     TEXT,
  joining_date      TEXT,
  basic_salary      NUMERIC DEFAULT 0,
  allowances        NUMERIC DEFAULT 0,
  province          TEXT,
  address           TEXT,
  photo_url         TEXT,
  documents         JSONB DEFAULT '[]',
  assigned_classes  JSONB DEFAULT '[]',
  assigned_subjects JSONB DEFAULT '[]',
  status            TEXT NOT NULL DEFAULT 'Active'
);

-- ── Students ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS students (
  id                   TEXT PRIMARY KEY,
  admission_no         TEXT NOT NULL UNIQUE,
  name                 TEXT NOT NULL,
  gender               TEXT DEFAULT 'Male',
  date_of_birth        TEXT,
  class_id             TEXT,
  section              TEXT DEFAULT 'A',
  admission_date       TEXT,
  father_name          TEXT,
  father_cnic          TEXT,
  mother_name          TEXT,
  guardian_name        TEXT,
  guardian_relation    TEXT,
  phone                TEXT,
  alternate_phone      TEXT,
  email                TEXT,
  address              TEXT,
  city                 TEXT,
  province             TEXT,
  previous_school      TEXT,
  monthly_discount     NUMERIC DEFAULT 0,
  photo_url            TEXT,
  documents            JSONB DEFAULT '[]',
  status               TEXT NOT NULL DEFAULT 'Active',
  session_id           TEXT,
  graduated_session_id TEXT,
  transfer_reason      TEXT
);

-- ── Attendance (staff) ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS attendance (
  id          TEXT PRIMARY KEY,
  date        TEXT NOT NULL,
  type        TEXT NOT NULL DEFAULT 'staff',
  target_id   TEXT NOT NULL,
  class_id    TEXT,
  section     TEXT,
  status      TEXT NOT NULL,
  in_time     TEXT,
  out_time    TEXT,
  remarks     TEXT,
  marked_by   TEXT,
  updated_at  TEXT,
  history     JSONB DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS idx_attendance_date      ON attendance(date);
CREATE INDEX IF NOT EXISTS idx_attendance_target_id ON attendance(target_id);

-- ── Student Attendance ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS student_attendance (
  id          TEXT PRIMARY KEY,
  date        TEXT NOT NULL,
  student_id  TEXT NOT NULL,
  class_id    TEXT,
  section     TEXT,
  status      TEXT NOT NULL,
  remarks     TEXT,
  marked_by   TEXT,
  updated_at  TEXT,
  history     JSONB DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS idx_student_att_date       ON student_attendance(date);
CREATE INDEX IF NOT EXISTS idx_student_att_student_id ON student_attendance(student_id);

-- ── Fee Structures ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS fee_structures (
  id            TEXT PRIMARY KEY,
  class_id      TEXT NOT NULL UNIQUE,
  tuition_fee   NUMERIC DEFAULT 0,
  admission_fee NUMERIC DEFAULT 0,
  exam_fee      NUMERIC DEFAULT 0,
  lab_fee       NUMERIC DEFAULT 0,
  sports_fee    NUMERIC DEFAULT 0
);

-- ── Fee Invoices ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS fee_invoices (
  id             TEXT PRIMARY KEY,
  invoice_no     TEXT NOT NULL UNIQUE,
  student_id     TEXT NOT NULL,
  class_id       TEXT,
  month          TEXT NOT NULL,
  due_date       TEXT,
  items          JSONB DEFAULT '[]',
  gross_amount   NUMERIC DEFAULT 0,
  discount       NUMERIC DEFAULT 0,
  arrears        NUMERIC DEFAULT 0,
  total_amount   NUMERIC DEFAULT 0,
  paid_amount    NUMERIC DEFAULT 0,
  balance        NUMERIC DEFAULT 0,
  status         TEXT NOT NULL DEFAULT 'Unpaid',
  created_at     TEXT,
  auto_generated BOOLEAN DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS idx_fee_invoices_student_id ON fee_invoices(student_id);
CREATE INDEX IF NOT EXISTS idx_fee_invoices_month      ON fee_invoices(month);

-- ── Fee Payments ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS fee_payments (
  id            TEXT PRIMARY KEY,
  receipt_no    TEXT NOT NULL UNIQUE,
  invoice_id    TEXT NOT NULL,
  student_id    TEXT NOT NULL,
  amount        NUMERIC NOT NULL,
  method        TEXT,
  reference_no  TEXT,
  payment_date  TEXT,
  received_by   TEXT,
  type          TEXT DEFAULT 'Payment',
  notes         TEXT,
  created_at    TEXT
);
CREATE INDEX IF NOT EXISTS idx_fee_payments_student_id ON fee_payments(student_id);
CREATE INDEX IF NOT EXISTS idx_fee_payments_invoice_id ON fee_payments(invoice_id);

-- ── Finance (expenses + incomes) ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS finance_expenses (
  id          TEXT PRIMARY KEY,
  date        TEXT NOT NULL,
  category    TEXT,
  description TEXT,
  amount      NUMERIC DEFAULT 0,
  paid_to     TEXT,
  vendor      TEXT,
  method      TEXT,
  reference   TEXT,
  added_by    TEXT,
  created_by  TEXT,
  status      TEXT DEFAULT 'Pending',
  approved_by TEXT,
  notes       TEXT,
  created_at  TEXT
);

CREATE TABLE IF NOT EXISTS finance_incomes (
  id            TEXT PRIMARY KEY,
  date          TEXT NOT NULL,
  category      TEXT,
  description   TEXT,
  amount        NUMERIC DEFAULT 0,
  received_from TEXT,
  method        TEXT,
  reference     TEXT,
  added_by      TEXT,
  notes         TEXT,
  created_at    TEXT
);

CREATE TABLE IF NOT EXISTS finance_budgets (
  id        TEXT PRIMARY KEY,
  month     TEXT NOT NULL,
  category  TEXT NOT NULL,
  allocated NUMERIC DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_finance_budgets_month ON finance_budgets(month);

-- ── Examinations ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS examinations (
  id           TEXT PRIMARY KEY,
  title        TEXT NOT NULL,
  class_id     TEXT,
  session_id   TEXT,
  start_date   TEXT,
  end_date     TEXT,
  subjects     JSONB DEFAULT '[]',
  sections     JSONB DEFAULT '[]',
  status       TEXT DEFAULT 'Upcoming',
  published    BOOLEAN DEFAULT FALSE,
  published_by TEXT,
  created_at   TEXT
);

-- ── Exam Marks ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS exam_marks (
  id              TEXT PRIMARY KEY,
  exam_id         TEXT NOT NULL,
  student_id      TEXT NOT NULL,
  subject_id      TEXT NOT NULL,
  obtained_marks  NUMERIC DEFAULT 0,
  max_marks       NUMERIC DEFAULT 100,
  grade           TEXT,
  remarks         TEXT,
  is_absent       BOOLEAN DEFAULT FALSE,
  submitted_at    TEXT,
  submitted_by    TEXT,
  updated_by      TEXT,
  unlocked_until  TEXT
);
CREATE INDEX IF NOT EXISTS idx_exam_marks_exam_id    ON exam_marks(exam_id);
CREATE INDEX IF NOT EXISTS idx_exam_marks_student_id ON exam_marks(student_id);

-- ── Result Cards ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS result_cards (
  id          TEXT PRIMARY KEY,
  exam_id     TEXT,
  student_id  TEXT,
  data        JSONB DEFAULT '{}',
  created_at  TEXT
);

-- ── Deleted Result Cards (Records Archive) ───────────────────────────────────
CREATE TABLE IF NOT EXISTS deleted_result_cards (
  id              TEXT PRIMARY KEY,
  exam_id         TEXT,
  student_id      TEXT,
  deleted_at      TEXT,
  deleted_by      TEXT,
  deleted_by_role TEXT,
  data            JSONB DEFAULT '{}'
);

-- ── Timetable ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS timetable (
  id          TEXT PRIMARY KEY,
  class_id    TEXT NOT NULL,
  section     TEXT NOT NULL DEFAULT 'A',
  day         TEXT NOT NULL,
  period      INTEGER NOT NULL,
  subject_id  TEXT,
  teacher_id  TEXT,
  start_time  TEXT,
  end_time    TEXT,
  room        TEXT
);
CREATE INDEX IF NOT EXISTS idx_timetable_class_id ON timetable(class_id);

-- ── Events ───────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS events (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  category    TEXT,
  date        TEXT NOT NULL,
  end_date    TEXT,
  description TEXT,
  location    TEXT,
  budget      NUMERIC DEFAULT 0,
  created_by  TEXT,
  created_at  TEXT
);

-- ── Messages (Communication) ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS messages (
  id          TEXT PRIMARY KEY,
  channel     TEXT DEFAULT 'general',
  sender_id   TEXT,
  sender_name TEXT,
  sender_role TEXT,
  body        TEXT,
  text        TEXT,
  attachment  JSONB,
  timestamp   TEXT,
  read        BOOLEAN DEFAULT FALSE,
  created_at  TEXT
);

-- ── Complaints ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS complaints (
  id                    TEXT PRIMARY KEY,
  ticket_no             TEXT,
  submitted_by          TEXT,
  submitted_by_name     TEXT,
  submitted_by_role     TEXT,
  submitted_by_staff_id TEXT,
  recipient_role        TEXT,
  recipient_user_id     TEXT,
  recipient_name        TEXT,
  role                  TEXT,
  category              TEXT,
  priority              TEXT DEFAULT 'Normal',
  subject               TEXT,
  description           TEXT,
  status                TEXT DEFAULT 'Open',
  replies               JSONB DEFAULT '[]',
  response              TEXT,
  responded_by          TEXT,
  created_at            TEXT,
  updated_at            TEXT
);

-- ── Leave Requests ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS leave_requests (
  id          TEXT PRIMARY KEY,
  staff_id    TEXT NOT NULL,
  leave_type  TEXT,
  from_date   TEXT NOT NULL,
  to_date     TEXT NOT NULL,
  reason      TEXT,
  status      TEXT DEFAULT 'Pending',
  reviewed_by TEXT,
  created_at  TEXT
);
CREATE INDEX IF NOT EXISTS idx_leave_requests_staff_id ON leave_requests(staff_id);

-- ── Payrolls ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS payrolls (
  id             TEXT PRIMARY KEY,
  staff_id       TEXT NOT NULL,
  month          TEXT NOT NULL,
  basic_salary   NUMERIC DEFAULT 0,
  allowances     NUMERIC DEFAULT 0,
  bonus          NUMERIC DEFAULT 0,
  deductions     NUMERIC DEFAULT 0,
  net_salary     NUMERIC DEFAULT 0,
  payment_method TEXT,
  status         TEXT DEFAULT 'Pending',
  paid_date      TEXT,
  paid_at        TEXT,
  remarks        TEXT,
  auto_generated BOOLEAN DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS idx_payrolls_staff_id ON payrolls(staff_id);
CREATE INDEX IF NOT EXISTS idx_payrolls_month    ON payrolls(month);

-- ── Deleted Students (Records Archive) ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS deleted_students (
  id               TEXT PRIMARY KEY,
  student_id       TEXT,
  admission_no     TEXT,
  name             TEXT,
  class_name       TEXT,
  section          TEXT,
  father_name      TEXT,
  phone            TEXT,
  deleted_at       TEXT,
  deleted_by       JSONB DEFAULT '{}',
  reason           TEXT,
  student_snapshot JSONB DEFAULT '{}',
  history          JSONB DEFAULT '{}'
);

-- ── Deleted Users (Records Archive) ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS deleted_users (
  id             TEXT PRIMARY KEY,
  user_id        TEXT,
  name           TEXT,
  email          TEXT,
  phone          TEXT,
  role           TEXT,
  employee_code  TEXT,
  deleted_at     TEXT,
  deleted_by     JSONB DEFAULT '{}',
  reason         TEXT,
  user_snapshot  JSONB DEFAULT '{}',
  staff_snapshot JSONB DEFAULT '{}'
);

-- ── Document Logs ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS document_logs (
  id            TEXT PRIMARY KEY,
  type          TEXT,
  doc_type      TEXT,
  doc_title     TEXT,
  cert_no       TEXT,
  student_id    TEXT,
  student_name  TEXT,
  admission_no  TEXT,
  class_id      TEXT,
  class_name    TEXT,
  section       TEXT,
  cert_fields   JSONB,
  invoice_id    TEXT,
  issued_by     TEXT,
  issued_by_role TEXT,
  issued_at     TEXT,
  reference     TEXT,
  description   TEXT,
  url           TEXT,
  created_by    TEXT,
  created_at    TEXT
);

-- ── Deleted Documents (Records Archive) ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS deleted_documents (
  id              TEXT PRIMARY KEY,
  deleted_at      TEXT,
  deleted_by      TEXT,
  deleted_by_role TEXT,
  data            JSONB DEFAULT '{}'
);

-- ── Archived Sessions (Promotion History) ────────────────────────────────────
CREATE TABLE IF NOT EXISTS archived_sessions (
  id                  TEXT PRIMARY KEY,
  archived_at         TEXT,
  source_session_id   TEXT,
  source_session_name TEXT,
  source_class_id     TEXT,
  source_class_name   TEXT,
  source_section      TEXT,
  target_label        TEXT,
  promoted_by         TEXT,
  student_count       INTEGER DEFAULT 0,
  students            JSONB DEFAULT '[]'
);

-- ── Audit Logs ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_logs (
  id              TEXT PRIMARY KEY,
  timestamp       TEXT NOT NULL,
  user_id         TEXT,
  user_name       TEXT,
  role            TEXT,
  action          TEXT NOT NULL,
  module          TEXT,
  details         TEXT,
  target_staff_id TEXT,
  target_user_id  TEXT,
  meta            JSONB
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp DESC);
