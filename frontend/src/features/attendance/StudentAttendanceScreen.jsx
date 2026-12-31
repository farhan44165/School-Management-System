import { useEffect, useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  AlertTriangle,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Download,
  FileText,
  LayoutGrid,
  List,
  MessageSquare,
  Printer,
  Save,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import {
  useGetClassesQuery,
  useGetSettingsQuery,
  useGetStudentAttendanceQuery,
  useGetStudentAttendanceSummaryQuery,
  useGetStudentsQuery,
  useMarkStudentAttendanceMutation,
  useSendAbsentAlertMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SearchInput from '../../components/ui/SearchInput.jsx';
import Modal from '../../components/ui/Modal.jsx';
import Badge from '../../components/ui/Badge.jsx';
import {
  downloadCSV,
  formatPKDate,
  formatPKDateFriendly,
  karachiMonth,
  karachiToday,
  matchesSearch,
  ROLE_NAMES,
} from '../../utils/pkHelpers.js';

const EMPTY = [];

const STATUS_OPTIONS = [
  {
    code: 'Present',
    active: 'bg-primary-600 text-white border-primary-600 shadow-sm',
    idle: 'bg-white text-slate-600 border-slate-200 hover:bg-primary-50 hover:text-primary-700',
  },
  {
    code: 'Absent',
    active: 'bg-rose-600 text-white border-rose-600 shadow-sm',
    idle: 'bg-white text-slate-600 border-slate-200 hover:bg-rose-50 hover:text-rose-700',
  },
  {
    code: 'Late',
    active: 'bg-amber-500 text-white border-amber-500 shadow-sm',
    idle: 'bg-white text-slate-600 border-slate-200 hover:bg-amber-50 hover:text-amber-700',
  },
  {
    code: 'Leave',
    active: 'bg-sky-600 text-white border-sky-600 shadow-sm',
    idle: 'bg-white text-slate-600 border-slate-200 hover:bg-sky-50 hover:text-sky-700',
  },
];

const QUICK_REMARKS = {
  Present: ['Regular', 'On time'],
  Late: ['School bus late', 'Traffic delay', 'Parent drop-off late'],
  Absent: ['Unexcused - Call parent', 'Sick - No slip', 'Family emergency'],
  Leave: ['Approved sick leave', 'Casual leave', 'Family event'],
};

function formatTime12h(hm) {
  if (!hm) return '—';
  const match = String(hm).match(/\b(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*(am|pm))?\b/i);
  if (!match) return '—';
  let h = Number(match[1]);
  const mStr = match[2];
  const meridiem = match[3] ? match[3].toLowerCase() : '';
  if (meridiem === 'pm' && h < 12) h += 12;
  if (meridiem === 'am' && h === 12) h = 0;
  if (h < 0 || h > 23) return '—';
  const suffix = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${suffix}`;
}

function resolveSavedArrival(saved) {
  if (!saved || (saved.status !== 'Present' && saved.status !== 'Late')) return '—';
  return formatTime12h(saved.arrivalTime || saved.markedAt || saved.updatedAt);
}

function getMonthDays(monthStr) {
  const [y, m] = String(monthStr || '').split('-').map(Number);
  if (!y || !m) return [];
  const count = new Date(y, m, 0).getDate();
  return Array.from({ length: count }, (_, idx) => {
    const dayNum = idx + 1;
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    const isSunday = new Date(Date.UTC(y, m - 1, dayNum)).getUTCDay() === 0;
    return { dayNum, iso, isSunday };
  });
}

function StudentAvatar({ student }) {
  const initials = (student?.name || 'S')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

  if (student?.photoUrl) {
    return (
      <img
        src={student.photoUrl}
        alt={student.name}
        className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
      />
    );
  }
  return (
    <div className="w-7 h-7 rounded-full bg-primary-50 border border-primary-200 text-primary-700 font-bold text-[10px] flex items-center justify-center shrink-0">
      {initials || 'S'}
    </div>
  );
}

export default function StudentAttendanceScreen() {
  const { user, isPrincipalOrAdmin, isTeacher } = useAuth();
  const dispatch = useDispatch();
  const canMark = isPrincipalOrAdmin || isTeacher;

  const today = karachiToday();
  const currentMonth = karachiMonth();

  const { data: settingsRes } = useGetSettingsQuery();
  const school = settingsRes?.data?.settings || {};

  const { data: clsRes } = useGetClassesQuery();
  const allClasses = clsRes?.data || EMPTY;

  const teacherClasses = useMemo(() => {
    if (!isTeacher) return allClasses;
    const staffId = user?.staffId || '';
    return allClasses.filter((c) => Object.values(c.sectionTeachers || {}).includes(staffId));
  }, [allClasses, isTeacher, user]);

  const [tab, setTab] = useState('daily'); // daily | monthly
  const [monthlyView, setMonthlyView] = useState('summary'); // summary | matrix
  const [lowAttOnly, setLowAttOnly] = useState(false);

  const [classId, setClassId] = useState('');
  const [section, setSection] = useState('');
  const [date, setDate] = useState(today);
  const [month, setMonth] = useState(currentMonth);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const [draft, setDraft] = useState({});
  const [sendingRowId, setSendingRowId] = useState(null);
  const [leaveSlipStudent, setLeaveSlipStudent] = useState(null);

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
    { classId, section, status: 'Active', limit: 300 },
    { skip: !classId }
  );
  const students = stdRes?.data || EMPTY;

  const {
    data: attRes,
    isFetching: attFetching,
    refetch: refetchDaily,
  } = useGetStudentAttendanceQuery(
    { date, classId, section },
    { skip: !classId }
  );
  const savedRows = attRes?.data || EMPTY;

  const {
    data: sumRes,
    isFetching: sumFetching,
  } = useGetStudentAttendanceSummaryQuery(
    { month, classId, section },
    { skip: !classId || tab !== 'monthly' }
  );
  const monthlyRows = sumRes?.data || EMPTY;

  const [markAttendance, { isLoading: saving }] = useMarkStudentAttendanceMutation();
  const [sendAlert, { isLoading: sendingBulkAlert }] = useSendAbsentAlertMutation();

  const isPastDateBlocked = isTeacher && date !== today;
  const hasSavedForDate = savedRows.length > 0;

  // Hydrate draft from the selected date's saved records
  useEffect(() => {
    if (attFetching) return;
    const map = {};
    for (const s of students) {
      const existing = savedRows.find((r) => r.studentId === s.id);
      map[s.id] = {
        status: existing?.status || 'Present',
        remarks: existing?.remarks || '',
      };
    }
    setDraft(map);
    setPage(1);
  }, [students, savedRows, date, classId, section, attFetching]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, pageSize, tab, lowAttOnly]);

  const savedMap = useMemo(() => {
    const m = new Map();
    for (const r of savedRows) m.set(r.studentId, r);
    return m;
  }, [savedRows]);

  const summary = useMemo(() => {
    const vals = Object.values(draft);
    const total = vals.length;
    const Present = vals.filter((v) => v.status === 'Present').length;
    const Late = vals.filter((v) => v.status === 'Late').length;
    const Absent = vals.filter((v) => v.status === 'Absent').length;
    const Leave = vals.filter((v) => v.status === 'Leave').length;
    const attending = Present + Late;
    const pct = total ? Math.round((attending / total) * 100) : 0;

    let unsavedCount = 0;
    let pendingSmsCount = 0;
    for (const s of students) {
      const rec = draft[s.id];
      const saved = savedMap.get(s.id);
      if (!saved) {
        unsavedCount++;
      } else if (rec && (saved.status !== rec.status || (saved.remarks || '') !== (rec.remarks || ''))) {
        unsavedCount++;
      }
      if (rec?.status === 'Absent' && (!saved || saved.status !== 'Absent' || !saved.alertSent)) {
        pendingSmsCount++;
      }
    }

    return { total, Present, Late, Absent, Leave, attending, pct, unsavedCount, pendingSmsCount };
  }, [draft, students, savedMap]);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (!matchesSearch(search, s.name, s.fatherName, String(s.rollNo || ''), isTeacher ? '' : s.admissionNo, s.phone)) return false;
      const st = draft[s.id]?.status || 'Present';
      if (statusFilter === 'PRESENT_GROUP') return st === 'Present' || st === 'Late';
      if (statusFilter !== 'ALL' && st !== statusFilter) return false;
      return true;
    });
  }, [students, search, statusFilter, draft]);

  const effectiveSize = pageSize === 'ALL' ? Math.max(1, filteredStudents.length) : pageSize;
  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / effectiveSize));
  const safePage = Math.min(page, totalPages);
  const visibleStudents = useMemo(() => {
    if (pageSize === 'ALL') return filteredStudents;
    const start = (safePage - 1) * effectiveSize;
    return filteredStudents.slice(start, start + effectiveSize);
  }, [filteredStudents, pageSize, safePage, effectiveSize]);

  const filteredMonthlyRows = useMemo(() => {
    return monthlyRows.filter((r) => {
      if (!matchesSearch(search, r.studentName, r.fatherName, String(r.rollNo || ''), isTeacher ? '' : r.admissionNo, r.phone)) return false;
      if (lowAttOnly && (r.total === 0 || r.attendancePct >= 75)) return false;
      return true;
    });
  }, [monthlyRows, search, lowAttOnly]);

  const monthDays = useMemo(() => getMonthDays(month), [month]);

  const handleDateChange = (nextDate) => {
    if (!nextDate) return;
    if (nextDate > today) {
      setDate(today);
      dispatch(pushToast({ type: 'error', message: `Future date (${formatPKDate(nextDate)}) cannot be selected. Showing today (${formatPKDate(today)}).` }));
      return;
    }
    setDate(nextDate);
  };

  const handleMonthChange = (nextMonth) => {
    if (!nextMonth) return;
    if (nextMonth > currentMonth) {
      setMonth(currentMonth);
      dispatch(pushToast({ type: 'error', message: 'Future months cannot be selected.' }));
      return;
    }
    setMonth(nextMonth);
  };

  const setStudentStatus = (studentId, nextStatus) => {
    setDraft((prev) => {
      const cur = prev[studentId] || { status: 'Present', remarks: '' };
      return {
        ...prev,
        [studentId]: { ...cur, status: nextStatus },
      };
    });
  };

  const updateStudentRemarks = (studentId, remarks) => {
    setDraft((prev) => {
      const cur = prev[studentId] || { status: 'Present', remarks: '' };
      return { ...prev, [studentId]: { ...cur, remarks } };
    });
  };

  const markAllPresent = () => {
    const next = {};
    for (const s of students) {
      next[s.id] = {
        status: 'Present',
        remarks: draft[s.id]?.remarks || '',
      };
    }
    setDraft(next);
    dispatch(pushToast({ message: `Marked all ${students.length} student(s) Present in draft. Click Save Attendance to record.` }));
  };

  const saveAllDraft = async () => {
    const records = students.map((s) => ({
      studentId: s.id,
      status: draft[s.id]?.status || 'Present',
      remarks: draft[s.id]?.remarks || '',
    }));
    await markAttendance({ date, classId, section, records }).unwrap();
  };

  const handleSave = async () => {
    if (!students.length) return;
    try {
      await saveAllDraft();
      dispatch(pushToast({ message: `Saved attendance for ${selectedClassObj?.name || 'Class'} (${formatPKDate(date)}).` }));
      refetchDaily();
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not save student attendance.' }));
    }
  };

  const handleBulkAbsentAlert = async () => {
    try {
      if (summary.unsavedCount > 0 && canMark && !isPastDateBlocked) {
        await saveAllDraft();
      }
      const res = await sendAlert({ date, classId, section }).unwrap();
      dispatch(pushToast({ message: `Absent SMS alert sent for ${res.data?.sentCount || 0} student(s).` }));
      refetchDaily();
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not send absent SMS alerts.' }));
    }
  };

  const handleRowSmsAlert = async (student, currentStatus) => {
    setSendingRowId(student.id);
    try {
      const saved = savedMap.get(student.id);
      if ((!saved || saved.status !== currentStatus) && canMark && !isPastDateBlocked) {
        await saveAllDraft();
      }
      await sendAlert({
        date,
        classId,
        section,
        studentId: student.id,
        allowAnyStatus: currentStatus !== 'Absent',
      }).unwrap();
      dispatch(pushToast({ message: `SMS Alert sent to ${student.name}'s guardian (${student.phone || 'logged'}).` }));
      refetchDaily();
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Save attendance first before sending SMS.' }));
    } finally {
      setSendingRowId(null);
    }
  };

  const exportDaily = () => {
    if (!filteredStudents.length) return;
    downloadCSV(
      `daily-attendance-${selectedClassObj?.name || classId}-${date}.csv`,
      filteredStudents.map((s) => {
        const rec = draft[s.id] || {};
        const saved = savedMap.get(s.id);
        return {
          AdmissionNo: s.admissionNo,
          StudentName: s.name,
          FatherName: s.fatherName,
          Phone: s.phone,
          Class: selectedClassObj?.name || classId,
          Section: s.section,
          Date: formatPKDate(date),
          Status: rec.status || 'Present',
          ArrivalTime: saved ? formatTime12h(saved.arrivalTime) : 'Not Saved',
          Remarks: rec.remarks || '',
          SavedOnServer: saved ? 'Yes' : 'No',
          SMSSent: saved?.alertSent ? 'Yes' : 'No',
        };
      })
    );
  };

  const exportMonthly = () => {
    if (!filteredMonthlyRows.length) return;
    downloadCSV(
      `monthly-attendance-${selectedClassObj?.name || classId}-${month}.csv`,
      filteredMonthlyRows.map((r) => ({
        AdmissionNo: r.admissionNo,
        StudentName: r.studentName,
        FatherName: r.fatherName,
        Class: r.className,
        Section: r.section,
        Present: r.Present,
        Late: r.Late || 0,
        Absent: r.Absent,
        Leave: r.Leave,
        MarkedDays: r.total,
        AttendancePct: `${r.attendancePct}%`,
      }))
    );
  };

  const toggleStatusFilter = (target) => {
    setStatusFilter((cur) => (cur === target ? 'ALL' : target));
  };

  const leaveSlipSaved = leaveSlipStudent ? savedMap.get(leaveSlipStudent.id) : null;
  const leaveSlipDraft = leaveSlipStudent ? draft[leaveSlipStudent.id] : null;

  return (
    <div className="space-y-3.5 sm:space-y-4">
      {/* Compact Header — matches Staff & Admission screens */}
      <div className="flex items-center justify-between gap-2.5 no-print">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight truncate">Student Attendance</h1>
          <p className="text-xs text-slate-500 mt-0.5 hidden sm:block">
            {isTeacher
              ? 'Mark daily attendance, view monthly registers, and notify parents for your assigned class'
              : user?.role === ROLE_NAMES.STAFF
              ? 'View and print daily attendance lists and monthly attendance summaries'
              : 'Mark daily attendance, review past dates, print registers, and notify guardians'}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={tab === 'monthly' ? exportMonthly : exportDaily}
            disabled={tab === 'monthly' ? !filteredMonthlyRows.length : !filteredStudents.length}
            title="Export Register"
            aria-label="Export Register"
            className="h-9 px-2.5 sm:px-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50 transition-colors"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Export</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            title={tab === 'monthly' ? 'Print Summary' : 'Print List'}
            aria-label={tab === 'monthly' ? 'Print Summary' : 'Print List'}
            className="h-9 px-2.5 sm:px-3.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 w-full sm:w-auto shadow-sm no-print">
        <button
          type="button"
          onClick={() => setTab('daily')}
          className={`px-3.5 py-2 sm:py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            tab === 'daily' ? 'bg-primary-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" /> Daily Attendance
        </button>
        <button
          type="button"
          onClick={() => setTab('monthly')}
          className={`px-3.5 py-2 sm:py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
            tab === 'monthly' ? 'bg-primary-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" /> Monthly Register
        </button>
      </div>

      {/* Past-Date Read-Only Warning */}
      {tab === 'daily' && isPastDateBlocked && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 no-print">
          Viewing past attendance ({formatPKDate(date)}) in read-only mode. Only Principal or School Admin can edit past dates.
        </div>
      )}

      {/* Sleek Hero KPI Card (Daily Tab — matches Dashboard & StaffScreen) */}
      {tab === 'daily' && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a6560] via-[#0d8a8e] to-[#0a7a7e] text-white shadow-lg no-print">
          <div className="pointer-events-none absolute -top-16 -right-16 w-52 h-52 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-16 w-56 h-56 rounded-full bg-teal-200/10 blur-3xl" />

          <div className="relative px-4 pt-4 pb-3 sm:px-5 sm:pt-5 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest uppercase text-white/65">
                {selectedClassObj?.name || 'Class'}{section ? ` · Sec ${section}` : ''} · {formatPKDate(date)}
              </p>
              <div className="flex items-baseline gap-2.5 mt-1">
                <span className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums leading-none">{summary.pct}%</span>
                <span className="text-xs font-semibold text-white/85 whitespace-nowrap">{summary.attending} / {summary.total} present</span>
              </div>
            </div>
            <div className="shrink-0">
              {attFetching ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 border border-white/15 text-[10px] font-semibold text-white">
                  Loading...
                </span>
              ) : hasSavedForDate ? (
                summary.unsavedCount > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/25 border border-amber-300/40 text-[10px] font-bold text-amber-100 whitespace-nowrap">
                    {summary.unsavedCount} unsaved
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-400/25 border border-emerald-300/35 text-[10px] font-bold text-emerald-50 whitespace-nowrap">
                    <Check className="w-3 h-3" /> Saved
                  </span>
                )
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 border border-white/20 text-[10px] font-semibold text-white/95 whitespace-nowrap">
                  Not Marked
                </span>
              )}
            </div>
          </div>

          <div className="relative mx-4 sm:mx-5 border-t border-white/10" />

          <div className="relative grid grid-cols-4 divide-x divide-white/10">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`text-left px-3 py-2.5 sm:px-4 sm:py-3 transition-colors cursor-pointer ${
                statusFilter === 'ALL' ? 'bg-white/15' : 'hover:bg-white/5'
              }`}
            >
              <div className="text-[10px] font-semibold text-white/65 uppercase tracking-wide">Total</div>
              <div className="text-base sm:text-lg font-bold tabular-nums leading-tight mt-0.5">{summary.total}</div>
            </button>

            <button
              type="button"
              onClick={() => toggleStatusFilter('PRESENT_GROUP')}
              className={`text-left px-3 py-2.5 sm:px-4 sm:py-3 transition-colors cursor-pointer ${
                statusFilter === 'PRESENT_GROUP' ? 'bg-white/15' : 'hover:bg-white/5'
              }`}
            >
              <div className="text-[10px] font-semibold text-emerald-200 uppercase tracking-wide">Present</div>
              <div className="text-base sm:text-lg font-bold tabular-nums leading-tight mt-0.5">{summary.attending}</div>
            </button>

            <button
              type="button"
              onClick={() => toggleStatusFilter('Absent')}
              className={`text-left px-3 py-2.5 sm:px-4 sm:py-3 transition-colors cursor-pointer ${
                statusFilter === 'Absent' ? 'bg-white/15' : 'hover:bg-white/5'
              }`}
            >
              <div className="text-[10px] font-semibold text-rose-200 uppercase tracking-wide">Absent</div>
              <div className="text-base sm:text-lg font-bold tabular-nums leading-tight mt-0.5">{summary.Absent}</div>
            </button>

            <button
              type="button"
              onClick={() => toggleStatusFilter('Leave')}
              className={`text-left px-3 py-2.5 sm:px-4 sm:py-3 transition-colors cursor-pointer ${
                statusFilter === 'Leave' ? 'bg-white/15' : 'hover:bg-white/5'
              }`}
            >
              <div className="text-[10px] font-semibold text-amber-200 uppercase tracking-wide">Leave</div>
              <div className="text-base sm:text-lg font-bold tabular-nums leading-tight mt-0.5">{summary.Leave}</div>
            </button>
          </div>
        </div>
      )}

      {/* Compact Filter & Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-sm space-y-2.5 no-print">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:flex lg:flex-wrap lg:items-end gap-2 sm:gap-2.5">
          <div className="min-w-0">
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Class</label>
            <select
              value={classId}
              onChange={(e) => {
                setClassId(e.target.value);
                setSection('');
              }}
              className="w-full lg:w-auto lg:min-w-[135px] px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-medium bg-white"
            >
              {teacherClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Section</label>
            <select
              value={section}
              onChange={(e) => setSection(e.target.value)}
              className="w-full lg:w-auto lg:min-w-[120px] px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-medium bg-white"
            >
              <option value="">All Sections</option>
              {sections.map((sec) => (
                <option key={sec} value={sec}>
                  Section {sec}
                </option>
              ))}
            </select>
          </div>

          {tab === 'daily' ? (
            <div className="col-span-2 sm:col-span-1 min-w-0">
              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Date (PKT)</label>
              <input
                type="date"
                value={date}
                max={today}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full lg:w-auto px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-medium bg-white"
              />
            </div>
          ) : (
            <div className="col-span-2 sm:col-span-1 min-w-0">
              <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Month</label>
              <input
                type="month"
                value={month}
                max={currentMonth}
                onChange={(e) => handleMonthChange(e.target.value)}
                className="w-full lg:w-auto px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-medium bg-white"
              />
            </div>
          )}

          <div className="col-span-2 sm:col-span-1 lg:flex-1 lg:min-w-[200px] min-w-0">
            <label className="hidden sm:block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Search</label>
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={isTeacher ? 'Search name, roll no, father...' : 'Search name, roll, adm no...'}
            />
          </div>
        </div>

        {tab === 'monthly' && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <div className="inline-flex rounded-xl border border-slate-200 overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => setMonthlyView('summary')}
                className={`px-3 py-1.5 text-xs font-semibold flex items-center gap-1 ${
                  monthlyView === 'summary' ? 'bg-primary-50 text-primary-700' : 'bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <List className="w-3.5 h-3.5" /> Summary
              </button>
              <button
                type="button"
                onClick={() => setMonthlyView('matrix')}
                className={`px-3 py-1.5 text-xs font-semibold flex items-center gap-1 border-l border-slate-200 ${
                  monthlyView === 'matrix' ? 'bg-primary-50 text-primary-700' : 'bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" /> Day Grid
              </button>
            </div>
            <button
              type="button"
              onClick={() => setLowAttOnly((v) => !v)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors ${
                lowAttOnly
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" /> Below 75%
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: DAILY ATTENDANCE */}
      {tab === 'daily' && (
        <>

          {/* Quick Status Filter Pills + Daily Marking Actions */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3 sm:px-3.5 sm:py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 shadow-sm no-print">
            <div className="flex items-center gap-1.5 text-[11px] overflow-x-auto hide-scroll pb-0.5 lg:pb-0">
              <span className="text-slate-400 font-semibold mr-0.5 shrink-0">Filter:</span>
              {[
                { id: 'ALL', label: `All (${summary.total})` },
                { id: 'Present', label: `Present (${summary.Present})` },
                { id: 'Late', label: `Late (${summary.Late})` },
                { id: 'Absent', label: `Absent (${summary.Absent})` },
                { id: 'Leave', label: `Leave (${summary.Leave})` },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className={`px-2.5 py-1.5 sm:py-1 rounded-full font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === pill.id
                      ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {canMark && !isPastDateBlocked && (
              <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
                <button
                  type="button"
                  onClick={markAllPresent}
                  disabled={!students.length}
                  className="flex-1 sm:flex-none h-9 sm:h-8 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl sm:rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                >
                  <UserCheck className="w-3.5 h-3.5 shrink-0" /> Mark All Present
                </button>
                {summary.Absent > 0 && (
                  <button
                    type="button"
                    disabled={sendingBulkAlert}
                    onClick={handleBulkAbsentAlert}
                    className="flex-1 sm:flex-none h-9 sm:h-8 px-3 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl sm:rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Bell className="w-3.5 h-3.5 shrink-0" />
                    {sendingBulkAlert ? 'Sending...' : `Absent SMS (${summary.Absent})`}
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving || !students.length}
                  onClick={handleSave}
                  className="flex-1 sm:flex-none h-9 sm:h-8 px-3.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl sm:rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50 whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5 shrink-0" />
                  {saving ? 'Saving...' : 'Save Attendance'}
                  {summary.unsavedCount > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.5 bg-white/20 rounded-full text-[10px] font-bold">
                      {summary.unsavedCount}
                    </span>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Daily Attendance: Mobile Touch Cards + Desktop Table (Screen Only) */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm no-print">
            {/* Mobile / Small Tablet Cards — all status buttons immediately visible without sideways scrolling */}
            <div className="md:hidden divide-y divide-slate-100">
              {visibleStudents.length === 0 ? (
                <div className="px-4 py-10 text-center text-slate-400 text-xs">
                  {students.length === 0
                    ? 'No active students found in this class/section.'
                    : 'No students match your current search or status filter.'}
                </div>
              ) : (
                visibleStudents.map((s) => {
                  const rec = draft[s.id] || { status: 'Present', remarks: '' };
                  const saved = savedMap.get(s.id);
                  const isModified =
                    !saved ||
                    saved.status !== rec.status ||
                    (saved.remarks || '') !== (rec.remarks || '');
                  const quickList = QUICK_REMARKS[rec.status] || [];
                  const isRowSending = sendingRowId === s.id;

                  return (
                    <div key={s.id} className="p-3.5 space-y-2.5">
                      {/* Student identity row */}
                      <div className="flex items-start gap-2.5">
                        <StudentAvatar student={s} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-slate-900 truncate">{s.name}</span>
                            {saved && !isModified && (
                              <span className="text-[9px] px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded-full font-semibold shrink-0">
                                Saved
                              </span>
                            )}
                            {saved && isModified && (
                              <span className="text-[9px] px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded-full font-semibold shrink-0">
                                Edited
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
                            {!isTeacher && <span className="font-mono font-semibold text-primary-700">{s.admissionNo}</span>}
                            <span className="font-mono font-semibold text-slate-700">Roll #{s.rollNo ?? '—'}</span>
                            <span className="text-slate-300">·</span>
                            <span>Sec {s.section}</span>
                            {s.fatherName && (
                              <>
                                <span className="text-slate-300">·</span>
                                <span className="truncate max-w-[140px]">{s.fatherName}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Full-width 4-button status selector */}
                      <div className="grid grid-cols-4 gap-1.5">
                        {STATUS_OPTIONS.map((opt) => {
                          const active = rec.status === opt.code;
                          return (
                            <button
                              key={opt.code}
                              type="button"
                              disabled={!canMark || isPastDateBlocked}
                              onClick={() => setStudentStatus(s.id, opt.code)}
                              className={`min-h-[38px] px-1 rounded-xl border text-[11px] font-bold transition-all active:scale-95 disabled:opacity-60 ${
                                active ? opt.active + ' shadow-xs' : opt.idle
                              }`}
                            >
                              {opt.code}
                            </button>
                          );
                        })}
                      </div>

                      {/* Remarks + SMS / Leave Slip action */}
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          list={`rem_mob_${s.id}`}
                          disabled={!canMark || isPastDateBlocked}
                          placeholder={quickList[0] || 'Optional remark...'}
                          value={rec.remarks}
                          onChange={(e) => updateStudentRemarks(s.id, e.target.value)}
                          className="flex-1 min-w-0 px-2.5 py-2 border border-slate-200 rounded-xl text-[11px] bg-slate-50/70 focus:bg-white disabled:bg-slate-50"
                        />
                        <datalist id={`rem_mob_${s.id}`}>
                          {quickList.map((txt) => (
                            <option key={txt} value={txt} />
                          ))}
                        </datalist>
                        {rec.status === 'Leave' ? (
                          <button
                            type="button"
                            onClick={() => setLeaveSlipStudent(s)}
                            className="h-[34px] px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                          >
                            <FileText className="w-3.5 h-3.5" /> Slip
                          </button>
                        ) : rec.status === 'Absent' ? (
                          <button
                            type="button"
                            disabled={isRowSending || (!saved && (!canMark || isPastDateBlocked))}
                            onClick={() => handleRowSmsAlert(s, 'Absent')}
                            className={`h-[34px] px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50 shrink-0 whitespace-nowrap ${
                              saved?.alertSent
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-amber-500 text-white border-amber-500 shadow-xs'
                            }`}
                          >
                            {saved?.alertSent ? <><Check className="w-3 h-3" /> Sent</> : <><MessageSquare className="w-3 h-3" /> {isRowSending ? '...' : 'SMS'}</>}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isRowSending || (!saved && (!canMark || isPastDateBlocked))}
                            onClick={() => handleRowSmsAlert(s, rec.status)}
                            className={`h-[34px] px-2.5 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50 shrink-0 whitespace-nowrap ${
                              saved?.alertSent
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-white text-slate-600 border-slate-200'
                            }`}
                          >
                            {saved?.alertSent ? <><Check className="w-3 h-3" /> Sent</> : <><MessageSquare className="w-3 h-3" /> Alert</>}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="px-2.5 py-2.5 text-left">{isTeacher ? 'Roll No' : 'Adm / Roll'}</th>
                    <th className="px-2.5 py-2.5 text-left">Student</th>
                    <th className="px-2.5 py-2.5 text-left">Father Name</th>
                    <th className="px-2 py-2.5 text-left">Sec</th>
                    <th className="px-2.5 py-2.5 text-left">Attendance Status</th>
                    <th className="px-2 py-2.5 text-left">Arrival Time</th>
                    <th className="px-2.5 py-2.5 text-left">Remarks</th>
                    <th className="px-2.5 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleStudents.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400 text-xs">
                        {students.length === 0
                          ? 'No active students found in this class/section.'
                          : 'No students match your current search or status filter.'}
                      </td>
                    </tr>
                  ) : (
                    visibleStudents.map((s) => {
                      const rec = draft[s.id] || { status: 'Present', remarks: '' };
                      const saved = savedMap.get(s.id);
                      const isModified =
                        !saved ||
                        saved.status !== rec.status ||
                        (saved.remarks || '') !== (rec.remarks || '');
                      const arrivalDisplay = resolveSavedArrival(saved);
                      const quickList = QUICK_REMARKS[rec.status] || [];
                      const isRowSending = sendingRowId === s.id;

                      return (
                        <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-2.5 py-2 font-mono font-semibold text-slate-700 whitespace-nowrap">
                            {isTeacher ? (
                              <div>#{s.rollNo ?? '—'}</div>
                            ) : (
                              <>
                                <div className="text-primary-700">{s.admissionNo}</div>
                                <div className="text-[9.5px] font-bold text-slate-500">Roll #{s.rollNo ?? '—'}</div>
                              </>
                            )}
                          </td>
                          <td className="px-2.5 py-2">
                            <div className="flex items-center gap-2">
                              <StudentAvatar student={s} />
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 flex items-center gap-1 leading-tight">
                                  <span className="truncate max-w-[130px]" title={s.name}>{s.name}</span>
                                  {saved && !isModified && (
                                    <span className="text-[9px] px-1 py-0.5 bg-slate-100 text-slate-500 rounded font-medium shrink-0">
                                      Saved
                                    </span>
                                  )}
                                  {saved && isModified && (
                                    <span className="text-[9px] px-1 py-0.5 bg-amber-100 text-amber-800 rounded font-medium shrink-0">
                                      Edited
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-2.5 py-2">
                            <div className="text-slate-700 font-medium truncate max-w-[125px]" title={s.fatherName}>
                              {s.fatherName || '—'}
                            </div>
                            {s.phone && <div className="text-[10px] text-slate-400 font-mono leading-tight">{s.phone}</div>}
                          </td>
                          <td className="px-2 py-2 text-slate-600 whitespace-nowrap">Sec {s.section}</td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <div className="inline-flex gap-1">
                              {STATUS_OPTIONS.map((opt) => {
                                const active = rec.status === opt.code;
                                return (
                                  <button
                                    key={opt.code}
                                    type="button"
                                    disabled={!canMark || isPastDateBlocked}
                                    onClick={() => setStudentStatus(s.id, opt.code)}
                                    className={`px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                                      active ? opt.active : opt.idle
                                    }`}
                                  >
                                    {opt.code}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                          <td className="px-2 py-2 whitespace-nowrap font-mono text-slate-700">
                            {saved && (saved.status === 'Present' || saved.status === 'Late') ? (
                              <span title={saved.markedAt ? `Recorded at ${saved.markedAt}` : 'Saved arrival time'}>
                                {arrivalDisplay}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2">
                            <input
                              type="text"
                              list={`rem_${s.id}`}
                              disabled={!canMark || isPastDateBlocked}
                              placeholder={quickList[0] || 'Optional note...'}
                              value={rec.remarks}
                              onChange={(e) => updateStudentRemarks(s.id, e.target.value)}
                              className="w-full min-w-[110px] max-w-[145px] px-2 py-1 border border-slate-200 rounded-md text-[11px] disabled:bg-slate-50"
                            />
                            <datalist id={`rem_${s.id}`}>
                              {quickList.map((txt) => (
                                <option key={txt} value={txt} />
                              ))}
                            </datalist>
                          </td>
                          <td className="px-2.5 py-2 text-right whitespace-nowrap">
                            {rec.status === 'Leave' ? (
                              <button
                                type="button"
                                onClick={() => setLeaveSlipStudent(s)}
                                className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <FileText className="w-3 h-3" /> Leave Slip
                              </button>
                            ) : rec.status === 'Absent' ? (
                              <button
                                type="button"
                                disabled={isRowSending || (!saved && (!canMark || isPastDateBlocked))}
                                onClick={() => handleRowSmsAlert(s, 'Absent')}
                                title={saved?.alertSent ? 'Absent SMS sent — click to resend' : 'Send absent SMS alert to guardian'}
                                className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50 ${
                                  saved?.alertSent
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                    : 'bg-amber-500 text-white border-amber-500 hover:bg-amber-600 shadow-sm'
                                }`}
                              >
                                {saved?.alertSent ? (
                                  <>
                                    <Check className="w-3 h-3" /> Sent
                                  </>
                                ) : (
                                  <>
                                    <MessageSquare className="w-3 h-3" /> {isRowSending ? 'Sending...' : 'Send SMS'}
                                  </>
                                )}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isRowSending || (!saved && (!canMark || isPastDateBlocked))}
                                onClick={() => handleRowSmsAlert(s, rec.status)}
                                title={saved?.alertSent ? 'SMS alert sent — click to resend' : 'Send attendance SMS alert to guardian'}
                                className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50 ${
                                  saved?.alertSent
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                }`}
                              >
                                {saved?.alertSent ? (
                                  <>
                                    <Check className="w-3 h-3" /> Sent
                                  </>
                                ) : (
                                  <>
                                    <MessageSquare className="w-3 h-3" /> {isRowSending ? 'Sending...' : 'SMS Alert'}
                                  </>
                                )}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <span>
                  Showing{' '}
                  <strong className="text-slate-800">
                    {filteredStudents.length === 0 ? 0 : (safePage - 1) * effectiveSize + 1}–
                    {Math.min(safePage * effectiveSize, filteredStudents.length)}
                  </strong>{' '}
                  of <strong className="text-slate-800">{filteredStudents.length}</strong> student(s)
                  {filteredStudents.length !== students.length ? ` (filtered from ${students.length})` : ''}
                </span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
                  className="px-2 py-1 border border-slate-200 rounded-md bg-white text-[11px] font-medium"
                >
                  <option value={15}>15 / page</option>
                  <option value={25}>25 / page</option>
                  <option value={50}>50 / page</option>
                  <option value="ALL">All</option>
                </select>
              </div>

              {pageSize !== 'ALL' && totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage(1)}
                    className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronsLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2.5 text-[11px] font-semibold text-slate-700">
                    Page {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage(totalPages)}
                    className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronsRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Dedicated Printable Daily Attendance List (Print Only — Clean Full-Width A4 List) */}
          <div className="hidden print:block print-sheet bg-white rounded-lg p-4">
            <div className="flex items-start justify-between border-b border-slate-300 pb-3 mb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">{school.schoolName || 'My School'}</h2>
                <div className="text-xs font-semibold text-slate-700">
                  Daily Student Attendance Register — {selectedClassObj?.name || 'Class'}{' '}
                  {section ? `(Section ${section})` : '(All Sections)'}
                </div>
                {school.city && <div className="text-[10px] text-slate-500">{school.city}</div>}
              </div>
              <div className="text-right text-[11px] text-slate-700">
                <div><strong>Date:</strong> {formatPKDateFriendly(date)}</div>
                <div>
                  <strong>Rate:</strong> {summary.pct}% ({summary.attending}/{summary.total})
                </div>
                <div className="text-[10px] text-slate-500">
                  Present: {summary.Present} · Late: {summary.Late} · Absent: {summary.Absent} · Leave: {summary.Leave}
                </div>
              </div>
            </div>

            <table className="w-full border-collapse border border-slate-300 text-[10px]">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="border border-slate-300 px-2 py-1.5 text-left">#</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">{isTeacher ? 'Roll No' : 'Adm No'}</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Student Name</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Father Name</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Sec</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Status</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Arrival Time</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Remarks</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((s, idx) => {
                  const rec = draft[s.id] || { status: 'Present', remarks: '' };
                  const saved = savedMap.get(s.id);
                  const arrival = resolveSavedArrival(saved);
                  return (
                    <tr key={s.id}>
                      <td className="border border-slate-300 px-2 py-1">{idx + 1}</td>
                      <td className="border border-slate-300 px-2 py-1 font-mono">{isTeacher ? (s.rollNo ?? '—') : s.admissionNo}</td>
                      <td className="border border-slate-300 px-2 py-1 font-semibold">{s.name}</td>
                      <td className="border border-slate-300 px-2 py-1">{s.fatherName || '—'}</td>
                      <td className="border border-slate-300 px-2 py-1">{s.section}</td>
                      <td className="border border-slate-300 px-2 py-1 font-semibold">
                        {saved ? rec.status : `${rec.status} (Draft)`}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 font-mono">{arrival}</td>
                      <td className="border border-slate-300 px-2 py-1">{rec.remarks || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* TAB 2: MONTHLY REGISTER */}
      {tab === 'monthly' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm print-sheet">
          {/* Print Header for Monthly Summary */}
          <div className="hidden print:flex items-start justify-between border-b border-slate-300 p-4 mb-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">{school.schoolName || 'My School'}</h2>
              <div className="text-xs font-semibold text-slate-700">
                Monthly Attendance Summary — {selectedClassObj?.name || 'Class'}{' '}
                {section ? `(Section ${section})` : '(All Sections)'} · {month}
              </div>
            </div>
            <div className="text-right text-[11px] text-slate-600">
              <div><strong>Students:</strong> {filteredMonthlyRows.length}</div>
              <div><strong>Printed:</strong> {formatPKDate(today)}</div>
            </div>
          </div>

          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="text-xs font-bold text-slate-800">
              Monthly Attendance Register — {selectedClassObj?.name || 'Class'}{' '}
              {section ? `(Sec ${section})` : ''} · {month}
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              {sumFetching && <span>Refreshing...</span>}
              <span>{filteredMonthlyRows.length} student(s)</span>
              <span className="hidden sm:inline">
                Legend: <strong className="text-emerald-700">P</strong> Present ·{' '}
                <strong className="text-amber-700">Lt</strong> Late ·{' '}
                <strong className="text-rose-700">A</strong> Absent ·{' '}
                <strong className="text-sky-700">Lv</strong> Leave
              </span>
            </div>
          </div>

          {monthlyView === 'summary' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] tracking-wide">
                  <tr>
                    <th className="px-2.5 py-2.5 text-left whitespace-nowrap">{isTeacher ? 'Roll No' : 'Adm / Roll'}</th>
                    <th className="px-2.5 py-2.5 text-left">Student Name</th>
                    <th className="px-2.5 py-2.5 text-left">Father Name</th>
                    <th className="px-2.5 py-2.5 text-left whitespace-nowrap">Section</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Present</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Late</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Absent</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Leave</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Days</th>
                    <th className="px-2.5 py-2.5 text-right whitespace-nowrap">Rate %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMonthlyRows.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                        No matching attendance records for this month.
                      </td>
                    </tr>
                  ) : (
                    filteredMonthlyRows.map((r) => (
                      <tr key={r.studentId} className="hover:bg-slate-50/70">
                        <td className="px-2.5 py-2 font-mono font-semibold text-slate-700 whitespace-nowrap">
                          {isTeacher ? (
                            <div>#{r.rollNo ?? '—'}</div>
                          ) : (
                            <>
                              <div className="text-primary-700">{r.admissionNo}</div>
                              <div className="text-[9.5px] font-bold text-slate-500">Roll #{r.rollNo ?? '—'}</div>
                            </>
                          )}
                        </td>
                        <td className="px-2.5 py-2 font-semibold text-slate-900 max-w-[160px] truncate" title={r.studentName}>{r.studentName}</td>
                        <td className="px-2.5 py-2 text-slate-600 max-w-[150px] truncate" title={r.fatherName || ''}>{r.fatherName || '—'}</td>
                        <td className="px-2.5 py-2 text-slate-600 whitespace-nowrap">Sec {r.section}</td>
                        <td className="px-2 py-2 text-center font-semibold text-emerald-700">{r.Present}</td>
                        <td className="px-2 py-2 text-center font-semibold text-amber-700">{r.Late || 0}</td>
                        <td className="px-2 py-2 text-center font-semibold text-rose-700">{r.Absent}</td>
                        <td className="px-2 py-2 text-center font-semibold text-sky-700">{r.Leave}</td>
                        <td className="px-2 py-2 text-center text-slate-600">{r.total}</td>
                        <td className="px-2.5 py-2 text-right font-bold whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] ${
                              r.total === 0
                                ? 'bg-slate-100 text-slate-500'
                                : r.attendancePct >= 75
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {r.total ? `${r.attendancePct}%` : '—'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto thin-scroll">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-2 sm:px-3 py-2.5 text-left sticky left-0 bg-slate-50 z-10 min-w-[120px] sm:min-w-[160px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">Student</th>
                    {monthDays.map((d) => (
                      <th
                        key={d.iso}
                        className={`px-1 py-2 text-center min-w-[24px] ${
                          d.isSunday ? 'bg-slate-100 text-slate-400' : ''
                        }`}
                      >
                        {d.dayNum}
                      </th>
                    ))}
                    <th className="px-3 py-2.5 text-right">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMonthlyRows.length === 0 ? (
                    <tr>
                      <td colSpan={monthDays.length + 2} className="px-4 py-8 text-center text-slate-400">
                        No matching attendance records for this month.
                      </td>
                    </tr>
                  ) : (
                    filteredMonthlyRows.map((r) => (
                      <tr key={r.studentId} className="hover:bg-slate-50/70">
                        <td className="px-2 sm:px-3 py-2 sticky left-0 bg-white z-10 border-r border-slate-100 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                          <div className="font-semibold text-slate-900 truncate max-w-[110px] sm:max-w-[145px]">{r.studentName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{isTeacher ? `Roll #${r.rollNo ?? '—'}` : `${r.admissionNo} · Roll #${r.rollNo ?? '—'}`}</div>
                        </td>
                        {monthDays.map((d) => {
                          const st = r.daily?.[d.iso];
                          const detail = r.dailyDetails?.[d.iso];
                          const cellStyle =
                            st === 'Present'
                              ? 'bg-emerald-50 text-emerald-700 font-bold'
                              : st === 'Late'
                              ? 'bg-amber-50 text-amber-700 font-bold'
                              : st === 'Absent'
                              ? 'bg-rose-50 text-rose-700 font-bold'
                              : st === 'Leave'
                              ? 'bg-sky-50 text-sky-700 font-bold'
                              : d.isSunday
                              ? 'bg-slate-50 text-slate-300'
                              : 'text-slate-300';
                          const code =
                            st === 'Present' ? 'P' : st === 'Late' ? 'Lt' : st === 'Absent' ? 'A' : st === 'Leave' ? 'Lv' : '·';
                          return (
                            <td
                              key={d.iso}
                              title={
                                st
                                  ? `${formatPKDate(d.iso)}: ${st}${detail?.arrivalTime ? ` (${formatTime12h(detail.arrivalTime)})` : ''}${detail?.remarks ? ` — ${detail.remarks}` : ''}`
                                  : formatPKDate(d.iso)
                              }
                              className={`px-1 py-2 text-center border-l border-slate-50 ${cellStyle}`}
                            >
                              {code}
                            </td>
                          );
                        })}
                        <td className="px-3 py-2 text-right font-bold">
                          {r.total ? `${r.attendancePct}%` : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Leave Slip Modal */}
      <Modal
        open={Boolean(leaveSlipStudent)}
        onClose={() => setLeaveSlipStudent(null)}
        title="Student Leave Slip"
        maxWidth="max-w-md"
      >
        {leaveSlipStudent && (
          <div className="space-y-4 text-xs">
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/70 space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div>
                  <div className="font-bold text-slate-900">{school.schoolName || 'My School'}</div>
                  <div className="text-[10px] text-slate-500">Student Leave Verification Slip</div>
                </div>
                <Badge label="Leave" />
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <div className="text-[10px] text-slate-400">Student Name</div>
                  <div className="font-semibold text-slate-900">{leaveSlipStudent.name}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Admission No</div>
                  <div className="font-mono font-semibold text-slate-800">{leaveSlipStudent.admissionNo}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Class / Section</div>
                  <div className="font-medium text-slate-700">
                    {selectedClassObj?.name || 'Class'} · Sec {leaveSlipStudent.section}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">Leave Date</div>
                  <div className="font-mono font-semibold text-slate-800">{formatPKDate(date)}</div>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">Reason / Remarks</div>
                <div className="font-medium text-slate-800 mt-0.5">
                  {leaveSlipDraft?.remarks || leaveSlipSaved?.remarks || 'Approved Leave'}
                </div>
              </div>
              {leaveSlipSaved?.markedByName && (
                <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-200">
                  Recorded by {leaveSlipSaved.markedByName} ({leaveSlipSaved.markedAt || ''})
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => handleRowSmsAlert(leaveSlipStudent, 'Leave')}
                className="px-3 py-2 bg-primary-50 hover:bg-primary-100 text-primary-700 border border-primary-200 rounded-lg font-semibold flex items-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5" /> Send SMS Alert
              </button>
              <button
                type="button"
                onClick={() => setLeaveSlipStudent(null)}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
