/**
 * One-time migration: school-db.json  →  Supabase
 *
 * Run from the backend folder:
 *   node src/storage/migrate.mjs
 *
 * Safe to re-run — uses upsert so duplicates are skipped.
 */

import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ── Supabase client ───────────────────────────────────────────────────────────
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

// ── Load school-db.json ───────────────────────────────────────────────────────
const DB_PATH = process.env.SMS_DATA_DIR
  ? path.join(path.resolve(process.env.SMS_DATA_DIR), 'school-db.json')
  : path.resolve(__dirname, '../../../data/school-db.json');
if (!fs.existsSync(DB_PATH)) {
  console.error('school-db.json not found at', DB_PATH);
  process.exit(1);
}
const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
console.log('Loaded school-db.json');

// ── Helper ────────────────────────────────────────────────────────────────────
async function upsert(table, rows, label) {
  if (!rows || rows.length === 0) {
    console.log(`  SKIP   ${label} (0 rows)`);
    return;
  }
  // Deduplicate by id — if the source JSON has two records with the same id,
  // keep the last one (the same behaviour as a real upsert would produce).
  const seen = new Map();
  for (const row of rows) seen.set(row.id, row);
  const unique = [...seen.values()];
  if (unique.length !== rows.length) {
    console.warn(`  WARN   ${label} — ${rows.length - unique.length} duplicate id(s) removed before upsert`);
  }
  const { error } = await supabase.from(table).upsert(unique, { onConflict: 'id' });
  if (error) {
    console.error(`  ERROR  ${label}:`, error.message);
  } else {
    console.log(`  OK     ${label} — ${unique.length} row(s)`);
  }
}

// ── Transformers ──────────────────────────────────────────────────────────────

function meta() {
  const m = db.meta || {};
  return [{
    id:                      'singleton',
    schema_version:          m.schemaVersion          || 2,
    school_code:             m.schoolCode             || 'MS-GRT',
    last_updated:            m.lastUpdated            || null,
    next_admission_seq:      m.nextAdmissionSeq       || 1,
    next_invoice_seq:        m.nextInvoiceSeq         || 2001,
    next_receipt_seq:        m.nextReceiptSeq         || 7001,
    last_auto_billing_month: m.lastAutoBillingMonth   || null,
    last_auto_payroll_month: m.lastAutoPayrollMonth   || null,
  }];
}

function settings() {
  const s = db.settings || {};
  return [{
    id:                  'singleton',
    school_name:         s.schoolName        || 'My School',
    tagline:             s.tagline           || '',
    registration_no:     s.registrationNo    || '',
    address:             s.address           || '',
    city:                s.city              || '',
    province:            s.province          || '',
    phone:               s.phone             || '',
    mobile:              s.mobile            || '',
    email:               s.email             || '',
    website:             s.website           || '',
    logo_url:            s.logoUrl           || '',
    currency:            s.currency          || 'PKR',
    currency_symbol:     s.currencySymbol    || 'Rs.',
    timezone:            s.timezone          || 'Asia/Karachi',
    date_format:         s.dateFormat        || 'DD-MM-YYYY',
    active_session_id:   s.activeSessionId   || null,
    timetable_slots:     s.timetableSlots    || [],
    fee_settings:        s.feeSettings       || {},
    attendance_settings: s.attendanceSettings || {},
    grading_rules:       s.gradingRules      || [],
  }];
}

function users() {
  return (db.users || []).map((u) => ({
    id:               u.id,
    name:             u.name,
    email:            u.email,
    phone:            u.phone             || '',
    role:             u.role,
    staff_id:         u.staffId           || null,
    assigned_classes: u.assignedClasses   || [],
    assigned_subjects:u.assignedSubjects  || [],
    password_hash:    u.passwordHash,
    status:           u.status            || 'Active',
    created_at:       u.createdAt         || null,
    last_login:       u.lastLogin         || null,
  }));
}

function academic_sessions() {
  return (db.academicSessions || []).map((s) => ({
    id:         s.id,
    name:       s.name,
    start_date: s.startDate,
    end_date:   s.endDate,
    status:     s.status || 'Upcoming',
  }));
}

function classes() {
  return (db.classes || []).map((c) => ({
    id:                  c.id,
    name:                c.name,
    level:               c.level             || 0,
    sections:            c.sections          || ['A'],
    monthly_fee:         c.monthlyFee        || 0,
    section_teachers:    c.sectionTeachers   || {},
    subject_assignments: c.subjectAssignments || [],
  }));
}

