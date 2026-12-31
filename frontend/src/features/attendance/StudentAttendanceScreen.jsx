import { useEffect, useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  LayoutGrid,
  List,
  Printer,
  Save,
  SlidersHorizontal,
  UserCheck,
} from 'lucide-react';
import {
  useGetClassesQuery,
  useGetSettingsQuery,
  useGetStudentAttendanceQuery,
  useGetStudentAttendanceSummaryQuery,
  useGetStudentsQuery,
  useMarkStudentAttendanceMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import SearchInput from '../../components/ui/SearchInput.jsx';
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
    active: 'bg-primary-600 text-white border-primary-600 shadow-xs',
    idle: 'bg-white text-slate-600 border-slate-200 hover:bg-primary-50 hover:text-primary-700',
  },
  {
    code: 'Absent',
    active: 'bg-rose-600 text-white border-rose-600 shadow-xs',
    idle: 'bg-white text-slate-600 border-slate-200 hover:bg-rose-50 hover:text-rose-700',
  },
  {
    code: 'Late',
    active: 'bg-amber-500 text-white border-amber-500 shadow-xs',
    idle: 'bg-white text-slate-600 border-slate-200 hover:bg-amber-50 hover:text-amber-700',
  },
  {
    code: 'Leave',
    active: 'bg-sky-600 text-white border-sky-600 shadow-xs',
    idle: 'bg-white text-slate-600 border-slate-200 hover:bg-sky-50 hover:text-sky-700',
  },
];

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

