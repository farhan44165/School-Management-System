/**
 * scripts/seed-dummy-data.mjs
 *
 * Appends realistic Pakistani dummy data (Teachers, Class/Subject Assignments,
 * Conflict-Free Weekly Timetable, Conflict-Free Exam Datesheets, Exam Marks,
 * Events, Communication Messages, and Complaints) into the active database
 * (Supabase or JSON, per backend/.env) WITHOUT deleting or modifying existing
 * students or existing records.
 *
 * Run from workspace root:
 *   node scripts/seed-dummy-data.mjs
 */

import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const BACKEND_DIR = path.join(ROOT, 'backend');

const require = createRequire(path.join(BACKEND_DIR, 'package.json'));
const dotenv = require('dotenv');
const bcrypt = require('bcryptjs');

dotenv.config({ path: path.join(BACKEND_DIR, '.env') });

const { db } = await import('../backend/src/storage/db.js');
const { uid, timestampKarachi, todayKarachiISO } = await import('../backend/src/utils/dateKarachi.js');

if (typeof db.ready === 'function') {
  await db.ready();
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PERIODS = [
  { period: 1, startTime: '08:00', endTime: '08:45' },
  { period: 2, startTime: '08:45', endTime: '09:30' },
  { period: 3, startTime: '09:30', endTime: '10:15' },
  { period: 4, startTime: '10:45', endTime: '11:30' },
  { period: 5, startTime: '11:30', endTime: '12:15' },
  { period: 6, startTime: '12:15', endTime: '13:00' },
];

const TEACHER_PROFILES = [
  {
    name: 'Ms. Ayesha Siddiqui',
    email: 'ayesha.siddiqui@school.edu.pk',
    phone: '+92-300-4112201',
    cnic: '37405-1100221-2',
    gender: 'Female',
    designation: 'Senior English Teacher',
    department: 'Languages',
    qualification: 'M.A. English Literature',
    basicSalary: 62000,
    allowances: 8000,
    assignedSubjects: ['sub_eng'],
    assignedClasses: ['cls_7', 'cls_8', 'cls_9', 'cls_10'],
  },
  {
    name: 'Mr. Kamran Qureshi',
    email: 'kamran.qureshi@school.edu.pk',
    phone: '+92-321-4112202',
    cnic: '37405-1100222-3',
    gender: 'Male',
    designation: 'Mathematics Lecturer',
    department: 'Mathematics',
    qualification: 'M.Sc. Mathematics',
    basicSalary: 68000,
    allowances: 9000,
    assignedSubjects: ['sub_math'],
    assignedClasses: ['cls_5', 'cls_6', 'cls_7', 'cls_8'],
  },
  {
    name: 'Ms. Hina Fatima',
    email: 'hina.fatima@school.edu.pk',
    phone: '+92-333-4112203',
    cnic: '37405-1100223-4',
    gender: 'Female',
    designation: 'Urdu & Islamiyat Teacher',
    department: 'Humanities',
    qualification: 'M.A. Urdu',
    basicSalary: 56000,
    allowances: 7000,
    assignedSubjects: ['sub_urd', 'sub_isl'],
    assignedClasses: ['cls_6', 'cls_7', 'cls_8', 'cls_9', 'cls_10'],
  },
  {
    name: 'Mr. Bilal Ahmed',
    email: 'bilal.ahmed@school.edu.pk',
    phone: '+92-345-4112204',
    cnic: '37405-1100224-5',
    gender: 'Male',
    designation: 'Chemistry & Science Teacher',
    department: 'Science',
    qualification: 'M.Sc. Chemistry',
    basicSalary: 65000,
    allowances: 8500,
    assignedSubjects: ['sub_che', 'sub_sci'],
    assignedClasses: ['cls_7', 'cls_8', 'cls_9', 'cls_10'],
  },
  {
    name: 'Ms. Sadia Nawaz',
    email: 'sadia.nawaz@school.edu.pk',
    phone: '+92-301-4112205',
    cnic: '37405-1100225-6',
    gender: 'Female',
    designation: 'Biology & General Science Teacher',
    department: 'Science',
    qualification: 'M.Phil. Biology',
    basicSalary: 66000,
    allowances: 8500,
    assignedSubjects: ['sub_bio', 'sub_sci'],
    assignedClasses: ['cls_6', 'cls_7', 'cls_9', 'cls_10'],
  },
  {
    name: 'Mr. Usman Ghani',
    email: 'usman.ghani@school.edu.pk',
    phone: '+92-312-4112206',
    cnic: '37405-1100226-7',
    gender: 'Male',
    designation: 'Computer Science Instructor',
    department: 'Computer Science',
    qualification: 'BS Computer Science',
    basicSalary: 64000,
    allowances: 8000,
    assignedSubjects: ['sub_cs', 'sub_math'],
    assignedClasses: ['cls_6', 'cls_7', 'cls_8', 'cls_9', 'cls_10'],
  },
  {
    name: 'Ms. Maria Tariq',
    email: 'maria.tariq@school.edu.pk',
    phone: '+92-302-4112207',
    cnic: '37405-1100227-8',
    gender: 'Female',
    designation: 'Early Years Educator',
    department: 'Montessori & Junior',
    qualification: 'B.Ed / Montessori Diploma',
    basicSalary: 48000,
    allowances: 6000,
    assignedSubjects: ['sub_eng', 'sub_urd', 'sub_math'],
    assignedClasses: ['cls_pg', 'cls_nur', 'cls_prep'],
  },
  {
    name: 'Ms. Nida Yasir',
    email: 'nida.yasir@school.edu.pk',
    phone: '+92-322-4112208',
    cnic: '37405-1100228-0',
    gender: 'Female',
    designation: 'Junior Wing Teacher',
    department: 'Montessori & Junior',
    qualification: 'M.A. Education',
    basicSalary: 50000,
    allowances: 6000,
    assignedSubjects: ['sub_eng', 'sub_urd', 'sub_math', 'sub_sci'],
    assignedClasses: ['cls_nur', 'cls_prep', 'cls_1', 'cls_2'],
  },
  {
    name: 'Mr. Zain Ul Abidin',
    email: 'zain.abidin@school.edu.pk',
    phone: '+92-334-4112209',
    cnic: '37405-1100229-1',
    gender: 'Male',
    designation: 'Pakistan Studies & Islamiyat Teacher',
    department: 'Humanities',
    qualification: 'M.A. Pakistan Studies',
    basicSalary: 58000,
    allowances: 7000,
    assignedSubjects: ['sub_pst', 'sub_isl', 'sub_naz'],
    assignedClasses: ['cls_4', 'cls_5', 'cls_8', 'cls_9', 'cls_10'],
  },
  {
    name: 'Ms. Farah Naz',
    email: 'farah.naz@school.edu.pk',
    phone: '+92-346-4112210',
    cnic: '37405-1100230-2',
    gender: 'Female',
    designation: 'Primary Wing Teacher',
    department: 'Primary',
    qualification: 'B.Sc, B.Ed',
    basicSalary: 52000,
    allowances: 6500,
    assignedSubjects: ['sub_eng', 'sub_math', 'sub_sci', 'sub_urd'],
    assignedClasses: ['cls_1', 'cls_2', 'cls_3', 'cls_4'],
  },
  {
    name: 'Mr. Saadullah Khan',
    email: 'saadullah.khan@school.edu.pk',
    phone: '+92-304-4112211',
    cnic: '37405-1100231-3',
    gender: 'Male',
    designation: 'Primary & Middle Math Teacher',
    department: 'Primary',
    qualification: 'M.Sc. Mathematics',
    basicSalary: 55000,
    allowances: 6500,
    assignedSubjects: ['sub_math', 'sub_sci', 'sub_eng'],
    assignedClasses: ['cls_3', 'cls_4', 'cls_5', 'cls_6'],
  },
  {
    name: 'Qari Hamza Raza',
    email: 'hamza.raza@school.edu.pk',
    phone: '+92-315-4112212',
    cnic: '37405-1100232-5',
    gender: 'Male',
    designation: 'Islamiyat & Nazra Quran Teacher',
    department: 'Islamic Studies',
    qualification: 'M.A. Islamiyat / Hafiz-e-Quran',
    basicSalary: 50000,
    allowances: 6000,
    assignedSubjects: ['sub_naz', 'sub_isl', 'sub_urd'],
    assignedClasses: ['cls_pg', 'cls_nur', 'cls_prep', 'cls_1', 'cls_2', 'cls_3', 'cls_4', 'cls_5'],
  },
];

function subjectsForClass(clsId) {
  if (['cls_pg', 'cls_nur', 'cls_prep'].includes(clsId)) {
    return ['sub_eng', 'sub_urd', 'sub_math', 'sub_naz'];
  }
  if (['cls_1', 'cls_2', 'cls_3', 'cls_4', 'cls_5'].includes(clsId)) {
    return ['sub_eng', 'sub_urd', 'sub_math', 'sub_isl', 'sub_sci', 'sub_naz'];
  }
  if (['cls_6', 'cls_7', 'cls_8'].includes(clsId)) {
    return ['sub_eng', 'sub_urd', 'sub_math', 'sub_isl', 'sub_pst', 'sub_sci', 'sub_cs'];
  }
  return ['sub_eng', 'sub_urd', 'sub_math', 'sub_phy', 'sub_che', 'sub_bio', 'sub_isl', 'sub_pst'];
}

function classRoomLabel(cls, section = 'A') {
  const num = cls.name.match(/\d+/)?.[0];
  if (num) return `Room ${num}${section}`;
  const short = cls.name.slice(0, 4).replace(/\s+/g, '');
  return `Room ${short}-${section}`;
}

function nextEmployeeCode(staffList) {
  let maxNum = 0;
  for (const s of staffList) {
    const m = String(s.employeeCode || '').match(/^EMP-(\d+)$/i);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  }
  return `EMP-${String(maxNum + 1).padStart(3, '0')}`;
}

function deterministicScore(seedStr, maxMarks = 100) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const n = (h >>> 0) % 100;
  if (n < 3) return { isAbsent: true, obtained: 0 };
  if (n < 9) return { isAbsent: false, obtained: Math.round((0.28 + (n % 10) * 0.01) * maxMarks) };
  const pct = 0.52 + ((n - 9) / 91) * 0.45; // 52% to 97%
  return { isAbsent: false, obtained: Math.min(maxMarks, Math.round(pct * maxMarks)) };
}

