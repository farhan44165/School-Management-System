import { db } from '../../storage/db.js';
import { uid } from '../../utils/dateKarachi.js';
import { hasText } from '../../utils/inputCheck.js';

const DEFAULT_SLOTS = [
  { startTime: '08:00', endTime: '08:45', label: 'Period 1', isBreak: false },
  { startTime: '08:45', endTime: '09:30', label: 'Period 2', isBreak: false },
  { startTime: '09:30', endTime: '10:15', label: 'Period 3', isBreak: false },
  { startTime: '10:15', endTime: '10:45', label: 'Break', isBreak: true },
  { startTime: '10:45', endTime: '11:30', label: 'Period 4', isBreak: false },
  { startTime: '11:30', endTime: '12:15', label: 'Period 5', isBreak: false },
  { startTime: '12:15', endTime: '13:00', label: 'Period 6', isBreak: false },
];

const overlap = (a1, a2, b1, b2) => a1 < b2 && b1 < a2;

export function listTimetable(req, res) {
  const { classId = '', teacherId = '' } = req.query;
  const state = db.read();
  const cMap = Object.fromEntries(state.classes.map((c) => [c.id, c.name]));
  const subMap = Object.fromEntries(state.subjects.map((s) => [s.id, s.name]));
  const stfMap = Object.fromEntries(state.staff.map((s) => [s.id, s.name]));
  let rows = state.timetable.map((t) => ({
    ...t,
    className: cMap[t.classId] || t.classId,
    subjectName: subMap[t.subjectId] || t.subjectId,
    teacherName: stfMap[t.teacherId] || t.teacherId,
  }));
  if (classId) rows = rows.filter((r) => r.classId === classId);
  if (teacherId) rows = rows.filter((r) => r.teacherId === teacherId);
  res.json({
    success: true,
    data: rows,
    slotsConfig: state.settings?.timetableSlots?.length ? state.settings.timetableSlots : DEFAULT_SLOTS,
  });
}

export async function addSlot(req, res, next) {
  try {
    const { classId, section = 'A', day, startTime, endTime, subjectId, teacherId, room = 'Room 101' } = req.body || {};
    if (!hasText(classId) || !hasText(day) || !hasText(startTime) || !hasText(endTime) || !hasText(subjectId) || !hasText(teacherId) || !hasText(room)) {
      return res.status(400).json({ success: false, message: 'All slot fields are required.' });
    }
    if (startTime >= endTime) return res.status(400).json({ success: false, message: 'End time must be after start time.' });

    const state = db.read();
    const cMap = Object.fromEntries((state.classes || []).map((c) => [c.id, c.name]));
    const stfMap = Object.fromEntries((state.staff || []).map((st) => [st.id, st.name]));
    const conflicts = [];
    for (const s of state.timetable) {
      if (s.day !== day || !overlap(startTime, endTime, s.startTime, s.endTime)) continue;
      const where = `${cMap[s.classId] || s.classId} - Sec ${s.section} (${s.startTime}-${s.endTime})`;
      if (s.classId === classId && s.section === section) conflicts.push(`Class & Section already has a period at ${s.startTime}-${s.endTime}.`);
      if (s.teacherId === teacherId) conflicts.push(`Teacher ${stfMap[teacherId] || ''} is already teaching ${where}.`);
      if (s.room.toLowerCase() === room.trim().toLowerCase()) conflicts.push(`"${room.trim()}" is already booked for ${where}.`);
    }
    if (conflicts.length) return res.status(409).json({ success: false, message: conflicts.join(' ') });

    const created = await db.commit((draft) => {
      const slot = { id: uid('tt'), classId, section, day, startTime, endTime, subjectId, teacherId, room: room.trim() };
      draft.timetable.push(slot);
      const clsName = (draft.classes || []).find((c) => c.id === classId)?.name || classId;
      const subName = (draft.subjects || []).find((s) => s.id === subjectId)?.name || subjectId;
      const tchName = (draft.staff || []).find((s) => s.id === teacherId)?.name || teacherId;
      db.appendAudit(draft, {
        user: req.user,
        action: 'TIMETABLE_SLOT_ASSIGNED',
        module: 'Timetable',
        targetStaffId: teacherId,
        details: `Timetable updated: ${tchName} assigned ${subName} for ${clsName} - Sec ${section} (${day} ${startTime}-${endTime}).`,
      });
      return slot;
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function deleteSlot(req, res, next) {
  try {
    await db.commit((draft) => {
      draft.timetable = draft.timetable.filter((t) => t.id !== req.params.id);
    });
    res.json({ success: true, message: 'Slot deleted.' });
  } catch (err) {
    next(err);
  }
}

export async function saveTimetableConfig(req, res, next) {
  try {
    const { slots = [] } = req.body || {};
    if (!Array.isArray(slots) || !slots.length) {
      return res.status(400).json({ success: false, message: 'At least one time slot is required.' });
    }
    const clean = slots.map((s) => ({
      startTime: String(s.startTime || '').trim(),
      endTime: String(s.endTime || '').trim(),
      label: String(s.label || 'Period').trim(),
      isBreak: Boolean(s.isBreak),
    })).filter((s) => s.startTime && s.endTime);

    await db.commit((draft) => {
      draft.settings.timetableSlots = clean;
      db.appendAudit(draft, {
        user: req.user,
        action: 'TIMETABLE_CONFIG_UPDATED',
        module: 'Timetable',
        details: `Updated weekly timetable structure (${clean.length} slots).`,
      });
    });
    res.json({ success: true, data: clean });
  } catch (err) {
    next(err);
  }
}
