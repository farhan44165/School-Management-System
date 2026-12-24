import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import app from '../backend/src/app.js';
import { ensureMonthlyAutomation } from '../backend/src/services/monthlyAutomation.js';
import { DB_FILE_PATH, UPLOADS_FOLDER } from '../backend/src/config/env.js';
import { jsonDb, JsonDatabase } from '../backend/src/storage/jsonDatabase.js';
import { timeKarachiHM } from '../backend/src/utils/dateKarachi.js';

let server;
let baseUrl;
const originalData = fs.existsSync(DB_FILE_PATH) ? fs.readFileSync(DB_FILE_PATH, 'utf-8') : null;

async function call(method, route, body = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${route}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json() };
}

async function main() {
  console.log('Running Pakistani SMS v2 Integration Tests...\n');
  server = http.createServer(app);
  await new Promise((r) => server.listen(0, r));
  baseUrl = `http://localhost:${server.address().port}/api`;

  let passed = 0;
  const check = async (name, fn) => {
    await fn();
    console.log(`  [PASS] ${name}`);
    passed++;
  };

  let adminTok, principalTok, staffTok, teacherTok, teacherStaffId;
  let stdId, invId, expId, arcId;

  await check('Health endpoint reports Asia/Karachi & My School public info works', async () => {
    const r = await call('GET', '/health');
    assert.equal(r.status, 200);
    assert.equal(r.data.timezone, 'Asia/Karachi');
    const info = await call('GET', '/school-info');
    assert.equal(info.status, 200);
    assert.ok(typeof info.data.data.schoolName === 'string' && info.data.data.schoolName.trim().length > 0);
  });

  await check('Login works for ADMIN (admin@school.edu.pk), Principal, Office Staff & Teacher', async () => {
    const a = await call('POST', '/auth/login', { email: 'admin@school.edu.pk', password: 'Admin@123' });
    assert.equal(a.status, 200);
    assert.equal(a.data.user.name.toLowerCase(), 'admin');
    adminTok = a.data.token;

    const p = await call('POST', '/auth/login', { email: 'principal@school.edu.pk', password: 'Principal@123' });
    assert.equal(p.status, 200);
    principalTok = p.data.token;

    const o = await call('POST', '/auth/login', { email: 'office@school.edu.pk', password: 'Office@123' });
    assert.equal(o.status, 200);
    staffTok = o.data.token;

    const t = await call('POST', '/auth/login', { email: 'tariq.raja@school.edu.pk', password: 'Teacher@123' });
    assert.equal(t.status, 200);
    assert.equal(t.data.user.role, 'Teacher');
    teacherTok = t.data.token;
    teacherStaffId = t.data.user.staffId;
  });

  await check('RBAC blocks Office Staff from Users & Backups; Admin can edit user & role', async () => {
    assert.equal((await call('GET', '/users', null, staffTok)).status, 403);
    assert.equal((await call('POST', '/settings/backups', null, staffTok)).status, 403);
    const upd = await call('PUT', '/users/usr_office', { name: 'Faisal Mehmood Updated', role: 'Office Staff' }, adminTok);
    assert.equal(upd.status, 200);
    assert.equal(upd.data.data.name, 'Faisal Mehmood Updated');
  });

  await check('Academics classes return sectionCounts & Admin/Principal can add new section', async () => {
    const cls = await call('GET', '/academics/classes', null, staffTok);
    assert.equal(cls.status, 200);
    assert.ok(cls.data.data[0].sectionCounts);
    const addSec = await call('POST', '/academics/classes/cls_10/sections', { section: 'C' }, principalTok);
    assert.equal(addSec.status, 201);
    assert.ok(addSec.data.data.sections.includes('C'));
  });

  await check('Student CRUD, auto/Admin ID, duplicate identity & disk persistence', async () => {
    // Non-Admin cannot set custom admissionNo
    const blockedCustom = await call('POST', '/students', {
      admissionNo: 'CUSTOM-999',
      name: 'Blocked Custom',
      fatherName: 'Test Father',
      classId: 'cls_5',
      phone: '+92-300-7654321',
      address: 'Rawalpindi',
    }, staffTok);
    assert.equal(blockedCustom.status, 403);

    // Admin can set custom admissionNo
    const adm = `MS-TST-${Date.now()}`;
    const c = await call('POST', '/students', {
      admissionNo: adm,
      name: 'Hassan Ali',
      fatherName: 'Muhammad Ali',
      fatherCnic: '37405-1112223-1',
      classId: 'cls_5',
      section: 'A',
      phone: '+92-300-7654321',
      address: 'Chaklala Scheme III, Rawalpindi',
    }, adminTok);
    assert.equal(c.status, 201);
    stdId = c.data.data.id;

    // Duplicate admissionNo blocked
    const dup = await call('POST', '/students', {
      admissionNo: adm,
      name: 'Dup',
      fatherName: 'Dup',
      classId: 'cls_5',
      phone: '+92-300-1111111',
      address: 'Rawalpindi',
    }, adminTok);
    assert.equal(dup.status, 409);

    // Duplicate student (same name + fatherName + fatherCnic) blocked even in different class
    const dupIdentity = await call('POST', '/students', {
      name: 'Hassan Ali',
      fatherName: 'Muhammad Ali',
      fatherCnic: '37405-1112223-1',
      classId: 'cls_6',
      section: 'A',
      phone: '+92-300-7654321',
      address: 'Rawalpindi',
    }, staffTok);
    assert.equal(dupIdentity.status, 409);

    const upd = await call('PUT', `/students/${stdId}`, { city: 'Islamabad' }, staffTok);
    assert.equal(upd.status, 200);

    const freshDb = new JsonDatabase(DB_FILE_PATH, path.dirname(DB_FILE_PATH) + '/backups');
    assert.equal(freshDb.read().students.find((s) => s.id === stdId).city, 'Islamabad');
  });

  await check('Staff attendance: first save free, edit requires password for Principal/Office, not for Admin', async () => {
    const d = '2026-12-08';
    assert.equal(timeKarachiHM(new Date('2026-12-17T00:00:00.000Z')), '05:00');
    const m1 = await call('POST', '/attendance/mark', { date: d, records: [{ targetId: 'stf_02', status: 'Present', remarks: 'On time' }] }, staffTok);
    assert.equal(m1.status, 200);

    const initialRecord = jsonDb.read().attendance.find((r) => r.type === 'staff' && r.date === d && r.targetId === 'stf_02');
    const savedTime = initialRecord.updatedAt.match(/\s(\d{2}:\d{2}):\d{2} PKT$/);
    assert.ok(savedTime);
    assert.equal(initialRecord.inTime, savedTime[1]);

    // Simulate an existing check-in time so corrections must not replace it.
    await jsonDb.commit((draft) => {
      const rec = draft.attendance.find((a) => a.type === 'staff' && a.date === d && a.targetId === 'stf_02');
      rec.inTime = '07:42';
    });

    // Modifying without password as Office Staff must be blocked (403 requiresPassword)
    const mBlocked = await call('POST', '/attendance/mark', { date: d, records: [{ targetId: 'stf_02', status: 'Late', remarks: 'Traffic' }] }, staffTok);
    assert.equal(mBlocked.status, 403);
    assert.equal(mBlocked.data.requiresPassword, true);

    // Modifying with valid Office Staff password succeeds
    const mWithPwd = await call('POST', '/attendance/mark', { date: d, records: [{ targetId: 'stf_02', status: 'Late', remarks: 'Traffic' }], password: 'Office@123' }, staffTok);
    assert.equal(mWithPwd.status, 200);
    assert.equal(mWithPwd.data.data.correctedCount, 1);
    const correctedRecord = jsonDb.read().attendance.find((r) => r.type === 'staff' && r.date === d && r.targetId === 'stf_02');
    assert.equal(correctedRecord.inTime, '07:42');

    // Admin can modify without password
    const mAdmin = await call('POST', '/attendance/mark', { date: d, records: [{ targetId: 'stf_02', status: 'Present', remarks: 'Admin override' }] }, adminTok);
    assert.equal(mAdmin.status, 200);
    assert.equal(mAdmin.data.data.correctedCount, 1);

    // Future date staff attendance blocked (400)
    const futureStfDate = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const futureStf = await call('POST', '/attendance/mark', { date: futureStfDate, records: [{ targetId: 'stf_02', status: 'Present' }] }, adminTok);
    assert.equal(futureStf.status, 400);

    // Monthly staff report supports month filter & dailyDetails
    const stfRep = await call('GET', '/attendance/report?month=2026-12', null, adminTok);
    assert.equal(stfRep.status, 200);
    const stf2Rep = stfRep.data.data.find((r) => r.targetId === 'stf_02');
    assert.ok(stf2Rep && stf2Rep.daily[d] === 'Present');
    assert.equal(stf2Rep.dailyDetails[d].inTime, '07:42');

    // Explicit inTime modification requires password for Office Staff, allowed directly for Admin
    const inBlocked = await call('POST', '/attendance/mark', { date: d, records: [{ targetId: 'stf_02', status: 'Present', inTime: '08:05', remarks: 'Admin override' }] }, staffTok);
    assert.equal(inBlocked.status, 403);
    assert.equal(inBlocked.data.requiresPassword, true);

    const inAdmin = await call('POST', '/attendance/mark', { date: d, records: [{ targetId: 'stf_02', status: 'Present', inTime: '08:05', remarks: 'Admin override' }] }, adminTok);
    assert.equal(inAdmin.status, 200);
    const updatedInRecord = jsonDb.read().attendance.find((r) => r.type === 'staff' && r.date === d && r.targetId === 'stf_02');
    assert.equal(updatedInRecord.inTime, '08:05');
  });

  await check('Fee invoice, section filter, partial JazzCash payment & audited refund', async () => {
    const inv = await call('POST', '/fees/invoices', { studentId: stdId, month: '2026-12', items: [{ title: 'Tuition', amount: 7000 }] }, staffTok);
    assert.equal(inv.status, 201);
    invId = inv.data.data.id;

    const listSec = await call('GET', '/fees/invoices?classId=cls_5&section=A', null, staffTok);
    assert.equal(listSec.status, 200);
    assert.ok(listSec.data.data.some((i) => i.id === invId));

    const pay = await call('POST', '/fees/payments', { invoiceId: invId, amount: 4000, method: 'JazzCash' }, staffTok);
    assert.equal(pay.status, 201);
    assert.equal(pay.data.data.invoice.balance, 3000);

    const ref = await call('POST', '/fees/refunds', { invoiceId: invId, amount: 1000, reason: 'Fee concession' }, principalTok);
    assert.equal(ref.status, 201);
    assert.equal(ref.data.data.invoice.balance, 4000);
  });

  await check('Records Archive: delete student saves history, only Admin with password can permanently delete', async () => {
    const staffDelBlocked = await call('DELETE', `/students/${stdId}`, { reason: 'Left city' }, staffTok);
    assert.equal(staffDelBlocked.status, 403);
    const arch = await call('DELETE', `/students/${stdId}`, { reason: 'Left city' }, adminTok);
    assert.equal(arch.status, 200);
    arcId = arch.data.data.id;
    assert.equal(arch.data.data.history.invoices.length, 1);

    const recs = await call('GET', '/records', null, staffTok);
    assert.equal(recs.status, 200);
    assert.ok(recs.data.data.deletedStudents.some((r) => r.id === arcId));

    // Principal cannot permanently delete
    const pDel = await call('DELETE', `/records/students/${arcId}/permanent`, { password: 'Principal@123' }, principalTok);
    assert.equal(pDel.status, 403);

    // Admin with wrong password is blocked
    const badPwd = await call('DELETE', `/records/students/${arcId}/permanent`, { password: 'Wrong' }, adminTok);
    assert.equal(badPwd.status, 403);

    // Admin with correct password permanently deletes
    const okDel = await call('DELETE', `/records/students/${arcId}/permanent`, { password: 'Admin@123' }, adminTok);
    assert.equal(okDel.status, 200);
  });

  await check('Expense submission & Principal approval RBAC', async () => {
    const e = await call('POST', '/finance/expenses', { title: 'Chalk & Dusters', category: 'Stationery & Printing', amount: 1500 }, staffTok);
    assert.equal(e.status, 201);
    expId = e.data.data.id;
    assert.equal((await call('PATCH', `/finance/expenses/${expId}/approve`, null, staffTok)).status, 403);
    assert.equal((await call('PATCH', `/finance/expenses/${expId}/approve`, null, principalTok)).status, 200);
  });

  await check('Timetable conflict detection (same slot, same teacher diff subject, same subject same day)', async () => {
    const first = await call('POST', '/timetable', {
      classId: 'cls_8', section: 'A', day: 'Monday', startTime: '08:00', endTime: '08:45',
      subjectId: 'sub_phy', teacherId: 'stf_2', room: 'Room 101',
    }, adminTok);
    assert.equal(first.status, 201);
    const sameSlot = await call('POST', '/timetable', {
      classId: 'cls_8', section: 'A', day: 'Monday', startTime: '08:00', endTime: '08:45',
      subjectId: 'sub_math', teacherId: 'stf_3', room: 'Room 102',
    }, adminTok);
    assert.equal(sameSlot.status, 409);
    const sameTeacherDiffSub = await call('POST', '/timetable', {
      classId: 'cls_7', section: 'A', day: 'Monday', startTime: '08:00', endTime: '08:45',
      subjectId: 'sub_math', teacherId: 'stf_2', room: 'Room 103',
    }, adminTok);
    assert.equal(sameTeacherDiffSub.status, 409);
    const sameSubSameDay = await call('POST', '/timetable', {
      classId: 'cls_8', section: 'A', day: 'Monday', startTime: '09:30', endTime: '10:15',
      subjectId: 'sub_phy', teacherId: 'stf_3', room: 'Room 104',
    }, adminTok);
    assert.equal(sameSubSameDay.status, 409);
    const sameSubDiffTeacherDiffRoom = await call('POST', '/timetable', {
      classId: 'cls_7', section: 'A', day: 'Monday', startTime: '08:00', endTime: '08:45',
      subjectId: 'sub_phy', teacherId: 'stf_3', room: 'Room 105',
    }, adminTok);
    assert.equal(sameSubDiffTeacherDiffRoom.status, 201);
  });

  await check('Backup snapshot & schema-validated restore', async () => {
    const b = await call('POST', '/settings/backups', null, adminTok);
    assert.equal(b.status, 201);
    assert.equal((await call('POST', '/settings/restore', { backupData: {} }, adminTok)).status, 400);
    assert.equal((await call('POST', '/settings/restore', { fileName: b.data.data.fileName }, adminTok)).status, 200);
  });


  await check('Teacher RBAC & Access Matrix enforcement + Self Check-In/Out', async () => {
    assert.equal((await call('GET', '/fees/invoices', null, teacherTok)).status, 403);
    assert.equal((await call('GET', '/finance/expenses', null, teacherTok)).status, 403);
    assert.equal((await call('GET', '/records', null, teacherTok)).status, 403);
    assert.equal((await call('POST', '/students', { name: 'X', fatherName: 'Y', classId: 'cls_9', phone: '+92 300 1234567', address: 'RWP' }, teacherTok)).status, 403);

    const chkIn = await call('POST', '/attendance/self-check', { action: 'checkin' }, teacherTok);
    assert.equal(chkIn.status, 200);
    assert.ok(chkIn.data.data.inTime);
    const chkOut = await call('POST', '/attendance/self-check', { action: 'checkout' }, teacherTok);
    assert.equal(chkOut.status, 200);
    assert.ok(chkOut.data.data.outTime);

    const pr = await call('GET', '/staff/payroll', null, teacherTok);
    assert.equal(pr.status, 200);
    assert.ok(pr.data.data.every((p) => p.staffId === teacherStaffId));
  });

  await check('Student Attendance marking, Absent Alert & DMC attendance integration', async () => {
    const stds = await call('GET', '/students?classId=cls_9&limit=10', null, teacherTok);
    assert.equal(stds.status, 200);
    assert.ok(stds.data.data.length > 0);
    const targetStd = stds.data.data[0];

    const mark = await call('POST', '/student-attendance/mark', {
      classId: 'cls_9',
      section: targetStd.section,
      records: [{ studentId: targetStd.id, status: 'Absent', remarks: 'Test absent' }],
    }, teacherTok);
    assert.equal(mark.status, 200);

    const alert = await call('POST', '/student-attendance/absent-alert', {
      classId: 'cls_9',
      section: targetStd.section,
      studentId: targetStd.id,
    }, teacherTok);
    assert.equal(alert.status, 201);
    assert.equal(alert.data.data.sentCount, 1);

    // Verify alertSent & Late + arrivalTime persistence
    const secondStd = stds.data.data[1];
    if (secondStd) {
      const markLate = await call('POST', '/student-attendance/mark', {
        classId: 'cls_9',
        section: secondStd.section,
        records: [{ studentId: secondStd.id, status: 'Late', arrivalTime: '08:14', remarks: 'School bus late' }],
      }, teacherTok);
      assert.equal(markLate.status, 200);
    }

    const attList = await call('GET', `/student-attendance?classId=cls_9&section=${targetStd.section}`, null, teacherTok);
    assert.equal(attList.status, 200);
    const savedAbs = attList.data.data.find((a) => a.studentId === targetStd.id);
    assert.equal(savedAbs.alertSent, true);
    assert.ok(Array.isArray(savedAbs.history) && savedAbs.history.length >= 1);
    if (secondStd) {
      const savedLate = attList.data.data.find((a) => a.studentId === secondStd.id);
      assert.equal(savedLate.status, 'Late');
      assert.equal(savedLate.arrivalTime, '08:14');
    }

    const sumRes = await call('GET', `/student-attendance/summary?classId=cls_9&section=${targetStd.section}`, null, teacherTok);
    assert.equal(sumRes.status, 200);
    if (secondStd) {
      const lateSum = sumRes.data.data.find((r) => r.studentId === secondStd.id);
      assert.ok(lateSum.Late >= 1);
      assert.ok(lateSum.dailyDetails && Object.keys(lateSum.dailyDetails).length >= 1);
    }

    // Future date attendance must be rejected (400)
    const tomorrow = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const futureBlocked = await call('POST', '/student-attendance/mark', {
      date: tomorrow,
      classId: 'cls_9',
      section: targetStd.section,
      records: [{ studentId: targetStd.id, status: 'Present' }],
    }, adminTok);
    assert.equal(futureBlocked.status, 400);

    // Auto save-time arrivalTime & allowAnyStatus SMS alert
    if (secondStd) {
      const autoTimeMark = await call('POST', '/student-attendance/mark', {
        classId: 'cls_9',
        section: secondStd.section,
        records: [{ studentId: secondStd.id, status: 'Present', remarks: 'Auto arrival check' }],
      }, teacherTok);
      assert.equal(autoTimeMark.status, 200);

      const smsAny = await call('POST', '/student-attendance/absent-alert', {
        classId: 'cls_9',
        section: secondStd.section,
        studentId: secondStd.id,
        allowAnyStatus: true,
      }, teacherTok);
      assert.equal(smsAny.status, 201);

      const afterList = await call('GET', `/student-attendance?classId=cls_9&section=${secondStd.section}`, null, teacherTok);
      const updatedRec = afterList.data.data.find((a) => a.studentId === secondStd.id);
      assert.match(updatedRec.arrivalTime, /^\d{2}:\d{2}$/);
      assert.equal(updatedRec.alertSent, true);
    }

    // Office Staff cannot mark student attendance
    const staffBlocked = await call('POST', '/student-attendance/mark', {
      classId: 'cls_9',
      records: [{ studentId: targetStd.id, status: 'Present' }],
    }, staffTok);
    assert.equal(staffBlocked.status, 403);

    // Exams results include student attendance stats
    const exList = await call('GET', '/examinations', null, adminTok);
    const ex9 = exList.data.data.find((e) => e.classId === 'cls_9') || exList.data.data[0];
    if (ex9) {
      const resData = await call('GET', `/examinations/${ex9.id}/results`, null, adminTok);
      assert.equal(resData.status, 200);
      assert.ok(resData.data.data.results[0].attendance !== undefined);
    }
  });

  await check('Student Promotion & Session Transition archives old session records', async () => {
    const prev = await call('GET', '/academics/promotion-preview?classId=cls_8', null, principalTok);
    assert.equal(prev.status, 200);
    const s8 = prev.data.data.students[0];
    assert.ok(s8);
    const prom = await call('POST', '/academics/promote', {
      studentIds: [s8.id],
      sourceSessionId: 'sess_2026_27',
      sourceClassId: 'cls_8',
      targetClassId: 'cls_9',
      targetSection: 'A',
    }, principalTok);
    assert.equal(prom.status, 200);
    const recs = await call('GET', '/records', null, adminTok);
    assert.equal(recs.status, 200);
    assert.ok(recs.data.data.archivedSessions.length >= 1);
  });


  await check('Class Teacher enforcement on Student Attendance & Subject Teacher 30-min lock + Principal unlock', async () => {
    // Teacher (stf_2) is Class Teacher of cls_9 Section A, NOT Section B
    const stdB = (await call('GET', '/students?classId=cls_9&limit=20', null, adminTok)).data.data.find((s) => s.section === 'B');
    if (stdB) {
      const blockedSecB = await call('POST', '/student-attendance/mark', {
        classId: 'cls_9',
        section: 'B',
        records: [{ studentId: stdB.id, status: 'Present' }],
      }, teacherTok);
      assert.equal(blockedSecB.status, 403);
    }

    // Timetable slotsConfig endpoint works
    const ttRes = await call('GET', '/timetable', null, teacherTok);
    assert.equal(ttRes.status, 200);
    assert.ok(Array.isArray(ttRes.data.slotsConfig));

    // Create draft exam for cls_9 with sub_phy (assigned to stf_2) and sub_eng (assigned to stf_3)
    const exNew = await call('POST', '/examinations', {
      title: 'Lock Test Term',
      classId: 'cls_9',
      startDate: '2028-06-20',
      endDate: '2028-06-24',
      subjects: [
        { subjectId: 'sub_phy', maxMarks: 100, passingMarks: 40, examDate: '2028-06-20', startTime: '09:00', endTime: '12:00', room: 'Room 101' },
        { subjectId: 'sub_eng', maxMarks: 100, passingMarks: 40, examDate: '2028-06-22', startTime: '09:00', endTime: '12:00', room: 'Room 102' },
      ],
    }, staffTok);
    assert.equal(exNew.status, 201);
    const lockExamId = exNew.data.data.id;

    const stdA = (await call('GET', '/students?classId=cls_9&limit=20', null, adminTok)).data.data.find((s) => s.section === 'A');
    assert.ok(stdA);

    // Teacher stf_2 cannot upload marks for sub_eng (assigned to stf_3)
    const unauthSub = await call('POST', `/examinations/${lockExamId}/marks`, {
      entries: [{ studentId: stdA.id, subjectId: 'sub_eng', obtainedMarks: 75 }],
    }, teacherTok);
    assert.equal(unauthSub.status, 403);

    // Teacher stf_2 CAN upload marks for sub_phy
    const authSub = await call('POST', `/examinations/${lockExamId}/marks`, {
      entries: [{ studentId: stdA.id, subjectId: 'sub_phy', obtainedMarks: 88 }],
    }, teacherTok);
    assert.equal(authSub.status, 200);

    // Consolidated DMC shows incomplete because sub_eng is pending upload
    const dmc = await call('GET', `/examinations/${lockExamId}/results`, null, staffTok);
    assert.equal(dmc.status, 200);
    const stdDmc = dmc.data.data.results.find((r) => r.studentId === stdA.id);
    assert.equal(stdDmc.isComplete, false);
    assert.equal(stdDmc.dmcStatus, 'Incomplete — Awaiting Subject Marks');

    // Simulate >60m (1 hour) elapsed in DB so teacher edit is locked
    await jsonDb.commit((draft) => {
      const m = draft.examMarks.find((x) => x.examId === lockExamId && x.studentId === stdA.id && x.subjectId === 'sub_phy');
      if (m) m.submittedAt = new Date(Date.now() - 65 * 60 * 1000).toISOString();
    });

    const lockedTry = await call('POST', `/examinations/${lockExamId}/marks`, {
      entries: [{ studentId: stdA.id, subjectId: 'sub_phy', obtainedMarks: 90 }],
    }, teacherTok);
    assert.equal(lockedTry.status, 403);
    assert.equal(lockedTry.data.locked, true);

    // Principal unlock requires password
    const noPwd = await call('POST', `/examinations/${lockExamId}/unlock-marks`, {}, principalTok);
    assert.equal(noPwd.status, 403);
    assert.equal(noPwd.data.requiresPassword, true);

    const withPwd = await call('POST', `/examinations/${lockExamId}/unlock-marks`, { password: 'Principal@123' }, principalTok);
    assert.equal(withPwd.status, 200);

    // Teacher can now edit again within 30m unlock window
    const unlockedTry = await call('POST', `/examinations/${lockExamId}/marks`, {
      entries: [{ studentId: stdA.id, subjectId: 'sub_phy', obtainedMarks: 91 }],
    }, teacherTok);
    assert.equal(unlockedTry.status, 200);
  });


  await check('Staff auto Employee Code & Portal Login + Teacher salary-only + Self/Admin password reset + Reports RBAC', async () => {
    const newStf = await call('POST', '/staff', {
      name: 'Bilal Ahmed Khan',
      designation: 'Computer Teacher',
      phone: '+92 301 5556677',
      basicSalary: 48000,
      allowances: 4000,
      isTeacher: true,
    }, principalTok);
    assert.equal(newStf.status, 201);
    assert.ok(newStf.data.data.employeeCode.startsWith('EMP-'));
    assert.ok(newStf.data.data.portalCredentials.email.includes('.edu.pk'));
    const creds = newStf.data.data.portalCredentials;

    // Newly created teacher can log in directly with auto-generated credentials
    const loginNew = await call('POST', '/auth/login', { email: creds.email, password: creds.password });
    assert.equal(loginNew.status, 200);
    const newTok = loginNew.data.token;
    const newUsrId = loginNew.data.user.id;

    // Teacher listStaff returns ONLY their own record
    const ownList = await call('GET', '/staff', null, newTok);
    assert.equal(ownList.status, 200);
    assert.equal(ownList.data.data.length, 1);
    assert.equal(ownList.data.data[0].id, newStf.data.data.id);

    // Teacher can change their own password (current -> new)
    const chg = await call('POST', '/auth/change-password', { currentPassword: creds.password, newPassword: 'MyNewPassword@1' }, newTok);
    assert.equal(chg.status, 200);

    // Admin can reset password for any user (forgot password)
    const rst = await call('POST', `/users/${newUsrId}/reset-password`, { newPassword: 'AdminReset@999' }, adminTok);
    assert.equal(rst.status, 200);

    // Teacher is blocked from outstanding-fees report
    const outRep = await call('GET', '/reports/outstanding-fees', null, newTok);
    assert.equal(outRep.status, 403);
  });


  await check('User archive -> Records Archive -> Restore -> Permanent Delete with Admin password', async () => {
    const cu = await call('POST', '/users', {
      name: 'Temp Clerk',
      email: 'tempclerk@school.edu.pk',
      phone: '+92 300 4445566',
      role: 'Office Staff',
      password: 'Password@123',
    }, adminTok);
    assert.equal(cu.status, 201);
    const uid = cu.data.data.id;

    const arch = await call('DELETE', `/users/${uid}`, { reason: 'Contract ended' }, adminTok);
    assert.equal(arch.status, 200);
    const arcUserId = arch.data.data.id;

    const recs = await call('GET', '/records', null, adminTok);
    assert.equal(recs.status, 200);
    assert.ok(recs.data.data.deletedUsers.some((u) => u.id === arcUserId));

    const rst = await call('POST', `/records/users/${arcUserId}/restore`, null, adminTok);
    assert.equal(rst.status, 200);

    const arch2 = await call('DELETE', `/users/${uid}`, { reason: 'Permanent removal' }, adminTok);
    assert.equal(arch2.status, 200);
    const arcUserId2 = arch2.data.data.id;

    const badPwd = await call('DELETE', `/records/users/${arcUserId2}/permanent`, { password: 'Wrong' }, adminTok);
    assert.equal(badPwd.status, 403);
    const okDel = await call('DELETE', `/records/users/${arcUserId2}/permanent`, { password: 'Admin@123' }, adminTok);
    assert.equal(okDel.status, 200);
  });

  await check('Challan duplicate block (409), Edit challan (PUT), Delete unpaid challan (DELETE)', async () => {
    const stds = await call('GET', '/students?limit=5', null, adminTok);
    const std = stds.data.data[0];
    const m = '2028-11';
    const inv1 = await call('POST', '/fees/invoices', {
      studentId: std.id,
      month: m,
      items: [{ title: 'Monthly Tuition Fee', amount: 7000 }],
    }, adminTok);
    assert.equal(inv1.status, 201);
    const invId = inv1.data.data.id;

    // Duplicate same student + month blocked
    const dup = await call('POST', '/fees/invoices', {
      studentId: std.id,
      month: m,
      items: [{ title: 'Monthly Tuition Fee', amount: 7000 }],
    }, adminTok);
    assert.equal(dup.status, 409);

    // Edit challan
    const upd = await call('PUT', `/fees/invoices/${invId}`, {
      month: m,
      items: [{ title: 'Monthly Tuition Fee', amount: 8500 }],
      discount: 500,
    }, adminTok);
    assert.equal(upd.status, 200);
    assert.equal(upd.data.data.totalAmount, 8000);

    // Delete unpaid challan
    const del = await call('DELETE', `/fees/invoices/${invId}`, null, adminTok);
    assert.equal(del.status, 200);
  });

  await check('Class Teacher (1 teacher = max 1 class/section) & Teacher strict student/attendance scoping', async () => {
    // stf_2 is already Class Teacher of cls_9 - Sec A in seed; assigning stf_2 to cls_8 - Sec A must return 409
    const dupAssign = await call('PUT', '/academics/classes/cls_8/assignments', {
      sectionTeachers: { A: teacherStaffId },
    }, adminTok);
    assert.equal(dupAssign.status, 409);

    // Teacher GET /students only returns own Class Teacher section (cls_9, Sec A), NOT cls_10
    const tStds = await call('GET', '/students?limit=100', null, teacherTok);
    assert.equal(tStds.status, 200);
    assert.ok(tStds.data.data.length > 0);
    assert.ok(tStds.data.data.every((s) => s.classId === 'cls_9' && s.section === 'A'));

    // Teacher GET /attendance/report only returns own attendance record (stf_2)
    const tAttRep = await call('GET', '/attendance/report', null, teacherTok);
    assert.equal(tAttRep.status, 200);
    assert.equal(tAttRep.data.data.length, 1);
    assert.equal(tAttRep.data.data[0].targetId, teacherStaffId);
  });

  await check('Dynamic school email domain, duplicate staff block (409), and multi-subject teacher assignment', async () => {
    const updSet = await call('PUT', '/settings', { email: 'info@albadar.edu.pk' }, adminTok);
    assert.equal(updSet.status, 200);

    const created = await call('POST', '/staff', {
      name: 'Ayesha Siddiqa',
      designation: 'Science Teacher',
      phone: '+92 302 8889900',
      cnic: '34201-5556667-2',
      basicSalary: 45000,
      allowances: 5000,
      isTeacher: true,
      assignedSubjects: [
        { classId: 'cls_9', section: 'A', subjectId: 'sub_phy' },
        { classId: 'cls_10', section: 'A', subjectId: 'sub_math' },
      ],
    }, adminTok);
    assert.equal(created.status, 201);
    assert.equal(created.data.data.portalCredentials.email, 'ayesha.siddiqa@albadar.edu.pk');

    // Duplicate same name + phone must be blocked with 409
    const dupPhone = await call('POST', '/staff', {
      name: 'Ayesha Siddiqa',
      designation: 'Science Teacher',
      phone: '+92 302 8889900',
      basicSalary: 45000,
      isTeacher: true,
    }, adminTok);
    assert.equal(dupPhone.status, 409);

    // Duplicate CNIC must also be blocked with 409
    const dupCnic = await call('POST', '/staff', {
      name: 'Different Name',
      designation: 'Clerk',
      phone: '+92 302 7776655',
      cnic: '34201-5556667-2',
      basicSalary: 32000,
    }, adminTok);
    assert.equal(dupCnic.status, 409);
  });

  await check('Complaints Portal: recipient list, role visibility, reply, and status updates', async () => {
    const recs = await call('GET', '/complaints/recipients', null, teacherTok);
    assert.equal(recs.status, 200);
    assert.ok(Array.isArray(recs.data.data.officeStaff));
    assert.ok(recs.data.data.officeStaff.length >= 1);
    const officeUser = recs.data.data.officeStaff[0];

    const comp = await call('POST', '/complaints', {
      recipientRole: 'Office Staff',
      recipientUserId: officeUser.id,
      category: 'Salary / Payroll',
      priority: 'High',
      subject: 'Allowance adjustment query',
      description: 'Please verify my conveyance allowance in this month slip.',
    }, teacherTok);
    assert.equal(comp.status, 201);
    const compId = comp.data.data.id;

    // Admin sees all complaints
    const admList = await call('GET', '/complaints', null, adminTok);
    assert.equal(admList.status, 200);
    assert.ok(admList.data.data.some((c) => c.id === compId));

    // Office Staff sees complaint addressed to them
    const stfList = await call('GET', '/complaints', null, staffTok);
    assert.equal(stfList.status, 200);
    assert.ok(stfList.data.data.some((c) => c.id === compId));

    // Principal does NOT see Office Staff-addressed complaint
    const priList = await call('GET', '/complaints', null, principalTok);
    assert.equal(priList.status, 200);
    assert.ok(!priList.data.data.some((c) => c.id === compId));

    // Office Staff replies and marks Resolved
    const rep = await call('POST', `/complaints/${compId}/reply`, { text: 'Checked and updated for next payroll.' }, staffTok);
    assert.equal(rep.status, 200);
    const stat = await call('PATCH', `/complaints/${compId}/status`, { status: 'Resolved' }, staffTok);
    assert.equal(stat.status, 200);
    assert.equal(stat.data.data.status, 'Resolved');
    assert.equal((await call('PATCH', `/complaints/${compId}/status`, { status: 'Closed' }, staffTok)).status, 400);
  });

  await check('Office Staff can assign Class Incharge, edit marks after 1h lock, and Class Incharge views full DMC + 4-role Notification Matrix', async () => {
    // Office Staff can call PUT /academics/classes/:id/assignments
    const cls9Assign = await call('PUT', '/academics/classes/cls_9/assignments', {
      sectionTeachers: { A: teacherStaffId },
    }, staffTok);
    assert.equal(cls9Assign.status, 200);

    // Check 1-hour lock fields & Class Incharge full DMC visibility for stf_2 (Class Teacher of cls_9 Sec A)
    const exList = await call('GET', '/examinations', null, teacherTok);
    const ex9 = exList.data.data.find((e) => e.classId === 'cls_9');
    if (ex9) {
      const tRes = await call('GET', `/examinations/${ex9.id}/results`, null, teacherTok);
      assert.equal(tRes.status, 200);
      const secARow = tRes.data.data.results.find((r) => r.section === 'A');
      if (secARow) {
        assert.equal(secARow.isClassInchargeForSection, true);
        assert.ok(secARow.subjectBreakdown.length >= 2);
      }
      // Office Staff can edit marks directly
      const stdA = secARow || tRes.data.data.results[0];
      const subId = ex9.subjects[0].subjectId;
      const safeMarks = Math.min(82, Number(ex9.subjects[0].maxMarks) || 100);
      const staffEdit = await call('POST', `/examinations/${ex9.id}/marks`, {
        entries: [{ studentId: stdA.studentId, subjectId: subId, obtainedMarks: safeMarks }],
      }, staffTok);
      assert.equal(staffEdit.status, 200);
    }

    // 4-Role Notification Matrix returns valid recentActivities structures on /reports/dashboard
    for (const tok of [adminTok, principalTok, staffTok, teacherTok]) {
      const n = await call('GET', '/reports/dashboard', null, tok);
      assert.equal(n.status, 200);
      assert.ok(Array.isArray(n.data.data.recentActivities));
    }
  });

  await check('Staff & Student full bio-data/photos, Teacher scoped classes, subjectName header & Subject-only results', async () => {
    // 1. Staff full bio-data + secondaryPhone + photoUrl + documents
    const stfBio = await call('POST', '/staff', {
      name: 'Zainab Bibi',
      fatherName: 'Ghulam Rasool',
      qualification: 'M.A English, B.Ed',
      dob: '1994-05-10',
      phone: '+92 303 9991122',
      secondaryPhone: '+92 321 9991133',
      cnic: '34201-8887776-2',
      address: 'Model Town, Gujrat',
      designation: 'English Teacher',
      basicSalary: 46000,
      allowances: 4000,
      isTeacher: true,
      photoUrl: 'data:image/png;base64,iVBORw0KGgo=',
      documents: [{ id: 'd1', name: 'degree.png', dataUrl: 'data:image/png;base64,iVBORw0KGgo=' }],
    }, adminTok);
    assert.equal(stfBio.status, 201);
    assert.equal(stfBio.data.data.fatherName, 'Ghulam Rasool');
    assert.equal(stfBio.data.data.secondaryPhone, '+92 321 9991133');
    assert.equal(stfBio.data.data.documents.length, 1);

    // 2. Teacher GET /academics/classes only returns assigned classes & includes sectionTeacherNames
    const tClasses = await call('GET', '/academics/classes', null, teacherTok);
    assert.equal(tClasses.status, 200);
    assert.ok(tClasses.data.data.length > 0);
    assert.ok(tClasses.data.data.every((c) => c.sectionTeacherNames !== undefined));
    assert.ok(!tClasses.data.data.some((c) => c.id === 'cls_pg'), 'Teacher should not see unassigned Playgroup class');

    // 3. Exam results include subjectName on exam.subjects
    const exList = await call('GET', '/examinations', null, adminTok);
    const ex9 = exList.data.data.find((e) => e.classId === 'cls_9');
    if (ex9) {
      const tRes = await call('GET', `/examinations/${ex9.id}/results`, null, teacherTok);
      assert.equal(tRes.status, 200);
      assert.ok(tRes.data.data.exam.subjects.every((s) => Boolean(s.subjectName)));
    }
  });

  await check('1st-of-month auto fee challans & leave-aware salary slips + Late check-in reason', async () => {
    // Approve a leave for teacherStaffId covering 2027-01-01
    const lv = await call('POST', '/staff/leaves', {
      staffId: teacherStaffId,
      leaveType: 'Casual Leave',
      fromDate: '2027-01-01',
      toDate: '2027-01-03',
      reason: 'Family event',
    }, teacherTok);
    assert.equal(lv.status, 201);
    const appLv = await call('PATCH', `/staff/leaves/${lv.data.data.id}/review`, { status: 'Approved' }, principalTok);
    assert.equal(appLv.status, 200);

    // Run 1st-of-month automation for 2027-01
    const autoRes = await ensureMonthlyAutomation('2027-01', { asOfDate: '2027-01-01', force: true });
    assert.ok(autoRes.invoicesCreated > 0, 'Expected auto fee challans created');
    assert.ok(autoRes.payrollsCreated > 0, 'Expected auto salary slips created');
    assert.ok(autoRes.onLeaveHeld.some((h) => h.staffId === teacherStaffId), 'Expected teacher held from payroll due to leave');

    // GET /staff/payroll?month=2027-01 returns onLeaveHeld and excludes teacherStaffId from slips
    const pr = await call('GET', '/staff/payroll?month=2027-01', null, adminTok);
    assert.equal(pr.status, 200);
    assert.ok(!pr.data.data.some((s) => s.staffId === teacherStaffId));
    assert.ok(pr.data.onLeaveHeld.some((h) => h.staffId === teacherStaffId));

    // Self check-in with optional reason stores cutoff/reason in remarks
    const chk = await call('POST', '/attendance/self-check', { action: 'checkin', reason: 'Traffic jam' }, teacherTok);
    assert.equal(chk.status, 200);
    assert.ok(chk.data.data.remarks.includes('Traffic jam') || chk.data.data.remarks.includes('Check-In'));
  });

  await check('Student list honours large page limits (>100) and login lockout only counts failed attempts', async () => {
    const big = await call('GET', '/students?limit=500', null, adminTok);
    assert.equal(big.status, 200);
    assert.equal(big.data.pagination.limit, 500);

    // Many successful logins from the same IP must never trigger the lockout
    for (let i = 0; i < 25; i++) {
      const ok = await call('POST', '/auth/login', { email: 'admin@school.edu.pk', password: 'Admin@123' });
      assert.equal(ok.status, 200);
    }
    // Repeated wrong passwords are throttled with 429 after 20 failures
    let throttled = false;
    for (let i = 0; i < 25; i++) {
      const bad = await call('POST', '/auth/login', { email: 'admin@school.edu.pk', password: 'wrong-password' });
      if (bad.status === 429) { throttled = true; break; }
      assert.equal(bad.status, 401);
    }
    assert.ok(throttled, 'expected brute-force throttling after repeated failures');
  });

  await check('Office Staff permissions (Staff/Timetable), future DOB block, Document & Result Card save/delete/restore', async () => {
    // 1. Future DOB blocked on student & staff
    const badDobStd = await call('POST', '/students', {
      name: 'Future Kid', fatherName: 'Test Father', classId: 'cls_9', section: 'A',
      phone: '+92 300 1234567', address: 'Gujrat', dateOfBirth: '2099-01-01',
    }, staffTok);
    assert.equal(badDobStd.status, 400);

    const badDobStf = await call('POST', '/staff', {
      name: 'Future Teacher', designation: 'Teacher', phone: '+92 300 7654321',
      isTeacher: true, dob: '2099-05-05',
    }, staffTok);
    assert.equal(badDobStf.status, 400);

    // 2. Office Staff can create a teacher & add timetable slot
    const newTch = await call('POST', '/staff', {
      name: 'Clerk Created Teacher', designation: 'Subject Teacher', phone: '+92 301 9988776',
      isTeacher: true, basicSalary: 40000,
    }, staffTok);
    assert.equal(newTch.status, 201);

    const ttSlot = await call('POST', '/timetable', {
      classId: 'cls_9', section: 'A', day: 'Saturday', startTime: '12:00', endTime: '12:45',
      subjectId: 'sub_math', teacherId: newTch.data.data.id, room: 'Room 109',
    }, staffTok);
    assert.equal(ttSlot.status, 201);
    const delTt = await call('DELETE', `/timetable/${ttSlot.data.data.id}`, null, staffTok);
    assert.equal(delTt.status, 200);

    // 3. Document log save, delete (archives), and restore
    const doc = await call('POST', '/records/documents', {
      docType: 'bonafide', docTitle: 'Bonafide Certificate', certNo: 'BON-TEST-1',
      studentId: 'std_1', studentName: 'Ali Raza', admissionNo: 'IPG-2026-001',
      certFields: { conduct: 'Excellent' },
    }, staffTok);
    assert.equal(doc.status, 201);
    const delDoc = await call('DELETE', `/records/documents/${doc.data.data.id}`, null, staffTok);
    assert.equal(delDoc.status, 200);
    const recAfterDoc = await call('GET', '/records', null, principalTok);
    assert.ok(recAfterDoc.data.data.deletedDocuments.some((d) => d.id === doc.data.data.id));
    const restDoc = await call('POST', `/records/documents/${doc.data.data.id}/restore`, null, principalTok);
    assert.equal(restDoc.status, 200);

    // 4. Result Card save, delete requires Principal password for Staff (Admin direct), and restore
    const rc1 = await call('POST', '/records/result-cards', {
      examId: 'exm_1', examName: 'Mid Term', studentId: 'std_1', studentName: 'Ali Raza',
      admissionNo: 'IPG-2026-001', classId: 'cls_9', className: 'Class 9', section: 'A',
      totalObtained: 180, totalMax: 200, percentage: 90, grade: 'A+', resultStatus: 'Pass',
    }, staffTok);
    assert.equal(rc1.status, 201);

    // Staff cannot delete without Principal password
    const failDel = await call('DELETE', `/records/result-cards/${rc1.data.data.id}`, { password: 'wrong' }, staffTok);
    assert.equal(failDel.status, 403);
    // Staff can delete with Principal password
    const okDel = await call('DELETE', `/records/result-cards/${rc1.data.data.id}`, { password: 'Principal@123' }, staffTok);
    assert.equal(okDel.status, 200);
    // Principal can restore it
    const restRc = await call('POST', `/records/result-cards/${rc1.data.data.id}/restore`, null, principalTok);
    assert.equal(restRc.status, 200);
    // Admin can delete directly without password
    const admDel = await call('DELETE', `/records/result-cards/${rc1.data.data.id}`, {}, adminTok);
    assert.equal(admDel.status, 200);
  });

  await check('Local disk uploads: multipart upload, static serving, Base64 auto-extraction & cleanup', async () => {
    const samplePng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

    // Teacher is blocked from uploading
    const tchFd = new FormData();
    tchFd.append('category', 'students');
    tchFd.append('file', new Blob([samplePng], { type: 'image/png' }), 'face.png');
    const tchRes = await fetch(`${baseUrl}/uploads`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${teacherTok}` },
      body: tchFd,
    });
    assert.equal(tchRes.status, 403);

    // Unsupported file type is rejected
    const badFd = new FormData();
    badFd.append('category', 'students');
    badFd.append('file', new Blob(['#!/bin/sh'], { type: 'application/x-sh' }), 'evil.sh');
    const badRes = await fetch(`${baseUrl}/uploads`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffTok}` },
      body: badFd,
    });
    assert.equal(badRes.status, 400);

    // Staff uploads student photo via multipart FormData -> saved in UPLOADS_FOLDER
    const fd = new FormData();
    fd.append('category', 'students');
    fd.append('prefix', 'std');
    fd.append('file', new Blob([samplePng], { type: 'image/png' }), 'student-face.png');
    const upRes = await fetch(`${baseUrl}/uploads`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffTok}` },
      body: fd,
    });
    assert.equal(upRes.status, 201);
    const upJson = await upRes.json();
    const photoUrl = upJson.data.url;
    assert.ok(photoUrl.startsWith('/api/uploads/students/std_'));
    const diskPath1 = path.join(UPLOADS_FOLDER, 'students', upJson.data.fileName);
    assert.ok(fs.existsSync(diskPath1));

    // Static GET serves the uploaded file
    const getRes = await fetch(`${baseUrl.replace(/\/api$/, '')}${photoUrl}`);
    assert.equal(getRes.status, 200);
    assert.equal((await getRes.arrayBuffer()).byteLength, samplePng.byteLength);

    // Create student with uploaded photoUrl + legacy Base64 document -> Base64 is extracted to disk
    const b64Doc = `data:image/png;base64,${samplePng.toString('base64')}`;
    const mkStd = await call('POST', '/students', {
      name: 'Upload Test Student',
      fatherName: 'Upload Test Father',
      fatherCnic: '37405-8887776-1',
      classId: 'cls_5',
      section: 'A',
      phone: '+92-300-8887776',
      address: 'Gujrat',
      photoUrl,
      documents: [{ id: 'doc_t1', name: 'BForm.png', dataUrl: b64Doc }],
    }, staffTok);
    assert.equal(mkStd.status, 201);
    const createdStd = mkStd.data.data;
    assert.equal(createdStd.photoUrl, photoUrl);
    assert.ok(createdStd.documents[0].url.startsWith('/api/uploads/students/'));
    assert.equal(createdStd.documents[0].dataUrl, undefined);

    // Replacing student photo deletes old local file from disk
    const fd2 = new FormData();
    fd2.append('category', 'students');
    fd2.append('prefix', 'std');
    fd2.append('file', new Blob([samplePng], { type: 'image/png' }), 'student-face-2.png');
    const upRes2 = await fetch(`${baseUrl}/uploads`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffTok}` },
      body: fd2,
    });
    const upJson2 = await upRes2.json();
    const photoUrl2 = upJson2.data.url;
    const diskPath2 = path.join(UPLOADS_FOLDER, 'students', upJson2.data.fileName);

    const updStd = await call('PUT', `/students/${createdStd.id}`, { photoUrl: photoUrl2 }, staffTok);
    assert.equal(updStd.status, 200);
    assert.equal(fs.existsSync(diskPath1), false);
    assert.equal(fs.existsSync(diskPath2), true);

    // Archiving preserves files (for restore), permanent delete cleans them up
    const arcStd = await call('DELETE', `/students/${createdStd.id}`, { reason: 'Upload cleanup test' }, adminTok);
    assert.equal(arcStd.status, 200);
    assert.equal(fs.existsSync(diskPath2), true);

    const permDel = await call('DELETE', `/records/students/${arcStd.data.data.id}/permanent`, { password: 'Admin@123' }, adminTok);
    assert.equal(permDel.status, 200);
    assert.equal(fs.existsSync(diskPath2), false);
  });

  await check('Validation guards: duplicate user email on update, invalid student CNIC/classId on update, invalid refund method', async () => {
    const dupUsr = await call('PUT', '/users/usr_office', { email: 'admin@school.edu.pk' }, adminTok);
    assert.equal(dupUsr.status, 409);

    const existingStdId = jsonDb.read().students[0]?.id || 'std_1';
    const badCnic = await call('PUT', `/students/${existingStdId}`, { fatherCnic: 'not-a-cnic' }, staffTok);
    assert.equal(badCnic.status, 400);

    const badClass = await call('PUT', `/students/${existingStdId}`, { classId: 'cls_missing_999' }, staffTok);
    assert.equal(badClass.status, 400);

    const badRefund = await call('POST', '/fees/refunds', { invoiceId: 'inv_1', amount: 10, method: 'Crypto', reason: 'Test' }, adminTok);
    assert.equal(badRefund.status, 400);
  });

  await check('Student search matches combined student name and father name across fields', async () => {
    const created = await call('POST', '/students', {
      name: 'Suleman',
      fatherName: 'Bhai',
      classId: 'cls_1',
      section: 'A',
      phone: '+92 300 7711223',
      address: 'Lahore',
      gender: 'Male',
      admissionDate: '2026-04-01',
    }, staffTok);
    assert.equal(created.status, 201);
    const stdId = created.data.data.id;

    const combined = await call('GET', '/students?search=suleman%20bhai', null, staffTok);
    assert.equal(combined.status, 200);
    assert.ok(combined.data.data.some((s) => s.id === stdId));

    const reversed = await call('GET', '/students?search=bhai%20suleman', null, staffTok);
    assert.equal(reversed.status, 200);
    assert.ok(reversed.data.data.some((s) => s.id === stdId));

    const mismatch = await call('GET', '/students?search=suleman%20nomatchxyz', null, staffTok);
    assert.equal(mismatch.status, 200);
    assert.equal(mismatch.data.data.some((s) => s.id === stdId), false);
  });

  await check('Large (>2 MB) restore payload bypasses 2 MB parser, exam with marks cannot be deleted, and staff CNIC validated on update', async () => {
    // 1. Exam with marks in examMarks cannot be deleted (409)
    const exList = await call('GET', '/examinations', null, adminTok);
    const examWithMarks = exList.data.data.find((ex) => jsonDb.read().examMarks.some((m) => m.examId === ex.id));
    if (examWithMarks) {
      const delEx = await call('DELETE', `/examinations/${examWithMarks.id}`, null, adminTok);
      assert.equal(delEx.status, 409);
    }

    // 2. Staff update validates CNIC format
    const badStfCnic = await call('PUT', `/staff/${teacherStaffId}`, { cnic: 'invalid-cnic' }, adminTok);
    assert.equal(badStfCnic.status, 400);

    // 3. Restore payload > 2 MB succeeds (not blocked by global 2 MB limit)
    const snapshot = JSON.parse(JSON.stringify(jsonDb.read()));
    snapshot.auditLogs = [...(snapshot.auditLogs || []), {
      id: 'aud_big_pad',
      timestamp: '17-12-2026 10:00:00 PKT',
      userId: 'usr_admin',
      userName: 'Admin',
      role: 'School Admin',
      action: 'TEST_PAD',
      module: 'Settings',
      details: 'x'.repeat(2_300_000),
    }];
    const restoreBig = await call('POST', '/settings/restore', { backupData: snapshot }, adminTok);
    assert.equal(restoreBig.status, 200);
  });

  console.log(`\nAll ${passed} integration tests passed!\n`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (server) server.close();
    if (originalData) fs.writeFileSync(DB_FILE_PATH, originalData, 'utf-8');
    else await jsonDb.resetToSeed({ id: 'system', name: 'Test', role: 'System' });
  });