function gradeFromPct(pct, rules) {
  for (const r of rules || []) {
    if (pct >= r.minPercent && pct <= r.maxPercent) return { grade: r.grade, remarks: r.remarks };
  }
  return { grade: 'F', remarks: 'Needs Improvement' };
}

const teacherHash = await bcrypt.hash('Teacher@123', 10);
const nowTs = timestampKarachi();
const today = todayKarachiISO();

const summary = await db.commit((draft) => {
  let addedTeachers = 0;
  let addedTimetable = 0;
  let addedExams = 0;
  let addedMarks = 0;
  let addedEvents = 0;
  let addedMessages = 0;
  let addedComplaints = 0;

  // ── 1. Add Teachers + User Accounts ────────────────────────────────────────
  for (const prof of TEACHER_PROFILES) {
    const existsStaff = draft.staff.some(
      (s) => (s.email || '').toLowerCase() === prof.email.toLowerCase() || s.name.toLowerCase() === prof.name.toLowerCase()
    );
    if (existsStaff) continue;

    const stfId = uid('stf');
    const code = nextEmployeeCode(draft.staff);
    draft.staff.push({
      id: stfId,
      employeeCode: code,
      name: prof.name,
      fatherName: '',
      cnic: prof.cnic,
      phone: prof.phone,
      secondaryPhone: '',
      email: prof.email,
      gender: prof.gender,
      dob: '1992-05-14',
      age: '34',
      designation: prof.designation,
      department: prof.department,
      isTeacher: true,
      qualification: prof.qualification,
      joiningDate: '2023-04-01',
      basicSalary: prof.basicSalary,
      allowances: prof.allowances,
      province: 'Punjab',
      address: 'Gujrat, Punjab',
      photoUrl: '',
      documents: [],
      assignedClasses: prof.assignedClasses,
      assignedSubjects: prof.assignedSubjects,
      status: 'Active',
    });

    if (!draft.users.some((u) => (u.email || '').toLowerCase() === prof.email.toLowerCase())) {
      draft.users.push({
        id: uid('usr'),
        name: prof.name,
        email: prof.email,
        phone: prof.phone,
        role: 'Teacher',
        staffId: stfId,
        assignedClasses: prof.assignedClasses,
        assignedSubjects: prof.assignedSubjects,
        passwordHash: teacherHash,
        status: 'Active',
        createdAt: '01-04-2026',
        lastLogin: null,
      });
    }
    addedTeachers++;
  }

  // ── 2. Assign Class Teachers (1 teacher = max 1 section) & Subject Assignments
  const allTeachers = draft.staff.filter((s) => s.isTeacher && s.status === 'Active');
  const usedInchargeIds = new Set();
  for (const cls of draft.classes) {
    for (const tid of Object.values(cls.sectionTeachers || {})) {
      if (tid) usedInchargeIds.add(tid);
    }
  }

  for (const cls of draft.classes) {
    if (!cls.sectionTeachers) cls.sectionTeachers = {};
    for (const sec of cls.sections || ['A']) {
      if (cls.sectionTeachers[sec]) continue;
      // Prefer a teacher assigned to this class who isn't already a class teacher elsewhere
      const candidate =
        allTeachers.find((t) => !usedInchargeIds.has(t.id) && (t.assignedClasses || []).includes(cls.id)) ||
        allTeachers.find((t) => !usedInchargeIds.has(t.id));
      if (candidate) {
        cls.sectionTeachers[sec] = candidate.id;
        usedInchargeIds.add(candidate.id);
      }
    }

    // Populate subjectAssignments if missing for any class subject
    const existingAssigns = Array.isArray(cls.subjectAssignments) ? [...cls.subjectAssignments] : [];
    const clsSubs = subjectsForClass(cls.id);
    for (const sec of cls.sections || ['A']) {
      for (const subId of clsSubs) {
        const already = existingAssigns.some(
          (a) => a.subjectId === subId && (!a.section || a.section === sec)
        );
        if (already) continue;
        const tch =
          allTeachers.find(
            (t) => (t.assignedSubjects || []).includes(subId) && (t.assignedClasses || []).includes(cls.id)
          ) ||
          allTeachers.find((t) => (t.assignedSubjects || []).includes(subId)) ||
          allTeachers.find((t) => (t.assignedClasses || []).includes(cls.id)) ||
          allTeachers[0];
        if (tch) {
          existingAssigns.push({ subjectId: subId, teacherId: tch.id, section: sec });
        }
      }
    }
    cls.subjectAssignments = existingAssigns;
  }

  // ── 3. Build Conflict-Free Weekly Timetable for ALL Classes & Sections ─────
  const busyClassSlot = new Set();   // `${day}|${startTime}|${classId}|${section}`
  const busyTeacherSlot = new Set(); // `${day}|${startTime}|${teacherId}`
  const busyRoomSlot = new Set();    // `${day}|${startTime}|${room}`

  for (const tt of draft.timetable) {
    busyClassSlot.add(`${tt.day}|${tt.startTime}|${tt.classId}|${tt.section}`);
    if (tt.teacherId) busyTeacherSlot.add(`${tt.day}|${tt.startTime}|${tt.teacherId}`);
    if (tt.room) busyRoomSlot.add(`${tt.day}|${tt.startTime}|${String(tt.room).trim().toLowerCase()}`);
  }

  const teacherLoad = Object.fromEntries(allTeachers.map((t) => [t.id, 0]));
  for (const tt of draft.timetable) {
    if (tt.teacherId && teacherLoad[tt.teacherId] !== undefined) teacherLoad[tt.teacherId]++;
  }

  const classSectionTargets = [];
  for (const cls of draft.classes) {
    for (const sec of cls.sections || ['A']) {
      classSectionTargets.push({ cls, sec });
    }
  }

  for (let dayIdx = 0; dayIdx < DAYS.length; dayIdx++) {
    const day = DAYS[dayIdx];
    const dayPeriods = day === 'Saturday' ? PERIODS.slice(0, 4) : PERIODS;

    for (let pIdx = 0; pIdx < dayPeriods.length; pIdx++) {
      const p = dayPeriods[pIdx];
      // Rotate class-section order each period so every class gets fair coverage
      const offset = (dayIdx * 7 + pIdx * 3) % classSectionTargets.length;
      const ordered = [
        ...classSectionTargets.slice(offset),
        ...classSectionTargets.slice(0, offset),
      ];

      for (const { cls, sec } of ordered) {
        const clsKey = `${day}|${p.startTime}|${cls.id}|${sec}`;
        if (busyClassSlot.has(clsKey)) continue;

        const room = classRoomLabel(cls, sec);
        const roomKey = `${day}|${p.startTime}|${room.toLowerCase()}`;
        if (busyRoomSlot.has(roomKey)) continue;

        const clsSubs = subjectsForClass(cls.id);
        // Pick subject rotating by day + period so subjects vary across the day
        let chosenSub = null;
        let chosenTeacher = null;

        for (let sTry = 0; sTry < clsSubs.length; sTry++) {
          const subId = clsSubs[(dayIdx + pIdx + sTry) % clsSubs.length];
          const assigned = (cls.subjectAssignments || []).find(
            (a) => a.subjectId === subId && (!a.section || a.section === sec)
          );
          const candidateIds = [
            ...(assigned ? [assigned.teacherId] : []),
            ...allTeachers
              .filter((t) => (t.assignedSubjects || []).includes(subId))
              .sort((a, b) => (teacherLoad[a.id] || 0) - (teacherLoad[b.id] || 0))
              .map((t) => t.id),
            ...allTeachers
              .slice()
              .sort((a, b) => (teacherLoad[a.id] || 0) - (teacherLoad[b.id] || 0))
              .map((t) => t.id),
          ];

          const freeId = candidateIds.find(
            (tid) => tid && !busyTeacherSlot.has(`${day}|${p.startTime}|${tid}`)
          );
          if (freeId) {
            chosenSub = subId;
            chosenTeacher = freeId;
            break;
          }
        }

        if (!chosenSub || !chosenTeacher) continue;

        busyClassSlot.add(clsKey);
        busyTeacherSlot.add(`${day}|${p.startTime}|${chosenTeacher}`);
        busyRoomSlot.add(roomKey);
        teacherLoad[chosenTeacher] = (teacherLoad[chosenTeacher] || 0) + 1;

        draft.timetable.push({
          id: uid('tt'),
          classId: cls.id,
          section: sec,
          day,
          period: p.period,
          subjectId: chosenSub,
          teacherId: chosenTeacher,
          startTime: p.startTime,
          endTime: p.endTime,
          room,
        });
        addedTimetable++;
      }
    }
  }

  // ── 4. Create Conflict-Free Exam Datesheets for All Classes ────────────────
  const activeSessionId = draft.settings?.activeSessionId || 'sess_2026_27';
  const examDatesJan = [
    '2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14',
    '2027-01-15', '2027-01-16', '2027-01-18', '2027-01-19',
  ];
  const examDatesDec = [
    '2026-12-21', '2026-12-23', '2026-12-26', '2026-12-28',
    '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-02',
  ];

  // Track room+date+time & class+date+time to guarantee zero conflicts
  const usedExamRoomSlots = new Set();
  const usedExamClassSlots = new Set();
  for (const ex of draft.examinations) {
    for (const sub of ex.subjects || []) {
      const d = sub.examDate || ex.startDate;
      const st = sub.startTime || '09:00';
      const rm = String(sub.room || '').trim().toLowerCase();
      if (d && rm) usedExamRoomSlots.add(`${d}|${st}|${rm}`);
      if (d) usedExamClassSlots.add(`${ex.classId}|${d}|${st}`);
    }
  }

  for (const cls of draft.classes) {
    const clsSubs = subjectsForClass(cls.id);
    const hasTerm1 = draft.examinations.some(
      (e) => e.classId === cls.id && e.title.toLowerCase().includes('first term')
    );

    if (!hasTerm1) {
      const room = classRoomLabel(cls, 'A');
      const subjectsPayload = [];
      let dCursor = 0;
      for (const subId of clsSubs) {
        let examDate = examDatesDec[dCursor % examDatesDec.length];
        let startTime = '09:00';
        let endTime = '12:00';
        // Advance date if class or room already occupied
        let guard = 0;
        while (
          (usedExamClassSlots.has(`${cls.id}|${examDate}|${startTime}`) ||
            usedExamRoomSlots.has(`${examDate}|${startTime}|${room.toLowerCase()}`)) &&
          guard < 20
        ) {
          dCursor++;
          guard++;
          examDate = dCursor < examDatesDec.length
            ? examDatesDec[dCursor]
            : `2027-01-${String(3 + (dCursor - examDatesDec.length)).padStart(2, '0')}`;
        }
        usedExamClassSlots.add(`${cls.id}|${examDate}|${startTime}`);
        usedExamRoomSlots.add(`${examDate}|${startTime}|${room.toLowerCase()}`);
        subjectsPayload.push({
          subjectId: subId,
          maxMarks: 100,
          passingMarks: 40,
          examDate,
          startTime,
          endTime,
          room,
        });
        dCursor++;
      }

      draft.examinations.push({
        id: uid('exm'),
        title: 'First Term Examination 2026',
        sessionId: activeSessionId,
        classId: cls.id,
        sections: [],
        startDate: subjectsPayload[0].examDate,
        endDate: subjectsPayload[subjectsPayload.length - 1].examDate,
        published: true,
        publishedBy: 'Prof. Samina Kausar',
        subjects: subjectsPayload,
        status: 'Completed',
        createdAt: nowTs,
      });
      addedExams++;
    }

    // Also add an upcoming Mid-Term 2027 datesheet (Draft for upper classes, Published for Class 8-10)
    const hasMid = draft.examinations.some(
      (e) => e.classId === cls.id && e.title.toLowerCase().includes('mid-term')
    );
    if (!hasMid && ['cls_5', 'cls_6', 'cls_7', 'cls_8', 'cls_9', 'cls_10'].includes(cls.id)) {
      const room = classRoomLabel(cls, 'B');
      const subjectsPayload = clsSubs.map((subId, idx) => {
        const examDate = examDatesJan[idx % examDatesJan.length];
        const startTime = '09:00';
        const endTime = '12:00';
        usedExamClassSlots.add(`${cls.id}|${examDate}|${startTime}`);
        usedExamRoomSlots.add(`${examDate}|${startTime}|${room.toLowerCase()}`);
        return {
          subjectId: subId,
          maxMarks: 100,
          passingMarks: 40,
          examDate,
          startTime,
          endTime,
          room,
        };
      });

      draft.examinations.push({
        id: uid('exm'),
        title: 'Mid-Term Examination 2027',
        sessionId: activeSessionId,
        classId: cls.id,
        sections: [],
        startDate: subjectsPayload[0].examDate,
        endDate: subjectsPayload[subjectsPayload.length - 1].examDate,
        published: false,
        publishedBy: null,
        subjects: subjectsPayload,
        status: 'Upcoming',
        createdAt: nowTs,
      });
      addedExams++;
    }
  }

  // ── 5. Populate Exam Marks for All Students in Published Exams ─────────────
  const existingMarkSet = new Set(
    draft.examMarks.map((m) => `${m.examId}|${m.studentId}|${m.subjectId}`)
  );
  const rules = draft.settings?.gradingRules || [];

  for (const ex of draft.examinations) {
    // Fill marks for all Published exams (and skip Draft Mid-Term 2027 exams so Draft stays realistic)
    if (!ex.published) continue;
    const classStudents = draft.students.filter(
      (s) =>
        s.classId === ex.classId &&
        s.status === 'Active' &&
        (!ex.sections?.length || ex.sections.includes(s.section))
    );

    for (const std of classStudents) {
      for (const sub of ex.subjects || []) {
        const mKey = `${ex.id}|${std.id}|${sub.subjectId}`;
        if (existingMarkSet.has(mKey)) continue;

        const maxMarks = Number(sub.maxMarks) || 100;
        const { isAbsent, obtained } = deterministicScore(`${ex.id}:${std.id}:${sub.subjectId}`, maxMarks);
        const pct = maxMarks > 0 ? Number(((obtained / maxMarks) * 100).toFixed(2)) : 0;
        const { grade, remarks } = gradeFromPct(pct, rules);

        draft.examMarks.push({
          id: uid('mrk'),
          examId: ex.id,
          studentId: std.id,
          subjectId: sub.subjectId,
          obtainedMarks: obtained,
          maxMarks,
          grade: isAbsent ? 'F' : grade,
          remarks: isAbsent ? 'Absent' : remarks,
          isAbsent,
          submittedAt: nowTs,
          submittedBy: 'usr_admin',
        });
        existingMarkSet.add(mKey);
        addedMarks++;
      }
    }
  }

  // ── 6. Add Realistic Events, Communication Messages & Sample Complaints ────
  const sampleEvents = [
    {
      title: 'Annual Winter Sports Gala 2026',
      type: 'Sports Day',
      date: '2026-12-29',
      endDate: '2026-12-30',
      location: 'Main Playground',
      budget: 25000,
      description: 'Inter-house cricket, badminton, athletics races, and tug of war.',
    },
    {
      title: 'Kashmir Solidarity Day',
      type: 'Holiday',
      date: '2027-02-05',
      endDate: '2027-02-05',
      location: 'School Campus',
      budget: 2000,
      description: 'Public holiday with morning assembly speeches on 4th Feb.',
    },
    {
      title: 'Science & Art Exhibition',
      type: 'Event',
      date: '2027-01-24',
      endDate: '2027-01-24',
      location: 'Main Auditorium',
      budget: 18000,
      description: 'Student working science models, robotics demos, and calligraphy showcase.',
    },
    {
      title: 'Annual Educational Trip to Islamabad',
      type: 'Trip',
      date: '2027-02-14',
      endDate: '2027-02-14',
      location: 'Pakistan Monument & Lok Virsa',
      budget: 45000,
      description: 'Educational excursion for Class 6 to Class 10 students.',
    },
  ];
  for (const ev of sampleEvents) {
    if (draft.events.some((x) => x.title.toLowerCase() === ev.title.toLowerCase())) continue;
    draft.events.push({ id: uid('evt'), ...ev, createdBy: 'ADMIN', createdAt: today });
    addedEvents++;
  }

  const sampleMessages = [
    {
      channel: 'announcements',
      senderId: 'usr_principal',
      senderName: 'Prof. Samina Kausar',
      senderRole: 'Principal',
      text: 'All class teachers are requested to verify First Term marksheets and submit pending student attendance registers before Friday 1:00 PM.',
      attachment: null,
    },
    {
      channel: 'reports',
      senderId: 'usr_office',
      senderName: 'Faisal Mehmood',
      senderRole: 'Office Staff',
      text: 'Updated December fee collection summary shared for review.',
      attachment: {
        title: 'Fee Collection & Dues Summary',
        summary: 'Monthly challan status and receivable balances updated across Playgroup to Class 10.',
        route: '/reports',
      },
    },
    {
      channel: 'general',
      senderId: 'usr_teacher',
      senderName: 'Mr. Tariq Aziz Raja',
      senderRole: 'Teacher',
      text: 'Physics & Mathematics practical lab schedule for Class 9 and Class 10 has been finalized for Room 9A and Room 10A.',
      attachment: null,
    },
  ];
  for (const msg of sampleMessages) {
    if (draft.messages.some((m) => m.text === msg.text)) continue;
    draft.messages.push({
      id: uid('msg'),
      ...msg,
      timestamp: nowTs,
      createdAt: nowTs,
      read: false,
    });
    addedMessages++;
  }

  if (draft.complaints.length === 0) {
    const firstTeacher = draft.staff.find((s) => s.isTeacher);
    draft.complaints.push(
      {
        id: uid('cmp'),
        ticketNo: 'CMP-2026-001',
        submittedBy: 'usr_teacher',
        submittedByName: 'Mr. Tariq Aziz Raja',
        submittedByRole: 'Teacher',
        submittedByStaffId: 'stf_2',
        recipientRole: 'Admin',
        recipientUserId: 'usr_admin',
        recipientName: 'ADMIN',
        category: 'Facility / Maintenance',
        priority: 'High',
        subject: 'Whiteboard markers & projector cable in Room 9A',
        description: 'Need replacement HDMI cable for the multimedia projector and 2 packs of board markers for Class 9A.',
        status: 'In Progress',
        replies: [
          {
            id: uid('rep'),
            senderId: 'usr_admin',
            senderName: 'ADMIN',
            senderRole: 'School Admin',
            text: 'Ordered from stores; will be delivered to Room 9A tomorrow morning.',
            timestamp: nowTs,
          },
        ],
        createdAt: nowTs,
        updatedAt: nowTs,
      },
      {
        id: uid('cmp'),
        ticketNo: 'CMP-2026-002',
        submittedBy: 'usr_office',
        submittedByName: 'Faisal Mehmood',
        submittedByRole: 'Office Staff',
        submittedByStaffId: 'stf_6',
        recipientRole: 'Principal',
        recipientUserId: 'usr_principal',
        recipientName: 'Prof. Samina Kausar',
        category: 'Schedule / Exam',
        priority: 'Normal',
        subject: 'Extra invigilator duty for Mid-Term Hall',
        description: 'Requesting approval to assign two junior wing teachers as backup invigilators for January Mid-Term exams.',
        status: 'Open',
        replies: [],
        createdAt: nowTs,
        updatedAt: nowTs,
      },
      {
        id: uid('cmp'),
        ticketNo: 'CMP-2026-003',
        submittedBy: firstTeacher?.id || 'usr_teacher',
        submittedByName: firstTeacher?.name || 'Teacher',
        submittedByRole: 'Teacher',
        submittedByStaffId: firstTeacher?.id || 'stf_2',
        recipientRole: 'Office Staff',
        recipientUserId: 'usr_office',
        recipientName: 'Faisal Mehmood',
        category: 'Payroll / HR',
        priority: 'Normal',
        subject: 'Salary slip copy for bank verification',
        description: 'Kindly share stamped copy of last month salary slip for account verification.',
        status: 'Resolved',
        replies: [
          {
            id: uid('rep'),
            senderId: 'usr_office',
            senderName: 'Faisal Mehmood',
            senderRole: 'Office Staff',
            text: 'Stamped salary slip is ready at the Accounts desk.',
            timestamp: nowTs,
          },
        ],
        createdAt: nowTs,
        updatedAt: nowTs,
      }
    );
    addedComplaints = 3;
  }

  db.appendAudit(draft, {
    user: { id: 'system', name: 'Dummy Data Seeder', role: 'School Admin' },
    action: 'DUMMY_DATA_SEEDED',
    module: 'System',
    details: `Seeded ${addedTeachers} teachers, ${addedTimetable} timetable slots, ${addedExams} exam datesheets, ${addedMarks} marks, ${addedEvents} events, ${addedMessages} messages, ${addedComplaints} complaints.`,
  });

  return {
    addedTeachers,
    addedTimetable,
    addedExams,
    addedMarks,
    addedEvents,
    addedMessages,
    addedComplaints,
    totals: {
      staff: draft.staff.length,
      teachers: draft.staff.filter((s) => s.isTeacher).length,
      students: draft.students.length,
      timetable: draft.timetable.length,
      examinations: draft.examinations.length,
      examMarks: draft.examMarks.length,
      events: draft.events.length,
      messages: draft.messages.length,
      complaints: draft.complaints.length,
    },
  };
});

console.log('\n✅ Dummy data seeded successfully:');
console.log(JSON.stringify(summary, null, 2));
process.exit(0);
