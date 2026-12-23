/**
 * supabaseDatabase.js
 *
 * Drop-in replacement for jsonDatabase.js.
 * Exposes the same interface:
 *   db.read()           → returns full in-memory state (hydrated from Supabase on boot)
 *   db.commit(mutator)  → runs mutator on a draft, persists changes back to Supabase
 *   db.appendAudit(...) → appends an audit log row
 *
 * All controllers import from '../storage/db.js' (the driver switcher),
 * so no controller needs to know which backend is active.
 */

import bcrypt from 'bcryptjs';
import { supabase } from './supabaseClient.js';
import { ensureRollNumbers } from '../utils/rollNo.js';

let studentTableHasRollNoColumn = false;
import { timestampKarachi, uid } from '../utils/dateKarachi.js';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function sbErr(label, error) {
  throw new Error(`[Supabase:${label}] ${error.message}`);
}

async function fetchAll(table, select = '*', order = null) {
  const PAGE_SIZE = 1000;
  const rows = [];
  let from = 0;
  while (true) {
    let q = supabase.from(table).select(select);
    if (order) q = q.order(order.col, { ascending: order.asc });
    else q = q.order('id', { ascending: true });
    q = q.range(from, from + PAGE_SIZE - 1);
    const { data, error } = await q;
    if (error) sbErr(table, error);
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return rows;
}

// ─── Boot: hydrate full state from Supabase ───────────────────────────────────

async function hydrate() {
  const [
    metaRows, settingsRows, users, academicSessions, classes, subjects,
    staff, students, attendance, studentAttendance, feeStructures,
    feeInvoices, feePayments, financeExpenses, financeIncomes, financeBudgets,
    examinations, examMarks, timetable, events, messages, complaints,
    leaveRequests, payrolls, deletedStudents, deletedUsers,
    auditLogs, resultCards, deletedResultCards, archivedSessions,
    documentLogs, deletedDocuments,
  ] = await Promise.all([
    fetchAll('meta'),
    fetchAll('settings'),
    fetchAll('users'),
    fetchAll('academic_sessions'),
    fetchAll('classes'),
    fetchAll('subjects'),
    fetchAll('staff'),
    fetchAll('students'),
    fetchAll('attendance'),
    fetchAll('student_attendance'),
    fetchAll('fee_structures'),
    fetchAll('fee_invoices'),
    fetchAll('fee_payments'),
    fetchAll('finance_expenses'),
    fetchAll('finance_incomes'),
    fetchAll('finance_budgets'),
    fetchAll('examinations'),
    fetchAll('exam_marks'),
    fetchAll('timetable'),
    fetchAll('events'),
    fetchAll('messages'),
    fetchAll('complaints'),
    fetchAll('leave_requests'),
    fetchAll('payrolls'),
    fetchAll('deleted_students'),
    fetchAll('deleted_users'),
    fetchAll('audit_logs', '*', { col: 'timestamp', asc: false }),
    fetchAll('result_cards'),
    fetchAll('deleted_result_cards'),
    fetchAll('archived_sessions'),
    fetchAll('document_logs'),
    fetchAll('deleted_documents'),
  ]);

  const meta = metaRows[0] || {};
  const settings = settingsRows[0] || {};

  return {
    meta: {
      schemaVersion:        meta.schema_version        || 2,
      schoolCode:           meta.school_code           || 'MS-GRT',
      lastUpdated:          meta.last_updated          || '',
      nextAdmissionSeq:     meta.next_admission_seq    || 1,
      nextInvoiceSeq:       meta.next_invoice_seq      || 2001,
      nextReceiptSeq:       meta.next_receipt_seq      || 7001,
      lastAutoBillingMonth: meta.last_auto_billing_month || null,
      lastAutoPayrollMonth: meta.last_auto_payroll_month || null,
    },
    settings: {
      schoolName:          settings.school_name         || 'My School',
      tagline:             settings.tagline             || '',
      registrationNo:      settings.registration_no    || '',
      address:             settings.address            || '',
      city:                settings.city               || '',
      province:            settings.province           || '',
      phone:               settings.phone              || '',
      mobile:              settings.mobile             || '',
      email:               settings.email              || '',
      website:             settings.website            || '',
      logoUrl:             settings.logo_url           || '',
      currency:            settings.currency           || 'PKR',
      currencySymbol:      settings.currency_symbol    || 'Rs.',
      timezone:            settings.timezone           || 'Asia/Karachi',
      dateFormat:          settings.date_format        || 'DD-MM-YYYY',
      activeSessionId:     settings.active_session_id  || null,
      timetableSlots:      settings.timetable_slots    || [],
      feeSettings:         settings.fee_settings       || {},
      attendanceSettings:  settings.attendance_settings || {},
      gradingRules:        settings.grading_rules      || [],
    },
    users:            users.map(mapUser),
    academicSessions: academicSessions.map(mapSession),
    classes:          classes.map(mapClass),
    subjects:         subjects.map(mapSubject),
    staff:            staff.map(mapStaff),
    students:         (() => {
      if (students.length > 0 && Object.prototype.hasOwnProperty.call(students[0], 'roll_no')) {
        studentTableHasRollNoColumn = true;
      }
      const mapped = students.map(mapStudent);
      ensureRollNumbers(mapped);
      return mapped;
    })(),
    attendance:       attendance.map(mapAttendance),
    studentAttendance:studentAttendance.map(mapStudentAttendance),
    feeStructures:    feeStructures.map(mapFeeStructure),
    feeInvoices:      feeInvoices.map(mapFeeInvoice),
    feePayments:      feePayments.map(mapFeePayment),
    finance: {
      expenses:          financeExpenses.map(mapExpense),
      incomes:           financeIncomes.map(mapIncome),
      expenseCategories: ['Utilities', 'Maintenance', 'Salaries', 'Supplies', 'Events', 'Other'],
      budgets:           financeBudgets.map(mapBudget),
    },
    examinations:     examinations.map(mapExam),
    examMarks:        examMarks.map(mapExamMark),
    timetable:        timetable.map(mapTimetable),
    events:           events.map(mapEvent),
    messages:         messages.map(mapMessage),
    complaints:       complaints.map(mapComplaint),
    leaveRequests:    leaveRequests.map(mapLeave),
    payrolls:         payrolls.map(mapPayroll),
    deletedStudents:  deletedStudents.map(mapDeletedStudent),
    deletedUsers:     deletedUsers.map(mapDeletedUser),
    auditLogs:        auditLogs.map(mapAuditLog),
    resultCards:      resultCards.map(mapResultCard),
    savedResultCards: resultCards.map(mapResultCard),
    deletedResultCards: deletedResultCards.map(mapDeletedResultCard),
    archivedSessions: archivedSessions.map(mapArchivedSession),
    documentLogs:     documentLogs.map(mapDocumentLog),
    deletedDocuments: deletedDocuments.map(mapDeletedDocument),
  };
}

// ─── Row mappers (snake_case DB → camelCase app) ──────────────────────────────

const mapUser = (r) => ({
  id: r.id, name: r.name, email: r.email, phone: r.phone || '',
  role: r.role, staffId: r.staff_id || '',
  assignedClasses: r.assigned_classes || [],
  assignedSubjects: r.assigned_subjects || [],
  passwordHash: r.password_hash, status: r.status || 'Active',
  createdAt: r.created_at || '', lastLogin: r.last_login || null,
});

const mapSession = (r) => ({
  id: r.id, name: r.name, startDate: r.start_date,
  endDate: r.end_date, status: r.status || 'Upcoming',
});

const mapClass = (r) => ({
  id: r.id, name: r.name, level: r.level || 0,
  sections: r.sections || ['A'], monthlyFee: Number(r.monthly_fee) || 0,
  sectionTeachers: r.section_teachers || {},
  subjectAssignments: r.subject_assignments || [],
});

const mapSubject = (r) => ({
  id: r.id, name: r.name, code: r.code, type: r.type || 'Compulsory',
});

const mapStaff = (r) => ({
  id: r.id, employeeCode: r.employee_code || '', name: r.name,
  fatherName: r.father_name || '', cnic: r.cnic || '',
  phone: r.phone || '', secondaryPhone: r.secondary_phone || '',
  email: r.email || '', gender: r.gender || 'Male',
  dob: r.dob || '', age: r.age || '',
  designation: r.designation || '', department: r.department || '',
  isTeacher: Boolean(r.is_teacher), qualification: r.qualification || '',
  joiningDate: r.joining_date || '',
  basicSalary: Number(r.basic_salary) || 0,
  allowances: Number(r.allowances) || 0,
  province: r.province || '', address: r.address || '',
  photoUrl: r.photo_url || '', documents: r.documents || [],
  assignedClasses: r.assigned_classes || [],
  assignedSubjects: r.assigned_subjects || [],
  status: r.status || 'Active',
});

const mapStudent = (r) => ({
  id: r.id, admissionNo: r.admission_no || '',
  rollNo: r.roll_no != null ? Number(r.roll_no) : null,
  name: r.name,
  gender: r.gender || 'Male', dateOfBirth: r.date_of_birth || '',
  classId: r.class_id || null, section: r.section || 'A',
  admissionDate: r.admission_date || '',
  fatherName: r.father_name || '', fatherCnic: r.father_cnic || '',
  motherName: r.mother_name || '', guardianName: r.guardian_name || '',
  guardianRelation: r.guardian_relation || '',
  phone: r.phone || '', alternatePhone: r.alternate_phone || '',
  email: r.email || '', address: r.address || '',
  city: r.city || '', province: r.province || '',
  previousSchool: r.previous_school || '',
  monthlyDiscount: Number(r.monthly_discount) || 0,
  photoUrl: r.photo_url || '', documents: r.documents || [],
  status: r.status || 'Active',
  sessionId: r.session_id || null,
  graduatedSessionId: r.graduated_session_id || null,
  transferReason: r.transfer_reason || null,
});

const mapAttendance = (r) => ({
  id: r.id, date: r.date, type: r.type || 'staff',
  targetId: r.target_id, classId: r.class_id || null,
  section: r.section || null, status: r.status,
  inTime: r.in_time || '', outTime: r.out_time || '',
  remarks: r.remarks || '', markedBy: r.marked_by || '',
  updatedAt: r.updated_at || '', history: r.history || [],
});

const mapStudentAttendance = (r) => ({
  id: r.id, date: r.date, studentId: r.student_id,
  classId: r.class_id || null, section: r.section || null,
  status: r.status, remarks: r.remarks || '',
  markedBy: r.marked_by || '', updatedAt: r.updated_at || '',
  history: r.history || [],
});

const mapFeeStructure = (r) => ({
  id: r.id, classId: r.class_id,
  tuitionFee: Number(r.tuition_fee) || 0,
  admissionFee: Number(r.admission_fee) || 0,
  examFee: Number(r.exam_fee) || 0,
  labFee: Number(r.lab_fee) || 0,
  sportsFee: Number(r.sports_fee) || 0,
});

const mapFeeInvoice = (r) => ({
  id: r.id, invoiceNo: r.invoice_no, studentId: r.student_id,
  classId: r.class_id || null, month: r.month,
  dueDate: r.due_date || '', items: r.items || [],
  grossAmount: Number(r.gross_amount) || 0,
  discount: Number(r.discount) || 0,
  arrears: Number(r.arrears) || 0,
  totalAmount: Number(r.total_amount) || 0,
  paidAmount: Number(r.paid_amount) || 0,
  balance: Number(r.balance) || 0,
  status: r.status || 'Unpaid',
  createdAt: r.created_at || '',
  autoGenerated: Boolean(r.auto_generated),
});

const mapFeePayment = (r) => ({
  id: r.id, receiptNo: r.receipt_no || '',
  invoiceId: r.invoice_id, studentId: r.student_id,
  amount: Number(r.amount), method: r.method || 'Cash',
  referenceNo: r.reference_no || '', paymentDate: r.payment_date || '',
  receivedBy: r.received_by || '', type: r.type || 'Payment',
  notes: r.notes || '', createdAt: r.created_at || '',
});

const mapExpense = (r) => ({
  id: r.id, date: r.date, category: r.category || '',
  description: r.description || '', title: r.description || '',
  amount: Number(r.amount) || 0, paidTo: r.paid_to || '',
  method: r.method || '', reference: r.reference || '',
  addedBy: r.added_by || '', createdAt: r.created_at || '',
  status: r.status || 'Pending', approvedBy: r.approved_by || null,
  vendor: r.vendor || '', notes: r.notes || '',
  createdBy: r.created_by || '',
});

const mapIncome = (r) => ({
  id: r.id, date: r.date, category: r.category || '',
  description: r.description || '', title: r.description || '',
  amount: Number(r.amount) || 0,
  receivedFrom: r.received_from || '',
  method: r.method || '', reference: r.reference || '',
  addedBy: r.added_by || '', createdAt: r.created_at || '',
  recordedBy: r.added_by || '', notes: r.notes || '',
});

const mapExam = (r) => ({
  id: r.id, title: r.title, classId: r.class_id || null,
  sessionId: r.session_id || null,
  startDate: r.start_date || '', endDate: r.end_date || '',
  subjects: r.subjects || [], status: r.status || 'Upcoming',
  createdAt: r.created_at || '',
  published: r.published || false, publishedBy: r.published_by || null,
  sections: r.sections || [],
});

const mapExamMark = (r) => ({
  id: r.id, examId: r.exam_id, studentId: r.student_id,
  subjectId: r.subject_id,
  obtainedMarks: Number(r.obtained_marks) || 0,
  maxMarks: Number(r.max_marks) || 100,
  grade: r.grade || '', remarks: r.remarks || '',
  isAbsent: Boolean(r.is_absent),
  submittedAt: r.submitted_at || null,
  submittedBy: r.submitted_by || null,
  updatedBy: r.updated_by || null,
  unlockedUntil: r.unlocked_until || null,
});

const mapTimetable = (r) => ({
  id: r.id, classId: r.class_id, section: r.section || 'A',
  day: r.day, period: r.period || 1,
  subjectId: r.subject_id || null, teacherId: r.teacher_id || null,
  startTime: r.start_time || '', endTime: r.end_time || '',
  room: r.room || '',
});

const mapEvent = (r) => ({
  id: r.id, title: r.title, type: r.category || r.type || 'Event',
  category: r.category || '', date: r.date,
  endDate: r.end_date || '', description: r.description || '',
  location: r.location || '', budget: Number(r.budget) || 0,
  createdBy: r.created_by || '', createdAt: r.created_at || '',
});

const mapMessage = (r) => ({
  id: r.id, channel: r.channel || 'general',
  senderId: r.sender_id || '', senderName: r.sender_name || '',
  senderRole: r.sender_role || '',
  text: r.body || r.text || '',
  attachment: r.attachment || null,
  timestamp: r.timestamp || r.created_at || '',
  createdAt: r.created_at || '',
  read: Boolean(r.read),
});

const mapComplaint = (r) => ({
  id: r.id, ticketNo: r.ticket_no || '',
  submittedBy: r.submitted_by || '',
  submittedByName: r.submitted_by_name || '',
  submittedByRole: r.submitted_by_role || '',
  submittedByStaffId: r.submitted_by_staff_id || '',
  recipientRole: r.recipient_role || '',
  recipientUserId: r.recipient_user_id || '',
  recipientName: r.recipient_name || '',
  category: r.category || '', priority: r.priority || 'Normal',
  subject: r.subject || '', description: r.description || '',
  status: r.status || 'Open', replies: r.replies || [],
  createdAt: r.created_at || '', updatedAt: r.updated_at || '',
});

const mapLeave = (r) => ({
  id: r.id, staffId: r.staff_id, leaveType: r.leave_type || '',
  fromDate: r.from_date, toDate: r.to_date,
  reason: r.reason || '', status: r.status || 'Pending',
  reviewedBy: r.reviewed_by || null, createdAt: r.created_at || '',
});

const mapPayroll = (r) => ({
  id: r.id, staffId: r.staff_id, month: r.month,
  basicSalary: Number(r.basic_salary) || 0,
  allowances: Number(r.allowances) || 0,
  bonus: Number(r.bonus) || 0, deductions: Number(r.deductions) || 0,
  netSalary: Number(r.net_salary) || 0,
  paymentMethod: r.payment_method || 'Bank Transfer',
  status: r.status || 'Pending',
  paidDate: r.paid_date || '', paidAt: r.paid_at || '',
  remarks: r.remarks || '', autoGenerated: Boolean(r.auto_generated),
});

const mapDeletedStudent = (r) => ({
  id: r.id, studentId: r.student_id || '',
  admissionNo: r.admission_no || '', name: r.name || '',
  className: r.class_name || '', section: r.section || '',
  fatherName: r.father_name || '', phone: r.phone || '',
  deletedAt: r.deleted_at || '', deletedBy: r.deleted_by || {},
  reason: r.reason || '',
  studentSnapshot: r.student_snapshot || {},
  history: r.history || {},
});

const mapDeletedUser = (r) => ({
  id: r.id, userId: r.user_id || '', name: r.name || '',
  email: r.email || '', phone: r.phone || '',
  role: r.role || '', employeeCode: r.employee_code || '',
  deletedAt: r.deleted_at || '', deletedBy: r.deleted_by || {},
  reason: r.reason || '',
  userSnapshot: r.user_snapshot || {},
  staffSnapshot: r.staff_snapshot || {},
});

const mapAuditLog = (r) => ({
  id: r.id, timestamp: r.timestamp, userId: r.user_id || '',
  userName: r.user_name || '', role: r.role || '',
  action: r.action, module: r.module || '',
  details: r.details || '',
  targetStaffId: r.target_staff_id || null,
  targetUserId: r.target_user_id || null,
  meta: r.meta || null,
});

const mapBudget = (r) => ({
  id: r.id, month: r.month || '',
  category: r.category || '', allocated: Number(r.allocated) || 0,
});

const mapResultCard = (r) => ({
  id: r.id, examId: r.exam_id || null,
  studentId: r.student_id || null,
  ...(r.data || {}), createdAt: r.created_at || '',
});

const mapDeletedResultCard = (r) => ({
  ...(r.data || {}),
  id: r.id,
  examId: r.exam_id || r.data?.examId || null,
  studentId: r.student_id || r.data?.studentId || null,
  deletedAt: r.deleted_at || r.data?.deletedAt || '',
  deletedBy: r.deleted_by || r.data?.deletedBy || '',
  deletedByRole: r.deleted_by_role || r.data?.deletedByRole || '',
});

const mapDeletedDocument = (r) => ({
  ...(r.data || {}),
  id: r.id,
  deletedAt: r.deleted_at || r.data?.deletedAt || '',
  deletedBy: r.deleted_by || r.data?.deletedBy || '',
  deletedByRole: r.deleted_by_role || r.data?.deletedByRole || '',
});

const mapArchivedSession = (r) => ({
  id: r.id, archivedAt: r.archived_at || '',
  sourceSessionId: r.source_session_id || '',
  sourceSessionName: r.source_session_name || '',
  sourceClassId: r.source_class_id || '',
  sourceClassName: r.source_class_name || '',
  sourceSection: r.source_section || '',
  targetLabel: r.target_label || '',
  promotedBy: r.promoted_by || '',
  studentCount: r.student_count || 0,
  students: r.students || [],
});

const mapDocumentLog = (r) => ({
  id: r.id, docType: r.doc_type || r.type || '',
  docTitle: r.doc_title || r.description || '',
  certNo: r.cert_no || '', studentId: r.student_id || '',
  studentName: r.student_name || '',
  admissionNo: r.admission_no || '',
  classId: r.class_id || '', className: r.class_name || '',
  section: r.section || '', certFields: r.cert_fields || null,
  invoiceId: r.invoice_id || '',
  issuedBy: r.issued_by || '', issuedByRole: r.issued_by_role || '',
  issuedAt: r.issued_at || '',
});

// ─── Persist helpers ──────────────────────────────────────────────────────────

async function persistMeta(meta) {
  const { error } = await supabase.from('meta').upsert([{
    id: 'singleton',
    schema_version:          meta.schemaVersion        || 2,
    school_code:             meta.schoolCode           || 'MS-GRT',
    last_updated:            meta.lastUpdated          || null,
    next_admission_seq:      meta.nextAdmissionSeq     || 1,
    next_invoice_seq:        meta.nextInvoiceSeq       || 2001,
    next_receipt_seq:        meta.nextReceiptSeq       || 7001,
    last_auto_billing_month: meta.lastAutoBillingMonth || null,
    last_auto_payroll_month: meta.lastAutoPayrollMonth || null,
  }], { onConflict: 'id' });
  if (error) sbErr('meta.upsert', error);
}

async function persistSettings(s) {
  const { error } = await supabase.from('settings').upsert([{
    id: 'singleton',
    school_name: s.schoolName, tagline: s.tagline,
    registration_no: s.registrationNo, address: s.address,
    city: s.city, province: s.province, phone: s.phone,
    mobile: s.mobile, email: s.email, website: s.website,
    logo_url: s.logoUrl, currency: s.currency,
    currency_symbol: s.currencySymbol, timezone: s.timezone,
    date_format: s.dateFormat, active_session_id: s.activeSessionId,
    timetable_slots: s.timetableSlots || [],
    fee_settings: s.feeSettings, attendance_settings: s.attendanceSettings,
    grading_rules: s.gradingRules,
  }], { onConflict: 'id' });
  if (error) sbErr('settings.upsert', error);
}

// Generic upsert (batched in chunks of 500 so large updates never hit payload limits)
async function up(table, rows) {
  if (!rows || rows.length === 0) return;
  const CHUNK = 500;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const slice = rows.slice(i, i + CHUNK);
    const { error } = await supabase.from(table).upsert(slice, { onConflict: 'id' });
    if (error) sbErr(`${table}.upsert`, error);
  }
}

