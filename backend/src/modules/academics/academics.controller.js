import { db } from '../../storage/db.js';
import { timestampKarachi, uid } from '../../utils/dateKarachi.js';
import { hasText, nonNegativeAmount } from '../../utils/inputCheck.js';
import { computeNextRollNo } from '../../utils/rollNo.js';

export function listSessions(req, res) {
  res.json({ success: true, data: db.read().academicSessions });
}

export async function createSession(req, res, next) {
  try {
    const { name, startDate, endDate, setActive = false } = req.body || {};
    if (!hasText(name) || !hasText(startDate) || !hasText(endDate)) {
      return res.status(400).json({ success: false, message: 'Session name, start date, and end date are required.' });
    }
    if (endDate <= startDate) {
      return res.status(400).json({ success: false, message: 'Session end date must be after its start date.' });
    }
    const created = await db.commit((draft) => {
      if (draft.academicSessions.some((x) => x.name.trim().toLowerCase() === name.trim().toLowerCase())) {
        throw Object.assign(new Error(`Session "${name.trim()}" already exists.`), { statusCode: 409 });
      }
      if (setActive) {
        draft.academicSessions.forEach((s) => { if (s.status === 'Active') s.status = 'Completed'; });
      }
      const sess = { id: uid('sess'), name: name.trim(), startDate, endDate, status: setActive ? 'Active' : 'Upcoming' };
      draft.academicSessions.push(sess);
      if (setActive) draft.settings.activeSessionId = sess.id;
      db.appendAudit(draft, { user: req.user, action: 'SESSION_CREATED', module: 'Academics', details: `Created academic session ${sess.name}${setActive ? ' (set active)' : ''}.` });
      return sess;
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function activateSession(req, res, next) {
  try {
    const updated = await db.commit((draft) => {
      const found = draft.academicSessions.find((s) => s.id === req.params.id);
      if (!found) throw Object.assign(new Error('Session not found.'), { statusCode: 404 });
      draft.academicSessions.forEach((s) => {
        s.status = s.id === req.params.id ? 'Active' : s.status === 'Active' ? 'Completed' : s.status;
      });
      draft.settings.activeSessionId = found.id;
      return found;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

const VALID_SESSION_STATUSES = ['Active', 'Completed', 'Upcoming'];

export async function updateSession(req, res, next) {
  try {
    const { name, startDate, endDate, status } = req.body || {};
    const updated = await db.commit((draft) => {
      const found = draft.academicSessions.find((s) => s.id === req.params.id);
      if (!found) throw Object.assign(new Error('Session not found.'), { statusCode: 404 });

      const nextName = name !== undefined ? String(name).trim() : found.name;
      const nextStart = startDate !== undefined ? String(startDate).trim() : found.startDate;
      const nextEnd = endDate !== undefined ? String(endDate).trim() : found.endDate;
      const nextStatus = status !== undefined ? String(status).trim() : found.status;

      if (!hasText(nextName) || !hasText(nextStart) || !hasText(nextEnd)) {
        throw Object.assign(new Error('Session name, start date, and end date are required.'), { statusCode: 400 });
      }
      if (nextEnd <= nextStart) {
        throw Object.assign(new Error('Session end date must be after its start date.'), { statusCode: 400 });
      }
      if (!VALID_SESSION_STATUSES.includes(nextStatus)) {
        throw Object.assign(new Error(`Invalid session status. Must be one of: ${VALID_SESSION_STATUSES.join(', ')}.`), { statusCode: 400 });
      }
      if (draft.academicSessions.some((s) => s.id !== found.id && s.name.trim().toLowerCase() === nextName.toLowerCase())) {
        throw Object.assign(new Error(`Session "${nextName}" already exists.`), { statusCode: 409 });
      }

      if (nextStatus === 'Active') {
        draft.academicSessions.forEach((s) => {
          if (s.id !== found.id && s.status === 'Active') s.status = 'Completed';
        });
        draft.settings.activeSessionId = found.id;
      } else if (draft.settings.activeSessionId === found.id) {
        draft.settings.activeSessionId = null;
      }

      found.name = nextName;
      found.startDate = nextStart;
      found.endDate = nextEnd;
      found.status = nextStatus;

      db.appendAudit(draft, {
        user: req.user,
        action: 'SESSION_UPDATED',
        module: 'Academics',
        details: `Updated academic session ${found.name} (status: ${found.status}).`,
      });
      return found;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export function listClasses(req, res) {
  const state = db.read();
  const stfMap = Object.fromEntries((state.staff || []).map((s) => [s.id, s.name]));
  const subMap = Object.fromEntries((state.subjects || []).map((s) => [s.id, s.name]));
  let classRows = state.classes || [];
  if (req.user?.role === 'Teacher') {
    const uEmail = (req.user.email || '').toLowerCase();
    const uName = (req.user.name || '').trim().toLowerCase();
    const stf = (state.staff || []).find(
      (s) => s.id === req.user.staffId || (uEmail && (s.email || '').toLowerCase() === uEmail) || (uName && (s.name || '').trim().toLowerCase() === uName)
    );
    const staffId = stf?.id || req.user.staffId || '';
    classRows = classRows.filter((c) => {
      const inchargeIds = Object.values(c.sectionTeachers || {});
      const teachesHere = (c.subjectAssignments || []).some((a) => a.teacherId === staffId);
      const inStaffList = Array.isArray(stf?.assignedClasses) && stf.assignedClasses.includes(c.id);
      return inchargeIds.includes(staffId) || teachesHere || inStaffList;
    });
  }
  const data = classRows.map((c) => {
    const activeInClass = state.students.filter((s) => s.classId === c.id && s.status === 'Active');
    const sectionCounts = {};
    const sectionTeacherNames = {};
    for (const sec of c.sections || ['A']) {
      sectionCounts[sec] = activeInClass.filter((s) => s.section === sec).length;
      const tid = (c.sectionTeachers || {})[sec];
      if (tid && stfMap[tid]) sectionTeacherNames[sec] = stfMap[tid];
    }
    return {
      ...c,
      sectionTeachers: c.sectionTeachers || {},
      sectionTeacherNames,
      subjectAssignments: (c.subjectAssignments || []).map((a) => ({
        ...a,
        subjectName: subMap[a.subjectId] || a.subjectId,
        teacherName: stfMap[a.teacherId] || a.teacherId,
      })),
      studentCount: activeInClass.length,
      sectionCounts,
    };
  });
  // Sort: named pre-classes first (Playgroup, Nursery, Prep, KG etc.), then Class 1, 2 ... by number
  const PRE_ORDER = ['playgroup', 'nursery', 'prep', 'kg', 'kindergarten', 'montessori', 'pre-nursery', 'prenursery'];
  const preRank = (name) => {
    const n = name.trim().toLowerCase();
    const i = PRE_ORDER.findIndex((p) => n.includes(p));
    return i === -1 ? Infinity : i;
  };
  data.sort((a, b) => {
    const na = parseInt(a.name.replace(/\D/g, ''), 10);
    const nb = parseInt(b.name.replace(/\D/g, ''), 10);
    const aHasNum = !isNaN(na);
    const bHasNum = !isNaN(nb);
    // both have numbers → sort numerically
    if (aHasNum && bHasNum) return na - nb;
    // only one has a number → numbered comes after non-numbered
    if (aHasNum) return 1;
    if (bHasNum) return -1;
    // neither has a number → use pre-class rank, then alphabetical
    const ra = preRank(a.name);
    const rb = preRank(b.name);
    return ra !== rb ? ra - rb : a.name.localeCompare(b.name);
  });
  res.json({ success: true, data });
}

export async function createClass(req, res, next) {
  try {
    const { name, sections = ['A'], monthlyFee = 5000 } = req.body || {};
    if (!hasText(name) || !nonNegativeAmount(monthlyFee)) {
      return res.status(400).json({ success: false, message: 'Class name and valid monthly fee are required.' });
    }
    const created = await db.commit((draft) => {
      if (draft.classes.some((c) => c.name.trim().toLowerCase() === name.trim().toLowerCase())) {
        throw Object.assign(new Error(`Class "${name.trim()}" already exists.`), { statusCode: 409 });
      }
      const cleanSections = Array.isArray(sections) && sections.length
        ? [...new Set(sections.map((s) => String(s).trim().toUpperCase()).filter(Boolean))]
        : ['A'];
      const cls = {
        id: uid('cls'),
        name: name.trim(),
        level: draft.classes.length,
        sections: cleanSections.length ? cleanSections : ['A'],
        monthlyFee: Number(monthlyFee),
      };
      draft.classes.push(cls);
      draft.feeStructures.push({
        id: uid('fs'),
        classId: cls.id,
        tuitionFee: Number(monthlyFee),
        admissionFee: 5000,
        examFee: 1500,
        labFee: 0,
        sportsFee: 500,
      });
      db.appendAudit(draft, { user: req.user, action: 'CLASS_CREATED', module: 'Academics', details: `Created class ${cls.name} (Sections: ${cls.sections.join(', ')}).` });
      return cls;
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function addSectionToClass(req, res, next) {
  try {
    const { section } = req.body || {};
    const secName = String(section || '').trim().toUpperCase();
    if (!secName) {
      return res.status(400).json({ success: false, message: 'Section name is required.' });
    }
    const updated = await db.commit((draft) => {
      const cls = draft.classes.find((c) => c.id === req.params.id);
      if (!cls) throw Object.assign(new Error('Class not found.'), { statusCode: 404 });
      if (!Array.isArray(cls.sections)) cls.sections = ['A'];
      if (cls.sections.includes(secName)) {
        throw Object.assign(new Error(`Section ${secName} already exists in ${cls.name}.`), { statusCode: 409 });
      }
      cls.sections.push(secName);
      db.appendAudit(draft, {
        user: req.user,
        action: 'SECTION_ADDED',
        module: 'Academics',
        details: `Added Section ${secName} to ${cls.name}.`,
      });
      return cls;
    });
    res.status(201).json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export function listSubjects(req, res) {
  res.json({ success: true, data: db.read().subjects });
}

export async function createSubject(req, res, next) {
  try {
    const { name, code, type = 'Compulsory' } = req.body || {};
    if (!hasText(name) || !hasText(code)) {
      return res.status(400).json({ success: false, message: 'Subject name and code are required.' });
    }
    const created = await db.commit((draft) => {
      const cleanCode = code.trim().toUpperCase();
      if (draft.subjects.some((x) => x.code === cleanCode || x.name.trim().toLowerCase() === name.trim().toLowerCase())) {
        throw Object.assign(new Error(`A subject with this name or code (${cleanCode}) already exists.`), { statusCode: 409 });
      }
      const sub = { id: uid('sub'), name: name.trim(), code: cleanCode, type };
      draft.subjects.push(sub);
      db.appendAudit(draft, { user: req.user, action: 'SUBJECT_CREATED', module: 'Academics', details: `Created subject ${sub.name} (${sub.code}).` });
      return sub;
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function updateSubject(req, res, next) {
  try {
    const { name, code, type = 'Compulsory' } = req.body || {};
    if (!hasText(name) || !hasText(code)) {
      return res.status(400).json({ success: false, message: 'Subject name and code are required.' });
    }
    const updated = await db.commit((draft) => {
      const sub = draft.subjects.find((s) => s.id === req.params.id);
      if (!sub) throw Object.assign(new Error('Subject not found.'), { statusCode: 404 });
      sub.name = name.trim();
      sub.code = code.trim().toUpperCase();
      sub.type = type;
      db.appendAudit(draft, {
        user: req.user,
        action: 'SUBJECT_UPDATED',
        module: 'Academics',
        details: `Updated subject ${sub.name} (${sub.code}).`,
      });
      return sub;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export function getPromotionPreview(req, res) {
  const { sessionId = '', classId = '', section = '' } = req.query;
  const state = db.read();
  if (!classId) return res.status(400).json({ success: false, message: 'classId is required.' });

  let students = (state.students || []).filter((s) => s.status === 'Active' && s.classId === classId);
  if (section) students = students.filter((s) => s.section === section);

  const exams = (state.examinations || []).filter((e) => e.classId === classId && (!sessionId || e.sessionId === sessionId));
  const latestExam = exams.length ? exams[exams.length - 1] : null;

  const list = students.map((std) => {
    if (!latestExam) {
      return {
        ...std,
        percentage: null,
        resultStatus: 'No Exam',
        recommendedPromote: true,
      };
    }
    const marks = (state.examMarks || []).filter((m) => m.examId === latestExam.id && m.studentId === std.id);
    let totalMax = 0;
    let totalObt = 0;
    let passedAll = true;
    for (const sub of latestExam.subjects || []) {
      const m = marks.find((x) => x.subjectId === sub.subjectId);
      const obt = m ? Number(m.obtainedMarks) : 0;
      totalMax += Number(sub.maxMarks || 100);
      totalObt += obt;
      if (obt < Number(sub.passingMarks || 40)) passedAll = false;
    }
    const pct = totalMax > 0 ? Number(((totalObt / totalMax) * 100).toFixed(1)) : 0;
    const status = marks.length === 0 ? 'No Marks' : passedAll ? 'Pass' : 'Fail';
    return {
      ...std,
      percentage: marks.length ? pct : null,
      resultStatus: status,
      recommendedPromote: status !== 'Fail',
    };
  });

  list.sort((a, b) => (a.admissionNo || '').localeCompare(b.admissionNo || ''));
  res.json({ success: true, data: { students: list, latestExam: latestExam ? { id: latestExam.id, title: latestExam.title } : null } });
}

export async function promoteStudents(req, res, next) {
  try {
    const {
      studentIds,
      sourceSessionId = '',
      sourceClassId = '',
      sourceSection = '',
      targetSessionId = '',
      targetClassId = '',
      targetSection = 'A',
      isAlumni = false,
    } = req.body || {};
    const alumniMode = Boolean(isAlumni) || targetClassId === 'ALUMNI';
    if (!Array.isArray(studentIds) || !studentIds.length || (!alumniMode && !hasText(targetClassId))) {
      return res.status(400).json({ success: false, message: 'Students and target class (or Alumni) are required.' });
    }
    const dbRead = db.read();
    const cls = alumniMode ? { id: 'ALUMNI', name: 'Alumni / Passed Out' } : dbRead.classes.find((c) => c.id === targetClassId);
    if (!cls) return res.status(404).json({ success: false, message: 'Target class not found.' });

    const srcSession = dbRead.academicSessions.find((x) => x.id === (sourceSessionId || dbRead.settings.activeSessionId));
    const tgtSession = dbRead.academicSessions.find((x) => x.id === targetSessionId);
    if (!alumniMode && srcSession && tgtSession && tgtSession.startDate && srcSession.startDate && tgtSession.startDate < srcSession.startDate) {
      return res.status(400).json({
        success: false,
        message: `Cannot promote students backward from ${srcSession.name} to an earlier session (${tgtSession.name}).`,
      });
    }
    const srcCls = dbRead.classes.find((c) => c.id === sourceClassId);
    const targetLabel = alumniMode ? 'Alumni / Passed Out' : `${cls.name} - Sec ${targetSection}${tgtSession ? ` (${tgtSession.name})` : ''}`;

    const count = await db.commit((draft) => {
      if (!Array.isArray(draft.archivedSessions)) draft.archivedSessions = [];
      const snapshots = [];
      let n = 0;
      for (const id of studentIds) {
        const s = draft.students.find((x) => x.id === id);
        if (s) {
          snapshots.push({
            id: s.id,
            admissionNo: s.admissionNo,
            name: s.name,
            fatherName: s.fatherName,
            previousClassId: s.classId,
            previousSection: s.section,
          });
          if (alumniMode) {
            s.status = 'Alumni';
            s.graduatedSessionId = sourceSessionId || draft.settings.activeSessionId;
          } else {
            s.classId = targetClassId;
            s.section = targetSection;
            s.rollNo = computeNextRollNo(draft.students, targetClassId, targetSection, s.id);
            if (targetSessionId) s.sessionId = targetSessionId;
          }
          n++;
        }
      }
      if (n > 0) {
        draft.archivedSessions.unshift({
          id: uid('arch'),
          archivedAt: timestampKarachi(),
          sourceSessionId: srcSession?.id || '',
          sourceSessionName: srcSession?.name || 'Current Session',
          sourceClassId: srcCls?.id || sourceClassId,
          sourceClassName: srcCls?.name || 'Mixed Classes',
          sourceSection: sourceSection || 'All',
          targetLabel,
          promotedBy: req.user.name,
          studentCount: n,
          students: snapshots,
        });
      }
      db.appendAudit(draft, {
        user: req.user,
        action: alumniMode ? 'STUDENTS_GRADUATED' : 'STUDENTS_PROMOTED',
        module: 'Academics',
        details: `${alumniMode ? 'Graduated' : 'Promoted'} ${n} student(s) to ${targetLabel}. Old session records archived.`,
      });
      return n;
    });
    res.json({ success: true, message: `${count} student(s) ${alumniMode ? 'marked as Alumni / Passed Out' : `promoted to ${targetLabel}`}.` });
  } catch (err) {
    next(err);
  }
}

export async function transferStudent(req, res, next) {
  try {
    const { studentId, reason = 'Transferred' } = req.body || {};
    const updated = await db.commit((draft) => {
      const s = draft.students.find((x) => x.id === studentId);
      if (!s) throw Object.assign(new Error('Student not found.'), { statusCode: 404 });
      s.status = 'Transferred';
      s.transferReason = reason;
      db.appendAudit(draft, {
        user: req.user,
        action: 'STUDENT_TRANSFERRED',
        module: 'Academics',
        details: `Transferred ${s.name} (${s.admissionNo}).`,
      });
      return s;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function updateClassAssignments(req, res, next) {
  try {
    const { sectionTeachers, subjectAssignments } = req.body || {};
    const updated = await db.commit((draft) => {
      const cls = draft.classes.find((c) => c.id === req.params.id);
      if (!cls) throw Object.assign(new Error('Class not found.'), { statusCode: 404 });
      if (sectionTeachers && typeof sectionTeachers === 'object') {
        const stfMap = Object.fromEntries((draft.staff || []).map((s) => [s.id, s.name]));
        const seenInThisClass = new Map();
        for (const [sec, tid] of Object.entries(sectionTeachers)) {
          if (!tid) continue;
          if (seenInThisClass.has(tid)) {
            const tName = stfMap[tid] || tid;
            throw Object.assign(
              new Error(`${tName} cannot be Class Teacher of both Sec ${seenInThisClass.get(tid)} and Sec ${sec}. One teacher can only be incharge of one class/section.`),
              { statusCode: 409 }
            );
          }
          seenInThisClass.set(tid, sec);
          for (const otherCls of draft.classes || []) {
            if (otherCls.id === cls.id) continue;
            for (const [otherSec, otherTid] of Object.entries(otherCls.sectionTeachers || {})) {
              if (otherTid === tid) {
                const tName = stfMap[tid] || tid;
                throw Object.assign(
                  new Error(`${tName} is already Class Teacher (incharge) of ${otherCls.name} - Sec ${otherSec}. One teacher can only be incharge of one class/section.`),
                  { statusCode: 409 }
                );
              }
            }
          }
        }
        cls.sectionTeachers = sectionTeachers;
      }
      if (Array.isArray(subjectAssignments)) {
        cls.subjectAssignments = subjectAssignments
          .filter((a) => a.subjectId && a.teacherId)
          .map((a) => ({
            subjectId: a.subjectId,
            teacherId: a.teacherId,
            section: a.section ? String(a.section).trim().toUpperCase() : '',
          }));
      }
      const teacherIds = Array.from(new Set([
        ...Object.values(cls.sectionTeachers || {}),
        ...(cls.subjectAssignments || []).map((a) => a.teacherId),
      ].filter(Boolean)));
      db.appendAudit(draft, {
        user: req.user,
        action: 'CLASS_TEACHERS_UPDATED',
        module: 'Academics',
        details: `Updated Class Teacher & Subject Teacher mappings for ${cls.name}.`,
        meta: { teacherIds },
      });
      return cls;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function editClass(req, res, next) {
  try {
    const { name, monthlyFee } = req.body || {};
    if (!hasText(name) || !nonNegativeAmount(monthlyFee)) {
      return res.status(400).json({ success: false, message: 'Class name and valid monthly fee are required.' });
    }
    const updated = await db.commit((draft) => {
      const cls = draft.classes.find((c) => c.id === req.params.id);
      if (!cls) throw Object.assign(new Error('Class not found.'), { statusCode: 404 });
      const duplicate = draft.classes.find(
        (c) => c.id !== req.params.id && c.name.trim().toLowerCase() === name.trim().toLowerCase()
      );
      if (duplicate) throw Object.assign(new Error(`Class "${name.trim()}" already exists.`), { statusCode: 409 });
      cls.name = name.trim();
      cls.monthlyFee = Number(monthlyFee);
      const fs = draft.feeStructures?.find((f) => f.classId === cls.id);
      if (fs) fs.tuitionFee = Number(monthlyFee);
      db.appendAudit(draft, { user: req.user, action: 'CLASS_UPDATED', module: 'Academics', details: `Updated class ${cls.name} (fee: ${monthlyFee}).` });
      return cls;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteClass(req, res, next) {
  try {
    await db.commit((draft) => {
      const idx = draft.classes.findIndex((c) => c.id === req.params.id);
      if (idx === -1) throw Object.assign(new Error('Class not found.'), { statusCode: 404 });
      const cls = draft.classes[idx];
      const hasStudents = draft.students?.some((s) => s.classId === cls.id && s.status === 'Active');
      if (hasStudents) throw Object.assign(new Error(`Cannot delete ${cls.name} — it still has active students. Move or archive them first.`), { statusCode: 409 });
      draft.classes.splice(idx, 1);
      const fsIdx = draft.feeStructures?.findIndex((f) => f.classId === cls.id);
      if (fsIdx !== undefined && fsIdx > -1) draft.feeStructures.splice(fsIdx, 1);
      db.appendAudit(draft, { user: req.user, action: 'CLASS_DELETED', module: 'Academics', details: `Deleted class ${cls.name}.` });
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
