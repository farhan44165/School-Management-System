import { useEffect, useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Bell, CheckCircle2, Clock, Download, Printer, Save, UserCheck, Users, XCircle } from 'lucide-react';
import {
  useGetClassesQuery,
  useGetStudentAttendanceQuery,
  useGetStudentAttendanceSummaryQuery,
  useGetStudentsQuery,
  useMarkStudentAttendanceMutation,
  useSendAbsentAlertMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import { downloadCSV, formatPKDate, karachiMonth, karachiToday, ROLE_NAMES } from '../../utils/pkHelpers.js';

const CODES = ['Present', 'Absent', 'Leave'];

const EMPTY = []; // stable reference so effects/memos don't re-run every render

export default function StudentAttendanceScreen() {
  const { user, isPrincipalOrAdmin, isTeacher } = useAuth();
  const dispatch = useDispatch();
  const canMark = isPrincipalOrAdmin || isTeacher;

  const { data: clsRes } = useGetClassesQuery();
  const allClasses = clsRes?.data || EMPTY;

  const teacherClasses = useMemo(() => {
    if (!isTeacher) return allClasses;
    const staffId = user?.staffId || '';
    return allClasses.filter((c) => Object.values(c.sectionTeachers || {}).includes(staffId));
  }, [allClasses, isTeacher, user]);

  const [tab, setTab] = useState('daily');
  const [classId, setClassId] = useState('');
  const [section, setSection] = useState('');
  const [date, setDate] = useState(karachiToday());
  const [month, setMonth] = useState(karachiMonth());
  const [draft, setDraft] = useState({});

  useEffect(() => {
    if (!classId && teacherClasses.length) {
      const first = teacherClasses[0];
      setClassId(first.id);
      if (isTeacher && user?.staffId) {
        const matchSec = Object.entries(first.sectionTeachers || {}).find(([, tid]) => tid === user.staffId)?.[0];
        if (matchSec) setSection(matchSec);
      }
    }
  }, [teacherClasses, classId, isTeacher, user]);

  const selectedClassObj = allClasses.find((c) => c.id === classId);
  const sections = useMemo(() => {
    const allSecs = selectedClassObj?.sections || ['A'];
    if (!isTeacher) return allSecs;
    const staffId = user?.staffId || '';
    const assigned = allSecs.filter((sec) => selectedClassObj?.sectionTeachers?.[sec] === staffId);
    return assigned.length ? assigned : allSecs;
  }, [selectedClassObj, isTeacher, user]);

  const { data: stdRes } = useGetStudentsQuery(
    { classId, section, status: 'Active', limit: 200 },
    { skip: !classId }
  );
  const students = stdRes?.data || EMPTY;

  const { data: attRes, refetch: refetchDaily } = useGetStudentAttendanceQuery(
    { date, classId, section },
    { skip: !classId }
  );
  const savedRows = attRes?.data || EMPTY;

  const { data: sumRes } = useGetStudentAttendanceSummaryQuery(
    { month, classId, section },
    { skip: !classId || tab !== 'monthly' }
  );
  const monthlyRows = sumRes?.data || [];

  const [markAttendance, { isLoading: saving }] = useMarkStudentAttendanceMutation();
  const [sendAlert, { isLoading: sendingAlert }] = useSendAbsentAlertMutation();

  const today = karachiToday();
  const isPastDateBlocked = isTeacher && date !== today;

  useEffect(() => {
    const map = {};
    for (const s of students) {
      const existing = savedRows.find((r) => r.studentId === s.id);
      map[s.id] = {
        status: existing?.status || 'Present',
        remarks: existing?.remarks || '',
      };
    }
    setDraft(map);
  }, [students, savedRows, date, classId, section]);

  const summary = useMemo(() => {
    const vals = Object.values(draft);
    const total = vals.length;
    const Present = vals.filter((v) => v.status === 'Present').length;
    const Absent = vals.filter((v) => v.status === 'Absent').length;
    const Leave = vals.filter((v) => v.status === 'Leave').length;
    const pct = total ? Math.round((Present / total) * 100) : 0;
    return { total, Present, Absent, Leave, pct };
  }, [draft]);

  const markAllPresent = () => {
    const next = {};
    for (const s of students) {
      next[s.id] = { status: 'Present', remarks: draft[s.id]?.remarks || '' };
    }
    setDraft(next);
  };

  const handleSave = async () => {
    if (!students.length) return;
    const records = students.map((s) => ({
      studentId: s.id,
      status: draft[s.id]?.status || 'Present',
      remarks: draft[s.id]?.remarks || '',
    }));
    try {
      await markAttendance({ date, classId, section, records }).unwrap();
      dispatch(pushToast({ message: `Saved attendance for ${selectedClassObj?.name || 'Class'} (${formatPKDate(date)}).` }));
      refetchDaily();
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not save student attendance.' }));
    }
  };

  const handleAbsentAlert = async () => {
    try {
      const res = await sendAlert({ date, classId, section }).unwrap();
      dispatch(pushToast({ message: `Absent alert sent to Communication for ${res.data?.sentCount || 0} student(s).` }));
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Save attendance with absent students first.' }));
    }
  };

  const exportMonthly = () => {
    if (!monthlyRows.length) return;
    downloadCSV(
      `student-attendance-${selectedClassObj?.name || classId}-${month}.csv`,
      monthlyRows.map((r) => ({
        AdmissionNo: r.admissionNo,
        StudentName: r.studentName,
        FatherName: r.fatherName,
        Class: r.className,
        Section: r.section,
        Present: r.Present,
        Absent: r.Absent,
        Leave: r.Leave,
        TotalDays: r.total,
        AttendancePct: `${r.attendancePct}%`,
      }))
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Student Attendance</h1>
          <p className="text-xs text-slate-500">
            {isTeacher
              ? 'Mark daily attendance for your assigned classes and notify absent students'
              : user?.role === ROLE_NAMES.STAFF
              ? 'View and print daily class attendance and monthly attendance registers'
              : 'Mark daily class attendance, edit past dates, export registers, and send absent alerts'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setTab('daily')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'daily' ? 'bg-primary-600 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Daily Attendance
          </button>
          <button
            onClick={() => setTab('monthly')}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'monthly' ? 'bg-primary-600 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Monthly Register
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-end gap-3 no-print">
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Class</label>
          <select
            value={classId}
            onChange={(e) => { setClassId(e.target.value); setSection(''); }}
            className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium min-w-[150px]"
          >
            {teacherClasses.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">Section</label>
          <select
            value={section}
            onChange={(e) => setSection(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium min-w-[120px]"
          >
            <option value="">All Sections</option>
            {sections.map((sec) => (
              <option key={sec} value={sec}>Section {sec}</option>
            ))}
          </select>
        </div>
        {tab === 'daily' ? (
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Date (PKT)</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium"
            />
          </div>
        ) : (
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Month</label>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium"
            />
          </div>
        )}

        {tab === 'daily' && canMark && !isPastDateBlocked && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={markAllPresent}
              className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-1.5"
            >
              <UserCheck className="w-3.5 h-3.5" /> Mark All Present
            </button>
            {summary.Absent > 0 && (
              <button
                type="button"
                disabled={sendingAlert}
                onClick={handleAbsentAlert}
                className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Bell className="w-3.5 h-3.5" /> {sendingAlert ? 'Sending...' : `Send Absent SMS/Alert (${summary.Absent})`}
              </button>
            )}
            <button
              type="button"
              disabled={saving || !students.length}
              onClick={handleSave}
              className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Attendance'}
            </button>
          </div>
        )}

        {tab === 'monthly' && (
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={exportMonthly}
              disabled={!monthlyRows.length}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> Print Register
            </button>
          </div>
        )}
      </div>

      {tab === 'daily' && isPastDateBlocked && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 no-print">
          Viewing past attendance ({formatPKDate(date)}) in read-only mode. Only Principal or School Admin can edit past dates.
        </div>
      )}

      {tab === 'daily' ? (
        <>
          {savedRows.length > 0 && savedRows[0]?.markedAt && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
              <div className="flex items-center gap-2 font-medium">
                <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Attendance Uploaded: <strong className="font-mono">{savedRows[0].markedAt}</strong>
                  {savedRows[0].markedByName ? <> by <strong>{savedRows[0].markedByName}</strong></> : null}
                </span>
              </div>
              <span className="text-[11px] text-emerald-700 font-semibold">{savedRows.length} student record(s) saved</span>
            </div>
          )}
          {/* Summary Bar with Circular Progress Ring */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-3 flex items-center gap-3.5 md:border-r md:border-slate-100 pr-3">
              <div className="relative w-16 h-16 shrink-0">
                <svg viewBox="0 0 64 64" className="w-16 h-16 -rotate-90">
                  <circle cx="32" cy="32" r="26" fill="none" stroke="#f1f5f9" strokeWidth="6" />
                  <circle
                    cx="32" cy="32" r="26" fill="none" stroke="#0d9488" strokeWidth="6" strokeLinecap="round"
                    strokeDasharray={`${(summary.pct / 100) * (2 * Math.PI * 26)} ${2 * Math.PI * 26}`}
                    style={{ transition: 'stroke-dasharray 0.4s ease' }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xs font-bold text-slate-900 leading-none">{summary.pct}%</span>
                  <span className="text-[9px] text-slate-400 mt-0.5">Present</span>
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-900">Attendance Rate</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{formatPKDate(date)}</div>
              </div>
            </div>
            <div className="md:col-span-9 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-3 flex items-center gap-3">
                <Users className="w-5 h-5 text-slate-500 shrink-0" />
                <div>
                  <div className="text-[11px] text-slate-500">Students</div>
                  <div className="text-lg font-bold text-slate-900">{summary.total}</div>
                </div>
              </div>
              <div className="bg-emerald-50/70 rounded-xl border border-emerald-200 p-3 flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <div className="text-[11px] text-emerald-700">Present</div>
                  <div className="text-lg font-bold text-emerald-800">{summary.Present}</div>
                </div>
              </div>
              <div className="bg-rose-50/70 rounded-xl border border-rose-200 p-3 flex items-center gap-3">
                <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                <div>
                  <div className="text-[11px] text-rose-700">Absent</div>
                  <div className="text-lg font-bold text-rose-800">{summary.Absent}</div>
                </div>
              </div>
              <div className="bg-amber-50/70 rounded-xl border border-amber-200 p-3">
                <div className="text-[11px] text-amber-700">On Leave</div>
                <div className="text-lg font-bold text-amber-800">{summary.Leave}</div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                  <tr>
                    <th className="px-4 py-3 text-left">Adm No</th>
                    <th className="px-4 py-3 text-left">Student Name</th>
                    <th className="px-4 py-3 text-left">Father Name</th>
                    <th className="px-4 py-3 text-left">Section</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-left">Uploaded Time</th>
                    <th className="px-4 py-3 text-left">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {students.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        No active students found in this class/section.
                      </td>
                    </tr>
                  ) : (
                    students.map((s) => {
                      const rec = draft[s.id] || { status: 'Present', remarks: '' };
                      const saved = savedRows.find((r) => r.studentId === s.id);
                      return (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-mono font-semibold text-slate-700">{s.admissionNo}</td>
                          <td className="px-4 py-2.5 font-semibold text-slate-900">
                            {s.name}
                            {saved && <span className="ml-2 text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded">Saved</span>}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">{s.fatherName}</td>
                          <td className="px-4 py-2.5 text-slate-600">Sec {s.section}</td>
                          <td className="px-4 py-2.5">
                            <div className="inline-flex gap-1">
                              {CODES.map((code) => {
                                const active = rec.status === code;
                                const colors =
                                  code === 'Present'
                                    ? active ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-emerald-50'
                                    : code === 'Absent'
                                    ? active ? 'bg-rose-600 text-white border-rose-600' : 'bg-white text-slate-600 border-slate-200 hover:bg-rose-50'
                                    : active ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-slate-600 border-slate-200 hover:bg-amber-50';
                                return (
                                  <button
                                    key={code}
                                    type="button"
                                    disabled={!canMark || isPastDateBlocked}
                                    onClick={() => setDraft((prev) => ({ ...prev, [s.id]: { ...rec, status: code } }))}
                                    className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors disabled:opacity-60 ${colors}`}
                                  >
                                    {code}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            {saved?.markedAt ? (
                              <div>
                                <div className="font-mono text-[11px] font-semibold text-slate-700">{saved.markedAt}</div>
                                {saved.markedByName && <div className="text-[10px] text-slate-400">{saved.markedByName}</div>}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <input
                              type="text"
                              disabled={!canMark || isPastDateBlocked}
                              placeholder="Optional note..."
                              value={rec.remarks}
                              onChange={(e) => setDraft((prev) => ({ ...prev, [s.id]: { ...rec, remarks: e.target.value } }))}
                              className="w-full max-w-[180px] px-2.5 py-1 border border-slate-200 rounded text-xs disabled:bg-slate-50"
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <div className="text-xs font-bold text-slate-800">
              Monthly Attendance Register — {selectedClassObj?.name || 'Class'} {section ? `(Sec ${section})` : ''} · {month}
            </div>
            <div className="text-[11px] text-slate-500">{monthlyRows.length} student(s)</div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3 text-left">Adm No</th>
                  <th className="px-4 py-3 text-left">Student Name</th>
                  <th className="px-4 py-3 text-left">Section</th>
                  <th className="px-4 py-3 text-center">Present</th>
                  <th className="px-4 py-3 text-center">Absent</th>
                  <th className="px-4 py-3 text-center">Leave</th>
                  <th className="px-4 py-3 text-center">Marked Days</th>
                  <th className="px-4 py-3 text-right">Attendance %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyRows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      No attendance records for this month.
                    </td>
                  </tr>
                ) : (
                  monthlyRows.map((r) => (
                    <tr key={r.studentId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-700">{r.admissionNo}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{r.studentName}</td>
                      <td className="px-4 py-2.5 text-slate-600">Sec {r.section}</td>
                      <td className="px-4 py-2.5 text-center font-semibold text-emerald-700">{r.Present}</td>
                      <td className="px-4 py-2.5 text-center font-semibold text-rose-700">{r.Absent}</td>
                      <td className="px-4 py-2.5 text-center font-semibold text-amber-700">{r.Leave}</td>
                      <td className="px-4 py-2.5 text-center text-slate-600">{r.total}</td>
                      <td className="px-4 py-2.5 text-right font-bold">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] ${
                          r.attendancePct >= 75 ? 'bg-emerald-50 text-emerald-700' : r.total === 0 ? 'bg-slate-100 text-slate-500' : 'bg-rose-50 text-rose-700'
                        }`}>
                          {r.total ? `${r.attendancePct}%` : '—'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