// Generic delete
async function del(table, id) {
  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) sbErr(`${table}.delete`, error);
}

// ─── Diff engine: compare prev and next state, persist only changes ───────────

async function persistDiff(prev, next) {
  const tasks = [];

  // meta
  if (JSON.stringify(prev.meta) !== JSON.stringify(next.meta)) {
    tasks.push(persistMeta(next.meta));
  }

  // settings
  if (JSON.stringify(prev.settings) !== JSON.stringify(next.settings)) {
    tasks.push(persistSettings(next.settings));
  }

  // helper: diff array by id
  function diffArray(prevArr, nextArr, table, toRow) {
    const prevMap = new Map((prevArr || []).map(r => [r.id, r]));
    const nextMap = new Map((nextArr || []).map(r => [r.id, r]));
    const toUpsert = [];
    for (const [id, row] of nextMap) {
      const old = prevMap.get(id);
      if (!old || JSON.stringify(old) !== JSON.stringify(row)) {
        toUpsert.push(toRow(row));
      }
    }
    for (const id of prevMap.keys()) {
      if (!nextMap.has(id)) tasks.push(del(table, id));
    }
    if (toUpsert.length) tasks.push(up(table, toUpsert));
  }

  diffArray(prev.users, next.users, 'users', r => ({
    id: r.id, name: r.name, email: r.email, phone: r.phone || '',
    role: r.role, staff_id: r.staffId || null,
    assigned_classes: r.assignedClasses || [],
    assigned_subjects: r.assignedSubjects || [],
    password_hash: r.passwordHash, status: r.status,
    created_at: r.createdAt || null, last_login: r.lastLogin || null,
  }));

  diffArray(prev.academicSessions, next.academicSessions, 'academic_sessions', r => ({
    id: r.id, name: r.name, start_date: r.startDate,
    end_date: r.endDate, status: r.status,
  }));

  diffArray(prev.classes, next.classes, 'classes', r => ({
    id: r.id, name: r.name, level: r.level || 0,
    sections: r.sections || ['A'],
    monthly_fee: Number(r.monthlyFee) || 0,
    section_teachers: r.sectionTeachers || {},
    subject_assignments: r.subjectAssignments || [],
  }));

  diffArray(prev.subjects, next.subjects, 'subjects', r => ({
    id: r.id, name: r.name, code: r.code, type: r.type,
  }));

  diffArray(prev.staff, next.staff, 'staff', r => ({
    id: r.id, employee_code: r.employeeCode || '',
    name: r.name, father_name: r.fatherName || '',
    cnic: r.cnic || '', phone: r.phone || '',
    secondary_phone: r.secondaryPhone || '', email: r.email || '',
    gender: r.gender || 'Male', dob: r.dob || '',
    age: String(r.age || ''), designation: r.designation || '',
    department: r.department || '', is_teacher: Boolean(r.isTeacher),
    qualification: r.qualification || '', joining_date: r.joiningDate || '',
    basic_salary: Number(r.basicSalary) || 0,
    allowances: Number(r.allowances) || 0,
    province: r.province || '', address: r.address || '',
    photo_url: r.photoUrl || '', documents: r.documents || [],
    assigned_classes: r.assignedClasses || [],
    assigned_subjects: r.assignedSubjects || [], status: r.status,
  }));

  diffArray(prev.students, next.students, 'students', r => ({
    id: r.id, admission_no: r.admissionNo || '',
    ...(studentTableHasRollNoColumn ? { roll_no: r.rollNo != null ? Number(r.rollNo) : null } : {}),
    name: r.name,
    gender: r.gender || 'Male', date_of_birth: r.dateOfBirth || '',
    class_id: r.classId || null, section: r.section || 'A',
    admission_date: r.admissionDate || '',
    father_name: r.fatherName || '', father_cnic: r.fatherCnic || '',
    mother_name: r.motherName || '', guardian_name: r.guardianName || '',
    guardian_relation: r.guardianRelation || '',
    phone: r.phone || '', alternate_phone: r.alternatePhone || '',
    email: r.email || '', address: r.address || '',
    city: r.city || '', province: r.province || '',
    previous_school: r.previousSchool || '',
    monthly_discount: Number(r.monthlyDiscount) || 0,
    photo_url: r.photoUrl || '', documents: r.documents || [],
    status: r.status || 'Active',
    session_id: r.sessionId || null,
    graduated_session_id: r.graduatedSessionId || null,
    transfer_reason: r.transferReason || null,
  }));

  diffArray(prev.attendance, next.attendance, 'attendance', r => ({
    id: r.id, date: r.date, type: r.type || 'staff',
    target_id: r.targetId, class_id: r.classId || null,
    section: r.section || null, status: r.status,
    in_time: r.inTime || '', out_time: r.outTime || '',
    remarks: r.remarks || '', marked_by: r.markedBy || '',
    updated_at: r.updatedAt || '', history: r.history || [],
  }));

  diffArray(prev.studentAttendance, next.studentAttendance, 'student_attendance', r => ({
    id: r.id, date: r.date, student_id: r.studentId,
    class_id: r.classId || null, section: r.section || null,
    status: r.status, remarks: r.remarks || '',
    marked_by: r.markedBy || '', updated_at: r.updatedAt || '',
    history: r.history || [],
  }));

  diffArray(prev.feeStructures, next.feeStructures, 'fee_structures', r => ({
    id: r.id, class_id: r.classId,
    tuition_fee: Number(r.tuitionFee) || 0,
    admission_fee: Number(r.admissionFee) || 0,
    exam_fee: Number(r.examFee) || 0,
    lab_fee: Number(r.labFee) || 0,
    sports_fee: Number(r.sportsFee) || 0,
  }));

  diffArray(prev.feeInvoices, next.feeInvoices, 'fee_invoices', r => ({
    id: r.id, invoice_no: r.invoiceNo, student_id: r.studentId,
    class_id: r.classId || null, month: r.month,
    due_date: r.dueDate || '', items: r.items || [],
    gross_amount: Number(r.grossAmount) || 0,
    discount: Number(r.discount) || 0,
    arrears: Number(r.arrears) || 0,
    total_amount: Number(r.totalAmount) || 0,
    paid_amount: Number(r.paidAmount) || 0,
    balance: Number(r.balance) || 0,
    status: r.status || 'Unpaid',
    created_at: r.createdAt || '',
    auto_generated: Boolean(r.autoGenerated),
  }));

  diffArray(prev.feePayments, next.feePayments, 'fee_payments', r => ({
    id: r.id, receipt_no: r.receiptNo || '',
    invoice_id: r.invoiceId, student_id: r.studentId,
    amount: Number(r.amount), method: r.method || 'Cash',
    reference_no: r.referenceNo || '',
    payment_date: r.paymentDate || '',
    received_by: r.receivedBy || '',
    type: r.type || 'Payment', notes: r.notes || '',
    created_at: r.createdAt || '',
  }));

  diffArray(prev.finance.expenses, next.finance.expenses, 'finance_expenses', r => ({
    id: r.id, date: r.date, category: r.category || '',
    description: r.description || r.title || '',
    amount: Number(r.amount) || 0,
    paid_to: r.paidTo || r.vendor || '',
    method: r.method || '', reference: r.reference || '',
    added_by: r.addedBy || r.createdBy || '',
    created_at: r.createdAt || '',
    status: r.status || 'Pending',
    approved_by: r.approvedBy || null,
    vendor: r.vendor || '', notes: r.notes || '',
    created_by: r.createdBy || '',
  }));

  diffArray(prev.finance.incomes, next.finance.incomes, 'finance_incomes', r => ({
    id: r.id, date: r.date, category: r.category || '',
    description: r.description || r.title || '',
    amount: Number(r.amount) || 0,
    received_from: r.receivedFrom || '',
    method: r.method || '', reference: r.reference || '',
    added_by: r.addedBy || r.recordedBy || '',
    created_at: r.createdAt || '',
    notes: r.notes || '',
  }));

  diffArray(prev.finance.budgets || [], next.finance.budgets || [], 'finance_budgets', r => ({
    id: r.id,
    month: r.month || '',
    category: r.category || '',
    allocated: Number(r.allocated) || 0,
  }));

  diffArray(prev.examinations, next.examinations, 'examinations', r => ({
    id: r.id, title: r.title, class_id: r.classId || null,
    session_id: r.sessionId || null,
    start_date: r.startDate || '', end_date: r.endDate || '',
    subjects: r.subjects || [], status: r.status || 'Upcoming',
    created_at: r.createdAt || '',
    published: Boolean(r.published),
    published_by: r.publishedBy || null,
    sections: r.sections || [],
  }));

  diffArray(prev.examMarks, next.examMarks, 'exam_marks', r => ({
    id: r.id, exam_id: r.examId, student_id: r.studentId,
    subject_id: r.subjectId,
    obtained_marks: Number(r.obtainedMarks) || 0,
    max_marks: Number(r.maxMarks) || 100,
    grade: r.grade || '', remarks: r.remarks || '',
    is_absent: Boolean(r.isAbsent),
    submitted_at: r.submittedAt || null,
    submitted_by: r.submittedBy || null,
    updated_by: r.updatedBy || null,
    unlocked_until: r.unlockedUntil || null,
  }));

  diffArray(prev.timetable, next.timetable, 'timetable', r => ({
    id: r.id, class_id: r.classId, section: r.section || 'A',
    day: r.day, period: r.period || 1,
    subject_id: r.subjectId || null, teacher_id: r.teacherId || null,
    start_time: r.startTime || '', end_time: r.endTime || '',
    room: r.room || '',
  }));

  diffArray(prev.events, next.events, 'events', r => ({
    id: r.id, title: r.title,
    category: r.type || r.category || 'Event',
    date: r.date, end_date: r.endDate || '',
    description: r.description || '',
    location: r.location || '', budget: Number(r.budget) || 0,
    created_by: r.createdBy || '', created_at: r.createdAt || '',
  }));

  diffArray(prev.messages, next.messages, 'messages', r => ({
    id: r.id, channel: r.channel || 'general',
    sender_id: r.senderId || '', sender_name: r.senderName || '',
    sender_role: r.senderRole || '',
    body: r.text || '', text: r.text || '',
    attachment: r.attachment || null,
    timestamp: r.timestamp || '',
    created_at: r.createdAt || r.timestamp || '',
    read: Boolean(r.read),
  }));

  diffArray(prev.complaints, next.complaints, 'complaints', r => ({
    id: r.id, ticket_no: r.ticketNo || '',
    submitted_by: r.submittedBy || '',
    submitted_by_name: r.submittedByName || '',
    submitted_by_role: r.submittedByRole || '',
    submitted_by_staff_id: r.submittedByStaffId || '',
    recipient_role: r.recipientRole || '',
    recipient_user_id: r.recipientUserId || '',
    recipient_name: r.recipientName || '',
    category: r.category || '', priority: r.priority || 'Normal',
    subject: r.subject || '', description: r.description || '',
    status: r.status || 'Open', replies: r.replies || [],
    created_at: r.createdAt || '', updated_at: r.updatedAt || '',
  }));

  diffArray(prev.leaveRequests, next.leaveRequests, 'leave_requests', r => ({
    id: r.id, staff_id: r.staffId, leave_type: r.leaveType || '',
    from_date: r.fromDate, to_date: r.toDate,
    reason: r.reason || '', status: r.status || 'Pending',
    reviewed_by: r.reviewedBy || null, created_at: r.createdAt || '',
  }));

  diffArray(prev.payrolls, next.payrolls, 'payrolls', r => ({
    id: r.id, staff_id: r.staffId, month: r.month,
    basic_salary: Number(r.basicSalary) || 0,
    allowances: Number(r.allowances) || 0,
    bonus: Number(r.bonus) || 0,
    deductions: Number(r.deductions) || 0,
    net_salary: Number(r.netSalary) || 0,
    payment_method: r.paymentMethod || 'Bank Transfer',
    status: r.status || 'Pending',
    paid_date: r.paidDate || '', paid_at: r.paidAt || '',
    remarks: r.remarks || '',
    auto_generated: Boolean(r.autoGenerated),
  }));

  diffArray(prev.deletedStudents, next.deletedStudents, 'deleted_students', r => ({
    id: r.id, student_id: r.studentId || '',
    admission_no: r.admissionNo || '', name: r.name || '',
    class_name: r.className || '', section: r.section || '',
    father_name: r.fatherName || '', phone: r.phone || '',
    deleted_at: r.deletedAt || '', deleted_by: r.deletedBy || {},
    reason: r.reason || '',
    student_snapshot: r.studentSnapshot || {},
    history: r.history || {},
  }));

  diffArray(prev.deletedUsers, next.deletedUsers, 'deleted_users', r => ({
    id: r.id, user_id: r.userId || '', name: r.name || '',
    email: r.email || '', phone: r.phone || '',
    role: r.role || '', employee_code: r.employeeCode || '',
    deleted_at: r.deletedAt || '', deleted_by: r.deletedBy || {},
    reason: r.reason || '',
    user_snapshot: r.userSnapshot || {},
    staff_snapshot: r.staffSnapshot || {},
  }));

  diffArray(prev.auditLogs, next.auditLogs, 'audit_logs', r => ({
    id: r.id, timestamp: r.timestamp, user_id: r.userId || '',
    user_name: r.userName || '', role: r.role || '',
    action: r.action, module: r.module || '',
    details: r.details || '',
    target_staff_id: r.targetStaffId || null,
    target_user_id: r.targetUserId || null,
    meta: r.meta || null,
  }));

  diffArray(
    prev.savedResultCards || [],
    next.savedResultCards || [],
    'result_cards',
    r => ({
      id: r.id,
      exam_id: r.examId || null,
      student_id: r.studentId || null,
      data: r,
      created_at: r.createdAt || r.savedAt || '',
    })
  );

  diffArray(
    prev.deletedResultCards || [],
    next.deletedResultCards || [],
    'deleted_result_cards',
    r => ({
      id: r.id,
      exam_id: r.examId || null,
      student_id: r.studentId || null,
      deleted_at: r.deletedAt || '',
      deleted_by: r.deletedBy || '',
      deleted_by_role: r.deletedByRole || '',
      data: r,
    })
  );

  diffArray(prev.archivedSessions, next.archivedSessions, 'archived_sessions', r => ({
    id: r.id, archived_at: r.archivedAt || '',
    source_session_id: r.sourceSessionId || '',
    source_session_name: r.sourceSessionName || '',
    source_class_id: r.sourceClassId || '',
    source_class_name: r.sourceClassName || '',
    source_section: r.sourceSection || '',
    target_label: r.targetLabel || '',
    promoted_by: r.promotedBy || '',
    student_count: Number(r.studentCount) || 0,
    students: r.students || [],
  }));

  diffArray(prev.documentLogs, next.documentLogs, 'document_logs', r => ({
    id: r.id,
    type: r.docType || r.type || '',
    doc_type: r.docType || r.type || '',
    doc_title: r.docTitle || r.description || '',
    cert_no: r.certNo || r.reference || '',
    student_id: r.studentId || '',
    student_name: r.studentName || '',
    admission_no: r.admissionNo || '',
    class_id: r.classId || '',
    class_name: r.className || '',
    section: r.section || '',
    cert_fields: r.certFields || null,
    invoice_id: r.invoiceId || '',
    issued_by: r.issuedBy || r.createdBy || '',
    issued_by_role: r.issuedByRole || '',
    issued_at: r.issuedAt || r.createdAt || '',
    reference: r.certNo || r.reference || '',
    description: r.docTitle || r.description || '',
    url: r.url || '',
    created_by: r.issuedBy || r.createdBy || '',
    created_at: r.issuedAt || r.createdAt || '',
  }));

  diffArray(
    prev.deletedDocuments || [],
    next.deletedDocuments || [],
    'deleted_documents',
    r => ({
      id: r.id,
      deleted_at: r.deletedAt || '',
      deleted_by: r.deletedBy || '',
      deleted_by_role: r.deletedByRole || '',
      data: r,
    })
  );

  await Promise.all(tasks);
}