function karachiNowHM() {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

function resolveArrivalDisplay(rec, saved) {
  const activeStatus = rec?.status || saved?.status || '';
  if (activeStatus !== 'Present' && activeStatus !== 'Late') return '—';
  const raw = rec?.arrivalTime || saved?.arrivalTime || saved?.markedAt || saved?.updatedAt || '';
  return formatTime12h(raw);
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

function formatMonthLabel(monthStr) {
  const [y, m] = String(monthStr || '').split('-').map(Number);
  if (!y || !m) return monthStr;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function StudentAvatar({ student, name }) {
  const displayName = student?.name || name || 'S';
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

  if (student?.photoUrl) {
    return (
      <img
        src={student.photoUrl}
        alt={displayName}
        className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
      />
    );
  }
  return (
    <div className="w-8 h-8 rounded-full bg-primary-50 border border-primary-200 text-primary-700 font-bold text-[10px] flex items-center justify-center shrink-0">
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
  const [showFilters, setShowFilters] = useState(false);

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

  const isPastDateBlocked = isTeacher && date !== today;
  const hasSavedForDate = savedRows.length > 0;

  // Hydrate draft from the selected date's saved records (unmarked students start blank!)
  useEffect(() => {
    if (attFetching) return;
    const map = {};
    for (const s of students) {
      const existing = savedRows.find((r) => r.studentId === s.id);
      if (existing) {
        const isAtt = existing.status === 'Present' || existing.status === 'Late';
        map[s.id] = {
          status: existing.status,
          arrivalTime: isAtt ? (existing.arrivalTime || '') : '',
        };
      } else {
        map[s.id] = { status: '', arrivalTime: '' };
      }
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
    const Unmarked = vals.filter((v) => !v.status).length;
    const marked = total - Unmarked;
    const attending = Present + Late;
    const pct = marked ? Math.round((attending / marked) * 100) : 0;

    let unsavedCount = 0;
    for (const s of students) {
      const rec = draft[s.id];
      const saved = savedMap.get(s.id);
      if (!rec?.status) continue; // unmarked student is not a pending save
      if (!saved || saved.status !== rec.status) {
        unsavedCount++;
      } else if ((rec.status === 'Present' || rec.status === 'Late') && rec.arrivalTime && saved.arrivalTime && rec.arrivalTime !== saved.arrivalTime) {
        unsavedCount++;
      }
    }

    return { total, marked, Unmarked, Present, Late, Absent, Leave, attending, pct, unsavedCount };
  }, [draft, students, savedMap]);

  const monthlySummary = useMemo(() => {
    const totalStudents = monthlyRows.length;
    const withData = monthlyRows.filter((r) => r.total > 0);
    const avgPct = withData.length
      ? Math.round(withData.reduce((s, r) => s + r.attendancePct, 0) / withData.length)
      : 0;
    const below75 = withData.filter((r) => r.attendancePct < 75).length;
    const maxDays = monthlyRows.reduce((m, r) => Math.max(m, r.total || 0), 0);
    const perfect = withData.filter((r) => r.attendancePct === 100).length;
    return { totalStudents, avgPct, below75, maxDays, perfect };
  }, [monthlyRows]);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (!matchesSearch(search, s.name, s.fatherName, String(s.rollNo || ''), isTeacher ? '' : s.admissionNo, s.phone)) return false;
      const st = draft[s.id]?.status || '';
      if (statusFilter === 'PRESENT_GROUP') return st === 'Present' || st === 'Late';
      if (statusFilter === 'UNMARKED') return !st;
      if (statusFilter !== 'ALL' && st !== statusFilter) return false;
      return true;
    });
  }, [students, search, statusFilter, draft, isTeacher]);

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
  }, [monthlyRows, search, lowAttOnly, isTeacher]);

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
      const cur = prev[studentId] || { status: '', arrivalTime: '' };
      const isAtt = nextStatus === 'Present' || nextStatus === 'Late';
      // Capture exact tap/click time when marking Present or Late
      const nextArrival = isAtt
        ? (cur.status === nextStatus && cur.arrivalTime ? cur.arrivalTime : karachiNowHM())
        : '';
      return {
        ...prev,
        [studentId]: { status: nextStatus, arrivalTime: nextArrival },
      };
    });
  };

  const markAllPresent = () => {
    const nowHM = karachiNowHM();
    setDraft((prev) => {
      const next = {};
      for (const s of students) {
        const cur = prev[s.id];
        const keepTime = (cur?.status === 'Present' || cur?.status === 'Late') && cur?.arrivalTime;
        next[s.id] = {
          status: 'Present',
          arrivalTime: keepTime ? cur.arrivalTime : nowHM,
        };
      }
      return next;
    });
    dispatch(pushToast({ message: `Marked all ${students.length} student(s) Present at ${formatTime12h(nowHM)}. Click Save Attendance to record.` }));
  };

  const handleSave = async () => {
    if (!students.length) return;
    const records = students
      .map((s) => {
        const rec = draft[s.id];
        if (!rec?.status) return null;
        const isAtt = rec.status === 'Present' || rec.status === 'Late';
        return {
          studentId: s.id,
          status: rec.status,
          arrivalTime: isAtt ? (rec.arrivalTime || karachiNowHM()) : '',
        };
      })
      .filter(Boolean);

    if (!records.length) {
      dispatch(pushToast({ type: 'error', message: 'Please mark at least one student before saving.' }));
      return;
    }

    try {
      await markAttendance({ date, classId, section, records }).unwrap();
      dispatch(pushToast({ message: `Saved attendance for ${records.length} student(s) (${formatPKDate(date)}).` }));
      refetchDaily();
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not save student attendance.' }));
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
          RollNo: s.rollNo ?? '',
          StudentName: s.name,
          FatherName: s.fatherName,
          Phone: s.phone,
          Class: selectedClassObj?.name || classId,
          Section: s.section,
          Date: formatPKDate(date),
          Status: rec.status || 'Unmarked',
          ArrivalTime: rec.status ? resolveArrivalDisplay(rec, saved) : '—',
          SavedOnServer: saved ? 'Yes' : 'No',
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
        RollNo: r.rollNo ?? '',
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

  return (
    <div className="space-y-3">
      {/* Compact Header — Title + Tabs + Export / Print */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5 no-print">
        <div className="flex items-center justify-between gap-2.5 min-w-0">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight truncate">Student Attendance</h1>
            <p className="text-[11px] text-slate-500 hidden sm:block truncate">
              {isTeacher
                ? 'Mark daily attendance and review monthly registers for your class'
                : user?.role === ROLE_NAMES.STAFF
                ? 'View and print daily and monthly student attendance'
                : 'Mark daily attendance, review past dates, and print registers'}
            </p>
          </div>
          {/* Compact actions (below xl) */}
          <div className="flex xl:hidden items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={tab === 'monthly' ? exportMonthly : exportDaily}
              disabled={tab === 'monthly' ? !filteredMonthlyRows.length : !filteredStudents.length}
              title="Export CSV"
              aria-label="Export CSV"
              className="h-9 px-2.5 sm:px-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Mode Tabs */}
          <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 w-full sm:w-auto shadow-xs">
            <button
              type="button"
              onClick={() => setTab('daily')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'daily' ? 'bg-primary-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" /> Daily
            </button>
            <button
              type="button"
              onClick={() => setTab('monthly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'monthly' ? 'bg-primary-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" /> Monthly Register
            </button>
          </div>

          {/* Wide desktop actions (xl+) */}
          <div className="hidden xl:flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={tab === 'monthly' ? exportMonthly : exportDaily}
              disabled={tab === 'monthly' ? !filteredMonthlyRows.length : !filteredStudents.length}
              className="h-9 px-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" /> Export
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        </div>
      </div>

      {/* Past-Date Read-Only Warning */}
      {tab === 'daily' && isPastDateBlocked && (
        <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 no-print">
          Viewing past attendance ({formatPKDate(date)}) in read-only mode. Only Principal or School Admin can edit past dates.
        </div>
      )}

      {/* Balanced Teal Hero KPI Card (Daily Tab — matches Dashboard & StaffScreen) */}
      {tab === 'daily' && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a6560] via-[#0d8a8e] to-[#0a7a7e] text-white shadow-lg no-print">
          <div className="pointer-events-none absolute -top-16 -right-16 w-52 h-52 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-16 w-56 h-56 rounded-full bg-teal-200/10 blur-3xl" />

          {/* Top row: Eyebrow + Big % + Status pill */}
          <div className="relative px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest uppercase text-white/65 truncate">
                {selectedClassObj?.name || 'Class'}{section ? ` · Sec ${section}` : ''} · {formatPKDate(date)}
              </p>
              <div className="flex items-baseline gap-2.5 mt-1.5">
                <span className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums leading-none">{summary.pct}%</span>
                <span className="text-xs sm:text-sm font-semibold text-white/85 whitespace-nowrap">{summary.attending} / {summary.total} present</span>
              </div>
            </div>
            <div className="shrink-0">
              {attFetching ? (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/15 border border-white/15 text-[10px] sm:text-[11px] font-semibold text-white">
                  Loading...
                </span>
              ) : hasSavedForDate ? (
                summary.unsavedCount > 0 ? (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-400/25 border border-amber-300/40 text-[10px] sm:text-[11px] font-bold text-amber-100 whitespace-nowrap">
                    {summary.unsavedCount} unsaved
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-400/25 border border-emerald-300/35 text-[10px] sm:text-[11px] font-bold text-emerald-50 whitespace-nowrap">
                    <Check className="w-3.5 h-3.5" /> Saved
                  </span>
                )
              ) : (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/15 border border-white/20 text-[10px] sm:text-[11px] font-semibold text-white/95 whitespace-nowrap">
                  Not Marked
                </span>
              )}
            </div>
          </div>

          <div className="relative mx-4 sm:mx-6 border-t border-white/10" />

          {/* Bottom row: 4-col clickable filter strip */}
          <div className="relative grid grid-cols-4 divide-x divide-white/10">
            {[
              { id: 'ALL', label: 'Total', value: summary.total, tone: 'text-white/65' },
              { id: 'PRESENT_GROUP', label: 'Present', value: summary.attending, tone: 'text-emerald-200' },
              { id: 'Absent', label: 'Absent', value: summary.Absent, tone: 'text-rose-200' },
              { id: 'Leave', label: 'Leave', value: summary.Leave, tone: 'text-amber-200' },
            ].map((stat) => (
              <button
                key={stat.id}
                type="button"
                onClick={() => (stat.id === 'ALL' ? setStatusFilter('ALL') : toggleStatusFilter(stat.id))}
                className={`text-left px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0 transition-colors cursor-pointer ${
                  statusFilter === stat.id ? 'bg-white/15' : 'hover:bg-white/5'
                }`}
              >
                <div className={`text-[10px] font-semibold uppercase tracking-wide truncate ${stat.tone}`}>{stat.label}</div>
                <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{stat.value}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Balanced Teal Hero KPI Card (Monthly Tab — matches Dashboard & StaffScreen) */}
      {tab === 'monthly' && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a6560] via-[#0d8a8e] to-[#0a7a7e] text-white shadow-lg no-print">
          <div className="pointer-events-none absolute -top-16 -right-16 w-52 h-52 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-16 w-56 h-56 rounded-full bg-teal-200/10 blur-3xl" />

          <div className="relative px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest uppercase text-white/65 truncate">
                {selectedClassObj?.name || 'Class'}{section ? ` · Sec ${section}` : ''} · {formatMonthLabel(month)}
              </p>
              <div className="flex items-baseline gap-2.5 mt-1.5">
                <span className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums leading-none">{monthlySummary.avgPct}%</span>
                <span className="text-xs sm:text-sm font-semibold text-white/85 whitespace-nowrap">class average</span>
              </div>
            </div>
            {sumFetching && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/15 border border-white/15 text-[10px] sm:text-[11px] font-semibold text-white">
                Updating...
              </span>
            )}
          </div>

          <div className="relative mx-4 sm:mx-6 border-t border-white/10" />

          <div className="relative grid grid-cols-4 divide-x divide-white/10">
            <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-white/65 truncate">Students</div>
              <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{monthlySummary.totalStudents}</div>
            </div>
            <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-sky-200 truncate">Days</div>
              <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{monthlySummary.maxDays}</div>
            </div>
            <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-200 truncate">100%</div>
              <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{monthlySummary.perfect}</div>
            </div>
            <button
              type="button"
              onClick={() => setLowAttOnly((v) => !v)}
              className={`text-left px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0 transition-colors cursor-pointer ${
                lowAttOnly ? 'bg-rose-500/35' : 'hover:bg-white/5'
              }`}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wide text-rose-200 truncate">&lt; 75%</div>
              <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{monthlySummary.below75}</div>
            </button>
          </div>
        </div>
      )}

      {/* Clean Search + Collapsible Filters Bar (hidden by default on ALL screens) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-2.5 sm:p-3 shadow-xs space-y-2.5 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex-1 min-w-[160px]">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder={isTeacher ? 'Search name, roll no...' : 'Search name, roll, adm no...'}
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            aria-label="Toggle filters"
            className={`h-[36px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
              showFilters
                ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters</span>
          </button>

          {tab === 'daily' && canMark && !isPastDateBlocked && (
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={markAllPresent}
                disabled={!students.length}
                className="h-[36px] px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
              >
                <UserCheck className="w-3.5 h-3.5 shrink-0" /> Mark All Present
              </button>
              <button
                type="button"
                disabled={saving || !students.length || summary.marked === 0}
                onClick={handleSave}
                className="h-[36px] px-3.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs disabled:opacity-50 whitespace-nowrap"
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

        {/* Mobile action buttons row (Daily tab only) */}
        {tab === 'daily' && canMark && !isPastDateBlocked && (
          <div className="grid grid-cols-2 sm:hidden gap-2">
            <button
              type="button"
              onClick={markAllPresent}
              disabled={!students.length}
              className="h-9 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" /> Mark All Present
            </button>
            <button
              type="button"
              disabled={saving || !students.length || summary.marked === 0}
              onClick={handleSave}
              className="h-9 px-3.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-50 whitespace-nowrap"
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

        {/* Expandable Filters panel (shown only when Filters button is clicked) */}
        {showFilters && (
          <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Class</label>
                <select
                  aria-label="Class"
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    setSection('');
                  }}
                  className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-medium bg-white"
                >
                  {teacherClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Section</label>
                <select
                  aria-label="Section"
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-medium bg-white"
                >
                  <option value="">All Sections</option>
                  {sections.map((sec) => (
                    <option key={sec} value={sec}>
                      Section {sec}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-2 sm:col-span-1">
                <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">
                  {tab === 'daily' ? 'Date (PKT)' : 'Month'}
                </label>
                {tab === 'daily' ? (
                  <input
                    aria-label="Attendance date"
                    type="date"
                    value={date}
                    max={today}
                    onChange={(e) => handleDateChange(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-medium bg-white"
                  />
                ) : (
                  <input
                    aria-label="Attendance month"
                    type="month"
                    value={month}
                    max={currentMonth}
                    onChange={(e) => handleMonthChange(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-medium bg-white"
                  />
                )}
              </div>

              {tab === 'monthly' && (
                <div className="col-span-2 sm:col-span-3 lg:col-span-1 flex items-end gap-2">
                  <div className="inline-flex rounded-xl border border-slate-200 overflow-hidden bg-white flex-1">
                    <button
                      type="button"
                      onClick={() => setMonthlyView('summary')}
                      className={`flex-1 px-2.5 py-2 text-xs font-semibold flex items-center justify-center gap-1 ${
                        monthlyView === 'summary' ? 'bg-primary-50 text-primary-700' : 'bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <List className="w-3.5 h-3.5" /> Summary
                    </button>
                    <button
                      type="button"
                      onClick={() => setMonthlyView('matrix')}
                      className={`flex-1 px-2.5 py-2 text-xs font-semibold flex items-center justify-center gap-1 border-l border-slate-200 ${
                        monthlyView === 'matrix' ? 'bg-primary-50 text-primary-700' : 'bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" /> Grid
                    </button>
                  </div>
                </div>
              )}
            </div>

            {tab === 'daily' && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {[
                  { id: 'ALL', label: `All (${summary.total})` },
                  ...(summary.Unmarked > 0 ? [{ id: 'UNMARKED', label: `Unmarked (${summary.Unmarked})` }] : []),
                  { id: 'Present', label: `Present (${summary.Present})` },
                  { id: 'Late', label: `Late (${summary.Late})` },
                  { id: 'Absent', label: `Absent (${summary.Absent})` },
                  { id: 'Leave', label: `Leave (${summary.Leave})` },
                ].map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setStatusFilter(pill.id)}
                    className={`px-2.5 py-1 rounded-full font-semibold border transition-colors whitespace-nowrap ${
                      statusFilter === pill.id
                        ? 'bg-primary-600 text-white border-primary-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: DAILY ATTENDANCE */}
      {tab === 'daily' && (
        <>
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs no-print">
            {/* Mobile / Small Tablet — clean compact single-row list with inline P/A/L/Lv segmented pill */}
            <div className="md:hidden">
              <div className="px-3.5 py-2 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
                <span>Student</span>
                <span className="tracking-normal normal-case font-medium">
                  <strong className="text-primary-600">P</strong> Present ·{' '}
                  <strong className="text-rose-600">A</strong> Absent ·{' '}
                  <strong className="text-amber-600">L</strong> Late ·{' '}
                  <strong className="text-sky-600">Lv</strong> Leave
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {visibleStudents.length === 0 ? (
                  <div className="px-4 py-10 text-center text-slate-400 text-xs">
                    {students.length === 0
                      ? 'No active students found in this class/section.'
                      : 'No students match your current search or status filter.'}
                  </div>
                ) : (
                  visibleStudents.map((s) => {
                    const rec = draft[s.id] || { status: '', arrivalTime: '' };
                    const saved = savedMap.get(s.id);
                    const isModified = Boolean(rec.status) && (
  !saved ||
  saved.status !== rec.status ||
  ((rec.status === 'Present' || rec.status === 'Late') && rec.arrivalTime && saved.arrivalTime && rec.arrivalTime !== saved.arrivalTime)
);
                    const arrivalDisplay = resolveArrivalDisplay(rec, saved);

                    const shortCode = { Present: 'P', Absent: 'A', Late: 'L', Leave: 'Lv' };

                    return (
                      <div key={s.id} className="px-3 py-2.5 flex items-center gap-2.5 active:bg-slate-50/80 transition-colors">
                        <StudentAvatar student={s} />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[13px] font-semibold text-slate-900 truncate leading-tight">
                              {s.name}
                            </span>
                            {saved && isModified && (
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" title="Edited (unsaved)" />
                            )}
                            {!saved && rec.status && (
                              <span className="w-1.5 h-1.5 rounded-full bg-primary-500 shrink-0" title="Marked (unsaved)" />
                            )}
                          </div>
                          <div className="text-[10.5px] text-slate-400 truncate mt-0.5 leading-tight font-mono">
                            <span className="font-semibold text-slate-600">#{s.rollNo ?? '—'}</span>
                            {!isTeacher && s.admissionNo ? ` · ${s.admissionNo}` : ''}
                            {(rec.status === 'Present' || rec.status === 'Late') && arrivalDisplay !== '—' ? (
                              <span className="text-slate-500"> · {arrivalDisplay}</span>
                            ) : null}
                          </div>
                        </div>

                        {/* Compact segmented status pill */}
                        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 border border-slate-200/70 shrink-0">
                          {STATUS_OPTIONS.map((opt) => {
                            const active = rec.status === opt.code;
                            const activeBg =
                              opt.code === 'Present'
                                ? 'bg-primary-600 text-white shadow-xs'
                                : opt.code === 'Absent'
                                ? 'bg-rose-600 text-white shadow-xs'
                                : opt.code === 'Late'
                                ? 'bg-amber-500 text-white shadow-xs'
                                : 'bg-sky-600 text-white shadow-xs';
                            return (
                              <button
                                key={opt.code}
                                type="button"
                                aria-label={`${s.name}: ${opt.code}`}
                                disabled={!canMark || isPastDateBlocked}
                                onClick={() => setStudentStatus(s.id, opt.code)}
                                className={`w-8 h-8 rounded-lg text-[11px] font-bold transition-all active:scale-95 disabled:opacity-50 ${
                                  active
                                    ? activeBg
                                    : 'text-slate-500 hover:text-slate-800 hover:bg-white/60'
                                }`}
                              >
                                {shortCode[opt.code]}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Desktop Table — 6 clean columns, zero horizontal scroll */}
            <div className="hidden md:block">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] tracking-wide">
                  <tr>
                    <th className="px-3 py-2.5 text-left">{isTeacher ? 'Roll No' : 'Adm / Roll'}</th>
                    <th className="px-3 py-2.5 text-left">Student</th>
                    <th className="px-3 py-2.5 text-left">Father Name</th>
                    <th className="px-2.5 py-2.5 text-left">Sec</th>
                    <th className="px-3 py-2.5 text-left">Arrival</th>
                    <th className="px-3 py-2.5 text-right">Attendance Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleStudents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-400 text-xs">
                        {students.length === 0
                          ? 'No active students found in this class/section.'
                          : 'No students match your current search or status filter.'}
                      </td>
                    </tr>
                  ) : (
                    visibleStudents.map((s) => {
                      const rec = draft[s.id] || { status: '', arrivalTime: '' };
                      const saved = savedMap.get(s.id);
                      const isModified = Boolean(rec.status) && (
  !saved ||
  saved.status !== rec.status ||
  ((rec.status === 'Present' || rec.status === 'Late') && rec.arrivalTime && saved.arrivalTime && rec.arrivalTime !== saved.arrivalTime)
);
                      const arrivalDisplay = resolveArrivalDisplay(rec, saved);

                      return (
                        <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-3 py-2 font-mono font-semibold text-slate-700 whitespace-nowrap">
                            {isTeacher ? (
                              <div>#{s.rollNo ?? '—'}</div>
                            ) : (
                              <>
                                <div className="text-primary-700 text-[11px]">{s.admissionNo}</div>
                                <div className="text-[10px] font-bold text-slate-500">Roll #{s.rollNo ?? '—'}</div>
                              </>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2.5">
                              <StudentAvatar student={s} />
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-semibold text-slate-900 truncate" title={s.name}>{s.name}</span>
                                {saved && isModified && (
                                  <span className="inline-flex items-center gap-1 text-[9.5px] px-1.5 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-full font-semibold shrink-0">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                    Edited
                                  </span>
                                )}
                                {!saved && rec.status && (
                                  <span className="inline-flex items-center gap-1 text-[9.5px] px-1.5 py-0.5 bg-primary-50 text-primary-700 border border-primary-200 rounded-full font-semibold shrink-0">
                                    <span className="w-1.5 h-1.5 rounded-full bg-primary-500" />
                                    Marked
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            <div className="text-slate-700 font-medium truncate max-w-[170px]" title={s.fatherName}>
                              {s.fatherName || '—'}
                            </div>
                            {s.phone && <div className="text-[10px] text-slate-400 font-mono leading-tight">{s.phone}</div>}
                          </td>
                          <td className="px-2.5 py-2 text-slate-600 whitespace-nowrap">Sec {s.section}</td>
                          <td className="px-3 py-2 whitespace-nowrap font-mono tabular-nums text-[11px] text-slate-600">
                            {rec.status === 'Present' || rec.status === 'Late' ? (
                              <span>{arrivalDisplay}</span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 border border-slate-200/70">
                              {STATUS_OPTIONS.map((opt) => {
                                const active = rec.status === opt.code;
                                const activeBg =
                                  opt.code === 'Present'
                                    ? 'bg-primary-600 text-white shadow-xs'
                                    : opt.code === 'Absent'
                                    ? 'bg-rose-600 text-white shadow-xs'
                                    : opt.code === 'Late'
                                    ? 'bg-amber-500 text-white shadow-xs'
                                    : 'bg-sky-600 text-white shadow-xs';
                                return (
                                  <button
                                    key={opt.code}
                                    type="button"
                                    disabled={!canMark || isPastDateBlocked}
                                    onClick={() => setStudentStatus(s.id, opt.code)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all active:scale-95 disabled:opacity-50 ${
                                      active
                                        ? activeBg
                                        : 'text-slate-500 hover:text-slate-800 hover:bg-white/70'
                                    }`}
                                  >
                                    {opt.code}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-3.5 py-2.5 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <span>
                  <strong className="text-slate-800">
                    {filteredStudents.length === 0 ? 0 : (safePage - 1) * effectiveSize + 1}–
                    {Math.min(safePage * effectiveSize, filteredStudents.length)}
                  </strong>{' '}
                  of <strong className="text-slate-800">{filteredStudents.length}</strong>
                </span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
                  className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px] font-medium"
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
                    className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronsLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 text-[11px] font-semibold text-slate-700">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage(totalPages)}
                    className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronsRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Print-Only Daily Attendance Sheet */}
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
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Arrival Time</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredStudents.map((s, idx) => {
                  const rec = draft[s.id] || { status: '', arrivalTime: '' };
                  const saved = savedMap.get(s.id);
                  const arrival = rec.status ? resolveArrivalDisplay(rec, saved) : '—';
                  return (
                    <tr key={s.id}>
                      <td className="border border-slate-300 px-2 py-1">{idx + 1}</td>
                      <td className="border border-slate-300 px-2 py-1 font-mono">{isTeacher ? (s.rollNo ?? '—') : s.admissionNo}</td>
                      <td className="border border-slate-300 px-2 py-1 font-semibold">{s.name}</td>
                      <td className="border border-slate-300 px-2 py-1">{s.fatherName || '—'}</td>
                      <td className="border border-slate-300 px-2 py-1">{s.section}</td>
                      <td className="border border-slate-300 px-2 py-1 font-mono">{arrival}</td>
                      <td className="border border-slate-300 px-2 py-1 font-semibold">
                        {saved ? rec.status : rec.status ? `${rec.status} (Draft)` : 'Unmarked'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* TAB 2: ENHANCED MONTHLY REGISTER */}
      {tab === 'monthly' && (
        <div className={`bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs print-sheet ${monthlyView === 'matrix' ? 'print-landscape monthly-matrix-print' : ''}`}>
          {/* Print Header */}
          <div className="hidden print:flex items-start justify-between border-b border-slate-300 p-4 mb-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">{school.schoolName || 'My School'}</h2>
              <div className="text-xs font-semibold text-slate-700">
                Monthly Attendance Summary — {selectedClassObj?.name || 'Class'}{' '}
                {section ? `(Section ${section})` : '(All Sections)'} · {formatMonthLabel(month)}
              </div>
            </div>
            <div className="text-right text-[11px] text-slate-600">
              <div><strong>Students:</strong> {filteredMonthlyRows.length}</div>
              <div><strong>Printed:</strong> {formatPKDate(today)}</div>
            </div>
          </div>

          <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="text-xs font-bold text-slate-800">
              {selectedClassObj?.name || 'Class'}{section ? ` · Sec ${section}` : ''} — {formatMonthLabel(month)}
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span>{filteredMonthlyRows.length} student(s)</span>
              {monthlyView === 'matrix' && (
                <span className="hidden sm:inline">
                  <strong className="text-emerald-700">P</strong> Present ·{' '}
                  <strong className="text-amber-700">Lt</strong> Late ·{' '}
                  <strong className="text-rose-700">A</strong> Absent ·{' '}
                  <strong className="text-sky-700">Lv</strong> Leave
                </span>
              )}
            </div>
          </div>

          {monthlyView === 'summary' ? (
            <>
              {/* Mobile Cards for Monthly Summary */}
              <div className="md:hidden divide-y divide-slate-100 no-print">
                {filteredMonthlyRows.length === 0 ? (
                  <div className="px-4 py-10 text-center text-slate-400 text-xs">
                    No matching attendance records for this month.
                  </div>
                ) : (
                  filteredMonthlyRows.map((r) => {
                    const barColor = r.total === 0 ? 'bg-slate-200' : r.attendancePct >= 75 ? 'bg-emerald-500' : 'bg-rose-500';
                    const badgeCls =
                      r.total === 0
                        ? 'bg-slate-100 text-slate-500'
                        : r.attendancePct >= 75
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700';

                    return (
                      <div key={r.studentId} className="p-3.5 space-y-2">
                        <div className="flex items-center gap-2.5">
                          <StudentAvatar student={{ photoUrl: r.photoUrl }} name={r.studentName} />
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-bold text-slate-900 truncate">{r.studentName}</div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                              {!isTeacher && <span className="font-mono font-semibold text-primary-700">{r.admissionNo}</span>}
                              <span className="font-mono font-semibold text-slate-700">Roll #{r.rollNo ?? '—'}</span>
                              <span className="text-slate-300">·</span>
                              <span>Sec {r.section}</span>
                            </div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-xs font-bold shrink-0 ${badgeCls}`}>
                            {r.total ? `${r.attendancePct}%` : '—'}
                          </span>
                        </div>

                        {/* Progress bar */}
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${barColor}`}
                            style={{ width: `${r.total ? r.attendancePct : 0}%` }}
                          />
                        </div>

                        {/* Compact P / Lt / A / Lv breakdown */}
                        <div className="grid grid-cols-4 gap-1.5 text-center text-[10px]">
                          <div className="rounded-lg bg-emerald-50/70 py-1">
                            <div className="font-bold text-emerald-700 text-xs">{r.Present}</div>
                            <div className="text-emerald-700/75 font-medium">Present</div>
                          </div>
                          <div className="rounded-lg bg-amber-50/70 py-1">
                            <div className="font-bold text-amber-700 text-xs">{r.Late || 0}</div>
                            <div className="text-amber-700/75 font-medium">Late</div>
                          </div>
                          <div className="rounded-lg bg-rose-50/70 py-1">
                            <div className="font-bold text-rose-700 text-xs">{r.Absent}</div>
                            <div className="text-rose-700/75 font-medium">Absent</div>
                          </div>
                          <div className="rounded-lg bg-sky-50/70 py-1">
                            <div className="font-bold text-sky-700 text-xs">{r.Leave}</div>
                            <div className="text-sky-700/75 font-medium">Leave</div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Desktop Summary Table (also used for print) */}
              <div className="hidden md:block print:block overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] tracking-wide">
                    <tr>
                      <th className="px-3 py-2.5 text-left whitespace-nowrap">{isTeacher ? 'Roll No' : 'Adm / Roll'}</th>
                      <th className="px-3 py-2.5 text-left">Student Name</th>
                      <th className="px-3 py-2.5 text-left">Father Name</th>
                      <th className="px-2.5 py-2.5 text-left whitespace-nowrap">Sec</th>
                      <th className="px-2 py-2.5 text-center whitespace-nowrap">Present</th>
                      <th className="px-2 py-2.5 text-center whitespace-nowrap">Late</th>
                      <th className="px-2 py-2.5 text-center whitespace-nowrap">Absent</th>
                      <th className="px-2 py-2.5 text-center whitespace-nowrap">Leave</th>
                      <th className="px-2 py-2.5 text-center whitespace-nowrap">Days</th>
                      <th className="px-3 py-2.5 text-right whitespace-nowrap">Rate</th>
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
                      filteredMonthlyRows.map((r) => {
                        const barColor = r.total === 0 ? 'bg-slate-200' : r.attendancePct >= 75 ? 'bg-emerald-500' : 'bg-rose-500';
                        return (
                          <tr key={r.studentId} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2 font-mono font-semibold text-slate-700 whitespace-nowrap">
                              {isTeacher ? (
                                <div>#{r.rollNo ?? '—'}</div>
                              ) : (
                                <>
                                  <div className="text-primary-700 text-[11px]">{r.admissionNo}</div>
                                  <div className="text-[10px] font-bold text-slate-500">Roll #{r.rollNo ?? '—'}</div>
                                </>
                              )}
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-2">
                                <span className="no-print"><StudentAvatar student={{ photoUrl: r.photoUrl }} name={r.studentName} /></span>
                                <span className="font-semibold text-slate-900 truncate max-w-[160px]" title={r.studentName}>{r.studentName}</span>
                              </div>
                            </td>
                            <td className="px-3 py-2 text-slate-600 max-w-[150px] truncate" title={r.fatherName || ''}>{r.fatherName || '—'}</td>
                            <td className="px-2.5 py-2 text-slate-600 whitespace-nowrap">Sec {r.section}</td>
                            <td className="px-2 py-2 text-center font-semibold text-emerald-700">{r.Present}</td>
                            <td className="px-2 py-2 text-center font-semibold text-amber-700">{r.Late || 0}</td>
                            <td className="px-2 py-2 text-center font-semibold text-rose-700">{r.Absent}</td>
                            <td className="px-2 py-2 text-center font-semibold text-sky-700">{r.Leave}</td>
                            <td className="px-2 py-2 text-center text-slate-600">{r.total}</td>
                            <td className="px-3 py-2 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-2">
                                <div className="hidden lg:block w-14 h-1.5 rounded-full bg-slate-100 overflow-hidden no-print">
                                  <div className={`h-full rounded-full ${barColor}`} style={{ width: `${r.total ? r.attendancePct : 0}%` }} />
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                    r.total === 0
                                      ? 'bg-slate-100 text-slate-500'
                                      : r.attendancePct >= 75
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-rose-50 text-rose-700'
                                  }`}
                                >
                                  {r.total ? `${r.attendancePct}%` : '—'}
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="overflow-x-auto thin-scroll">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="matrix-student-col px-2 sm:px-3 py-2.5 text-left sticky left-0 bg-slate-50 z-10 min-w-[125px] sm:min-w-[165px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">Student</th>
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
                    <th className="matrix-pct-col px-3 py-2.5 text-right">%</th>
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
                        <td className="matrix-student-col px-2 sm:px-3 py-2 sticky left-0 bg-white z-10 border-r border-slate-100 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                          <div className="font-semibold text-slate-900 truncate max-w-[115px] sm:max-w-[150px]">{r.studentName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {isTeacher ? `Roll #${r.rollNo ?? '—'}` : `${r.admissionNo} · Roll #${r.rollNo ?? '—'}`}
                          </div>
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
                                  ? `${formatPKDate(d.iso)}: ${st}${detail?.arrivalTime ? ` (${formatTime12h(detail.arrivalTime)})` : ''}`
                                  : formatPKDate(d.iso)
                              }
                              className={`px-1 py-2 text-center border-l border-slate-50 ${cellStyle}`}
                            >
                              {code}
                            </td>
                          );
                        })}
                        <td className="matrix-pct-col px-3 py-2 text-right font-bold">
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
    </div>
  );
}
