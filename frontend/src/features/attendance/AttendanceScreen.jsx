import { useEffect, useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Download,
  FileText,
  History,
  LayoutGrid,
  List,
  Lock,
  Plus,
  Printer,
  Save,
  ShieldCheck,
  Users,
  X,
  XCircle,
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
  Present: ['On time', 'Regular duty'],
  Late: ['Traffic delay', 'Late arrival', 'Informed late'],
  Absent: ['Uninformed absence', 'Sick - No slip', 'Personal emergency'],
  Leave: ['Approved casual leave', 'Approved medical leave', 'Earned leave'],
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

function StaffAvatar({ member }) {
  const initials = (member?.name || 'S')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

  if (member?.photoUrl) {
    return (
      <img
        src={member.photoUrl}
        alt={member.name}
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
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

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

  const pendingLeavesCount = leaves.filter((l) => l.status === 'Pending').length;

  const departments = useMemo(() => {
    const set = new Set();
    for (const s of staff) {
      if (s.department) set.add(s.department);
    }
    return [...set].sort();
  }, [staff]);

  useEffect(() => {
    if (attFetching) return;
    const m = {};
    for (const s of staff) {
      const existing = existingDay.find((r) => r.targetId === s.id);
      const isWorking = (existing?.status || 'Present') === 'Present' || existing?.status === 'Late';
      m[s.id] = {
        status: existing?.status || 'Present',
        inTime: existing && isWorking ? normalizeTimeHM(existing.inTime || existing.updatedAt) : '',
        outTime: normalizeTimeHM(existing?.outTime),
        remarks: existing?.remarks || '',
      };
    }
    setDraft(m);
    setPage(1);
  }, [staff, existingDay, date, attFetching]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, department, pageSize, tab, lowAttOnly]);

  // ── Derived state (all hooks stay before any conditional return) ────────────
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
    let unsavedCount = 0;

    for (const s of deptStaff) {
      const rec = draft[s.id] || { status: 'Present', inTime: '', outTime: '', remarks: '' };
      if (rec.status === 'Present') Present++;
      else if (rec.status === 'Late') Late++;
      else if (rec.status === 'Absent') Absent++;
      else if (rec.status === 'Leave') Leave++;

      const saved = savedMap.get(s.id);
      const savedIsWorking = saved && (saved.status === 'Present' || saved.status === 'Late');
      const savedIn = savedIsWorking ? normalizeTimeHM(saved.inTime || saved.updatedAt) : '';
      if (!saved) {
        unsavedCount++;
      } else if (
        saved.status !== rec.status ||
        (saved.remarks || '') !== (rec.remarks || '') ||
        savedIn !== (rec.inTime || '') ||
        normalizeTimeHM(saved.outTime) !== (rec.outTime || '')
      ) {
        unsavedCount++;
      }
    }

    const attending = Present + Late;
    const pct = total ? Math.round((attending / total) * 100) : 0;
    return { total, Present, Late, Absent, Leave, attending, pct, unsavedCount };
  }, [deptStaff, draft, savedMap]);

  const filteredStaff = useMemo(() => {
    return deptStaff.filter((s) => {
      if (!matchesSearch(search, s.name, s.employeeCode, s.designation, s.department, s.phone)) return false;
      const st = draft[s.id]?.status || 'Present';
      if (statusFilter === 'PRESENT_GROUP') return st === 'Present' || st === 'Late';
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

  const filteredLeaves = useMemo(() => {
    return leaves.filter((l) => matchesSearch(search, l.staffName, l.leaveType, l.reason, l.status));
  }, [leaves, search]);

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
      const cur = prev[staffId] || { status: 'Present', inTime: '', outTime: '', remarks: '' };
      const isWorking = nextStatus === 'Present' || nextStatus === 'Late';
      const saved = savedMap.get(staffId);
      const savedIn = saved && (saved.status === 'Present' || saved.status === 'Late')
        ? normalizeTimeHM(saved.inTime || saved.updatedAt)
        : '';
      return {
        ...prev,
        [staffId]: {
          ...cur,
          status: nextStatus,
          inTime: isWorking ? (cur.inTime || savedIn) : '',
          outTime: isWorking ? cur.outTime : '',
        },
      };
    });
  };

  const updateStaffField = (staffId, patch) => {
    setDraft((prev) => {
      const cur = prev[staffId] || { status: 'Present', inTime: '', outTime: '', remarks: '' };
      return { ...prev, [staffId]: { ...cur, ...patch } };
    });
  };

  const markAllPresent = () => {
    const next = { ...draft };
    for (const s of deptStaff) {
      const cur = next[s.id] || {};
      const saved = savedMap.get(s.id);
      const savedIn = saved && (saved.status === 'Present' || saved.status === 'Late')
        ? normalizeTimeHM(saved.inTime || saved.updatedAt)
        : '';
      next[s.id] = {
        ...cur,
        status: 'Present',
        inTime: cur.inTime || savedIn || '',
        outTime: cur.outTime || '',
        remarks: cur.remarks || '',
      };
    }
    setDraft(next);
    dispatch(pushToast({ message: `Marked ${deptStaff.length} staff member(s) Present in draft. Click Save Attendance to record.` }));
  };

  const buildRecords = () =>
    deptStaff.map((s) => {
      const rec = draft[s.id] || { status: 'Present', inTime: '', outTime: '', remarks: '' };
      const isWorking = rec.status === 'Present' || rec.status === 'Late';
      const inVal = isWorking && rec.inTime ? normalizeTimeHM(rec.inTime) : '';
      const outVal = isWorking ? (rec.outTime || '') : '';
      return {
        targetId: s.id,
        status: rec.status,
        ...(inVal ? { inTime: inVal } : {}),
        outTime: outVal,
        remarks: rec.remarks || '',
      };
    });

  const hasModifiedSavedRecord = () => {
    return deptStaff.some((s) => {
      const existing = savedMap.get(s.id);
      if (!existing) return false;
      const rec = draft[s.id] || { status: 'Present', inTime: '', outTime: '', remarks: '' };
      const existingIsWorking = existing.status === 'Present' || existing.status === 'Late';
      const existingIn = existingIsWorking ? normalizeTimeHM(existing.inTime || existing.updatedAt) : '';
      return (
        existing.status !== rec.status ||
        (existing.remarks || '') !== (rec.remarks || '') ||
        existingIn !== (rec.inTime || '') ||
        normalizeTimeHM(existing.outTime) !== (rec.outTime || '')
      );
    });
  };

  const executeSave = async (password = '') => {
    const records = buildRecords();
    if (!records.length) return;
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
          Status: rec.status || 'Present',
          InTime: rec.inTime ? formatTime12h(rec.inTime) : (saved ? resolveSavedInTime(saved) : 'Not Saved'),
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

  const toggleStatusFilter = (target) => {
    setStatusFilter((cur) => (cur === target ? 'ALL' : target));
  };

  const hasSavedForDate = existingDay.length > 0;
  const historySaved = historyStaff ? savedMap.get(historyStaff.id) : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Staff Attendance & Leave"
        subtitle="Mark daily staff attendance, track check-in times, print monthly registers, and review leave requests"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {tab === 'leaves' && (
              <button
                type="button"
                onClick={() => {
                  setLvForm({
                    staffId: staff[0]?.id || '',
                    leaveType: 'Casual Leave',
                    fromDate: today,
                    toDate: today,
                    reason: '',
                  });
                  setLvModal(true);
                }}
                className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Request Leave
              </button>
            )}
            <button
              type="button"
              onClick={tab === 'monthly' ? exportMonthly : exportDaily}
              disabled={tab === 'monthly' ? !filteredMonthlyRows.length : !filteredStaff.length}
              className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" /> Export Register
            </button>
          </div>
        }
      />

      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 no-print">
        <div className="inline-flex flex-wrap items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setTab('mark')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              tab === 'mark' ? 'bg-primary-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <CheckCheck className="w-3.5 h-3.5" /> Daily Attendance
          </button>
          <button
            type="button"
            onClick={() => setTab('monthly')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              tab === 'monthly' ? 'bg-primary-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" /> Monthly Register
          </button>
          <button
            type="button"
            onClick={() => setTab('leaves')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
              tab === 'leaves' ? 'bg-primary-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Leave Requests</span>
            {pendingLeavesCount > 0 && (
              <span
                className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${
                  tab === 'leaves' ? 'bg-white/25 text-white' : 'bg-rose-500 text-white'
                }`}
              >
                {pendingLeavesCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-end gap-3 no-print">
        {tab !== 'leaves' && (
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Department</label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium min-w-[140px]"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>
        )}

        {tab === 'mark' && (
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Date (PKT)</label>
            <input
              type="date"
              value={date}
              max={today}
              onChange={(e) => handleDateChange(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium"
            />
          </div>
        )}

        {tab === 'monthly' && (
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Month</label>
            <input
              type="month"
              value={month}
              max={currentMonth}
              onChange={(e) => handleMonthChange(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-medium"
            />
          </div>
        )}

        <div className="flex-1 min-w-[200px]">
          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
            {tab === 'leaves' ? 'Search Leave Requests' : 'Search Staff'}
          </label>
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={
              tab === 'leaves'
                ? 'Search staff name, leave type, reason...'
                : 'Search staff name, emp code, designation, or phone...'
            }
          />
        </div>

        <div className="flex items-center gap-2 ml-auto">
          {tab === 'monthly' && (
            <>
              <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setMonthlyView('summary')}
                  className={`px-2.5 py-2 text-xs font-semibold flex items-center gap-1 ${
                    monthlyView === 'summary' ? 'bg-primary-50 text-primary-700' : 'bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <List className="w-3.5 h-3.5" /> Summary
                </button>
                <button
                  type="button"
                  onClick={() => setMonthlyView('matrix')}
                  className={`px-2.5 py-2 text-xs font-semibold flex items-center gap-1 border-l border-slate-200 ${
                    monthlyView === 'matrix' ? 'bg-primary-50 text-primary-700' : 'bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" /> Day Grid
                </button>
              </div>
              <button
                type="button"
                onClick={() => setLowAttOnly((v) => !v)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors ${
                  lowAttOnly
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" /> Below 75%
              </button>
            </>
          )}
          {tab !== 'leaves' && (
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" /> {tab === 'monthly' ? 'Print Summary' : 'Print List'}
            </button>
          )}
        </div>
      </div>

      {/* Date Status Banner */}
      {tab === 'mark' && (
        attFetching ? (
          <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs text-slate-500 no-print">
            Loading staff attendance records for {formatPKDate(date)}...
          </div>
        ) : hasSavedForDate ? (
          <div className="bg-primary-50/70 border border-primary-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-primary-900 no-print">
            <div className="flex items-center gap-2 font-medium">
              {isAdmin ? (
                <ShieldCheck className="w-4 h-4 text-primary-600 shrink-0" />
              ) : (
                <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              <span>
                <strong>{formatPKDateFriendly(date)}</strong> — Last updated{' '}
                <strong className="font-mono">{existingDay[0]?.updatedAt || 'on server'}</strong>
                {' · '}
                {isAdmin ? 'Admin can edit without password' : 'Editing saved rows requires your password'}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <span className="font-semibold text-primary-800">{existingDay.length} saved record(s)</span>
              {summary.unsavedCount > 0 && (
                <Badge variant="amber">{summary.unsavedCount} unsaved change(s)</Badge>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 no-print">
            <div className="flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                No staff attendance has been saved for <strong>{formatPKDateFriendly(date)}</strong> yet. Mark statuses below and click Save Attendance.
              </span>
            </div>
            <Badge variant="slate">Not Marked</Badge>
          </div>
        )
      )}

      {/* TAB 1: DAILY ATTENDANCE */}
      {tab === 'mark' && (
        <>
          {/* Interactive Summary Ring + Clickable Filter Cards */}
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center no-print">
            <div className="lg:col-span-3 flex items-center gap-3 lg:border-r lg:border-slate-100 pr-2">
              <div className="relative w-14 h-14 shrink-0">
                <svg viewBox="0 0 64 64" className="w-14 h-14 -rotate-90">
                  <circle cx="32" cy="32" r="26" fill="none" stroke="#f1f5f9" strokeWidth="6" />
                  <circle
                    cx="32"
                    cy="32"
                    r="26"
                    fill="none"
                    stroke="#11999D"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={`${(summary.pct / 100) * (2 * Math.PI * 26)} ${2 * Math.PI * 26}`}
                    style={{ transition: 'stroke-dasharray 0.4s ease' }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[11px] font-bold text-slate-900 leading-none">{summary.pct}%</span>
                  <span className="text-[8px] text-slate-400 mt-0.5">Present</span>
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900">Staff Attendance Rate</div>
                <div className="text-[11px] font-semibold text-primary-700 mt-0.5">
                  {summary.attending} / {summary.total} Working
                </div>
                <div className="text-[10px] text-slate-400 truncate mt-0.5">
                  {department || 'All Departments'} · {formatPKDate(date)}
                </div>
              </div>
            </div>

            <div className="lg:col-span-9 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className={`text-left rounded-xl border p-2.5 flex items-center gap-2.5 transition-all ${
                  statusFilter === 'ALL'
                    ? 'bg-slate-50 border-slate-400 ring-2 ring-slate-200'
                    : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                }`}
              >
                <Users className="w-4 h-4 text-slate-500 shrink-0" />
                <div>
                  <div className="text-[11px] text-slate-500 font-medium">Active Staff</div>
                  <div className="text-base font-bold text-slate-900 leading-tight">{summary.total}</div>
                  <div className="text-[10px] text-slate-400">{departments.length || 1} dept(s)</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => toggleStatusFilter('PRESENT_GROUP')}
                className={`text-left rounded-xl border p-2.5 flex items-center gap-2.5 transition-all ${
                  statusFilter === 'PRESENT_GROUP'
                    ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-200'
                    : 'bg-emerald-50/60 border-emerald-200 hover:border-emerald-300'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <div className="text-[11px] text-emerald-700 font-medium">Present & Late</div>
                  <div className="text-base font-bold text-emerald-900 leading-tight">{summary.attending}</div>
                  <div className="text-[10px] text-emerald-700">
                    {summary.Present} On Time · {summary.Late} Late
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => toggleStatusFilter('Absent')}
                className={`text-left rounded-xl border p-2.5 flex items-center gap-2.5 transition-all ${
                  statusFilter === 'Absent'
                    ? 'bg-rose-50 border-rose-400 ring-2 ring-rose-200'
                    : 'bg-rose-50/60 border-rose-200 hover:border-rose-300'
                }`}
              >
                <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <div>
                  <div className="text-[11px] text-rose-700 font-medium">Absent</div>
                  <div className="text-base font-bold text-rose-900 leading-tight">{summary.Absent}</div>
                  <div className="text-[10px] text-rose-600">
                    {summary.Absent === 0 ? 'Zero absentees' : 'Click to filter'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => toggleStatusFilter('Leave')}
                className={`text-left rounded-xl border p-2.5 flex items-center gap-2.5 transition-all ${
                  statusFilter === 'Leave'
                    ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-200'
                    : 'bg-amber-50/60 border-amber-200 hover:border-amber-300'
                }`}
              >
                <CalendarDays className="w-4 h-4 text-amber-600 shrink-0" />
                <div>
                  <div className="text-[11px] text-amber-800 font-medium">On Leave</div>
                  <div className="text-base font-bold text-amber-900 leading-tight">{summary.Leave}</div>
                  <div className="text-[10px] text-amber-700">{pendingLeavesCount} pending req(s)</div>
                </div>
              </button>
            </div>
          </div>

          {/* Quick Status Filter Pills + Daily Marking Actions */}
          <div className="bg-white rounded-xl border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 no-print">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-400 font-semibold mr-1">Filter:</span>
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
                  className={`px-2.5 py-1 rounded-full font-semibold border transition-colors ${
                    statusFilter === pill.id
                      ? 'bg-primary-600 text-white border-primary-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={markAllPresent}
                disabled={!deptStaff.length}
                className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Mark All Present
              </button>
              <button
                type="button"
                disabled={saving || !deptStaff.length}
                onClick={handleSaveClick}
                className="px-3.5 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Attendance'}
                {summary.unsavedCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 bg-white/20 rounded-full text-[10px] font-bold">
                    {summary.unsavedCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Single-Screen Daily Staff Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm no-print">
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="px-2.5 py-2.5 text-left">Emp Code</th>
                    <th className="px-2.5 py-2.5 text-left">Staff Member</th>
                    <th className="px-2.5 py-2.5 text-left">Attendance Status</th>
                    <th className="px-2.5 py-2.5 text-left">In Time</th>
                    <th className="px-2.5 py-2.5 text-left">Out Time</th>
                    <th className="px-2.5 py-2.5 text-left">Remarks</th>
                    <th className="px-2.5 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleStaff.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-400 text-xs">
                        {staff.length === 0
                          ? 'No active staff members found.'
                          : 'No staff match your current search or filter.'}
                      </td>
                    </tr>
                  ) : (
                    visibleStaff.map((s) => {
                      const rec = draft[s.id] || { status: 'Present', inTime: '', outTime: '', remarks: '' };
                      const saved = savedMap.get(s.id);
                      const savedIsWorking = saved && (saved.status === 'Present' || saved.status === 'Late');
                      const savedIn = savedIsWorking ? normalizeTimeHM(saved.inTime || saved.updatedAt) : '';
                      const isModified =
                        !saved ||
                        saved.status !== rec.status ||
                        (saved.remarks || '') !== (rec.remarks || '') ||
                        savedIn !== (rec.inTime || '') ||
                        normalizeTimeHM(saved.outTime) !== (rec.outTime || '');
                      const isWorking = rec.status === 'Present' || rec.status === 'Late';
                      const quickList = QUICK_REMARKS[rec.status] || [];

                      return (
                        <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="px-2.5 py-2 font-mono font-semibold text-slate-700 whitespace-nowrap">
                            {s.employeeCode}
                          </td>
                          <td className="px-2.5 py-2">
                            <div className="flex items-center gap-2">
                              <StaffAvatar member={s} />
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 flex items-center gap-1 leading-tight">
                                  <span className="truncate max-w-[140px]" title={s.name}>{s.name}</span>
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
                                <div className="text-[10px] text-slate-400 truncate max-w-[175px]">
                                  {s.designation}{s.department ? ` · ${s.department}` : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            <div className="inline-flex gap-1">
                              {STATUS_OPTIONS.map((opt) => {
                                const active = rec.status === opt.code;
                                return (
                                  <button
                                    key={opt.code}
                                    type="button"
                                    onClick={() => setStaffStatus(s.id, opt.code)}
                                    className={`px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                                      active ? opt.active : opt.idle
                                    }`}
                                  >
                                    {opt.code}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap font-mono text-slate-700">
                            {isWorking ? (
                              <input
                                type="time"
                                value={rec.inTime || ''}
                                title={rec.inTime ? 'Check-In Time (PKT)' : 'Auto-fills current PKT time on save'}
                                onChange={(e) => updateStaffField(s.id, { inTime: e.target.value })}
                                className="px-1.5 py-1 border border-slate-200 rounded-md text-[11px] font-mono text-slate-700 w-[92px]"
                              />
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2 whitespace-nowrap">
                            {isWorking ? (
                              <input
                                type="time"
                                value={rec.outTime || ''}
                                onChange={(e) => updateStaffField(s.id, { outTime: e.target.value })}
                                className="px-1.5 py-1 border border-slate-200 rounded-md text-[11px] font-mono text-slate-700 w-[92px]"
                              />
                            ) : (
                              <span className="text-slate-400 font-mono">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2">
                            <input
                              type="text"
                              list={`srem_${s.id}`}
                              placeholder={quickList[0] || 'Optional note...'}
                              value={rec.remarks}
                              onChange={(e) => updateStaffField(s.id, { remarks: e.target.value })}
                              className="w-full min-w-[110px] max-w-[155px] px-2 py-1 border border-slate-200 rounded-md text-[11px]"
                            />
                            <datalist id={`srem_${s.id}`}>
                              {quickList.map((txt) => (
                                <option key={txt} value={txt} />
                              ))}
                            </datalist>
                          </td>
                          <td className="px-2.5 py-2 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {rec.status === 'Leave' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setLvForm({
                                      staffId: s.id,
                                      leaveType: 'Casual Leave',
                                      fromDate: date,
                                      toDate: date,
                                      reason: rec.remarks || '',
                                    });
                                    setLvModal(true);
                                  }}
                                  className="px-2 py-1 rounded-md border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-700 text-[11px] font-semibold inline-flex items-center gap-1"
                                  title="Log leave request for this staff member"
                                >
                                  <FileText className="w-3 h-3" /> Leave
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setHistoryStaff(s)}
                                title="View attendance record & correction history"
                                className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <History className="w-3 h-3" /> Log
                              </button>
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
            <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <span>
                  Showing{' '}
                  <strong className="text-slate-800">
                    {filteredStaff.length === 0 ? 0 : (safePage - 1) * effectiveSize + 1}–
                    {Math.min(safePage * effectiveSize, filteredStaff.length)}
                  </strong>{' '}
                  of <strong className="text-slate-800">{filteredStaff.length}</strong> staff member(s)
                  {filteredStaff.length !== deptStaff.length ? ` (filtered from ${deptStaff.length})` : ''}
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

          {/* Printable Daily Staff List */}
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
                <div><strong>Rate:</strong> {summary.pct}% ({summary.attending}/{summary.total})</div>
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
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Status</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">In Time</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Out Time</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">Remarks</th>
                </tr>
              </thead>
              <tbody>
                {filteredStaff.map((s, idx) => {
                  const rec = draft[s.id] || { status: 'Present', outTime: '', remarks: '' };
                  const saved = savedMap.get(s.id);
                  return (
                    <tr key={s.id}>
                      <td className="border border-slate-300 px-2 py-1">{idx + 1}</td>
                      <td className="border border-slate-300 px-2 py-1 font-mono">{s.employeeCode}</td>
                      <td className="border border-slate-300 px-2 py-1 font-semibold">{s.name}</td>
                      <td className="border border-slate-300 px-2 py-1">{s.designation}</td>
                      <td className="border border-slate-300 px-2 py-1 font-semibold">
                        {saved ? rec.status : `${rec.status} (Draft)`}
                      </td>
                      <td className="border border-slate-300 px-2 py-1 font-mono">{rec.inTime ? formatTime12h(rec.inTime) : resolveSavedInTime(saved)}</td>
                      <td className="border border-slate-300 px-2 py-1 font-mono">{rec.outTime ? formatTime12h(rec.outTime) : '—'}</td>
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
          <div className="hidden print:flex items-start justify-between border-b border-slate-300 p-4 mb-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">{school.schoolName || 'My School'}</h2>
              <div className="text-xs font-semibold text-slate-700">
                Monthly Staff Attendance Summary {department ? `— ${department}` : ''} · {month}
              </div>
            </div>
            <div className="text-right text-[11px] text-slate-600">
              <div><strong>Staff:</strong> {filteredMonthlyRows.length}</div>
              <div><strong>Printed:</strong> {formatPKDate(today)}</div>
            </div>
          </div>

          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="text-xs font-bold text-slate-800">
              Monthly Staff Register {department ? `— ${department}` : ''} · {month}
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              {repFetching && <span>Refreshing...</span>}
              <span>{filteredMonthlyRows.length} staff member(s)</span>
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
                    <th className="px-2.5 py-2.5 text-left whitespace-nowrap">Code</th>
                    <th className="px-2.5 py-2.5 text-left">Staff Name</th>
                    <th className="px-2.5 py-2.5 text-left">Designation</th>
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
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                        No matching staff attendance records for this month.
                      </td>
                    </tr>
                  ) : (
                    filteredMonthlyRows.map((r) => (
                      <tr key={r.targetId} className="hover:bg-slate-50/70">
                        <td className="px-2.5 py-2 font-mono font-semibold text-slate-700 whitespace-nowrap">{r.code}</td>
                        <td className="px-2.5 py-2 font-semibold text-slate-900 max-w-[160px] truncate" title={r.name}>{r.name}</td>
                        <td className="px-2.5 py-2 text-slate-600 max-w-[150px] truncate" title={r.designation}>{r.designation}</td>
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
                                : r.attendanceRate >= 75
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {r.total ? `${r.attendanceRate}%` : '—'}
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
                    <th className="px-2 sm:px-3 py-2.5 text-left sticky left-0 bg-slate-50 z-10 min-w-[120px] sm:min-w-[160px] shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">Staff Member</th>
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
                        No matching staff attendance records for this month.
                      </td>
                    </tr>
                  ) : (
                    filteredMonthlyRows.map((r) => (
                      <tr key={r.targetId} className="hover:bg-slate-50/70">
                        <td className="px-2 sm:px-3 py-2 sticky left-0 bg-white z-10 border-r border-slate-100 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.08)]">
                          <div className="font-semibold text-slate-900 truncate max-w-[110px] sm:max-w-[145px]">{r.name}</div>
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
                        <td className="px-3 py-2 text-right font-bold">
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
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50 border-b text-[11px] text-slate-500 uppercase">
                <th className="py-3 px-4">Staff</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Dates</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4">Status</th>
                {isPrincipalOrAdmin && <th className="py-3 px-4 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLeaves.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-semibold text-slate-900">{l.staffName}</td>
                  <td className="py-3 px-4">{l.leaveType}</td>
                  <td className="py-3 px-4 whitespace-nowrap font-mono">{formatPKDate(l.fromDate)} to {formatPKDate(l.toDate)}</td>
                  <td className="py-3 px-4 text-slate-600">{l.reason}</td>
                  <td className="py-3 px-4"><Badge label={l.status} /></td>
                  {isPrincipalOrAdmin && (
                    <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                      {l.status === 'Pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => reviewLeave({ id: l.id, status: 'Approved' })}
                            className="p-1.5 bg-primary-50 text-primary-700 rounded hover:bg-primary-100"
                            title="Approve"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => reviewLeave({ id: l.id, status: 'Rejected' })}
                            className="p-1.5 bg-rose-50 text-rose-700 rounded hover:bg-rose-100"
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
