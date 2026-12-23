-- =============================================================================
-- Enable Row Level Security (RLS) on all SMS tables & revoke public anon access
-- Safe for this backend because supabaseClient.js uses SUPABASE_SERVICE_ROLE_KEY,
-- which automatically bypasses RLS. Removes Supabase's "UNRESTRICTED" warnings
-- and blocks direct unauthenticated REST/PostgREST access from the browser.
-- Run this in Supabase → SQL Editor → New Query → Run
-- =============================================================================

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;

ALTER TABLE meta                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings             ENABLE ROW LEVEL SECURITY;
ALTER TABLE users                ENABLE ROW LEVEL SECURITY;
ALTER TABLE academic_sessions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE classes              ENABLE ROW LEVEL SECURITY;
ALTER TABLE subjects             ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff                ENABLE ROW LEVEL SECURITY;
ALTER TABLE students             ENABLE ROW LEVEL SECURITY;
ALTER TABLE attendance           ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_attendance   ENABLE ROW LEVEL SECURITY;
ALTER TABLE fee_structures       ENABLE ROW LEVEL SECURITY;
ALTER TABLE fee_invoices         ENABLE ROW LEVEL SECURITY;
ALTER TABLE fee_payments         ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_expenses     ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_incomes      ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_budgets      ENABLE ROW LEVEL SECURITY;
ALTER TABLE examinations         ENABLE ROW LEVEL SECURITY;
ALTER TABLE exam_marks           ENABLE ROW LEVEL SECURITY;
ALTER TABLE result_cards         ENABLE ROW LEVEL SECURITY;
ALTER TABLE deleted_result_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE timetable            ENABLE ROW LEVEL SECURITY;
ALTER TABLE events               ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages             ENABLE ROW LEVEL SECURITY;
ALTER TABLE complaints           ENABLE ROW LEVEL SECURITY;
ALTER TABLE leave_requests       ENABLE ROW LEVEL SECURITY;
ALTER TABLE payrolls             ENABLE ROW LEVEL SECURITY;
ALTER TABLE deleted_students     ENABLE ROW LEVEL SECURITY;
ALTER TABLE deleted_users        ENABLE ROW LEVEL SECURITY;
ALTER TABLE document_logs        ENABLE ROW LEVEL SECURITY;
ALTER TABLE deleted_documents    ENABLE ROW LEVEL SECURITY;
ALTER TABLE archived_sessions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs           ENABLE ROW LEVEL SECURITY;
