import bcrypt from 'bcryptjs';
import { ATTENDANCE_CODES, USER_ROLES } from '../../config/env.js';
import { db } from '../../storage/db.js';
import { timeKarachiHM, timestampKarachi, todayKarachiISO, uid } from '../../utils/dateKarachi.js';
import { validISODate } from '../../utils/inputCheck.js';

function extractHMFromTimestamp(ts) {
  const m = String(ts || '').match(/\b(\d{1,2}:\d{2})(?::\d{2})?\b/);
  if (!m) return '';
  const [h, min] = m[1].split(':');
  return `${String(Number(h)).padStart(2, '0')}:${min}`;
}

function normalizeHMInput(val) {
  if (typeof val !== 'string') return '';
  const m = val.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (!m) return '';
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return '';
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export function listAttendance(req, res) {
  const { date, startDate, endDate, targetId, status } = req.query;
  const state = db.read();
  const stfMap = Object.fromEntries(state.staff.map((s) => [s.id, s]));
  const usrMap = Object.fromEntries((state.users || []).map((u) => [u.id, u.name]));

  let list = state.attendance
    .filter((a) => a.type === 'staff' && Boolean(stfMap[a.targetId]))
    .map((a) => {
      const stf = stfMap[a.targetId];
      const isWorking = a.status === 'Present' || a.status === 'Late';
      const resolvedIn = isWorking ? a.inTime || extractHMFromTimestamp(a.updatedAt) : '';
      return {
        ...a,
        inTime: resolvedIn,
        staffName: stf.name,
        employeeCode: stf.employeeCode || '',
        designation: stf.designation || '',
        department: stf.department || '',
        phone: stf.phone || '',
        photoUrl: stf.photoUrl || '',
        markedByName: a.markedByName || usrMap[a.markedBy] || '',
      };
    });

  if (date) list = list.filter((a) => a.date === date);
  if (startDate) list = list.filter((a) => a.date >= startDate);
  if (endDate) list = list.filter((a) => a.date <= endDate);
  if (req.user.role === USER_ROLES.TEACHER) {
    const ownStaff = state.staff.find((st) => st.id === req.user.staffId || (st.email && st.email.toLowerCase() === (req.user.email || '').toLowerCase()));
    list = ownStaff ? list.filter((a) => a.targetId === ownStaff.id) : [];
  }
  if (targetId) list = list.filter((a) => a.targetId === targetId);
  if (status) list = list.filter((a) => a.status === status);

  list.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.employeeCode > b.employeeCode ? 1 : -1));
  res.json({ success: true, data: list });
}

