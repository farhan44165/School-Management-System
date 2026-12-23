import { USER_ROLES } from '../../config/env.js';
import { db } from '../../storage/db.js';
import { monthKarachiKey, timestampKarachi, todayKarachiISO } from '../../utils/dateKarachi.js';
import { sortEventsByUpcoming } from '../events/events.controller.js';

const ADMIN_ACTIONS = new Set([
  'STUDENT_ADMITTED',
  'STUDENT_ARCHIVED',
  'CLASS_TEACHERS_UPDATED',
  'LEAVE_SUBMITTED',
  'INVOICE_CREATED',
  'INVOICE_UPDATED',
  'BULK_INVOICES_GENERATED',
  'FEE_PAYMENT_COLLECTED',
  'FEE_REFUND_RECORDED',
  'EXPENSE_SUBMITTED',
  'PAYROLL_GENERATED',
  'PAYROLL_UPDATED',
  'PAYROLL_BULK_UPDATED',
  'EXAM_CREATED',
  'EXAM_UPDATED',
  'EXAM_PUBLISHED',
  'EXAM_MARKS_UNLOCKED',
  'EXAM_ALL_MARKS_COMPLETE',
  'STAFF_ATTENDANCE_CORRECTED',
  'STUDENT_PERMANENTLY_DELETED',
  'USER_PERMANENTLY_DELETED',
  'HISTORY_CLEARED',
  'BACKUP_CREATED',
  'MESSAGE_POSTED',
  'COMPLAINT_SUBMITTED',
  'COMPLAINT_REPLIED',
  'COMPLAINT_STATUS_UPDATED',
]);

const PRINCIPAL_ACTIONS = new Set([
  'STUDENT_ADMITTED',
  'LEAVE_SUBMITTED',
  'EXPENSE_SUBMITTED',
  'PAYROLL_GENERATED',
  'EXAM_CREATED',
  'EXAM_UPDATED',
  'EXAM_PUBLISHED',
  'EXAM_MARKS_SAVED',
  'EXAM_MARKS_UNLOCKED',
  'EXAM_ALL_MARKS_COMPLETE',
  'TIMETABLE_SLOT_ASSIGNED',
  'TIMETABLE_CONFIG_UPDATED',
  'DOCUMENT_ISSUED',
  'MESSAGE_POSTED',
  'COMPLAINT_SUBMITTED',
  'COMPLAINT_REPLIED',
  'COMPLAINT_STATUS_UPDATED',
]);

const STAFF_ACTIONS = new Set([
  'STUDENT_ADMITTED',
  'CLASS_TEACHERS_UPDATED',
  'STUDENT_ATTENDANCE_MARKED',
  'ABSENT_ALERT_SENT',
  'LEAVE_APPROVED',
  'LEAVE_REJECTED',
  'FEE_PAYMENT_COLLECTED',
  'FEE_REFUND_RECORDED',
  'INVOICE_CREATED',
  'BULK_INVOICES_GENERATED',
  'PAYROLL_GENERATED',
  'PAYROLL_UPDATED',
  'PAYROLL_BULK_UPDATED',
  'EXAM_CREATED',
  'EXAM_UPDATED',
  'EXAM_PUBLISHED',
  'EXAM_MARKS_SAVED',
  'EXAM_ALL_MARKS_COMPLETE',
  'TIMETABLE_SLOT_ASSIGNED',
  'TIMETABLE_CONFIG_UPDATED',
  'DOCUMENT_ISSUED',
  'MESSAGE_POSTED',
  'COMPLAINT_SUBMITTED',
  'COMPLAINT_REPLIED',
  'COMPLAINT_STATUS_UPDATED',
]);

function getKarachiHourAndDay() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Karachi',
    weekday: 'short',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return { hour: Number(map.hour || 0), weekday: map.weekday || 'Mon' };
}