function subjects() {
  return (db.subjects || []).map((s) => ({
    id:   s.id,
    name: s.name,
    code: s.code,
    type: s.type || 'Compulsory',
  }));
}

function staff() {
  return (db.staff || []).map((s) => ({
    id:               s.id,
    employee_code:    s.employeeCode     || '',
    name:             s.name,
    father_name:      s.fatherName       || '',
    cnic:             s.cnic             || '',
    phone:            s.phone            || '',
    secondary_phone:  s.secondaryPhone   || '',
    email:            s.email            || '',
    gender:           s.gender           || 'Male',
    dob:              s.dob              || '',
    age:              s.age !== undefined ? String(s.age) : '',
    designation:      s.designation      || '',
    department:       s.department       || '',
    is_teacher:       Boolean(s.isTeacher),
    qualification:    s.qualification    || '',
    joining_date:     s.joiningDate      || '',
    basic_salary:     Number(s.basicSalary)  || 0,
    allowances:       Number(s.allowances)   || 0,
    province:         s.province         || '',
    address:          s.address          || '',
    photo_url:        s.photoUrl         || '',
    documents:        s.documents        || [],
    assigned_classes: s.assignedClasses  || [],
    assigned_subjects:s.assignedSubjects || [],
    status:           s.status           || 'Active',
  }));
}

function students() {
  return (db.students || []).map((s) => ({
    id:                   s.id,
    admission_no:         s.admissionNo       || '',
    name:                 s.name,
    gender:               s.gender            || 'Male',
    date_of_birth:        s.dateOfBirth       || '',
    class_id:             s.classId           || null,
    section:              s.section           || 'A',
    admission_date:       s.admissionDate     || '',
    father_name:          s.fatherName        || '',
    father_cnic:          s.fatherCnic        || '',
    mother_name:          s.motherName        || '',
    guardian_name:        s.guardianName      || '',
    guardian_relation:    s.guardianRelation  || '',
    phone:                s.phone             || '',
    alternate_phone:      s.alternatePhone    || '',
    email:                s.email             || '',
    address:              s.address           || '',
    city:                 s.city              || '',
    province:             s.province          || '',
    previous_school:      s.previousSchool    || '',
    monthly_discount:     Number(s.monthlyDiscount) || 0,
    photo_url:            s.photoUrl          || '',
    documents:            s.documents         || [],
    status:               s.status            || 'Active',
    session_id:           s.sessionId         || null,
    graduated_session_id: s.graduatedSessionId || null,
    transfer_reason:      s.transferReason    || null,
  }));
}

function attendance() {
  return (db.attendance || []).map((a) => ({
    id:         a.id,
    date:       a.date,
    type:       a.type       || 'staff',
    target_id:  a.targetId,
    class_id:   a.classId    || null,
    section:    a.section    || null,
    status:     a.status,
    in_time:    a.inTime     || '',
    out_time:   a.outTime    || '',
    remarks:    a.remarks    || '',
    marked_by:  a.markedBy   || '',
    updated_at: a.updatedAt  || '',
    history:    a.history    || [],
  }));
}

function student_attendance() {
  return (db.studentAttendance || []).map((a) => ({
    id:         a.id,
    date:       a.date,
    student_id: a.studentId,
    class_id:   a.classId   || null,
    section:    a.section   || null,
    status:     a.status,
    remarks:    a.remarks   || '',
    marked_by:  a.markedBy  || '',
    updated_at: a.updatedAt || '',
    history:    a.history   || [],
  }));
}

function fee_structures() {
  return (db.feeStructures || []).map((f) => ({
    id:            f.id,
    class_id:      f.classId,
    tuition_fee:   Number(f.tuitionFee)   || 0,
    admission_fee: Number(f.admissionFee) || 0,
    exam_fee:      Number(f.examFee)      || 0,
    lab_fee:       Number(f.labFee)       || 0,
    sports_fee:    Number(f.sportsFee)    || 0,
  }));
}

function fee_invoices() {
  return (db.feeInvoices || []).map((i) => ({
    id:             i.id,
    invoice_no:     i.invoiceNo,
    student_id:     i.studentId,
    class_id:       i.classId       || null,
    month:          i.month,
    due_date:       i.dueDate       || '',
    items:          i.items         || [],
    gross_amount:   Number(i.grossAmount)  || 0,
    discount:       Number(i.discount)     || 0,
    arrears:        Number(i.arrears)      || 0,
    total_amount:   Number(i.totalAmount)  || 0,
    paid_amount:    Number(i.paidAmount)   || 0,
    balance:        Number(i.balance)      || 0,
    status:         i.status        || 'Unpaid',
    created_at:     i.createdAt     || '',
    auto_generated: Boolean(i.autoGenerated),
  }));
}

