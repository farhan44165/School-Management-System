import bcrypt from 'bcryptjs';
import { USER_ROLES } from '../../config/env.js';
import { db } from '../../storage/db.js';
import { uid } from '../../utils/dateKarachi.js';
import { hasText, nonNegativeAmount } from '../../utils/inputCheck.js';

const LOCK_WINDOW_MS = 60 * 60 * 1000;

function getGrade(pct, rules) {
  for (const r of rules) {
    if (pct >= r.minPercent && pct <= r.maxPercent) return { grade: r.grade, remarks: r.remarks };
  }
  return { grade: 'F', remarks: 'Needs Improvement' };
}

function resolveStaffId(user, db) {
  if (user?.staffId) return user.staffId;
  const stf = (db.staff || []).find(
    (s) => (s.email && s.email.toLowerCase() === (user?.email || '').toLowerCase()) || (s.name || '').trim().toLowerCase() === (user?.name || '').trim().toLowerCase()
  );
  return stf?.id || '';
}

function findSubjectTeacher(cls, subjectId, section, stfMap) {
  const assignments = cls?.subjectAssignments || [];
  const exact = assignments.find((a) => a.subjectId === subjectId && a.section && a.section === section);
  const general = assignments.find((a) => a.subjectId === subjectId && !a.section);
  const match = exact || general;
  if (!match) return { teacherId: '', teacherName: 'Unassigned' };
  return { teacherId: match.teacherId, teacherName: stfMap[match.teacherId] || match.teacherId };
}

function isAssignedSubjectTeacher(user, cls, subjectId, section, state) {
  const staffId = resolveStaffId(user, state);
  const assignments = cls?.subjectAssignments || [];
  if (assignments.length > 0) {
    return assignments.some(
      (a) => a.subjectId === subjectId && a.teacherId === staffId && (!a.section || !section || a.section === section)
    );
  }
  const stf = state.staff.find((s) => s.id === staffId);
  const allowedClasses = user.assignedClasses?.length ? user.assignedClasses : (stf?.assignedClasses || []);
  const allowedSubjects = user.assignedSubjects?.length ? user.assignedSubjects : (stf?.assignedSubjects || []);
  const classOk = !allowedClasses.length || allowedClasses.includes(cls?.id);
  const subOk = !allowedSubjects.length || allowedSubjects.includes(subjectId);
  return classOk && subOk;
}

function isMarkLockedForTeacher(mark) {
  if (!mark || !mark.submittedAt) return false;
  const now = Date.now();
  if (mark.unlockedUntil && Date.parse(mark.unlockedUntil) > now) return false;
  return now - Date.parse(mark.submittedAt) > LOCK_WINDOW_MS;
}

function getLockExpiryMs(mark) {
  if (!mark || !mark.submittedAt) return null;
  const submitExp = Date.parse(mark.submittedAt) + LOCK_WINDOW_MS;
  const unlockExp = mark.unlockedUntil ? Date.parse(mark.unlockedUntil) : 0;
  return Math.max(submitExp, unlockExp);
}

function getEditableSecondsLeft(mark) {
  if (!mark || !mark.submittedAt) return 3600;
  const exp = getLockExpiryMs(mark);
  const rem = exp - Date.now();
  return rem > 0 ? Math.ceil(rem / 1000) : 0;
}

function getEditableMinutesLeft(mark) {
  if (!mark || !mark.submittedAt) return 60;
  const secs = getEditableSecondsLeft(mark);
  return secs > 0 ? Math.ceil(secs / 60) : 0;
}