function buildNotificationsForUser(state, user = {}, today = todayKarachiISO()) {
  const role = user.role;
  const userId = user.id;
  const staffId = user.staffId || '';
  const nameLower = String(user.name || '').trim().toLowerCase();
  const dynamicAlerts = [];
  const { hour, weekday } = getKarachiHourAndDay();
  const isSchoolDay = weekday !== 'Sun';

  // Dynamic Alert 0: Event-Date Notifications — notify ALL school roles ONLY when the scheduled event date arrives
  for (const evt of state.events || []) {
    const start = String(evt.date || '');
    const end = String(evt.endDate && evt.endDate >= start ? evt.endDate : start);
    if (!start || start > today || end < today) continue;
    const [sy, sm, sd] = start.split('-');
    const pkDate = sy && sm && sd ? `${sd}-${sm}-${sy}` : start;
    const where = evt.location ? ` · ${evt.location}` : '';
    const desc = evt.description ? ` — ${evt.description}` : '';
    dynamicAlerts.push({
      id: `dyn_event_today_${evt.id}_${today}`,
      timestamp: timestampKarachi(),
      userId: 'system',
      userName: 'School Calendar',
      role: 'System',
      action: 'EVENT_TODAY',
      module: 'Events',
      details: `Today's ${evt.type || 'Event'} (${pkDate}): ${evt.title}${where}${desc}`,
    });
  }

  // Dynamic Alert 1: Student Attendance not marked by 10:00 AM PKT (Principal summary + Assigned Class Teacher)
  if (isSchoolDay && hour >= 10) {
    const unmarkedSections = [];
    for (const cls of state.classes || []) {
      const activeStudents = (state.students || []).filter((s) => s.classId === cls.id && s.status === 'Active');
      for (const sec of cls.sections || ['A']) {
        const secStudents = activeStudents.filter((s) => s.section === sec);
        if (!secStudents.length) continue;
        const markedToday = (state.studentAttendance || []).some(
          (a) => a.date === today && a.classId === cls.id && a.section === sec
        );
        if (!markedToday) {
          unmarkedSections.push({
            classId: cls.id,
            className: cls.name,
            section: sec,
            teacherId: cls.sectionTeachers?.[sec] || '',
          });
        }
      }
    }
    if (role === USER_ROLES.PRINCIPAL && unmarkedSections.length > 0) {
      dynamicAlerts.push({
        id: `dyn_att_unmarked_${today}`,
        timestamp: timestampKarachi(),
        userId: 'system',
        userName: 'Attendance Monitor',
        role: 'System',
        action: 'ATTENDANCE_UNMARKED_10AM',
        module: 'StudentAttendance',
        details: `${unmarkedSections.length} class section(s) have not marked today's student attendance yet (${unmarkedSections.slice(0, 3).map((x) => `${x.className}-${x.section}`).join(', ')}).`,
      });
    }
    if (role === USER_ROLES.TEACHER && staffId) {
      const myUnmarked = unmarkedSections.filter((x) => x.teacherId === staffId);
      for (const item of myUnmarked) {
        dynamicAlerts.push({
          id: `dyn_att_teacher_${item.classId}_${item.section}_${today}`,
          timestamp: timestampKarachi(),
          userId: 'system',
          userName: 'Attendance Reminder',
          role: 'System',
          action: 'ATTENDANCE_REMINDER_TEACHER',
          module: 'StudentAttendance',
          details: `Reminder: Mark today's student attendance for ${item.className} - Sec ${item.section}.`,
        });
      }
    }
  }

  // Dynamic Alert 2: Teacher 1-hour marks lock warning (<= 5 mins left)
  if (role === USER_ROLES.TEACHER) {
    const nowMs = Date.now();
    const LOCK_MS = 60 * 60 * 1000;
    const warnedExams = new Set();
    for (const m of state.examMarks || []) {
      if (m.submittedBy !== userId || !m.submittedAt) continue;
      const exp = Math.max(Date.parse(m.submittedAt) + LOCK_MS, m.unlockedUntil ? Date.parse(m.unlockedUntil) : 0);
      const remMs = exp - nowMs;
      if (remMs > 0 && remMs <= 5 * 60 * 1000 && !warnedExams.has(`${m.examId}_${m.subjectId}`)) {
        warnedExams.add(`${m.examId}_${m.subjectId}`);
        const exam = (state.examinations || []).find((e) => e.id === m.examId);
        const sub = (state.subjects || []).find((s) => s.id === m.subjectId);
        const minsLeft = Math.max(1, Math.ceil(remMs / 60000));
        dynamicAlerts.push({
          id: `dyn_lock_${m.examId}_${m.subjectId}`,
          timestamp: timestampKarachi(),
          userId: 'system',
          userName: 'Exam Lock Timer',
          role: 'System',
          action: 'MARKS_LOCK_SOON',
          module: 'Examinations',
          details: `${minsLeft} minute(s) remaining to edit ${sub?.name || m.subjectId} marks in ${exam?.title || 'Exam'} before 1-hour lock.`,
        });
      }
    }
  }

  const filteredLogs = (state.auditLogs || []).filter((log) => {
    const action = String(log.action || '');
    if (action === 'USER_LOGIN' || action === 'USER_LOGOUT') return false;

    if (role === USER_ROLES.ADMIN) {
      return ADMIN_ACTIONS.has(action);
    }

    if (role === USER_ROLES.PRINCIPAL) {
      if (action === 'COMPLAINT_SUBMITTED') {
        return log.meta?.recipientRole === USER_ROLES.PRINCIPAL;
      }
      return PRINCIPAL_ACTIONS.has(action);
    }

    if (role === USER_ROLES.STAFF) {
      if (action === 'COMPLAINT_SUBMITTED') {
        return log.meta?.recipientRole === USER_ROLES.STAFF && (!log.targetUserId || log.targetUserId === userId);
      }
      return STAFF_ACTIONS.has(action);
    }

    if (role === USER_ROLES.TEACHER) {
      if (['MESSAGE_POSTED', 'EXAM_CREATED', 'EXAM_UPDATED', 'EXAM_PUBLISHED'].includes(action)) {
        return true;
      }
      if (['STUDENT_ADMITTED', 'LEAVE_APPROVED', 'LEAVE_REJECTED', 'TIMETABLE_SLOT_ASSIGNED'].includes(action)) {
        return (staffId && log.targetStaffId === staffId) || (nameLower && String(log.details || '').toLowerCase().includes(nameLower));
      }
      if (['PAYROLL_GENERATED', 'PAYROLL_UPDATED', 'PAYROLL_BULK_UPDATED'].includes(action)) {
        if (staffId && log.targetStaffId === staffId) return true;
        if (action === 'PAYROLL_GENERATED' && staffId) {
          return (state.payrolls || []).some((p) => p.staffId === staffId);
        }
        return false;
      }
      if (['COMPLAINT_REPLIED', 'COMPLAINT_STATUS_UPDATED'].includes(action)) {
        return log.targetUserId === userId && log.userId !== userId;
      }
      if (action === 'CLASS_TEACHERS_UPDATED') {
        return nameLower && String(log.details || '').toLowerCase().includes(nameLower);
      }
      return false;
    }

    return false;
  });

  return [...dynamicAlerts, ...filteredLogs].slice(0, 12);
}

