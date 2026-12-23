import { USER_ROLES } from '../../config/env.js';
import { db } from '../../storage/db.js';
import { timestampKarachi, todayKarachiISO, uid } from '../../utils/dateKarachi.js';
import { validISODate } from '../../utils/inputCheck.js';
import { compareByRollNo } from '../../utils/rollNo.js';

const STUDENT_ATT_CODES = ['Present', 'Absent', 'Late', 'Leave'];

function currentKarachiTimeHM() {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

function normalizeArrivalTime(val) {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  return /^\d{2}:\d{2}$/.test(trimmed) ? trimmed : '';
}

function getLatestHistoryField(record, key) {
  const hist = Array.isArray(record?.history) ? record.history : [];
  if (!hist.length) return '';
  return hist[hist.length - 1]?.[key] || '';
}

function extractHMFromTimestamp(ts) {
  const m = String(ts || '').match(/\b(\d{2}:\d{2})(?::\d{2})?\b/);
  return m ? m[1] : '';
}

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

  // Track which students already had an attendance/absent SMS alert sent per date
  const alertedSet = new Set();
  for (const m of state.messages || []) {
    const msgType = m.attachment?.type;
    if ((msgType !== 'absent_alert' && msgType !== 'student_sms_alert') || !m.attachment?.date) continue;
    const d = m.attachment.date;
    if (Array.isArray(m.attachment.studentIds)) {
      for (const sid of m.attachment.studentIds) alertedSet.add(`${d}:${sid}`);
    } else if (m.attachment.classId) {
      // Legacy alerts without studentIds covered all absents of that class/section on that date
      alertedSet.add(`${d}:cls:${m.attachment.classId}:${m.attachment.section || ''}`);
    }
  }

  let list = (state.studentAttendance || [])
    .filter((a) => Boolean(stdMap[a.studentId]))
    .map((a) => {
      const std = stdMap[a.studentId];
    const resolvedClassId = a.classId || std?.classId || '';
    const resolvedSection = a.section || std?.section || '';
    const markedAt = a.markedAt || getLatestHistoryField(a, 'at') || a.updatedAt || '';
    const markedByName = a.markedByName || getLatestHistoryField(a, 'byName') || usrMap[a.markedBy] || '';
    const isAttending = a.status === 'Present' || a.status === 'Late';
    const arrivalTime = isAttending
      ? a.arrivalTime || getLatestHistoryField(a, 'arrivalTime') || extractHMFromTimestamp(markedAt)
      : '';
    const alertSent =
      alertedSet.has(`${a.date}:${a.studentId}`) ||
      (a.status === 'Absent' &&
        (alertedSet.has(`${a.date}:cls:${resolvedClassId}:${resolvedSection}`) ||
          alertedSet.has(`${a.date}:cls:${resolvedClassId}:`)));

    return {
      ...a,
      studentName: std?.name || a.studentName || a.studentId,
      admissionNo: std?.admissionNo || '',
      rollNo: std?.rollNo ?? null,
      fatherName: std?.fatherName || '',
      phone: std?.phone || '',
      photoUrl: std?.photoUrl || '',
      classId: resolvedClassId,
      className: clsMap[resolvedClassId] || resolvedClassId,
      section: resolvedSection,
      arrivalTime,
      markedAt,
      markedByName,
      alertSent,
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

  list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : compareByRollNo(a, b)));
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
    const dailyDetails = {};
    let Present = 0;
    let Late = 0;
    let Absent = 0;
    let Leave = 0;
    for (const r of recs) {
      daily[r.date] = r.status;
      const isAtt = r.status === 'Present' || r.status === 'Late';
      dailyDetails[r.date] = {
        status: r.status,
        arrivalTime: isAtt
          ? r.arrivalTime || getLatestHistoryField(r, 'arrivalTime') || extractHMFromTimestamp(r.markedAt || r.updatedAt)
          : '',
        remarks: r.remarks || '',
      };
      if (r.status === 'Present') Present++;
      else if (r.status === 'Late') Late++;
      else if (r.status === 'Absent') Absent++;
      else if (r.status === 'Leave') Leave++;
    }
    const total = recs.length;
    const attended = Present + Late;
    const attendancePct = total ? Math.round((attended / total) * 100) : 0;
    return {
      studentId: std.id,
      admissionNo: std.admissionNo,
      rollNo: std.rollNo ?? null,
      studentName: std.name,
      fatherName: std.fatherName,
      phone: std.phone,
      photoUrl: std.photoUrl || '',
      classId: std.classId,
      className: clsMap[std.classId] || std.classId,
      section: std.section,
      Present,
      Late,
      Absent,
      Leave,
      attended,
      total,
      attendancePct,
      daily,
      dailyDetails,
    };
  });

  summary.sort(compareByRollNo);
  res.json({ success: true, data: summary });
}