export function listExams(req, res) {
  const { sessionId = '', classId = '', search = '' } = req.query;
  const state = db.read();
  const cMap = Object.fromEntries(state.classes.map((c) => [c.id, c]));
  const sMap = Object.fromEntries(state.subjects.map((s) => [s.id, s.name]));
  const sessMap = Object.fromEntries((state.academicSessions || []).map((se) => [se.id, se.name]));
  const staffId = resolveStaffId(req.user, state);

  let list = state.examinations.map((ex) => {
    const cls = cMap[ex.classId];
    return {
      ...ex,
      className: cls?.name || ex.classId,
      sessionName: sessMap[ex.sessionId] || ex.sessionId,
      subjects: ex.subjects.map((sub) => ({ ...sub, subjectName: sMap[sub.subjectId] || sub.subjectId })),
    };
  });

  if (req.user.role === USER_ROLES.TEACHER) {
    list = list.filter((ex) => {
      const cls = cMap[ex.classId];
      return (ex.subjects || []).some((sub) => isAssignedSubjectTeacher(req.user, cls, sub.subjectId, '', state)) ||
        (cls?.sectionTeachers && Object.values(cls.sectionTeachers).includes(staffId));
    });
  }

  if (sessionId) list = list.filter((e) => e.sessionId === sessionId);
  if (classId) list = list.filter((e) => e.classId === classId);
  if (search) {
    const q = String(search).toLowerCase().trim();
    list = list.filter((e) => e.title.toLowerCase().includes(q) || (e.className || '').toLowerCase().includes(q));
  }
  res.json({ success: true, data: list });
}

function checkExamScheduleConflicts(draft, subjects, classId, sections, sessionId, examId = null) {
  const conflicts = [];
  const subjectConflicts = {};
  const seenKeys = new Set();
  const cMap = Object.fromEntries((draft.classes || []).map((c) => [c.id, c.name]));
  const subMap = Object.fromEntries((draft.subjects || []).map((s) => [s.id, s.name]));

  const addConflict = (subjectId, key, msg) => {
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    conflicts.push(msg);
    if (!subjectConflicts[subjectId]) subjectConflicts[subjectId] = [];
    if (!subjectConflicts[subjectId].includes(msg)) subjectConflicts[subjectId].push(msg);
  };

  for (let i = 0; i < subjects.length; i++) {
    const sub = subjects[i];
    const { examDate, startTime, endTime, room, subjectId } = sub;
    if (!examDate || !startTime || !endTime || !room) continue;
    const thisSubName = subMap[subjectId] || subjectId;
    const timeRange = `${startTime}–${endTime}`;

    if (startTime >= endTime) {
      addConflict(
        subjectId,
        `time:${subjectId}`,
        `${thisSubName}: End time (${endTime}) must be after start time (${startTime}).`
      );
      continue;
    }

    // Intra-exam check: two subjects in the SAME exam on the same date & overlapping time
    for (let j = 0; j < subjects.length; j++) {
      if (i === j) continue;
      const peer = subjects[j];
      if (!peer.examDate || peer.examDate !== examDate || !peer.startTime || !peer.endTime) continue;
      if (startTime < peer.endTime && peer.startTime < endTime) {
        const peerName = subMap[peer.subjectId] || peer.subjectId;
        addConflict(
          subjectId,
          `intra:${subjectId}:${peer.subjectId}`,
          `${thisSubName} (${timeRange}) overlaps with ${peerName} (${peer.startTime}–${peer.endTime}) in this same exam on ${examDate}.`
        );
      }
    }

    for (const otherEx of draft.examinations) {
      if (examId && otherEx.id === examId) continue;
      if (sessionId && otherEx.sessionId && otherEx.sessionId !== sessionId) continue;

      const targetSections = Array.isArray(sections) && sections.length > 0 ? sections : null;
      const otherSections = Array.isArray(otherEx.sections) && otherEx.sections.length > 0 ? otherEx.sections : null;
      const sameClass = otherEx.classId === classId;
      const sectionsOverlap = !targetSections || !otherSections || targetSections.some((s) => otherSections.includes(s));

      for (const otherSub of otherEx.subjects || []) {
        if (!otherSub.examDate || otherSub.examDate !== examDate) continue;
        if (!otherSub.startTime || !otherSub.endTime) continue;

        const timeOverlap = startTime < otherSub.endTime && otherSub.startTime < endTime;
        if (!timeOverlap) continue;

        const otherClassName = cMap[otherEx.classId] || otherEx.classId;
        const otherSubName = subMap[otherSub.subjectId] || otherSub.subjectId;
        const otherTimeRange = `${otherSub.startTime}–${otherSub.endTime}`;

        // Conflict 1: Same class and section at same time
        if (sameClass && sectionsOverlap) {
          const secLabel = targetSections ? `Sec ${targetSections.join(', ')}` : 'All Sections';
          addConflict(
            subjectId,
            `cls:${subjectId}:${otherEx.id}:${otherSub.subjectId}`,
            `${thisSubName} (${timeRange}) overlaps with ${otherSubName} (${otherTimeRange}) for ${otherClassName} (${secLabel}) on ${examDate}.`
          );
        }

        // Conflict 2: Same room at same time (deduplicated per class/date/time/room)
        const normRoom = room.toLowerCase().trim();
        const otherRoom = String(otherSub.room || '').toLowerCase().trim();
        if (normRoom && otherRoom && normRoom === otherRoom) {
          addConflict(
            subjectId,
            `room:${subjectId}:${otherEx.id}:${examDate}:${otherTimeRange}:${normRoom}`,
            `Room "${room.trim()}" is already booked for ${otherClassName} (${otherEx.title}) on ${examDate} at ${otherTimeRange}.`
          );
        }
      }
    }
  }

  return { conflicts, subjectConflicts };
}