export function getDashboard(req, res) {
  const state = db.read();
  const today = todayKarachiISO();
  const month = monthKarachiKey();

  const totalStudents = state.students.length;
  const activeStudents = state.students.filter((s) => s.status === 'Active').length;
  const archivedStudents = (state.deletedStudents || []).length;
  const totalStaff = state.staff.filter((s) => s.status === 'Active').length;
  const totalTeachers = state.staff.filter((s) => s.status === 'Active' && s.isTeacher).length;

  const todayStaffAtt = state.attendance.filter((a) => a.type === 'staff' && a.date === today);
  const presentStaffToday = todayStaffAtt.filter((a) => a.status === 'Present' || a.status === 'Late').length;
  const staffAttendancePct = totalStaff > 0 && todayStaffAtt.length > 0
    ? Math.round((presentStaffToday / todayStaffAtt.length) * 100)
    : 0;

  const staffAttendanceBreakdown = {
    Present: todayStaffAtt.filter((a) => a.status === 'Present').length,
    Late: todayStaffAtt.filter((a) => a.status === 'Late').length,
    Absent: todayStaffAtt.filter((a) => a.status === 'Absent').length,
    Leave: todayStaffAtt.filter((a) => a.status === 'Leave').length,
    Unmarked: Math.max(0, totalStaff - todayStaffAtt.length),
  };

  const feeCollectedTotal = state.feePayments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const feeCollectedMonth = state.feePayments.filter((p) => (p.paymentDate || '').startsWith(month)).reduce((s, p) => s + Number(p.amount || 0), 0);
  const outstandingFees = state.feeInvoices.reduce((s, i) => s + Number(i.balance || 0), 0);
  const monthlyExpenses = state.finance.expenses.filter((e) => e.status === 'Approved' && (e.date || '').startsWith(month)).reduce((s, e) => s + Number(e.amount || 0), 0);
  const monthlyPayroll = state.payrolls.filter((p) => p.month === month).reduce((s, p) => s + Number(p.netSalary || 0), 0);
  const pendingExpensesCount = state.finance.expenses.filter((e) => e.status === 'Pending').length;
  const pendingLeavesCount = (state.leaveRequests || []).filter((l) => l.status === 'Pending').length;

  const feeStatusBreakdown = {
    Paid: state.feeInvoices.filter((i) => i.status === 'Paid').length,
    Partial: state.feeInvoices.filter((i) => i.status === 'Partial').length,
    Unpaid: state.feeInvoices.filter((i) => i.status === 'Unpaid').length,
  };

  const activeSession = state.academicSessions.find((s) => s.id === state.settings.activeSessionId);

  const classDistribution = state.classes
    .map((c) => ({
      classId: c.id,
      className: c.name,
      count: state.students.filter((s) => s.classId === c.id && s.status === 'Active').length,
      sections: c.sections || ['A'],
    }))
    .filter((x) => x.count > 0);

  const methodTotals = {};
  for (const p of state.feePayments) {
    if (p.amount > 0) methodTotals[p.method] = (methodTotals[p.method] || 0) + Number(p.amount);
  }

  // Always build exactly 6 monthly slots ending at the current month
  const [curYear, curMon] = month.split('-').map(Number);
  const last6Months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(curYear, (curMon - 1) - (5 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
  const monthlyFinanceChart = last6Months.map((m) => ({
    month: m,
    fees: state.feePayments.filter((p) => (p.paymentDate || '').startsWith(m) && p.amount > 0).reduce((s, p) => s + Number(p.amount || 0), 0),
    expenses: state.finance.expenses.filter((e) => e.status === 'Approved' && (e.date || '').startsWith(m)).reduce((s, e) => s + Number(e.amount || 0), 0),
    payroll: state.payrolls.filter((p) => p.month === m).reduce((s, p) => s + Number(p.netSalary || 0), 0),
  }));

  res.json({
    success: true,
    data: {
      today,
      currentMonth: month,
      activeSessionName: activeSession?.name || '2026-2027',
      kpis: {
        totalStudents,
        activeStudents,
        archivedStudents,
        totalStaff,
        totalTeachers,
        todayStaffMarked: todayStaffAtt.length,
        todayStaffPresent: presentStaffToday,
        staffAttendancePct,
        feeCollectedTotal,
        feeCollectedMonth,
        outstandingFees,
        monthlyExpenses,
        monthlyPayroll,
        pendingExpensesCount,
        pendingLeavesCount,
      },
      staffAttendanceBreakdown,
      feeStatusBreakdown,
      monthlyFinanceChart,
      classDistribution,
      feeByMethod: Object.entries(methodTotals).map(([method, amount]) => ({ method, amount })),
      recentActivities: buildNotificationsForUser(state, req.user, today),
      upcomingEvents: sortEventsByUpcoming(state.events || [], today)
        .filter((e) => e.timingStatus !== 'past')
        .slice(0, 5),
    },
  });
}

export function getOutstandingFees(req, res) {
  const state = db.read();
  const sMap = Object.fromEntries(state.students.map((s) => [s.id, s]));
  const cMap = Object.fromEntries(state.classes.map((c) => [c.id, c.name]));
  const rows = state.feeInvoices
    .filter((i) => i.balance > 0 && Boolean(sMap[i.studentId]))
    .map((i) => ({
      invoiceNo: i.invoiceNo,
      admissionNo: sMap[i.studentId].admissionNo || '',
      studentName: sMap[i.studentId].name,
      phone: sMap[i.studentId].phone || '',
      className: cMap[i.classId] || i.classId,
      section: sMap[i.studentId].section || '',
      month: i.month,
      totalAmount: i.totalAmount,
      paidAmount: i.paidAmount,
      balance: i.balance,
      status: i.status,
    }));
  res.json({ success: true, data: rows });
}
