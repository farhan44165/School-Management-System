import { useEffect, useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  FileText,
  History,
  LayoutGrid,
  List,
  Plus,
  Printer,
  Save,
  SlidersHorizontal,
  UserCheck,
  X,
} from 'lucide-react';
import {
  useCreateLeaveMutation,
  useGetAttendanceQuery,
  useGetAttendanceReportQuery,
  useGetLeavesQuery,
  useGetSettingsQuery,
  useGetStaffQuery,
  useMarkAttendanceMutation,
  useReviewLeaveMutation,
  useSelfCheckAttendanceMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SearchInput from '../../components/ui/SearchInput.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import PasswordInput from '../../components/ui/PasswordInput.jsx';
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
    active: 'bg-primary-600 text-white shadow-xs',
  },
  {
    code: 'Absent',
    active: 'bg-rose-600 text-white shadow-xs',
  },
  {
    code: 'Late',
    active: 'bg-amber-500 text-white shadow-xs',
  },
  {
    code: 'Leave',
    active: 'bg-sky-600 text-white shadow-xs',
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

function normalizeTimeHM(hm) {
  if (!hm) return '';
  const match = String(hm).match(/\b(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*(am|pm))?\b/i);
  if (!match) return '';
  let h = Number(match[1]);
  const min = Number(match[2]);
  const meridiem = match[3] ? match[3].toLowerCase() : '';
  if (meridiem === 'pm' && h < 12) h += 12;
  if (meridiem === 'am' && h === 12) h = 0;
  if (h < 0 || h > 23 || min < 0 || min > 59) return '';
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function resolveArrivalDisplay(rec, saved) {
  const activeStatus = rec?.status || saved?.status || '';
  if (activeStatus !== 'Present' && activeStatus !== 'Late') return '—';
  const raw = rec?.inTime || saved?.inTime || saved?.updatedAt || '';
  return formatTime12h(raw);
}

function resolveSavedInTime(saved) {
  if (!saved || (saved.status !== 'Present' && saved.status !== 'Late')) return '—';
  return formatTime12h(saved.inTime || saved.updatedAt);
}

function computeCutoffTime12h(attendanceSettings) {
  const start = attendanceSettings?.schoolStartTime || '08:00';
  const thresholdRaw = Number(attendanceSettings?.lateThresholdMinutes ?? 15);
  const threshold = Number.isFinite(thresholdRaw) && thresholdRaw >= 0 ? thresholdRaw : 15;
  const [shRaw, smRaw] = String(start).split(':').map(Number);
  const sh = Number.isFinite(shRaw) ? shRaw : 8;
  const sm = Number.isFinite(smRaw) ? smRaw : 0;
  const total = sh * 60 + sm + threshold;
  const hm = `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  return formatTime12h(hm).toUpperCase();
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

function StaffAvatar({ member, name }) {
  const displayName = member?.name || name || 'S';
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

  if (member?.photoUrl) {
    return (
      <img
        src={member.photoUrl}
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

export default function AttendanceScreen() {
  const dispatch = useDispatch();
  const { user, isPrincipalOrAdmin, isTeacher } = useAuth();
  const isAdmin = user?.role === ROLE_NAMES.ADMIN;

  const today = karachiToday();
  const currentMonth = karachiMonth();

  const [tab, setTab] = useState('mark'); // mark | monthly | leaves
  const [monthlyView, setMonthlyView] = useState('summary'); // summary | matrix
  const [lowAttOnly, setLowAttOnly] = useState(false);

  const [department, setDepartment] = useState('');
  const [date, setDate] = useState(today);
  const [month, setMonth] = useState(currentMonth);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [leaveStatusFilter, setLeaveStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [showFilters, setShowFilters] = useState(false);

  const [draft, setDraft] = useState({});
  const [pwdModal, setPwdModal] = useState(false);
  const [pwdInput, setPwdInput] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [lvModal, setLvModal] = useState(false);
  const [lateReason, setLateReason] = useState('');
  const [lvForm, setLvForm] = useState({
    staffId: '',
    leaveType: 'Casual Leave',
    fromDate: today,
    toDate: today,
    reason: '',
  });
  const [historyStaff, setHistoryStaff] = useState(null);

  const { data: settingsRes } = useGetSettingsQuery();
  const school = settingsRes?.data?.settings || {};

  const { data: stfRes } = useGetStaffQuery({ status: 'Active' });
  const staff = stfRes?.data || EMPTY;

  const {
    data: dayAttRes,
    isFetching: attFetching,
    refetch: refetchDaily,
  } = useGetAttendanceQuery({ date });
  const existingDay = dayAttRes?.data || EMPTY;

  const { data: repRes, isFetching: repFetching } = useGetAttendanceReportQuery(
    { month },
    { skip: tab !== 'monthly' }
  );
  const monthlyRows = repRes?.data || EMPTY;

  const { data: lvRes } = useGetLeavesQuery();
  const leaves = lvRes?.data || EMPTY;

  const { data: myHistRes } = useGetAttendanceQuery({}, { skip: !isTeacher });
  const history = myHistRes?.data || EMPTY;

  const [markAttendance, { isLoading: saving }] = useMarkAttendanceMutation();
  const [createLeave] = useCreateLeaveMutation();
  const [reviewLeave] = useReviewLeaveMutation();
  const [selfCheck, { isLoading: selfChecking }] = useSelfCheckAttendanceMutation();

  const departments = useMemo(() => {
    const set = new Set();
    for (const s of staff) {
      if (s.department) set.add(s.department);
    }
    return [...set].sort();
  }, [staff]);

  // Hydrate draft from the selected date's saved records (unmarked staff start blank!)
  useEffect(() => {
    if (attFetching) return;
    const m = {};
    for (const s of staff) {
      const existing = existingDay.find((r) => r.targetId === s.id);
      if (existing) {
        const isWorking = existing.status === 'Present' || existing.status === 'Late';
        m[s.id] = {
          status: existing.status,
          inTime: isWorking ? normalizeTimeHM(existing.inTime || existing.updatedAt) : '',
          outTime: isWorking ? normalizeTimeHM(existing.outTime) : '',
          remarks: existing.remarks || '',
        };
      } else {
        m[s.id] = { status: '', inTime: '', outTime: '', remarks: '' };
      }
    }
    setDraft(m);
    setPage(1);
  }, [staff, existingDay, date, attFetching]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, department, pageSize, tab, lowAttOnly, leaveStatusFilter]);

  const savedMap = useMemo(() => {
    const m = new Map();
    for (const r of existingDay) m.set(r.targetId, r);
    return m;
  }, [existingDay]);

  const deptStaff = useMemo(() => {
    if (!department) return staff;
    return staff.filter((s) => (s.department || '') === department);
  }, [staff, department]);

  const summary = useMemo(() => {
    const total = deptStaff.length;
    let Present = 0;
    let Late = 0;
    let Absent = 0;
    let Leave = 0;
    let Unmarked = 0;
    let unsavedCount = 0;

    for (const s of deptStaff) {
      const rec = draft[s.id];
      const st = rec?.status || '';
      if (st === 'Present') Present++;
      else if (st === 'Late') Late++;
      else if (st === 'Absent') Absent++;
      else if (st === 'Leave') Leave++;
      else Unmarked++;

      if (!st) continue; // unmarked staff is not a pending save
      const saved = savedMap.get(s.id);
      if (!saved || saved.status !== st) {
        unsavedCount++;
      } else {
        const savedIsWorking = saved.status === 'Present' || saved.status === 'Late';
        const savedIn = savedIsWorking ? normalizeTimeHM(saved.inTime || saved.updatedAt) : '';
        if (
          (saved.remarks || '') !== (rec.remarks || '') ||
          (savedIsWorking && rec.inTime && savedIn && savedIn !== rec.inTime) ||
          normalizeTimeHM(saved.outTime) !== (rec.outTime || '')
        ) {
          unsavedCount++;
        }
      }
    }

    const marked = total - Unmarked;
    const attending = Present + Late;
    const pct = marked ? Math.round((attending / marked) * 100) : 0;
    return { total, marked, Unmarked, Present, Late, Absent, Leave, attending, pct, unsavedCount };
  }, [deptStaff, draft, savedMap]);

  const filteredStaff = useMemo(() => {
    return deptStaff.filter((s) => {
      if (!matchesSearch(search, s.name, s.employeeCode, s.designation, s.department, s.phone)) return false;
      const st = draft[s.id]?.status || '';
      if (statusFilter === 'PRESENT_GROUP') return st === 'Present' || st === 'Late';
      if (statusFilter === 'UNMARKED') return !st;
      if (statusFilter !== 'ALL' && st !== statusFilter) return false;
      return true;
    });
  }, [deptStaff, search, statusFilter, draft]);

  const effectiveSize = pageSize === 'ALL' ? Math.max(1, filteredStaff.length) : pageSize;
  const totalPages = Math.max(1, Math.ceil(filteredStaff.length / effectiveSize));
  const safePage = Math.min(page, totalPages);
  const visibleStaff = useMemo(() => {
    if (pageSize === 'ALL') return filteredStaff;
    const start = (safePage - 1) * effectiveSize;
    return filteredStaff.slice(start, start + effectiveSize);
  }, [filteredStaff, pageSize, safePage, effectiveSize]);

  const filteredMonthlyRows = useMemo(() => {
    return monthlyRows.filter((r) => {
      if (department && (r.department || '') !== department) return false;
      if (!matchesSearch(search, r.name, r.code, r.designation, r.department, r.phone)) return false;
      if (lowAttOnly && (r.total === 0 || r.attendanceRate >= 75)) return false;
      return true;
    });
  }, [monthlyRows, department, search, lowAttOnly]);

  const monthlySummary = useMemo(() => {
    const scope = department ? monthlyRows.filter((r) => (r.department || '') === department) : monthlyRows;
    const totalStaff = scope.length;
    const withData = scope.filter((r) => r.total > 0);
    const avgPct = withData.length
      ? Math.round(withData.reduce((s, r) => s + r.attendanceRate, 0) / withData.length)
      : 0;
    const below75 = withData.filter((r) => r.attendanceRate < 75).length;
    const maxDays = scope.reduce((m, r) => Math.max(m, r.total || 0), 0);
    const perfect = withData.filter((r) => r.attendanceRate === 100).length;
    return { totalStaff, avgPct, below75, maxDays, perfect };
  }, [monthlyRows, department]);

  const leaveSummary = useMemo(() => {
    const total = leaves.length;
    const pending = leaves.filter((l) => l.status === 'Pending').length;
    const approved = leaves.filter((l) => l.status === 'Approved').length;
    const rejected = leaves.filter((l) => l.status === 'Rejected').length;
    return { total, pending, approved, rejected };
  }, [leaves]);

  const filteredLeaves = useMemo(() => {
    return leaves.filter((l) => {
      if (leaveStatusFilter !== 'ALL' && l.status !== leaveStatusFilter) return false;
      return matchesSearch(search, l.staffName, l.leaveType, l.reason, l.status);
    });
  }, [leaves, search, leaveStatusFilter]);

  const monthDays = useMemo(() => getMonthDays(month), [month]);

  // ── Teacher Self-Attendance Portal ──────────────────────────────────────────
  if (isTeacher) {
    const todayRec = existingDay[0] || null;
    const myLeaves = leaves;
    const submitSelfLeave = async (e) => {
      e.preventDefault();
      try {
        await createLeave({ ...lvForm, staffId: user?.staffId || 'self' }).unwrap();
        dispatch(pushToast({ message: 'Leave request submitted for approval.' }));
        setLvModal(false);
        setLvForm({ staffId: '', leaveType: 'Casual Leave', fromDate: today, toDate: today, reason: '' });
      } catch (err) {
        dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to submit leave.' }));
      }
    };
    const handleSelfCheck = async (action) => {
      try {
        const res = await selfCheck(action === 'checkin' ? { action, reason: lateReason } : { action }).unwrap();
        dispatch(pushToast({
          message: action === 'checkin'
            ? `Checked in at ${res.data?.inTime ? formatTime12h(res.data.inTime) : 'now'} PKT (${res.data?.status}).`
            : `Checked out at ${res.data?.outTime ? formatTime12h(res.data.outTime) : 'now'} PKT.`,
        }));
      } catch (err) {
        dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not update attendance.' }));
      }
    };
    return (
      <div className="space-y-4">
        <PageHeader
          title="My Attendance & Leave Portal"
          subtitle="Mark your daily In / Out time in PKT, view attendance history, and apply for leave"
          actions={(
            <button onClick={() => setLvModal(true)} className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Apply for Leave
            </button>
          )}
        />

        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold text-slate-800">Today&apos;s Attendance ({formatPKDate(today)})</div>
            <div className="text-[11px] text-slate-500 mt-0.5">School on-time cutoff: <strong>{computeCutoffTime12h(school.attendanceSettings)} PKT</strong> (check-ins after {computeCutoffTime12h(school.attendanceSettings)} are marked Late with timestamp).</div>
            <div className="flex flex-wrap items-center gap-4 mt-2 text-xs">
              <span>Status: <strong>{todayRec?.status || 'Not Checked In'}</strong></span>
              <span>In Time: <strong className="font-mono text-emerald-700">{todayRec?.inTime ? formatTime12h(todayRec.inTime) : '—'}</strong></span>
              <span>Out Time: <strong className="font-mono text-slate-800">{todayRec?.outTime ? formatTime12h(todayRec.outTime) : '—'}</strong></span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!todayRec?.inTime && (
              <input
                type="text"
                placeholder="Reason if late (optional)"
                value={lateReason}
                onChange={(e) => setLateReason(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs w-48"
              />
            )}
            <button
              type="button"
              disabled={selfChecking || Boolean(todayRec?.inTime)}
              onClick={() => handleSelfCheck('checkin')}
              className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white text-xs font-semibold rounded-lg"
            >
              {todayRec?.inTime ? 'Checked In' : 'Check In Now'}
            </button>
            <button
              type="button"
              disabled={selfChecking || !todayRec?.inTime || Boolean(todayRec?.outTime)}
              onClick={() => handleSelfCheck('checkout')}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white text-xs font-semibold rounded-lg"
            >
              {todayRec?.outTime ? 'Checked Out' : 'Check Out Now'}
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-800">My Attendance History ({history.length})</div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 text-left">Date</th>
                  <th className="px-4 py-2.5 text-left">Status</th>
                  <th className="px-4 py-2.5 text-left">In Time (PKT)</th>
                  <th className="px-4 py-2.5 text-left">Out Time (PKT)</th>
                  <th className="px-4 py-2.5 text-left">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {history.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">No attendance records yet.</td></tr>
                ) : history.slice(0, 30).map((h) => (
                  <tr key={h.id}>
                    <td className="px-4 py-2.5 font-mono">{formatPKDate(h.date)}</td>
                    <td className="px-4 py-2.5"><Badge label={h.status} /></td>
                    <td className="px-4 py-2.5 font-mono text-emerald-700">{h.inTime ? formatTime12h(h.inTime) : '—'}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">{h.outTime ? formatTime12h(h.outTime) : '—'}</td>
                    <td className="px-4 py-2.5 text-slate-500">{h.remarks || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto thin-scroll">
          <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-800">My Leave Requests ({myLeaves.length})</div>
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2.5 text-left">Type</th>
                <th className="px-4 py-2.5 text-left">From</th>
                <th className="px-4 py-2.5 text-left">To</th>
                <th className="px-4 py-2.5 text-left">Reason</th>
                <th className="px-4 py-2.5 text-left">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {myLeaves.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">No leave requests submitted.</td></tr>
              ) : myLeaves.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5 font-semibold">{l.leaveType}</td>
                  <td className="px-4 py-2.5">{formatPKDate(l.fromDate)}</td>
                  <td className="px-4 py-2.5">{formatPKDate(l.toDate)}</td>
                  <td className="px-4 py-2.5 text-slate-600">{l.reason}</td>
                  <td className="px-4 py-2.5"><Badge label={l.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Modal open={lvModal} onClose={() => setLvModal(false)} title="Apply for Leave" maxWidth="max-w-md">
          <form onSubmit={submitSelfLeave} className="space-y-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Leave Type</label>
              <select value={lvForm.leaveType} onChange={(e) => setLvForm({ ...lvForm, leaveType: e.target.value })} className="w-full px-3 py-2 border rounded-lg">
                <option value="Casual Leave">Casual Leave</option>
                <option value="Sick Leave">Sick Leave</option>
                <option value="Annual Leave">Annual Leave</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">From Date</label>
                <input type="date" required value={lvForm.fromDate} onChange={(e) => setLvForm({ ...lvForm, fromDate: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">To Date</label>
                <input type="date" required value={lvForm.toDate} onChange={(e) => setLvForm({ ...lvForm, toDate: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Reason *</label>
              <textarea required rows={3} value={lvForm.reason} onChange={(e) => setLvForm({ ...lvForm, reason: e.target.value })} className="w-full px-3 py-2 border rounded-lg" placeholder="Reason for leave..." />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setLvModal(false)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" className="px-4 py-2 bg-primary-600 text-white font-semibold rounded-lg">Submit Request</button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  // ── Admin / Principal / Office Staff View ───────────────────────────────────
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

  const setStaffStatus = (staffId, nextStatus) => {
    setDraft((prev) => {
      const cur = prev[staffId] || { status: '', inTime: '', outTime: '', remarks: '' };
      const isWorking = nextStatus === 'Present' || nextStatus === 'Late';
      // Capture exact tap/click time when marking Present or Late
      const nextIn = isWorking
        ? (cur.status === nextStatus && cur.inTime ? cur.inTime : karachiNowHM())
        : '';
      return {
        ...prev,
        [staffId]: {
          ...cur,
          status: nextStatus,
          inTime: nextIn,
          outTime: isWorking ? cur.outTime : '',
        },
      };
    });
  };

  const markAllPresent = () => {
    const nowHM = karachiNowHM();
    setDraft((prev) => {
      const next = { ...prev };
      for (const s of deptStaff) {
        const cur = prev[s.id] || {};
        const keepTime = (cur.status === 'Present' || cur.status === 'Late') && cur.inTime;
        next[s.id] = {
          ...cur,
          status: 'Present',
          inTime: keepTime ? cur.inTime : nowHM,
          outTime: cur.outTime || '',
          remarks: cur.remarks || '',
        };
      }
      return next;
    });
    dispatch(pushToast({ message: `Marked all ${deptStaff.length} staff member(s) Present at ${formatTime12h(nowHM)}. Click Save Attendance to record.` }));
  };

  const buildRecords = () =>
    deptStaff
      .map((s) => {
        const rec = draft[s.id];
        if (!rec?.status) return null;
        const isWorking = rec.status === 'Present' || rec.status === 'Late';
        const inVal = isWorking ? (normalizeTimeHM(rec.inTime) || karachiNowHM()) : '';
        const outVal = isWorking ? (rec.outTime || '') : '';
        return {
          targetId: s.id,
          status: rec.status,
          ...(inVal ? { inTime: inVal } : {}),
          outTime: outVal,
          remarks: rec.remarks || '',
        };
      })
      .filter(Boolean);

  const hasModifiedSavedRecord = () => {
    return deptStaff.some((s) => {
      const rec = draft[s.id];
      if (!rec?.status) return false;
      const existing = savedMap.get(s.id);
      if (!existing) return false;
      const existingIsWorking = existing.status === 'Present' || existing.status === 'Late';
      const existingIn = existingIsWorking ? normalizeTimeHM(existing.inTime || existing.updatedAt) : '';
      return (
        existing.status !== rec.status ||
        (existing.remarks || '') !== (rec.remarks || '') ||
        (existingIsWorking && rec.inTime && existingIn && existingIn !== rec.inTime) ||
        normalizeTimeHM(existing.outTime) !== (rec.outTime || '')
      );
    });
  };

  const executeSave = async (password = '') => {
    const records = buildRecords();
    if (!records.length) {
      dispatch(pushToast({ type: 'error', message: 'Please mark at least one staff member before saving.' }));
      return;
    }
    try {
      const res = await markAttendance({ date, records, password }).unwrap();
      dispatch(pushToast({
        message: `Staff attendance saved for ${formatPKDate(date)} (${res.data.createdCount} marked, ${res.data.correctedCount} updated).`,
      }));
      setPwdModal(false);
      setPwdInput('');
      setPwdError('');
      refetchDaily();
    } catch (err) {
      if (err?.data?.requiresPassword) {
        setPwdError(err?.data?.message || 'Password verification failed.');
        setPwdModal(true);
      } else {
        dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to save attendance.' }));
      }
    }
  };

  const handleSaveClick = () => {
    if (!buildRecords().length) {
      dispatch(pushToast({ type: 'error', message: 'Please mark at least one staff member before saving.' }));
      return;
    }
    if (!isAdmin && hasModifiedSavedRecord()) {
      setPwdError('');
      setPwdInput('');
      setPwdModal(true);
      return;
    }
    executeSave();
  };

  const exportDaily = () => {
    if (!filteredStaff.length) return;
    downloadCSV(
      `staff-daily-attendance-${date}.csv`,
      filteredStaff.map((s) => {
        const rec = draft[s.id] || {};
        const saved = savedMap.get(s.id);
        return {
          EmpCode: s.employeeCode,
          StaffName: s.name,
          Designation: s.designation,
          Department: s.department || '',
          Phone: s.phone || '',
          Date: formatPKDate(date),
          Status: rec.status || 'Unmarked',
          ArrivalTime: rec.status ? resolveArrivalDisplay(rec, saved) : '—',
          OutTime: rec.outTime ? formatTime12h(rec.outTime) : '—',
          Remarks: rec.remarks || '',
          SavedOnServer: saved ? 'Yes' : 'No',
        };
      })
    );
  };

  const exportMonthly = () => {
    if (!filteredMonthlyRows.length) return;
    downloadCSV(
      `staff-monthly-attendance-${month}.csv`,
      filteredMonthlyRows.map((r) => ({
        EmpCode: r.code,
        StaffName: r.name,
        Designation: r.designation,
        Department: r.department || '',
        Present: r.Present,
        Late: r.Late || 0,
        Absent: r.Absent,
        Leave: r.Leave,
        MarkedDays: r.total,
        AttendancePct: `${r.attendanceRate}%`,
      }))
    );
  };

  const openNewLeaveModal = () => {
    setLvForm({
      staffId: staff[0]?.id || '',
      leaveType: 'Casual Leave',
      fromDate: today,
      toDate: today,
      reason: '',
    });
    setLvModal(true);
  };

  const toggleStatusFilter = (target) => {
    setStatusFilter((cur) => (cur === target ? 'ALL' : target));
  };

  const hasSavedForDate = existingDay.length > 0;
  const historySaved = historyStaff ? savedMap.get(historyStaff.id) : null;

  return (
    <div className="space-y-3">
      {/* Compact Header — Title + Tabs + Export / Print */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5 no-print">
        <div className="flex items-center justify-between gap-2.5 min-w-0">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight truncate">Staff Attendance</h1>
            <p className="text-[11px] text-slate-500 hidden sm:block truncate">
              Mark daily staff attendance, review monthly registers, and manage leave requests
            </p>
          </div>
          {/* Compact actions (below xl) */}
          <div className="flex xl:hidden items-center gap-1.5 shrink-0">
            {tab === 'leaves' ? (
              <button
                type="button"
                onClick={openNewLeaveModal}
                className="h-9 px-3 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" /> Leave
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={tab === 'monthly' ? exportMonthly : exportDaily}
                  disabled={tab === 'monthly' ? !filteredMonthlyRows.length : !filteredStaff.length}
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
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Mode Tabs */}
          <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 w-full sm:w-auto shadow-xs">
            <button
              type="button"
              onClick={() => setTab('mark')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'mark' ? 'bg-primary-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" /> Daily
            </button>
            <button
              type="button"
              onClick={() => setTab('monthly')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'monthly' ? 'bg-primary-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5 shrink-0" /> <span className="sm:hidden">Monthly</span><span className="hidden sm:inline">Monthly Register</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('leaves')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'leaves' ? 'bg-primary-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>Leaves</span>
              {leaveSummary.pending > 0 && (
                <span
                  className={`min-w-[16px] h-[16px] px-1 rounded-full text-[9.5px] font-bold inline-flex items-center justify-center ${
                    tab === 'leaves' ? 'bg-white/25 text-white' : 'bg-rose-500 text-white'
                  }`}
                >
                  {leaveSummary.pending}
                </span>
              )}
            </button>
          </div>

          {/* Wide desktop actions (xl+) */}
          <div className="hidden xl:flex items-center gap-1.5 shrink-0">
            {tab === 'leaves' ? (
              <button
                type="button"
                onClick={openNewLeaveModal}
                className="h-9 px-3.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" /> Request Leave
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={tab === 'monthly' ? exportMonthly : exportDaily}
                  disabled={tab === 'monthly' ? !filteredMonthlyRows.length : !filteredStaff.length}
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
              </>
            )}
          </div>
        </div>
      </div>

      {/* Balanced Teal Hero KPI Card (Daily Tab — matches StudentAttendanceScreen) */}
      {tab === 'mark' && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a6560] via-[#0d8a8e] to-[#0a7a7e] text-white shadow-lg no-print">
          <div className="pointer-events-none absolute -top-16 -right-16 w-52 h-52 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-16 w-56 h-56 rounded-full bg-teal-200/10 blur-3xl" />

          {/* Top row: Eyebrow + Big % + Status pill */}
          <div className="relative px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest uppercase text-white/65 truncate">
                {department || 'All Departments'} · {formatPKDate(date)}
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

      {/* Balanced Teal Hero KPI Card (Monthly Tab — matches StudentAttendanceScreen) */}
      {tab === 'monthly' && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a6560] via-[#0d8a8e] to-[#0a7a7e] text-white shadow-lg no-print">
          <div className="pointer-events-none absolute -top-16 -right-16 w-52 h-52 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-16 w-56 h-56 rounded-full bg-teal-200/10 blur-3xl" />

          <div className="relative px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest uppercase text-white/65 truncate">
                {department || 'All Departments'} · {formatMonthLabel(month)}
              </p>
              <div className="flex items-baseline gap-2.5 mt-1.5">
                <span className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums leading-none">{monthlySummary.avgPct}%</span>
                <span className="text-xs sm:text-sm font-semibold text-white/85 whitespace-nowrap">staff average</span>
              </div>
            </div>
            {repFetching && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/15 border border-white/15 text-[10px] sm:text-[11px] font-semibold text-white">
                Updating...
              </span>
            )}
          </div>

          <div className="relative mx-4 sm:mx-6 border-t border-white/10" />

          <div className="relative grid grid-cols-4 divide-x divide-white/10">
            <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-white/65 truncate">Staff</div>
              <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{monthlySummary.totalStaff}</div>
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

      {/* Balanced Teal Hero KPI Card (Leaves Tab — matches StudentAttendanceScreen) */}
      {tab === 'leaves' && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a6560] via-[#0d8a8e] to-[#0a7a7e] text-white shadow-lg no-print">
          <div className="pointer-events-none absolute -top-16 -right-16 w-52 h-52 rounded-full bg-white/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-16 w-56 h-56 rounded-full bg-teal-200/10 blur-3xl" />

          <div className="relative px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest uppercase text-white/65 truncate">
                Staff Leave Requests · {formatPKDate(today)}
              </p>
              <div className="flex items-baseline gap-2.5 mt-1.5">
                <span className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums leading-none">{leaveSummary.pending}</span>
                <span className="text-xs sm:text-sm font-semibold text-white/85 whitespace-nowrap">pending approval</span>
              </div>
            </div>
          </div>

          <div className="relative mx-4 sm:mx-6 border-t border-white/10" />

          <div className="relative grid grid-cols-4 divide-x divide-white/10">
            {[
              { id: 'ALL', label: 'All', value: leaveSummary.total, tone: 'text-white/65' },
              { id: 'Pending', label: 'Pending', value: leaveSummary.pending, tone: 'text-amber-200' },
              { id: 'Approved', label: 'Approved', value: leaveSummary.approved, tone: 'text-emerald-200' },
              { id: 'Rejected', label: 'Rejected', value: leaveSummary.rejected, tone: 'text-rose-200' },
            ].map((stat) => (
              <button
                key={stat.id}
                type="button"
                onClick={() => setLeaveStatusFilter((cur) => (stat.id === 'ALL' || cur === stat.id ? 'ALL' : stat.id))}
                className={`text-left px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0 transition-colors cursor-pointer ${
                  leaveStatusFilter === stat.id ? 'bg-white/15' : 'hover:bg-white/5'
                }`}
              >
                <div className={`text-[10px] font-semibold uppercase tracking-wide truncate ${stat.tone}`}>{stat.label}</div>
                <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{stat.value}</div>
              </button>
            ))}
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
              placeholder={
                tab === 'leaves'
                  ? 'Search staff name, leave type, reason...'
                  : 'Search name, emp code, designation...'
              }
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

          {tab === 'mark' && (
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={markAllPresent}
                disabled={!deptStaff.length}
                className="h-[36px] px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
              >
                <UserCheck className="w-3.5 h-3.5 shrink-0" /> Mark All Present
              </button>
              <button
                type="button"
                disabled={saving || !deptStaff.length || summary.marked === 0}
                onClick={handleSaveClick}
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
        {tab === 'mark' && (
          <div className="grid grid-cols-2 sm:hidden gap-2">
            <button
              type="button"
              onClick={markAllPresent}
              disabled={!deptStaff.length}
              className="h-9 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" /> Mark All Present
            </button>
            <button
              type="button"
              disabled={saving || !deptStaff.length || summary.marked === 0}
              onClick={handleSaveClick}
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
            {tab !== 'leaves' && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Department</label>
                  <select
                    aria-label="Department"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-medium bg-white"
                  >
                    <option value="">All Departments</option>
                    {departments.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">
                    {tab === 'mark' ? 'Date (PKT)' : 'Month'}
                  </label>
                  {tab === 'mark' ? (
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
                  <div className="col-span-2 sm:col-span-1 flex items-end gap-2">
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
            )}

            {tab === 'mark' && (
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

            {tab === 'leaves' && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {[
                  { id: 'ALL', label: `All (${leaveSummary.total})` },
                  { id: 'Pending', label: `Pending (${leaveSummary.pending})` },
                  { id: 'Approved', label: `Approved (${leaveSummary.approved})` },
                  { id: 'Rejected', label: `Rejected (${leaveSummary.rejected})` },
                ].map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setLeaveStatusFilter(pill.id)}
                    className={`px-2.5 py-1 rounded-full font-semibold border transition-colors whitespace-nowrap ${
                      leaveStatusFilter === pill.id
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

      {/* TAB 1: DAILY STAFF ATTENDANCE */}
      {tab === 'mark' && (
        <>
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs no-print">
            {/* Mobile / Small Tablet — clean compact single-row list with inline P/A/L/Lv segmented pill */}
            <div className="md:hidden">
              <div className="px-3.5 py-2 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
                <span>Staff Member</span>
                <span className="tracking-normal normal-case font-medium">
                  <strong className="text-primary-600">P</strong> Present ·{' '}
                  <strong className="text-rose-600">A</strong> Absent ·{' '}
                  <strong className="text-amber-600">L</strong> Late ·{' '}
                  <strong className="text-sky-600">Lv</strong> Leave
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {visibleStaff.length === 0 ? (
                  <div className="px-4 py-10 text-center text-slate-400 text-xs">
                    {staff.length === 0
                      ? 'No active staff members found.'
                      : 'No staff match your current search or status filter.'}
                  </div>
                ) : (
                  visibleStaff.map((s) => {
                    const rec = draft[s.id] || { status: '', inTime: '', outTime: '', remarks: '' };
                    const saved = savedMap.get(s.id);
                    const savedIsWorking = saved && (saved.status === 'Present' || saved.status === 'Late');
                    const savedIn = savedIsWorking ? normalizeTimeHM(saved.inTime || saved.updatedAt) : '';
                    const isModified = Boolean(rec.status) && (
                      !saved ||
                      saved.status !== rec.status ||
                      (savedIsWorking && rec.inTime && savedIn && savedIn !== rec.inTime)
                    );
                    const arrivalDisplay = resolveArrivalDisplay(rec, saved);
                    const shortCode = { Present: 'P', Absent: 'A', Late: 'L', Leave: 'Lv' };

                    return (
                      <div key={s.id} className="px-3 py-2.5 flex items-center gap-2.5 active:bg-slate-50/80 transition-colors">
                        <StaffAvatar member={s} />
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
                            <span className="font-semibold text-slate-600">{s.employeeCode}</span>
                            {s.designation ? ` · ${s.designation}` : ''}
                            {(rec.status === 'Present' || rec.status === 'Late') && arrivalDisplay !== '—' ? (
                              <span className="text-slate-500"> · {arrivalDisplay}</span>
                            ) : null}
                          </div>
                        </div>

                        {/* Compact segmented status pill */}
                        <div className="inline-flex items-center gap-0.5 p-0.5 rounded-xl bg-slate-100 border border-slate-200/70 shrink-0">
                          {STATUS_OPTIONS.map((opt) => {
                            const active = rec.status === opt.code;
                            return (
                              <button
                                key={opt.code}
                                type="button"
                                aria-label={`${s.name}: ${opt.code}`}
                                onClick={() => setStaffStatus(s.id, opt.code)}
                                className={`w-8 h-8 rounded-lg text-[11px] font-bold transition-all active:scale-95 ${
                                  active
                                    ? opt.active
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
                    <th className="px-3 py-2.5 text-left">Emp Code</th>
                    <th className="px-3 py-2.5 text-left">Staff Member</th>
                    <th className="px-3 py-2.5 text-left">Designation</th>
                    <th className="px-2.5 py-2.5 text-left">Dept</th>
                    <th className="px-3 py-2.5 text-left">Arrival</th>
                    <th className="px-3 py-2.5 text-right">Attendance Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleStaff.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-400 text-xs">
                        {staff.length === 0
                          ? 'No active staff members found.'
                          : 'No staff match your current search or status filter.'}
                      </td>
                    </tr>
                  ) : (
                    visibleStaff.map((s) => {
                      const rec = draft[s.id] || { status: '', inTime: '', outTime: '', remarks: '' };
                      const saved = savedMap.get(s.id);
                      const savedIsWorking = saved && (saved.status === 'Present' || saved.status === 'Late');
                      const savedIn = savedIsWorking ? normalizeTimeHM(saved.inTime || saved.updatedAt) : '';
                      const isModified = Boolean(rec.status) && (
                        !saved ||
                        saved.status !== rec.status ||
                        (savedIsWorking && rec.inTime && savedIn && savedIn !== rec.inTime)
                      );
                      const arrivalDisplay = resolveArrivalDisplay(rec, saved);

                      return (
                        <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-3 py-2 font-mono font-semibold text-primary-700 whitespace-nowrap">
                            {s.employeeCode}
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-2.5">
                              <StaffAvatar member={s} />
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
                                {saved && (
                                  <button
                                    type="button"
                                    onClick={() => setHistoryStaff(s)}
                                    title="View attendance & correction log"
                                    className="p-1 text-slate-400 hover:text-primary-600 rounded-md hover:bg-primary-50 shrink-0 transition-colors"
                                  >
                                    <History className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            <div className="text-slate-700 font-medium truncate max-w-[170px]" title={s.designation}>
                              {s.designation || '—'}
                            </div>
                            {s.phone && <div className="text-[10px] text-slate-400 font-mono leading-tight">{s.phone}</div>}
                          </td>
                          <td className="px-2.5 py-2 text-slate-600 whitespace-nowrap">{s.department || '—'}</td>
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
                                return (
                                  <button
                                    key={opt.code}
                                    type="button"
                                    onClick={() => setStaffStatus(s.id, opt.code)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all active:scale-95 ${
                                      active
                                        ? opt.active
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
                    {filteredStaff.length === 0 ? 0 : (safePage - 1) * effectiveSize + 1}–
                    {Math.min(safePage * effectiveSize, filteredStaff.length)}
                  </strong>{' '}
                  of <strong className="text-slate-800">{filteredStaff.length}</strong>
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

          {/* Print-Only Daily Staff Attendance Sheet */}
          <div className="hidden print:block print-sheet bg-white rounded-lg p-4">
            <div className="flex items-start justify-between border-b border-slate-300 pb-3 mb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">{school.schoolName || 'My School'}</h2>
                <div className="text-xs font-semibold text-slate-700">
                  Daily Staff Attendance Register {department ? `— ${department}` : '— All Departments'}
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
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Emp Code</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Staff Name</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Designation</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Dept</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Arrival Time</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredStaff.map((s, idx) => {
                  const rec = draft[s.id] || { status: '', inTime: '' };
                  const saved = savedMap.get(s.id);
                  const arrival = rec.status ? resolveArrivalDisplay(rec, saved) : '—';
                  return (
                    <tr key={s.id}>
                      <td className="border border-slate-300 px-2 py-1">{idx + 1}</td>
                      <td className="border border-slate-300 px-2 py-1 font-mono">{s.employeeCode}</td>
                      <td className="border border-slate-300 px-2 py-1 font-semibold">{s.name}</td>
                      <td className="border border-slate-300 px-2 py-1">{s.designation || '—'}</td>
                      <td className="border border-slate-300 px-2 py-1">{s.department || '—'}</td>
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
                Monthly Staff Attendance Summary {department ? `— ${department}` : '— All Departments'} · {formatMonthLabel(month)}
              </div>
            </div>
            <div className="text-right text-[11px] text-slate-600">
              <div><strong>Staff:</strong> {filteredMonthlyRows.length}</div>
              <div><strong>Printed:</strong> {formatPKDate(today)}</div>
            </div>
          </div>

          <div className="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="text-xs font-bold text-slate-800">
              {department || 'All Departments'} — {formatMonthLabel(month)}
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span>{filteredMonthlyRows.length} staff member(s)</span>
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
                    No matching staff attendance records for this month.
                  </div>
                ) : (
                  filteredMonthlyRows.map((r) => {
                    const barColor = r.total === 0 ? 'bg-slate-200' : r.attendanceRate >= 75 ? 'bg-emerald-500' : 'bg-rose-500';
                    const badgeCls =
                      r.total === 0
                        ? 'bg-slate-100 text-slate-500'
                        : r.attendanceRate >= 75
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700';

                    return (
                      <div key={r.targetId} className="p-3.5 space-y-2">
                        <div className="flex items-center gap-2.5">
                          <StaffAvatar member={{ photoUrl: r.photoUrl }} name={r.name} />
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-bold text-slate-900 truncate">{r.name}</div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
                              <span className="font-mono font-semibold text-primary-700">{r.code}</span>
                              {r.designation && (
                                <>
                                  <span className="text-slate-300">·</span>
                                  <span className="truncate">{r.designation}</span>
                                </>
                              )}
                            </div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-xs font-bold shrink-0 ${badgeCls}`}>
                            {r.total ? `${r.attendanceRate}%` : '—'}
                          </span>
                        </div>

                        {/* Progress bar */}
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${barColor}`}
                            style={{ width: `${r.total ? r.attendanceRate : 0}%` }}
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
                      <th className="px-3 py-2.5 text-left whitespace-nowrap">Code</th>
                      <th className="px-3 py-2.5 text-left">Staff Name</th>
                      <th className="px-3 py-2.5 text-left">Designation</th>
                      <th className="px-2.5 py-2.5 text-left whitespace-nowrap">Dept</th>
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
                          No matching staff attendance records for this month.
                        </td>
                      </tr>
                    ) : (
                      filteredMonthlyRows.map((r) => {
                        const barColor = r.total === 0 ? 'bg-slate-200' : r.attendanceRate >= 75 ? 'bg-emerald-500' : 'bg-rose-500';
                        return (
                          <tr key={r.targetId} className="hover:bg-slate-50/70">
                            <td className="px-3 py-2 font-mono font-semibold text-primary-700 whitespace-nowrap">{r.code}</td>
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-2">
                                <span className="no-print"><StaffAvatar member={{ photoUrl: r.photoUrl }} name={r.name} /></span>
                                <span className="font-semibold text-slate-900 truncate max-w-[160px]" title={r.name}>{r.name}</span>
                              </div>
                            </td>
                            <td className="px-3 py-2 text-slate-600 max-w-[150px] truncate" title={r.designation || ''}>{r.designation || '—'}</td>
                            <td className="px-2.5 py-2 text-slate-600 whitespace-nowrap">{r.department || '—'}</td>
                            <td className="px-2 py-2 text-center font-semibold text-emerald-700">{r.Present}</td>
                            <td className="px-2 py-2 text-center font-semibold text-amber-700">{r.Late || 0}</td>
                            <td className="px-2 py-2 text-center font-semibold text-rose-700">{r.Absent}</td>
                            <td className="px-2 py-2 text-center font-semibold text-sky-700">{r.Leave}</td>
                            <td className="px-2 py-2 text-center text-slate-600">{r.total}</td>
                            <td className="px-3 py-2 text-right whitespace-nowrap">
                              <div className="inline-flex items-center justify-end gap-2">
                                <div className="hidden lg:block w-14 h-1.5 rounded-full bg-slate-100 overflow-hidden no-print">
                                  <div className={`h-full rounded-full ${barColor}`} style={{ width: `${r.total ? r.attendanceRate : 0}%` }} />
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                    r.total === 0
                                      ? 'bg-slate-100 text-slate-500'
                                      : r.attendanceRate >= 75
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-rose-50 text-rose-700'
                                  }`}
                                >
                                  {r.total ? `${r.attendanceRate}%` : '—'}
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
                    <th className="matrix-student-col px-2 sm:px-3 py-2.5 text-left sticky left-0 bg-slate-50 z-10 min-w-[125px] sm:min-w-[165px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">Staff</th>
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
                        No matching staff attendance records for this month.
                      </td>
                    </tr>
                  ) : (
                    filteredMonthlyRows.map((r) => (
                      <tr key={r.targetId} className="hover:bg-slate-50/70">
                        <td className="matrix-student-col px-2 sm:px-3 py-2 sticky left-0 bg-white z-10 border-r border-slate-100 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                          <div className="font-semibold text-slate-900 truncate max-w-[115px] sm:max-w-[150px]">{r.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">{r.code}</div>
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
                                  ? `${formatPKDate(d.iso)}: ${st}${detail?.inTime ? ` (In ${formatTime12h(detail.inTime)})` : ''}${detail?.remarks ? ` — ${detail.remarks}` : ''}`
                                  : formatPKDate(d.iso)
                              }
                              className={`px-1 py-2 text-center border-l border-slate-50 ${cellStyle}`}
                            >
                              {code}
                            </td>
                          );
                        })}
                        <td className="matrix-pct-col px-3 py-2 text-right font-bold">
                          {r.total ? `${r.attendanceRate}%` : '—'}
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

      {/* TAB 3: LEAVE REQUESTS */}
      {tab === 'leaves' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden text-xs">
          <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-800">Leave Requests</div>
            <span className="text-[11px] text-slate-500">{filteredLeaves.length} request(s)</span>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-slate-100">
            {filteredLeaves.length === 0 ? (
              <div className="px-4 py-10 text-center text-slate-400">No leave requests found.</div>
            ) : (
              filteredLeaves.map((l) => (
                <div key={l.id} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">{l.staffName}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{l.leaveType}</div>
                    </div>
                    <Badge label={l.status} />
                  </div>
                  <div className="text-[11px] font-mono text-slate-600">
                    {formatPKDate(l.fromDate)} → {formatPKDate(l.toDate)}
                  </div>
                  {l.reason && <div className="text-[11px] text-slate-500">{l.reason}</div>}
                  {isPrincipalOrAdmin && l.status === 'Pending' && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => reviewLeave({ id: l.id, status: 'Approved' })}
                        className="h-8 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg font-semibold inline-flex items-center justify-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => reviewLeave({ id: l.id, status: 'Rejected' })}
                        className="h-8 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-semibold inline-flex items-center justify-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] text-slate-500 uppercase tracking-wide">
                  <th className="py-2.5 px-3">Staff</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Dates</th>
                  <th className="py-2.5 px-3">Reason</th>
                  <th className="py-2.5 px-3">Status</th>
                  {isPrincipalOrAdmin && <th className="py-2.5 px-3 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLeaves.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{l.staffName}</td>
                    <td className="py-2.5 px-3">{l.leaveType}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-mono">{formatPKDate(l.fromDate)} to {formatPKDate(l.toDate)}</td>
                    <td className="py-2.5 px-3 text-slate-600">{l.reason}</td>
                    <td className="py-2.5 px-3"><Badge label={l.status} /></td>
                    {isPrincipalOrAdmin && (
                      <td className="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
                        {l.status === 'Pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => reviewLeave({ id: l.id, status: 'Approved' })}
                              className="p-1.5 bg-primary-50 text-primary-700 rounded-lg hover:bg-primary-100"
                              title="Approve"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => reviewLeave({ id: l.id, status: 'Rejected' })}
                              className="p-1.5 bg-rose-50 text-rose-700 rounded-lg hover:bg-rose-100"
                              title="Reject"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
                {filteredLeaves.length === 0 && (
                  <tr><td colSpan={isPrincipalOrAdmin ? 6 : 5} className="py-8 text-center text-slate-400">No leave requests found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Request Leave Modal */}
      <Modal open={lvModal} onClose={() => setLvModal(false)} title="Request Staff Leave" maxWidth="max-w-md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await createLeave(lvForm).unwrap();
              dispatch(pushToast({ message: 'Leave submitted.' }));
              setLvModal(false);
            } catch (err) {
              dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to submit leave.' }));
            }
          }}
          className="space-y-3 text-xs"
        >
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Staff Member</label>
            <select value={lvForm.staffId} onChange={(e) => setLvForm({ ...lvForm, staffId: e.target.value })} className="w-full px-3 py-2 border rounded-lg">
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.designation})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Leave Type</label>
            <select value={lvForm.leaveType} onChange={(e) => setLvForm({ ...lvForm, leaveType: e.target.value })} className="w-full px-3 py-2 border rounded-lg">
              <option value="Casual Leave">Casual Leave</option>
              <option value="Medical Leave">Medical Leave</option>
              <option value="Earned Leave">Earned Leave</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">From Date</label>
              <input type="date" value={lvForm.fromDate} onChange={(e) => setLvForm({ ...lvForm, fromDate: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">To Date</label>
              <input type="date" value={lvForm.toDate} onChange={(e) => setLvForm({ ...lvForm, toDate: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Reason *</label>
            <input type="text" required placeholder="Reason for leave" value={lvForm.reason} onChange={(e) => setLvForm({ ...lvForm, reason: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setLvModal(false)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">Submit</button>
          </div>
        </form>
      </Modal>

      {/* Password Verification Modal for Modifying Saved Attendance */}
      <Modal open={pwdModal} onClose={() => setPwdModal(false)} title="Password Required to Modify Saved Attendance" maxWidth="max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); executeSave(pwdInput); }} className="space-y-3 text-xs">
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
            Attendance for <strong>{formatPKDate(date)}</strong> has already been saved. As <strong>{user?.role}</strong>, please enter your account password to authorize changes.
          </div>
          {pwdError && <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg">{pwdError}</div>}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Your Password ({user?.email})</label>
            <PasswordInput required autoFocus value={pwdInput} onChange={(e) => setPwdInput(e.target.value)} placeholder="Enter your password" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPwdModal(false)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-primary-600 text-white font-semibold rounded-lg">
              {saving ? 'Verifying...' : 'Verify & Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Staff Row Log / Correction History Modal */}
      <Modal
        open={Boolean(historyStaff)}
        onClose={() => setHistoryStaff(null)}
        title={historyStaff ? `${historyStaff.name} · Attendance Log` : 'Attendance Log'}
        maxWidth="max-w-md"
      >
        {historyStaff && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
              <StaffAvatar member={historyStaff} />
              <div className="min-w-0 flex-1">
                <div className="font-bold text-slate-900">{historyStaff.name}</div>
                <div className="text-[11px] text-slate-500">
                  {historyStaff.employeeCode} · {historyStaff.designation}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-slate-400">Date</div>
                <div className="font-mono font-semibold text-slate-700">{formatPKDate(date)}</div>
              </div>
            </div>

            {historySaved ? (
              <div className="space-y-2.5">
                <div className="p-3 rounded-lg border border-slate-200 bg-white flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-slate-800">
                      Current Status: <span className="text-primary-700">{historySaved.status}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      In: <span className="font-mono">{resolveSavedInTime(historySaved)}</span> · Out:{' '}
                      <span className="font-mono">{historySaved.outTime ? formatTime12h(historySaved.outTime) : '—'}</span>
                    </div>
                    {historySaved.remarks && <div className="text-[11px] text-slate-500 mt-0.5">Note: {historySaved.remarks}</div>}
                  </div>
                  <Badge label={historySaved.status} />
                </div>

                {Array.isArray(historySaved.history) && historySaved.history.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Correction History</div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {[...historySaved.history].reverse().map((h, idx) => (
                        <div key={idx} className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-slate-800">
                              {h.previousStatus} → <span className="text-primary-700">{h.newStatus}</span>
                            </div>
                            <div className="text-[10px] text-slate-400">Corrected by {h.correctedBy || 'Staff'}</div>
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">{h.correctedAt}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800">
                Attendance for {formatPKDate(date)} has not been saved to the server for this staff member yet.
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