function fee_payments() {
  return (db.feePayments || []).map((p) => ({
    id:           p.id,
    receipt_no:   p.receiptNo    || '',
    invoice_id:   p.invoiceId,
    student_id:   p.studentId,
    amount:       Number(p.amount),
    method:       p.method       || 'Cash',
    reference_no: p.referenceNo  || '',
    payment_date: p.paymentDate  || '',
    received_by:  p.receivedBy   || '',
    type:         p.type         || 'Payment',
    notes:        p.notes        || '',
    created_at:   p.createdAt    || '',
  }));
}

function finance_expenses() {
  return ((db.finance || {}).expenses || []).map((e) => ({
    id:          e.id,
    date:        e.date,
    category:    e.category          || '',
    description: e.description       || e.title || '',
    amount:      Number(e.amount)    || 0,
    paid_to:     e.paidTo            || e.vendor || '',
    vendor:      e.vendor            || '',
    method:      e.method            || '',
    reference:   e.reference         || '',
    added_by:    e.addedBy           || e.createdBy || '',
    created_by:  e.createdBy         || e.addedBy || '',
    status:      e.status            || 'Pending',
    approved_by: e.approvedBy        || null,
    notes:       e.notes             || '',
    created_at:  e.createdAt         || '',
  }));
}

function finance_incomes() {
  return ((db.finance || {}).incomes || []).map((i) => ({
    id:            i.id,
    date:          i.date,
    category:      i.category       || '',
    description:   i.description    || i.title || '',
    amount:        Number(i.amount) || 0,
    received_from: i.receivedFrom   || '',
    method:        i.method         || '',
    reference:     i.reference      || '',
    added_by:      i.addedBy        || i.recordedBy || '',
    notes:         i.notes          || '',
    created_at:    i.createdAt      || '',
  }));
}

function examinations() {
  return (db.examinations || []).map((e) => ({
    id:           e.id,
    title:        e.title,
    class_id:     e.classId    || null,
    session_id:   e.sessionId  || null,
    start_date:   e.startDate  || '',
    end_date:     e.endDate    || '',
    subjects:     e.subjects   || [],
    sections:     e.sections   || [],
    status:       e.status     || 'Upcoming',
    published:    Boolean(e.published),
    published_by: e.publishedBy || null,
    created_at:   e.createdAt  || '',
  }));
}

function exam_marks() {
  return (db.examMarks || []).map((m) => ({
    id:              m.id,
    exam_id:         m.examId,
    student_id:      m.studentId,
    subject_id:      m.subjectId,
    obtained_marks:  Number(m.obtainedMarks) || 0,
    max_marks:       Number(m.maxMarks)       || 100,
    grade:           m.grade          || '',
    remarks:         m.remarks        || '',
    is_absent:       Boolean(m.isAbsent),
    submitted_at:    m.submittedAt    || null,
    submitted_by:    m.submittedBy    || null,
    updated_by:      m.updatedBy      || null,
    unlocked_until:  m.unlockedUntil  || null,
  }));
}

function timetable() {
  return (db.timetable || []).map((t) => ({
    id:         t.id,
    class_id:   t.classId,
    section:    t.section   || 'A',
    day:        t.day,
    period:     Number(t.period) || 1,
    subject_id: t.subjectId || null,
    teacher_id: t.teacherId || null,
    start_time: t.startTime || '',
    end_time:   t.endTime   || '',
    room:       t.room      || '',
  }));
}

function events() {
  return (db.events || []).map((e) => ({
    id:          e.id,
    title:       e.title,
    category:    e.category    || e.type || '',
    date:        e.date,
    end_date:    e.endDate     || '',
    description: e.description || '',
    location:    e.location    || '',
    budget:      Number(e.budget) || 0,
    created_by:  e.createdBy   || '',
    created_at:  e.createdAt   || '',
  }));
}

function messages() {
  return (db.messages || []).map((m) => ({
    id:          m.id,
    channel:     m.channel     || 'general',
    sender_id:   m.senderId    || '',
    sender_name: m.senderName  || '',
    sender_role: m.senderRole  || '',
    body:        m.text        || m.body || '',
    text:        m.text        || m.body || '',
    attachment:  m.attachment  || null,
    timestamp:   m.timestamp   || m.createdAt || '',
    read:        Boolean(m.read),
    created_at:  m.createdAt   || m.timestamp || '',
  }));
}

