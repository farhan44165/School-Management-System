import { USER_ROLES } from '../../config/env.js';
import { db } from '../../storage/db.js';
import { timestampKarachi, todayKarachiISO, uid } from '../../utils/dateKarachi.js';
import { validISODate } from '../../utils/inputCheck.js';

const STUDENT_ATT_CODES = ['Present', 'Absent', 'Leave'];

function resolveStaffId(user, state) {
  if (user?.staffId) return user.staffId;
  const stf = (state.staff || []).find(
    (s) => (s.email && s.email.toLowerCase() === (user?.email || '').toLowerCase()) || (s.name || '').trim().toLowerCase() === (user?.name || '').trim().toLowerCase()
  );
  return stf?.id || '';
}

function getClassTeacherAssignments(user, state) {
  const staffId = resolveStaffId(user, state);
  const pairs = [];
  for (const c of state.classes || []) {
    const st = c.sectionTeachers || {};
    for (const [sec, tid] of Object.entries(st)) {
      if (tid === staffId) pairs.push({ classId: c.id, section: sec });
    }
  }
  return { staffId, pairs };
}

export function listStudentAttendance(req, res) {
  const { date = '', month = '', classId = '', section = '', studentId = '' } = req.query;
  const state = db.read();
  const stdMap = Object.fromEntries((state.students || []).map((s) => [s.id, s]));
  const clsMap = Object.fromEntries((state.classes || []).map((c) => [c.id, c.name]));
  const usrMap = Object.fromEntries((state.users || []).map((u) => [u.id, u.name]));

  let list = (state.studentAttendance || []).map((a) => {
    const std = stdMap[a.studentId];
    return {
      ...a,
      studentName: std?.name || a.studentName || a.studentId,
      admissionNo: std?.admissionNo || '',
      fatherName: std?.fatherName || '',
      phone: std?.phone || '',
      classId: a.classId || std?.classId || '',
      className: clsMap[a.classId || std?.classId] || a.classId || '',
      section: a.section || std?.section || '',
      markedAt: a.markedAt || a.updatedAt || '',
      markedByName: a.markedByName || usrMap[a.markedBy] || '',
    };
  });

  if (req.user.role === USER_ROLES.TEACHER) {
    const { pairs } = getClassTeacherAssignments(req.user, state);
    list = list.filter((a) => pairs.some((p) => p.classId === a.classId && p.section === a.section));
  }

  if (date) list = list.filter((a) => a.date === date);
  if (month) list = list.filter((a) => (a.date || '').startsWith(month));
  if (classId) list = list.filter((a) => a.classId === classId);
  if (section) list = list.filter((a) => a.section === section);
  if (studentId) list = list.filter((a) => a.studentId === studentId);

  list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (a.admissionNo || '').localeCompare(b.admissionNo || '')));
  res.json({ success: true, data: list });
}

export function getStudentAttendanceSummary(req, res) {
  const { month = todayKarachiISO().slice(0, 7), classId = '', section = '' } = req.query;
  const state = db.read();
  const clsMap = Object.fromEntries((state.classes || []).map((c) => [c.id, c.name]));

  let students = (state.students || []).filter((s) => s.status === 'Active');
  if (req.user.role === USER_ROLES.TEACHER) {
    const { pairs } = getClassTeacherAssignments(req.user, state);
    students = students.filter((s) => pairs.some((p) => p.classId === s.classId && p.section === s.section));
  }
  if (classId) students = students.filter((s) => s.classId === classId);
  if (section) students = students.filter((s) => s.section === section);

  const monthRows = (state.studentAttendance || []).filter((a) => (a.date || '').startsWith(month));

  const summary = students.map((std) => {
    const recs = monthRows.filter((r) => r.studentId === std.id);
    const daily = {};
    let Present = 0;
    let Absent = 0;
    let Leave = 0;
    for (const r of recs) {
      daily[r.date] = r.status;
      if (r.status === 'Present') Present++;
      else if (r.status === 'Absent') Absent++;
      else if (r.status === 'Leave') Leave++;
    }
    const total = recs.length;
    const attendancePct = total ? Math.round((Present / total) * 100) : 0;
    return {
      studentId: std.id,
      admissionNo: std.admissionNo,
      studentName: std.name,
      fatherName: std.fatherName,
      phone: std.phone,
      classId: std.classId,
      className: clsMap[std.classId] || std.classId,
      section: std.section,
      Present,
      Absent,
      Leave,
      total,
      attendancePct,
      daily,
    };
  });

  summary.sort((a, b) => (a.admissionNo || '').localeCompare(b.admissionNo || ''));
  res.json({ success: true, data: summary });
}