export async function markAttendance(req, res, next) {
  try {
    const { date, records = [], password = '' } = req.body || {};
    const todayIso = todayKarachiISO();
    const targetDate = date || todayIso;
    if (!validISODate(targetDate) || !Array.isArray(records) || !records.length) {
      return res.status(400).json({ success: false, message: 'Valid date and staff attendance records are required.' });
    }
    if (targetDate > todayIso) {
      return res.status(400).json({ success: false, message: 'Cannot mark staff attendance for a future date.' });
    }
    for (const r of records) {
      if (!r.targetId || !ATTENDANCE_CODES.includes(r.status)) {
        return res.status(400).json({ success: false, message: 'Invalid staff attendance record or status.' });
      }
    }

    const state = db.read();
    const isModifyingExisting = records.some((rec) => {
      const existing = state.attendance.find((a) => a.type === 'staff' && a.date === targetDate && a.targetId === rec.targetId);
      if (!existing) return false;
      const isWorking = rec.status === 'Present' || rec.status === 'Late';
      const explicitIn = normalizeHMInput(rec.inTime);
      const inChanged = isWorking && rec.inTime !== undefined && explicitIn !== '' && (normalizeHMInput(existing.inTime) || extractHMFromTimestamp(existing.updatedAt)) !== explicitIn;
      const outChanged = rec.outTime !== undefined && (normalizeHMInput(existing.outTime) || '') !== (normalizeHMInput(rec.outTime) || '');
      return existing.status !== rec.status || (existing.remarks || '') !== (rec.remarks || '') || inChanged || outChanged;
    });

    if (isModifyingExisting && req.user.role !== USER_ROLES.ADMIN) {
      if (!password) {
        return res.status(403).json({
          success: false,
          requiresPassword: true,
          message: 'Password confirmation is required for Principal or Office Staff to modify saved attendance.',
        });
      }
      const userRecord = state.users.find((u) => u.id === req.user.id);
      if (!userRecord || !bcrypt.compareSync(String(password), userRecord.passwordHash)) {
        return res.status(403).json({
          success: false,
          requiresPassword: true,
          message: 'Incorrect password. Saved attendance was not modified.',
        });
      }
    }

    const now = new Date();
    const nowTs = timestampKarachi(now);
    const defaultTime = timeKarachiHM(now);

    const summary = await db.commit((draft) => {
      let created = 0;
      let corrected = 0;
      for (const rec of records) {
        const existing = draft.attendance.find((a) => a.type === 'staff' && a.date === targetDate && a.targetId === rec.targetId);
        const isWorking = rec.status === 'Present' || rec.status === 'Late';
        const explicitIn = normalizeHMInput(rec.inTime);
        const explicitOut = rec.outTime !== undefined ? normalizeHMInput(rec.outTime) : '';
        const wasWorking = existing && (existing.status === 'Present' || existing.status === 'Late');
        const preservedIn = wasWorking ? (normalizeHMInput(existing.inTime) || extractHMFromTimestamp(existing.updatedAt) || defaultTime) : defaultTime;
        const nextIn = isWorking ? (explicitIn || preservedIn) : '';
        const nextOut = isWorking
          ? (rec.outTime !== undefined ? explicitOut : (normalizeHMInput(existing?.outTime) || ''))
          : '';
        if (existing) {
          const changed =
            existing.status !== rec.status ||
            (existing.remarks || '') !== (rec.remarks || '') ||
            (existing.inTime || '') !== nextIn ||
            (existing.outTime || '') !== nextOut;
          if (changed) {
            existing.history = existing.history || [];
            existing.history.push({
              previousStatus: existing.status,
              newStatus: rec.status,
              correctedBy: req.user.name,
              correctedAt: nowTs,
            });
            existing.status = rec.status;
            existing.inTime = nextIn;
            existing.outTime = nextOut;
            existing.remarks = rec.remarks || '';
            existing.updatedAt = nowTs;
            corrected++;
          }
        } else {
          draft.attendance.push({
            id: uid('att'),
            date: targetDate,
            type: 'staff',
            targetId: rec.targetId,
            status: rec.status,
            inTime: nextIn,
            outTime: nextOut,
            remarks: rec.remarks || '',
            markedBy: req.user.id,
            markedByName: req.user.name,
            updatedAt: nowTs,
            history: [],
          });
          created++;
        }
      }
      db.appendAudit(draft, {
        user: req.user,
        action: corrected > 0 ? 'STAFF_ATTENDANCE_CORRECTED' : 'STAFF_ATTENDANCE_MARKED',
        module: 'Attendance',
        details: `Staff attendance for ${targetDate}: ${created} marked, ${corrected} corrected.`,
      });
      return { createdCount: created, correctedCount: corrected, date: targetDate };
    });
    res.json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
}

export function attendanceReport(req, res) {
  const { startDate, endDate, month } = req.query;
  const state = db.read();
  let rows = state.attendance.filter((a) => a.type === 'staff');
  if (month) rows = rows.filter((a) => (a.date || '').startsWith(month));
  if (startDate) rows = rows.filter((a) => a.date >= startDate);
  if (endDate) rows = rows.filter((a) => a.date <= endDate);

  const ownStaff = req.user.role === USER_ROLES.TEACHER
    ? state.staff.find((st) => st.id === req.user.staffId || (st.email && st.email.toLowerCase() === (req.user.email || '').toLowerCase()))
    : null;
  if (req.user.role === USER_ROLES.TEACHER) {
    rows = ownStaff ? rows.filter((r) => r.targetId === ownStaff.id) : [];
  }

  const staffScope = req.user.role === USER_ROLES.TEACHER
    ? (ownStaff ? [ownStaff] : [])
    : state.staff.filter((x) => x.status === 'Active');

  const map = {};
  for (const s of staffScope) {
    map[s.id] = {
      targetId: s.id,
      Present: 0,
      Absent: 0,
      Late: 0,
      Leave: 0,
      total: 0,
      daily: {},
      dailyDetails: {},
    };
  }
  const people = Object.fromEntries(state.staff.map((p) => [p.id, p]));
  for (const r of rows) {
    if (!people[r.targetId]) continue;
    if (!map[r.targetId]) {
      map[r.targetId] = {
        targetId: r.targetId,
        Present: 0,
        Absent: 0,
        Late: 0,
        Leave: 0,
        total: 0,
        daily: {},
        dailyDetails: {},
      };
    }
    map[r.targetId][r.status] = (map[r.targetId][r.status] || 0) + 1;
    map[r.targetId].total += 1;
    map[r.targetId].daily[r.date] = r.status;
    const isWorking = r.status === 'Present' || r.status === 'Late';
    map[r.targetId].dailyDetails[r.date] = {
      status: r.status,
      inTime: isWorking ? r.inTime || extractHMFromTimestamp(r.updatedAt) : '',
      outTime: isWorking ? r.outTime || '' : '',
      remarks: r.remarks || '',
    };
  }

  const report = Object.values(map).map((item) => {
    const p = people[item.targetId];
    return {
      ...item,
      name: p?.name || item.targetId,
      code: p?.employeeCode || '',
      designation: p?.designation || '',
      department: p?.department || '',
      phone: p?.phone || '',
      photoUrl: p?.photoUrl || '',
      attendanceRate: item.total ? Math.round(((item.Present + item.Late) / item.total) * 100) : 0,
    };
  });
  report.sort((a, b) => (a.code || '').localeCompare(b.code || ''));
  res.json({ success: true, data: report });
}

export async function selfCheckAttendance(req, res, next) {
  try {
    const { action = 'checkin', reason: selfReason = '' } = req.body || {};
    if (!['checkin', 'checkout'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Action must be checkin or checkout.' });
    }
    const state = db.read();
    const staffRec = state.staff.find(
      (s) => s.id === req.user.staffId || (s.email && s.email.toLowerCase() === (req.user.email || '').toLowerCase()) || (s.name || '').trim().toLowerCase() === (req.user.name || '').trim().toLowerCase()
    );
    if (!staffRec) {
      return res.status(404).json({ success: false, message: 'No linked staff profile found for your account.' });
    }
    const targetDate = todayKarachiISO();
    const now = new Date();
    const nowTime = timeKarachiHM(now);
    const nowTs = timestampKarachi(now);

    const record = await db.commit((draft) => {
      let existing = draft.attendance.find((a) => a.type === 'staff' && a.date === targetDate && a.targetId === staffRec.id);
      if (action === 'checkin') {
        const start = draft.settings?.attendanceSettings?.schoolStartTime || '08:00';
        const thresholdRaw = Number(draft.settings?.attendanceSettings?.lateThresholdMinutes ?? 15);
        const threshold = Number.isFinite(thresholdRaw) && thresholdRaw >= 0 ? thresholdRaw : 15;
        const [shRaw, smRaw] = String(start).split(':').map(Number);
        const sh = Number.isFinite(shRaw) ? shRaw : 8;
        const sm = Number.isFinite(smRaw) ? smRaw : 0;
        const [nh, nm] = nowTime.split(':').map(Number);
        const cutoffTotal = sh * 60 + sm + threshold;
        const cutoffStr = `${String(Math.floor(cutoffTotal / 60) % 24).padStart(2, '0')}:${String(cutoffTotal % 60).padStart(2, '0')}`;
        const isLate = (nh * 60 + nm) > cutoffTotal;
        const status = isLate ? 'Late' : 'Present';
        const userReason = String(selfReason).trim();
        const autoRemark = isLate
          ? `Checked in at ${nowTime} PKT (after ${cutoffStr} school cutoff)${userReason ? ` — ${userReason}` : ''}`
          : (userReason ? `Self Check-In — ${userReason}` : 'On-time Self Check-In');
        if (existing) {
          existing.inTime = existing.inTime || nowTime;
          if (!existing.status || existing.status === 'Absent') existing.status = status;
          if (userReason || !existing.remarks || existing.remarks === 'Self Check-In') existing.remarks = autoRemark;
          existing.updatedAt = nowTs;
        } else {
          existing = {
            id: uid('att'),
            date: targetDate,
            type: 'staff',
            targetId: staffRec.id,
            status,
            inTime: nowTime,
            outTime: '',
            remarks: autoRemark,
            markedBy: req.user.id,
            updatedAt: nowTs,
            history: [],
          };
          draft.attendance.push(existing);
        }
        db.appendAudit(draft, {
          user: req.user,
          action: 'STAFF_SELF_CHECKIN',
          module: 'Attendance',
          details: `${staffRec.name} checked in at ${existing.inTime} PKT (${existing.status}).`,
        });
      } else {
        if (!existing) {
          existing = {
            id: uid('att'),
            date: targetDate,
            type: 'staff',
            targetId: staffRec.id,
            status: 'Present',
            inTime: nowTime,
            outTime: nowTime,
            remarks: 'Self Check-Out',
            markedBy: req.user.id,
            updatedAt: nowTs,
            history: [],
          };
          draft.attendance.push(existing);
        } else {
          existing.outTime = nowTime;
          existing.updatedAt = nowTs;
        }
        db.appendAudit(draft, {
          user: req.user,
          action: 'STAFF_SELF_CHECKOUT',
          module: 'Attendance',
          details: `${staffRec.name} checked out at ${existing.outTime} PKT.`,
        });
      }
      return existing;
    });

    res.json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
}