function complaints() {
  return (db.complaints || []).map((c) => ({
    id:                     c.id,
    ticket_no:              c.ticketNo              || '',
    submitted_by:           c.submittedBy           || '',
    submitted_by_name:      c.submittedByName       || '',
    submitted_by_role:      c.submittedByRole       || '',
    submitted_by_staff_id:  c.submittedByStaffId    || '',
    recipient_role:         c.recipientRole         || '',
    recipient_user_id:      c.recipientUserId       || '',
    recipient_name:         c.recipientName         || '',
    role:                   c.role                  || '',
    category:               c.category              || '',
    priority:               c.priority              || 'Normal',
    subject:                c.subject               || '',
    description:            c.description           || '',
    status:                 c.status                || 'Open',
    replies:                c.replies               || [],
    response:               c.response              || '',
    responded_by:           c.respondedBy           || '',
    created_at:             c.createdAt             || '',
    updated_at:             c.updatedAt             || '',
  }));
}

function leave_requests() {
  return (db.leaveRequests || []).map((l) => ({
    id:          l.id,
    staff_id:    l.staffId,
    leave_type:  l.leaveType  || '',
    from_date:   l.fromDate,
    to_date:     l.toDate,
    reason:      l.reason     || '',
    status:      l.status     || 'Pending',
    reviewed_by: l.reviewedBy || null,
    created_at:  l.createdAt  || '',
  }));
}

function payrolls() {
  return (db.payrolls || []).map((p) => ({
    id:              p.id,
    staff_id:        p.staffId,
    month:           p.month,
    basic_salary:    Number(p.basicSalary)  || 0,
    allowances:      Number(p.allowances)   || 0,
    bonus:           Number(p.bonus)        || 0,
    deductions:      Number(p.deductions)   || 0,
    net_salary:      Number(p.netSalary)    || 0,
    payment_method:  p.paymentMethod  || 'Bank Transfer',
    status:          p.status         || 'Pending',
    paid_date:       p.paidDate       || '',
    paid_at:         p.paidAt         || '',
    remarks:         p.remarks        || '',
    auto_generated:  Boolean(p.autoGenerated),
  }));
}

function deleted_students() {
  return (db.deletedStudents || []).map((d) => ({
    id:               d.id,
    student_id:       d.studentId       || '',
    admission_no:     d.admissionNo     || '',
    name:             d.name            || '',
    class_name:       d.className       || '',
    section:          d.section         || '',
    father_name:      d.fatherName      || '',
    phone:            d.phone           || '',
    deleted_at:       d.deletedAt       || '',
    deleted_by:       d.deletedBy       || {},
    reason:           d.reason          || '',
    student_snapshot: d.studentSnapshot || {},
    history:          d.history         || {},
  }));
}

function deleted_users() {
  return (db.deletedUsers || []).map((d) => ({
    id:              d.id,
    user_id:         d.userId         || '',
    name:            d.name           || '',
    email:           d.email          || '',
    phone:           d.phone          || '',
    role:            d.role           || '',
    employee_code:   d.employeeCode   || '',
    deleted_at:      d.deletedAt      || '',
    deleted_by:      d.deletedBy      || {},
    reason:          d.reason         || '',
    user_snapshot:   d.userSnapshot   || {},
    staff_snapshot:  d.staffSnapshot  || {},
  }));
}

function audit_logs() {
  return (db.auditLogs || []).map((a) => ({
    id:              a.id,
    timestamp:       a.timestamp,
    user_id:         a.userId         || '',
    user_name:       a.userName       || '',
    role:            a.role           || '',
    action:          a.action,
    module:          a.module         || '',
    details:         a.details        || '',
    target_staff_id: a.targetStaffId  || null,
    target_user_id:  a.targetUserId   || null,
    meta:            a.meta           || null,
  }));
}

function finance_budgets() {
  return ((db.finance || {}).budgets || []).map((b) => ({
    id:        b.id,
    month:     b.month     || '',
    category:  b.category  || '',
    allocated: Number(b.allocated) || 0,
  }));
}

function deleted_result_cards() {
  return (db.deletedResultCards || []).map((r) => ({
    id:              r.id,
    exam_id:         r.examId        || null,
    student_id:      r.studentId     || null,
    deleted_at:      r.deletedAt     || '',
    deleted_by:      r.deletedBy     || '',
    deleted_by_role: r.deletedByRole || '',
    data:            r,
  }));
}