// ─── SupabaseDatabase class ───────────────────────────────────────────────────

export class SupabaseDatabase {
  constructor() {
    this.state  = null;
    this.queue  = Promise.resolve();
    this._ready = this._boot();
  }

  async _boot() {
    console.log('[supabaseDb] Hydrating from Supabase...');
    this.state = await hydrate();
    console.log(`[supabaseDb] Ready. ${this.state.students.length} students, ${this.state.users.length} users.`);
  }

  async ready() {
    return this._ready;
  }

  async checkConnection() {
    try {
      const { error } = await supabase.from('meta').select('id').limit(1);
      return !error;
    } catch {
      return false;
    }
  }

  read() {
    if (!this.state) throw new Error('Database not ready yet.');
    return this.state;
  }

  async commit(mutator) {
    const job = this.queue.then(async () => {
      const prev = JSON.parse(JSON.stringify(this.state));
      const draft = JSON.parse(JSON.stringify(this.state));
      const result = await mutator(draft);
      draft.meta.lastUpdated = timestampKarachi();
      await persistDiff(prev, draft);
      this.state = draft;
      return result;
    });
    this.queue = job.catch(() => {});
    return job;
  }

  appendAudit(draft, { user, action, module, details, targetStaffId = '', targetUserId = '', meta = null }) {
    if (!Array.isArray(draft.auditLogs)) draft.auditLogs = [];
    draft.auditLogs.unshift({
      id: uid('aud'),
      timestamp: timestampKarachi(),
      userId:   user?.id   || 'system',
      userName: user?.name || 'System',
      role:     user?.role || 'System',
      action, module, details,
      ...(targetStaffId ? { targetStaffId } : {}),
      ...(targetUserId  ? { targetUserId  } : {}),
      ...(meta          ? { meta          } : {}),
    });
    if (draft.auditLogs.length > 2000) {
      draft.auditLogs = draft.auditLogs.slice(0, 2000);
    }
  }

