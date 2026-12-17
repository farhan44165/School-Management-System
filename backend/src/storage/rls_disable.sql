-- =============================================================================
-- Disable Row Level Security on all SMS tables
-- The backend uses the service_role key which bypasses RLS anyway,
-- but disabling it avoids 403 errors on direct REST calls.
-- Run this in Supabase → SQL Editor → New Query → Run
-- =============================================================================

ALTER TABLE meta                 DISABLE ROW LEVEL SECURITY;
ALTER TABLE settings             DISABLE ROW LEVEL SECURITY;
ALTER TABLE users                DISABLE ROW LEVEL SECURITY;
ALTER TABLE academic_sessions    DISABLE ROW LEVEL SECURITY;
ALTER TABLE classes              DISABLE ROW LEVEL SECURITY;
ALTER TABLE subjects             DISABLE ROW LEVEL SECURITY;
ALTER TABLE staff                DISABLE ROW LEVEL SECURITY;
ALTER TABLE students             DISABLE ROW LEVEL SECURITY;
ALTER TABLE attendance           DISABLE ROW LEVEL SECURITY;
ALTER TABLE student_attendance   DISABLE ROW LEVEL SECURITY;
ALTER TABLE fee_structures       DISABLE ROW LEVEL SECURITY;
ALTER TABLE fee_invoices         DISABLE ROW LEVEL SECURITY;
ALTER TABLE fee_payments         DISABLE ROW LEVEL SECURITY;
ALTER TABLE finance_expenses     DISABLE ROW LEVEL SECURITY;
ALTER TABLE finance_incomes      DISABLE ROW LEVEL SECURITY;
ALTER TABLE finance_budgets      DISABLE ROW LEVEL SECURITY;
ALTER TABLE examinations         DISABLE ROW LEVEL SECURITY;
ALTER TABLE exam_marks           DISABLE ROW LEVEL SECURITY;
ALTER TABLE result_cards         DISABLE ROW LEVEL SECURITY;
ALTER TABLE deleted_result_cards DISABLE ROW LEVEL SECURITY;
ALTER TABLE timetable            DISABLE ROW LEVEL SECURITY;
ALTER TABLE events               DISABLE ROW LEVEL SECURITY;
ALTER TABLE messages             DISABLE ROW LEVEL SECURITY;
ALTER TABLE complaints           DISABLE ROW LEVEL SECURITY;
ALTER TABLE leave_requests       DISABLE ROW LEVEL SECURITY;
ALTER TABLE payrolls             DISABLE ROW LEVEL SECURITY;
ALTER TABLE deleted_students     DISABLE ROW LEVEL SECURITY;
ALTER TABLE deleted_users        DISABLE ROW LEVEL SECURITY;
ALTER TABLE document_logs        DISABLE ROW LEVEL SECURITY;
ALTER TABLE deleted_documents    DISABLE ROW LEVEL SECURITY;
ALTER TABLE archived_sessions    DISABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs           DISABLE ROW LEVEL SECURITY;