function deleted_documents() {
  return (db.deletedDocuments || []).map((d) => ({
    id:              d.id,
    deleted_at:      d.deletedAt     || '',
    deleted_by:      d.deletedBy     || '',
    deleted_by_role: d.deletedByRole || '',
    data:            d,
  }));
}
function result_cards() {
  const cards = db.savedResultCards || db.resultCards || [];
  return cards.map((r) => ({
    id:         r.id,
    exam_id:    r.examId    || null,
    student_id: r.studentId || null,
    data:       r,
    created_at: r.createdAt || r.savedAt || '',
  }));
}

function archived_sessions() {
  return (db.archivedSessions || []).map((a) => ({
    id:                   a.id,
    archived_at:          a.archivedAt          || '',
    source_session_id:    a.sourceSessionId     || '',
    source_session_name:  a.sourceSessionName   || '',
    source_class_id:      a.sourceClassId       || '',
    source_class_name:    a.sourceClassName     || '',
    source_section:       a.sourceSection       || '',
    target_label:         a.targetLabel         || '',
    promoted_by:          a.promotedBy          || '',
    student_count:        Number(a.studentCount) || 0,
    students:             a.students            || [],
  }));
}

function document_logs() {
  return (db.documentLogs || []).map((d) => ({
    id:             d.id,
    type:           d.docType      || d.type        || '',
    doc_type:       d.docType      || d.type        || '',
    doc_title:      d.docTitle     || d.description || '',
    cert_no:        d.certNo       || '',
    student_id:     d.studentId    || '',
    student_name:   d.studentName  || '',
    admission_no:   d.admissionNo  || '',
    class_id:       d.classId      || '',
    class_name:     d.className    || '',
    section:        d.section      || '',
    cert_fields:    d.certFields   || null,
    invoice_id:     d.invoiceId    || '',
    issued_by:      d.issuedBy     || '',
    issued_by_role: d.issuedByRole || '',
    issued_at:      d.issuedAt     || '',
    reference:      d.certNo       || d.reference   || '',
    description:    d.docTitle     || d.description || '',
    url:            d.url          || '',
    created_by:     d.issuedBy     || d.createdBy   || '',
    created_at:     d.issuedAt     || d.createdAt   || '',
  }));
}

// ── Run all migrations ────────────────────────────────────────────────────────
console.log('\n🚀 Starting migration to Supabase...\n');

await upsert('meta',               meta(),               'meta');
await upsert('settings',           settings(),           'settings');
await upsert('users',              users(),              'users');
await upsert('academic_sessions',  academic_sessions(),  'academic_sessions');
await upsert('classes',            classes(),            'classes');
await upsert('subjects',           subjects(),           'subjects');
await upsert('staff',              staff(),              'staff');
await upsert('students',           students(),           'students');
await upsert('attendance',         attendance(),         'attendance');
await upsert('student_attendance', student_attendance(), 'student_attendance');
await upsert('fee_structures',     fee_structures(),     'fee_structures');
await upsert('fee_invoices',       fee_invoices(),       'fee_invoices');
await upsert('fee_payments',       fee_payments(),       'fee_payments');
await upsert('finance_expenses',   finance_expenses(),   'finance_expenses');
await upsert('finance_incomes',      finance_incomes(),      'finance_incomes');
await upsert('finance_budgets',      finance_budgets(),      'finance_budgets');
await upsert('examinations',         examinations(),         'examinations');
await upsert('exam_marks',           exam_marks(),           'exam_marks');
await upsert('result_cards',         result_cards(),         'result_cards');
await upsert('deleted_result_cards', deleted_result_cards(), 'deleted_result_cards');
await upsert('timetable',            timetable(),            'timetable');
await upsert('events',               events(),               'events');
await upsert('messages',             messages(),             'messages');
await upsert('complaints',           complaints(),           'complaints');
await upsert('leave_requests',       leave_requests(),       'leave_requests');
await upsert('payrolls',             payrolls(),             'payrolls');
await upsert('deleted_students',     deleted_students(),     'deleted_students');
await upsert('deleted_users',        deleted_users(),        'deleted_users');
await upsert('document_logs',        document_logs(),        'document_logs');
await upsert('deleted_documents',    deleted_documents(),    'deleted_documents');
await upsert('archived_sessions',  archived_sessions(),  'archived_sessions');
await upsert('audit_logs',         audit_logs(),         'audit_logs');

console.log('\n✅ Migration complete!\n');
process.exit(0);