export async function markStudentAttendance(req, res, next) {
  try {
    const { date, classId, section = '', records = [] } = req.body || {};
    const todayIso = todayKarachiISO();
    const targetDate = date || todayIso;
    if (!validISODate(targetDate) || !classId || !Array.isArray(records) || !records.length) {
      return res.status(400).json({ success: false, message: 'Valid date, classId, and student attendance records are required.' });
    }
    if (targetDate > todayIso) {
      return res.status(400).json({ success: false, message: 'Cannot mark student attendance for a future date.' });
    }
    for (const r of records) {
      if (!r.studentId || !STUDENT_ATT_CODES.includes(r.status)) {
        return res.status(400).json({ success: false, message: 'Invalid student attendance record or status.' });
      }
    }

    const state = db.read();
    if (req.user.role === USER_ROLES.TEACHER) {
      if (targetDate !== todayIso) {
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
    const defaultTime = currentKarachiTimeHM();

    const summary = await db.commit((draft) => {
      if (!Array.isArray(draft.studentAttendance)) draft.studentAttendance = [];
      let created = 0;
      let updated = 0;
      for (const rec of records) {
        const std = draft.students.find((s) => s.id === rec.studentId);
        const cleanRemarks = String(rec.remarks || '').trim();
        const existing = draft.studentAttendance.find((a) => a.date === targetDate && a.studentId === rec.studentId);
        const isAttending = rec.status === 'Present' || rec.status === 'Late';
        const explicitTime = normalizeArrivalTime(rec.arrivalTime);

        if (existing) {
          const prevTime = existing.arrivalTime || getLatestHistoryField(existing, 'arrivalTime') || '';
          const statusOrRemarksChanged =
            existing.status !== rec.status || (existing.remarks || '') !== cleanRemarks;
          const cleanTime = isAttending
            ? explicitTime || (statusOrRemarksChanged || !prevTime ? defaultTime : prevTime)
            : '';
          const changed = statusOrRemarksChanged || prevTime !== cleanTime;

          existing.status = rec.status;
          existing.classId = existing.classId || std?.classId || classId;
          existing.section = existing.section || std?.section || section;
          existing.remarks = cleanRemarks;
          existing.arrivalTime = cleanTime;
          existing.updatedAt = nowTs;
          existing.markedAt = nowTs;
          existing.markedBy = req.user.id;
          existing.markedByName = req.user.name;
          if (!Array.isArray(existing.history)) existing.history = [];
          if (changed || existing.history.length === 0) {
            existing.history.push({
              at: nowTs,
              by: req.user.id,
              byName: req.user.name,
              status: rec.status,
              arrivalTime: cleanTime,
              remarks: cleanRemarks,
            });
          }
          if (changed) updated++;
        } else {
          const cleanTime = isAttending ? explicitTime || defaultTime : '';
          draft.studentAttendance.push({
            id: uid('satt'),
            date: targetDate,
            studentId: rec.studentId,
            classId: std?.classId || classId,
            section: std?.section || section,
            status: rec.status,
            arrivalTime: cleanTime,
            remarks: cleanRemarks,
            markedBy: req.user.id,
            markedByName: req.user.name,
            markedAt: nowTs,
            updatedAt: nowTs,
            history: [
              {
                at: nowTs,
                by: req.user.id,
                byName: req.user.name,
                status: rec.status,
                arrivalTime: cleanTime,
                remarks: cleanRemarks,
              },
            ],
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
    const { date = todayKarachiISO(), classId = '', section = '', studentId = '', allowAnyStatus = false } = req.body || {};
    const state = db.read();
    const clsName = state.classes.find((c) => c.id === classId)?.name || 'Class';
    const stdMap = Object.fromEntries((state.students || []).map((s) => [s.id, s]));

    let matches = (state.studentAttendance || []).filter((a) => a.date === date);
    if (!allowAnyStatus) matches = matches.filter((a) => a.status === 'Absent');
    if (classId) matches = matches.filter((a) => (a.classId || stdMap[a.studentId]?.classId) === classId);
    if (section) matches = matches.filter((a) => (a.section || stdMap[a.studentId]?.section) === section);
    if (studentId) matches = matches.filter((a) => a.studentId === studentId);

    if (!matches.length) {
      return res.status(400).json({
        success: false,
        message: studentId
          ? 'Save attendance for this student first before sending an SMS alert.'
          : 'No absent students found for this date and class/section.',
      });
    }

    const recipients = matches.map((a) => {
      const s = stdMap[a.studentId];
      return {
        studentId: a.studentId,
        name: s?.name || a.studentId,
        admissionNo: s?.admissionNo || '',
        phone: s?.phone || '',
        status: a.status,
      };
    });

    const isSingle = Boolean(studentId);
    const single = recipients[0];
    const msgType = isSingle && single.status !== 'Absent' ? 'student_sms_alert' : 'absent_alert';
    const msgText = isSingle
      ? `Attendance Alert (${date}) — ${clsName}${section ? ` Sec ${section}` : ''}: ${single.name} (${single.admissionNo || 'Student'}) marked ${single.status}. Guardian [${single.phone || 'No Phone'}] notified.`
      : `Absent Alert (${date}) — ${clsName}${section ? ` Sec ${section}` : ''}: ${recipients.length} student(s) marked Absent (${recipients.map((r) => `${r.name} [${r.phone || 'No Phone'}]`).join(', ')}). Parents have been notified.`;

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
          type: msgType,
          date,
          classId,
          section,
          studentIds: recipients.map((r) => r.studentId),
          count: recipients.length,
        },
        timestamp: timestampKarachi(),
        createdAt: new Date().toISOString(),
      };
      draft.messages.push(msg);
      db.appendAudit(draft, {
        user: req.user,
        action: msgType === 'absent_alert' ? 'ABSENT_ALERT_SENT' : 'ATTENDANCE_SMS_ALERT_SENT',
        module: 'Communication',
        details: `Sent attendance SMS alert for ${recipients.length} student(s) in ${clsName}${section ? `-${section}` : ''} (${date}).`,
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