export async function markStudentAttendance(req, res, next) {
  try {
    const { date, classId, section = '', records = [] } = req.body || {};
    const targetDate = date || todayKarachiISO();
    if (!validISODate(targetDate) || !classId || !Array.isArray(records) || !records.length) {
      return res.status(400).json({ success: false, message: 'Valid date, classId, and student attendance records are required.' });
    }
    for (const r of records) {
      if (!r.studentId || !STUDENT_ATT_CODES.includes(r.status)) {
        return res.status(400).json({ success: false, message: 'Invalid student attendance record or status.' });
      }
    }

    const state = db.read();
    if (req.user.role === USER_ROLES.TEACHER) {
      if (targetDate !== todayKarachiISO()) {
        return res.status(403).json({ success: false, message: 'Only Admin or Principal can edit past-date student attendance.' });
      }
      const { pairs } = getClassTeacherAssignments(req.user, state);
      for (const rec of records) {
        const std = state.students.find((s) => s.id === rec.studentId);
        const recClassId = std?.classId || classId;
        const recSection = std?.section || section;
        if (!pairs.some((p) => p.classId === recClassId && p.section === recSection)) {
          return res.status(403).json({
            success: false,
            message: 'Only the designated Class Teacher for this Class & Section can mark student attendance.',
          });
        }
      }
    }

    const clsName = state.classes.find((c) => c.id === classId)?.name || classId;
    const nowTs = timestampKarachi();

    const summary = await db.commit((draft) => {
      if (!Array.isArray(draft.studentAttendance)) draft.studentAttendance = [];
      let created = 0;
      let updated = 0;
      for (const rec of records) {
        const std = draft.students.find((s) => s.id === rec.studentId);
        const existing = draft.studentAttendance.find((a) => a.date === targetDate && a.studentId === rec.studentId);
        if (existing) {
          const changed = existing.status !== rec.status || (existing.remarks || '') !== (rec.remarks || '');
          existing.status = rec.status;
          existing.remarks = rec.remarks || '';
          existing.updatedAt = nowTs;
          existing.markedAt = nowTs;
          existing.markedBy = req.user.id;
          existing.markedByName = req.user.name;
          if (changed) updated++;
        } else {
          draft.studentAttendance.push({
            id: uid('satt'),
            date: targetDate,
            studentId: rec.studentId,
            classId: std?.classId || classId,
            section: std?.section || section,
            status: rec.status,
            remarks: rec.remarks || '',
            markedBy: req.user.id,
            markedByName: req.user.name,
            markedAt: nowTs,
            updatedAt: nowTs,
          });
          created++;
        }
      }
      db.appendAudit(draft, {
        user: req.user,
        action: 'STUDENT_ATTENDANCE_MARKED',
        module: 'Attendance',
        details: `Student attendance for ${clsName}${section ? `-${section}` : ''} on ${targetDate}: ${created} marked, ${updated} updated.`,
      });
      return { createdCount: created, updatedCount: updated, date: targetDate };
    });

    res.json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
}

export async function sendAbsentAlert(req, res, next) {
  try {
    const { date = todayKarachiISO(), classId = '', section = '' } = req.body || {};
    const state = db.read();
    const clsName = state.classes.find((c) => c.id === classId)?.name || 'Class';
    const stdMap = Object.fromEntries((state.students || []).map((s) => [s.id, s]));

    let absents = (state.studentAttendance || []).filter((a) => a.date === date && a.status === 'Absent');
    if (classId) absents = absents.filter((a) => a.classId === classId);
    if (section) absents = absents.filter((a) => a.section === section);

    if (!absents.length) {
      return res.status(400).json({ success: false, message: 'No absent students found for this date and class/section.' });
    }

    const recipients = absents.map((a) => {
      const s = stdMap[a.studentId];
      return {
        studentId: a.studentId,
        name: s?.name || a.studentId,
        admissionNo: s?.admissionNo || '',
        phone: s?.phone || '',
      };
    });

    const msgText = `Absent Alert (${date}) — ${clsName}${section ? ` Sec ${section}` : ''}: ${recipients.length} student(s) marked Absent (${recipients.map((r) => `${r.name} [${r.phone || 'No Phone'}]`).join(', ')}). Parents have been notified.`;

    const created = await db.commit((draft) => {
      if (!Array.isArray(draft.messages)) draft.messages = [];
      const msg = {
        id: uid('msg'),
        channel: 'announcements',
        senderId: req.user.id,
        senderName: req.user.name,
        senderRole: req.user.role,
        text: msgText,
        attachment: {
          type: 'absent_alert',
          date,
          classId,
          section,
          count: recipients.length,
        },
        timestamp: timestampKarachi(),
        createdAt: new Date().toISOString(),
      };
      draft.messages.push(msg);
      db.appendAudit(draft, {
        user: req.user,
        action: 'ABSENT_ALERT_SENT',
        module: 'Communication',
        details: `Sent absent alert for ${recipients.length} student(s) in ${clsName}${section ? `-${section}` : ''} (${date}).`,
      });
      return msg;
    });

    res.status(201).json({
      success: true,
      data: { message: created, sentCount: recipients.length, recipients },
    });
  } catch (err) {
    next(err);
  }
}