export async function createExam(req, res, next) {
  try {
    const { title, sessionId, classId, sections = [], startDate = '', endDate = '', subjects = [] } = req.body || {};
    if (!hasText(title) || !hasText(classId) || !Array.isArray(subjects) || !subjects.length) {
      return res.status(400).json({ success: false, message: 'Title, class, and subjects required.' });
    }

    const state = db.read();
    const targetSessionId = sessionId || state.settings?.activeSessionId || '';
    const { conflicts, subjectConflicts } = checkExamScheduleConflicts(state, subjects, classId, sections, targetSessionId);
    if (conflicts.length > 0) {
      const affectedCount = Object.keys(subjectConflicts).length;
      return res.status(409).json({
        success: false,
        conflicts: true,
        message: `Schedule conflict on ${affectedCount} subject${affectedCount !== 1 ? 's' : ''}. Please adjust the highlighted row(s).`,
        conflictList: conflicts,
        subjectConflicts,
      });
    }

    const created = await db.commit((draft) => {
      const ex = {
        id: uid('exm'),
        title: title.trim(),
        sessionId: sessionId || draft.settings.activeSessionId,
        classId,
        sections: Array.isArray(sections) ? sections.filter(Boolean) : [],
        startDate,
        endDate,
        published: false,
        publishedBy: null,
        subjects: subjects.map((s) => ({
          subjectId: s.subjectId,
          maxMarks: Number(s.maxMarks) || 100,
          passingMarks: Number(s.passingMarks) || 40,
          examDate: s.examDate || startDate,
          startTime: s.startTime || '09:00',
          endTime: s.endTime || '12:00',
          room: (s.room || 'Hall A').trim(),
        })),
      };
      draft.examinations.push(ex);
      db.appendAudit(draft, {
        user: req.user,
        action: 'EXAM_CREATED',
        module: 'Examinations',
        details: `Created exam & datesheet ${ex.title}.`,
      });
      return ex;
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function updateExam(req, res, next) {
  try {
    const { title, classId, sessionId, sections, startDate = '', endDate = '', subjects = [] } = req.body || {};
    if (!hasText(title) || !hasText(classId) || !Array.isArray(subjects) || !subjects.length) {
      return res.status(400).json({ success: false, message: 'Title, class, and subjects required.' });
    }

    const state = db.read();
    const existing = state.examinations.find((e) => e.id === req.params.id);
    const targetSessionId = sessionId || existing?.sessionId || state.settings?.activeSessionId || '';
    const { conflicts, subjectConflicts } = checkExamScheduleConflicts(state, subjects, classId, sections, targetSessionId, req.params.id);
    if (conflicts.length > 0) {
      const affectedCount = Object.keys(subjectConflicts).length;
      return res.status(409).json({
        success: false,
        conflicts: true,
        message: `Schedule conflict on ${affectedCount} subject${affectedCount !== 1 ? 's' : ''}. Please adjust the highlighted row(s).`,
        conflictList: conflicts,
        subjectConflicts,
      });
    }

    const updated = await db.commit((draft) => {
      const ex = draft.examinations.find((e) => e.id === req.params.id);
      if (!ex) throw Object.assign(new Error('Exam not found.'), { statusCode: 404 });
      ex.title = title.trim();
      ex.classId = classId;
      if (Array.isArray(sections)) ex.sections = sections.filter(Boolean);
      if (sessionId) ex.sessionId = sessionId;
      ex.startDate = startDate;
      ex.endDate = endDate;
      const prevSubs = Object.fromEntries((ex.subjects || []).map((ps) => [ps.subjectId, ps]));
      ex.subjects = subjects.map((s) => {
        const prevSub = prevSubs[s.subjectId];
        return {
          subjectId: s.subjectId,
          maxMarks: Number(s.maxMarks ?? prevSub?.maxMarks) || 100,
          passingMarks: Number(s.passingMarks ?? prevSub?.passingMarks) || 40,
          examDate: s.examDate || startDate,
          startTime: s.startTime || '09:00',
          endTime: s.endTime || '12:00',
          room: (s.room || 'Hall A').trim(),
        };
      });
      db.appendAudit(draft, {
        user: req.user,
        action: 'EXAM_UPDATED',
        module: 'Examinations',
        details: `Updated exam schedule ${ex.title}.`,
      });
      return ex;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export function getExamResults(req, res) {
  const state = db.read();
  const exam = state.examinations.find((e) => e.id === req.params.id);
  if (!exam) return res.status(404).json({ success: false, message: 'Exam not found.' });
  const cls = state.classes.find((c) => c.id === exam.classId);
  const subMap = Object.fromEntries(state.subjects.map((s) => [s.id, s.name]));
  const stfMap = Object.fromEntries(state.staff.map((s) => [s.id, s.name]));
  const staffId = resolveStaffId(req.user, state);
  const sectionTeachers = cls?.sectionTeachers || {};
  let students = state.students.filter((s) => s.classId === exam.classId && s.status === 'Active');
  if (Array.isArray(exam.sections) && exam.sections.length > 0) {
    students = students.filter((s) => exam.sections.includes(s.section));
  }
  if (req.user.role === USER_ROLES.TEACHER) {
    students = students.filter((s) => {
      const isIncharge = sectionTeachers[s.section] === staffId;
      const teachesAnySubject = exam.subjects.some((sub) => isAssignedSubjectTeacher(req.user, cls, sub.subjectId, s.section, state));
      return isIncharge || teachesAnySubject;
    });
  }
  const marks = state.examMarks.filter((m) => m.examId === exam.id);

  const results = students.map((std) => {
    let totalMax = 0;
    let totalObtained = 0;
    let passedAll = true;
    let allUploaded = true;

    const isInchargeForStudent = req.user.role !== USER_ROLES.TEACHER || sectionTeachers[std.section] === staffId;
    const rawBreakdown = exam.subjects.map((sub) => {
      const m = marks.find((x) => x.studentId === std.id && x.subjectId === sub.subjectId);
      const uploaded = Boolean(m);
      if (!uploaded) allUploaded = false;
      const isAbsent = Boolean(m?.isAbsent);
      const obtained = m ? (isAbsent ? 0 : Number(m.obtainedMarks)) : 0;
      totalMax += Number(sub.maxMarks);
      totalObtained += obtained;
      const isPass = uploaded && !isAbsent && obtained >= Number(sub.passingMarks);
      if (uploaded && !isPass) passedAll = false;
      const { teacherId, teacherName } = findSubjectTeacher(cls, sub.subjectId, std.section, stfMap);
      const canTeacherEdit = req.user.role === USER_ROLES.TEACHER
        ? isAssignedSubjectTeacher(req.user, cls, sub.subjectId, std.section, state)
        : true;
      return {
        subjectId: sub.subjectId,
        subjectName: subMap[sub.subjectId] || sub.subjectId,
        maxMarks: sub.maxMarks,
        passingMarks: sub.passingMarks,
        obtainedMarks: obtained,
        isAbsent,
        uploaded,
        submittedAt: m?.submittedAt || null,
        unlockedUntil: m?.unlockedUntil || null,
        lockExpired: isMarkLockedForTeacher(m),
        editableMinutesLeft: getEditableMinutesLeft(m),
        editableSecondsLeft: getEditableSecondsLeft(m),
        lockExpiresAt: m?.submittedAt ? new Date(getLockExpiryMs(m)).toISOString() : null,
        teacherId,
        teacherName,
        canTeacherEdit,
        isPass,
      };
    });

    let subjectBreakdown = rawBreakdown;
    if (!isInchargeForStudent) {
      subjectBreakdown = rawBreakdown.filter((sb) => sb.canTeacherEdit);
      totalMax = subjectBreakdown.reduce((sum, sb) => sum + Number(sb.maxMarks || 0), 0);
      totalObtained = subjectBreakdown.reduce((sum, sb) => sum + (sb.uploaded && !sb.isAbsent ? Number(sb.obtainedMarks || 0) : 0), 0);
      allUploaded = subjectBreakdown.length > 0 && subjectBreakdown.every((sb) => sb.uploaded);
      passedAll = subjectBreakdown.every((sb) => !sb.uploaded || sb.isPass);
    }
    const pct = totalMax > 0 ? Number(((totalObtained / totalMax) * 100).toFixed(2)) : 0;
    const { grade, remarks } = getGrade(pct, state.settings.gradingRules);
    const attRows = (state.studentAttendance || []).filter((a) => a.studentId === std.id);
    const lateDays = attRows.filter((a) => a.status === 'Late').length;
    const presentDays = attRows.filter((a) => a.status === 'Present').length + lateDays;
    const absentDays = attRows.filter((a) => a.status === 'Absent').length;
    const leaveDays = attRows.filter((a) => a.status === 'Leave').length;
    const totalDays = attRows.length;
    const attendancePct = totalDays ? Math.round((presentDays / totalDays) * 100) : null;

    return {
      studentId: std.id,
      admissionNo: std.admissionNo,
      rollNo: std.rollNo ?? null,
      studentName: std.name,
      fatherName: std.fatherName,
      section: std.section,
      className: cls?.name || exam.classId,
      isClassInchargeForSection: req.user.role !== USER_ROLES.TEACHER || sectionTeachers[std.section] === staffId,
      attendance: { presentDays, lateDays, absentDays, leaveDays, totalDays, attendancePct },
      subjectBreakdown,
      totalMax,
      totalObtained,
      percentage: pct,
      grade,
      remarks,
      isComplete: allUploaded,
      resultStatus: !allUploaded ? 'Incomplete' : passedAll ? 'Pass' : 'Fail',
      dmcStatus: !allUploaded ? 'Incomplete — Awaiting Subject Marks' : passedAll ? 'Pass' : 'Fail',
    };
  });
  results.sort((a, b) => {
    const aHas = a.subjectBreakdown.some((s) => s.uploaded);
    const bHas = b.subjectBreakdown.some((s) => s.uploaded);
    if (aHas !== bHas) return aHas ? -1 : 1;
    if (aHas && bHas && b.totalObtained !== a.totalObtained) {
      return b.totalObtained - a.totalObtained;
    }
    const aRoll = a.rollNo ?? 999999;
    const bRoll = b.rollNo ?? 999999;
    if (aRoll !== bRoll) return aRoll - bRoll;
    return (a.studentName || '').localeCompare(b.studentName || '');
  });

  // Assign standard competition positions (ties share rank: 1, 1, 3...) only to students with marks
  let lastScore = null;
  let lastPosition = 0;
  let rankedCount = 0;
  for (const r of results) {
    const hasUploaded = r.subjectBreakdown.some((s) => s.uploaded);
    if (!hasUploaded) {
      r.position = null;
      continue;
    }
    rankedCount += 1;
    if (lastScore !== null && r.totalObtained === lastScore) {
      r.position = lastPosition;
    } else {
      r.position = rankedCount;
      lastPosition = rankedCount;
      lastScore = r.totalObtained;
    }
  }

  const enrichedSubjects = (exam.subjects || []).map((s) => ({
    ...s,
    subjectName: subMap[s.subjectId] || s.subjectId,
  }));
  res.json({ success: true, data: { exam: { ...exam, subjects: enrichedSubjects, className: cls?.name || exam.classId }, results } });
}

export async function saveMarks(req, res, next) {
  try {
    const { entries = [] } = req.body || {};
    const state = db.read();
    const exam = state.examinations.find((e) => e.id === req.params.id);
    if (!exam) return res.status(404).json({ success: false, message: 'Exam not found.' });
    const cls = state.classes.find((c) => c.id === exam.classId);
    const subMap = Object.fromEntries(state.subjects.map((s) => [s.id, s.name]));

    if (req.user.role === USER_ROLES.TEACHER && exam.published) {
      return res.status(403).json({ success: false, message: 'Published results are locked. Only Admin or Principal can edit.' });
    }

    for (const e of entries) {
      const sub = exam.subjects.find((s) => s.subjectId === e.subjectId);
      const obt = e.isAbsent ? 0 : Number(e.obtainedMarks);
      if (!sub || !nonNegativeAmount(obt) || obt > sub.maxMarks) {
        return res.status(400).json({ success: false, message: 'Invalid marks value (must be 0 to maxMarks).' });
      }
      if (req.user.role === USER_ROLES.TEACHER) {
        const std = state.students.find((s) => s.id === e.studentId);
        if (!isAssignedSubjectTeacher(req.user, cls, e.subjectId, std?.section || '', state)) {
          return res.status(403).json({
            success: false,
            message: `You are not assigned as Subject Teacher for ${subMap[e.subjectId] || e.subjectId} in this class/section.`,
          });
        }
        const existing = state.examMarks.find((m) => m.examId === exam.id && m.studentId === e.studentId && m.subjectId === e.subjectId);
        if (isMarkLockedForTeacher(existing)) {
          return res.status(403).json({
            success: false,
            locked: true,
            message: `1-hour edit window expired for ${subMap[e.subjectId] || e.subjectId}. Office Staff, Admin, or Principal can edit or unlock it.`,
          });
        }
      }
    }

    const nowIso = new Date().toISOString();
    await db.commit((draft) => {
      for (const e of entries) {
        const obt = e.isAbsent ? 0 : Number(e.obtainedMarks);
        const existing = draft.examMarks.find((m) => m.examId === exam.id && m.studentId === e.studentId && m.subjectId === e.subjectId);
        if (existing) {
          existing.obtainedMarks = obt;
          existing.isAbsent = Boolean(e.isAbsent);
          if (!existing.submittedAt) existing.submittedAt = nowIso;
          existing.updatedBy = req.user.id;
        } else {
          draft.examMarks.push({
            id: uid('mrk'),
            examId: exam.id,
            studentId: e.studentId,
            subjectId: e.subjectId,
            obtainedMarks: obt,
            isAbsent: Boolean(e.isAbsent),
            submittedAt: nowIso,
            submittedBy: req.user.id,
          });
        }
      }
      const classStudents = (draft.students || []).filter(
        (s) => s.classId === exam.classId && s.status === 'Active' && (!Array.isArray(exam.sections) || !exam.sections.length || exam.sections.includes(s.section))
      );
      const isFullComplete = classStudents.length > 0 && classStudents.every((std) =>
        (exam.subjects || []).every((sub) =>
          draft.examMarks.some((m) => m.examId === exam.id && m.studentId === std.id && m.subjectId === sub.subjectId)
        )
      );
      db.appendAudit(draft, {
        user: req.user,
        action: 'EXAM_MARKS_SAVED',
        module: 'Examinations',
        details: `${req.user.name} saved ${entries.length} mark(s) for ${cls?.name || ''} — ${exam.title}.`,
      });
      if (isFullComplete) {
        db.appendAudit(draft, {
          user: req.user,
          action: 'EXAM_ALL_MARKS_COMPLETE',
          module: 'Examinations',
          details: `${cls?.name || 'Class'} Full Result Card (DMC) for ${exam.title} is 100% complete and ready to publish/print.`,
        });
      }
    });
    res.json({ success: true, message: 'Marks saved.' });
  } catch (err) {
    next(err);
  }
}

export async function unlockMarks(req, res, next) {
  try {
    const { subjectId = '', studentId = '', password = '' } = req.body || {};
    const state = db.read();
    const exam = state.examinations.find((e) => e.id === req.params.id);
    if (!exam) return res.status(404).json({ success: false, message: 'Exam not found.' });

    if (req.user.role === USER_ROLES.PRINCIPAL) {
      if (!password) {
        return res.status(403).json({ success: false, requiresPassword: true, message: 'Principal password is required to unlock marks.' });
      }
      const userRecord = state.users.find((u) => u.id === req.user.id);
      if (!userRecord || !bcrypt.compareSync(String(password), userRecord.passwordHash)) {
        return res.status(403).json({ success: false, requiresPassword: true, message: 'Incorrect password. Marks remain locked.' });
      }
    }

    const untilIso = new Date(Date.now() + LOCK_WINDOW_MS).toISOString();
    const unlockedCount = await db.commit((draft) => {
      let count = 0;
      for (const m of draft.examMarks) {
        if (m.examId !== exam.id) continue;
        if (subjectId && m.subjectId !== subjectId) continue;
        if (studentId && m.studentId !== studentId) continue;
        m.unlockedUntil = untilIso;
        count++;
      }
      db.appendAudit(draft, {
        user: req.user,
        action: 'EXAM_MARKS_UNLOCKED',
        module: 'Examinations',
        details: `Unlocked ${count} mark record(s) for 60 minutes (1 hour) in ${exam.title}.`,
      });
      return count;
    });

    res.json({ success: true, message: `Unlocked ${unlockedCount} mark record(s) for 60 minutes (1 hour).`, unlockedUntil: untilIso });
  } catch (err) {
    next(err);
  }
}

export async function togglePublish(req, res, next) {
  try {
    const { published = true } = req.body || {};
    const updated = await db.commit((draft) => {
      const ex = draft.examinations.find((e) => e.id === req.params.id);
      if (!ex) throw Object.assign(new Error('Exam not found.'), { statusCode: 404 });
      ex.published = Boolean(published);
      ex.publishedBy = ex.published ? req.user.id : null;
      db.appendAudit(draft, { user: req.user, action: ex.published ? 'EXAM_PUBLISHED' : 'EXAM_UNPUBLISHED', module: 'Examinations', details: `${ex.published ? 'Published' : 'Unpublished'} ${ex.title}.` });
      return ex;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteExam(req, res, next) {
  try {
    await db.commit((draft) => {
      const idx = draft.examinations.findIndex((e) => e.id === req.params.id);
      if (idx === -1) throw Object.assign(new Error('Exam not found.'), { statusCode: 404 });
      const ex = draft.examinations[idx];
      const hasMarks = (draft.examMarks || []).some((m) => m.examId === ex.id);
      if (hasMarks) throw Object.assign(new Error(`Cannot delete "${ex.title}" — marks have already been entered. Unpublish it instead.`), { statusCode: 409 });
      draft.examinations.splice(idx, 1);
      db.appendAudit(draft, { user: req.user, action: 'EXAM_DELETED', module: 'Examinations', details: `Deleted exam ${ex.title}.` });
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