  /**
   * Wipe all data to a completely blank state.
   * Keeps: Admin account, school settings (minus timetableSlots), classes, subjects,
   *        fee structures, and academic sessions.
   * Deletes: ALL students, staff, fees, attendance, finance, exams, everything else.
   * No demo data. No dummy students. Zero.
   *
   * Uses direct table truncation (DELETE with always-true filter) instead of the
   * diff engine to avoid partial-failure crashes when hundreds of rows are deleted.
   * Each table is cleared sequentially so a failure on one table is easy to surface
   * and the operation never leaves Supabase in an unknown half-wiped state.
   */
  async resetToSeed(user) {
    const job = this.queue.then(async () => {
      const { buildInitialSeed } = await import('./initialSeed.js');
      const seed = buildInitialSeed();

      const adminUser = {
        id: 'usr_admin',
        name: 'ADMIN',
        email: 'admin@school.edu.pk',
        phone: '',
        role: 'School Admin',
        staffId: '',
        assignedClasses: [],
        assignedSubjects: [],
        passwordHash: bcrypt.hashSync('Admin@123', 10),
        status: 'Active',
        createdAt: timestampKarachi(),
        lastLogin: null,
      };

      // ── Tables to fully truncate ────────────────────────────────────────────
      // These are cleared unconditionally — no rows survive.
      const tablesToTruncate = [
        'students',
        'staff',
        'attendance',
        'student_attendance',
        'fee_invoices',
        'fee_payments',
        'finance_expenses',
        'finance_incomes',
        'finance_budgets',
        'examinations',
        'exam_marks',
        'timetable',
        'events',
        'messages',
        'complaints',
        'leave_requests',
        'payrolls',
        'deleted_students',
        'deleted_users',
        'document_logs',
        'deleted_documents',
        'result_cards',
        'deleted_result_cards',
        'archived_sessions',
        'audit_logs',
      ];

      // Run truncations sequentially so a failure stops immediately and is easy to diagnose.
      for (const table of tablesToTruncate) {
        // Use `not('id', 'is', null)` as the delete filter — it means "id IS NOT NULL",
        // which matches every row regardless of whether the id column is TEXT or UUID.
        // Value-based filters like neq('id', 'some-string') fail when Postgres tries to
        // cast the literal to the actual column type (e.g. UUID).
        const { error } = await supabase.from(table).delete().not('id', 'is', null);
        if (error) throw new Error(`[Supabase:reset] Failed to clear table "${table}": ${error.message}`);
      }

      // ── Reset settings to default "My School" state ────────────────────────
      const keptSettings = {
        ...seed.settings,
        schoolName: 'My School',
        tagline: 'Knowledge, Discipline & Character',
        registrationNo: 'BISE-GRT-55821',
        address: 'G.T Road, Gujrat',
        city: 'Gujrat',
        province: 'Punjab',
        phone: '+92 31234567',
        mobile: '+92-300-5504120',
        email: 'info@school.edu.pk',
        website: 'https://school.edu.pk',
        logoUrl: '',
        timetableSlots: [],
      };

      // ── Users: wipe all users, recreate default School Admin ───────────────
      const { error: userDelErr } = await supabase.from('users').delete().not('id', 'is', null);
      if (userDelErr) throw new Error(`[Supabase:reset] Failed to clear users: ${userDelErr.message}`);
      const { error: userInsErr } = await supabase.from('users').insert([{
        id: adminUser.id,
        name: adminUser.name,
        email: adminUser.email,
        phone: adminUser.phone,
        role: adminUser.role,
        staff_id: null,
        assigned_classes: [],
        assigned_subjects: [],
        password_hash: adminUser.passwordHash,
        status: adminUser.status,
        created_at: adminUser.createdAt,
        last_login: null,
      }]);
      if (userInsErr) throw new Error(`[Supabase:reset] Failed to create default admin user: ${userInsErr.message}`);

      // ── Reset meta sequences ────────────────────────────────────────────────
      const { error: metaErr } = await supabase.from('meta').upsert([{
        id: 'singleton',
        schema_version:          2,
        school_code:             'MY-SCHOOL',
        last_updated:            timestampKarachi(),
        next_admission_seq:      1,
        next_invoice_seq:        1001,
        next_receipt_seq:        5001,
        last_auto_billing_month: null,
        last_auto_payroll_month: null,
      }], { onConflict: 'id' });
      if (metaErr) throw new Error(`[Supabase:reset] Failed to reset meta: ${metaErr.message}`);

      // ── Reset settings (clear timetableSlots) ───────────────────────────────
      const { error: settingsErr } = await supabase.from('settings').upsert([{
        id: 'singleton',
        school_name:          keptSettings.schoolName,
        tagline:              keptSettings.tagline,
        registration_no:      keptSettings.registrationNo,
        address:              keptSettings.address,
        city:                 keptSettings.city,
        province:             keptSettings.province,
        phone:                keptSettings.phone,
        mobile:               keptSettings.mobile,
        email:                keptSettings.email,
        website:              keptSettings.website,
        logo_url:             keptSettings.logoUrl,
        currency:             keptSettings.currency,
        currency_symbol:      keptSettings.currencySymbol,
        timezone:             keptSettings.timezone,
        date_format:          keptSettings.dateFormat,
        active_session_id:    keptSettings.activeSessionId,
        timetable_slots:      [],
        fee_settings:         keptSettings.feeSettings,
        attendance_settings:  keptSettings.attendanceSettings,
        grading_rules:        keptSettings.gradingRules,
      }], { onConflict: 'id' });
      if (settingsErr) throw new Error(`[Supabase:reset] Failed to reset settings: ${settingsErr.message}`);

      // ── Build the new in-memory blank state ─────────────────────────────────
      const blank = {
        meta: {
          schemaVersion:        2,
          schoolCode:           'MY-SCHOOL',
          lastUpdated:          timestampKarachi(),
          nextAdmissionSeq:     1,
          nextInvoiceSeq:       1001,
          nextReceiptSeq:       5001,
          lastAutoBillingMonth: null,
          lastAutoPayrollMonth: null,
        },
        settings:         keptSettings,
        users:            adminUser ? [adminUser] : [],
        academicSessions: this.state?.academicSessions || seed.academicSessions,
        classes:          this.state?.classes          || seed.classes,
        subjects:         this.state?.subjects         || seed.subjects,
        feeStructures:    this.state?.feeStructures    || seed.feeStructures,
        staff:             [],
        students:          [],
        attendance:        [],
        studentAttendance: [],
        feeInvoices:       [],
        feePayments:       [],
        finance: {
          expenses:          [],
          incomes:           [],
          expenseCategories: ['Utilities', 'Maintenance', 'Salaries', 'Supplies', 'Events', 'Other'],
          budgets:           [],
        },
        examinations:      [],
        examMarks:         [],
        timetable:         [],
        events:            [],
        messages:          [],
        complaints:        [],
        leaveRequests:     [],
        payrolls:          [],
        deletedStudents:   [],
        deletedUsers:      [],
        documentLogs:      [],
        deletedDocuments:  [],
        resultCards:       [],
        savedResultCards:  [],
        deletedResultCards:[],
        archivedSessions:  [],
        auditLogs:         [],
      };

      // Write the audit log entry directly to Supabase (audit_logs was just truncated).
      this.appendAudit(blank, {
        user,
        action: 'FULL_RESET',
        module: 'Settings',
        details: 'All data wiped. System reset to blank — zero students, zero staff, zero transactions.',
      });

      // Persist the audit log row that was just prepended.
      if (blank.auditLogs.length > 0) {
        const al = blank.auditLogs[0];
        const { error: alErr } = await supabase.from('audit_logs').insert([{
          id: al.id, timestamp: al.timestamp, user_id: al.userId,
          user_name: al.userName, role: al.role,
          action: al.action, module: al.module, details: al.details,
        }]);
        if (alErr) {
          // Non-fatal: audit log failure should not abort the reset.
          console.warn('[Supabase:reset] Could not write audit log after reset:', alErr.message);
        }
      }

      this.state = blank;
      return { safetySnapshot: null };
    });
    this.queue = job.catch(() => {});
    return job;
  }

  // clearAll is exactly the same as resetToSeed — both wipe everything
  async clearAll(user) {
    return this.resetToSeed(user);
  }
}

export const supabaseDb = new SupabaseDatabase();
