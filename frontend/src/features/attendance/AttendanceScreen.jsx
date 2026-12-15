import { useEffect, useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Check, CheckCheck, Lock, Plus, ShieldCheck, X } from 'lucide-react';
import {
  useCreateLeaveMutation,
  useGetAttendanceQuery,
  useGetAttendanceReportQuery,
  useGetLeavesQuery,
  useGetStaffQuery,
  useMarkAttendanceMutation,
  useReviewLeaveMutation,
  useSelfCheckAttendanceMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import PasswordInput from '../../components/ui/PasswordInput.jsx';
import { formatPKDate, karachiToday, ROLE_NAMES } from '../../utils/pkHelpers.js';

const STATUS_BUTTONS = [
  { id: 'Present', active: 'bg-primary-600 text-white shadow-sm' },
  { id: 'Absent', active: 'bg-rose-600 text-white shadow-sm' },
  { id: 'Late', active: 'bg-amber-500 text-white shadow-sm' },
  { id: 'Leave', active: 'bg-sky-600 text-white shadow-sm' },
];

export default function AttendanceScreen() {
  const dispatch = useDispatch();
  const { user, isPrincipalOrAdmin, isTeacher } = useAuth();
  const isAdmin = user?.role === ROLE_NAMES.ADMIN;

  const [tab, setTab] = useState('mark'); // mark | history | summary | leaves
  const [kpiFilter, setKpiFilter] = useState('ALL'); // ALL | PRESENT_LATE | ABSENT_LEAVE
  const [date, setDate] = useState(karachiToday());
  const [draft, setDraft] = useState({});
  const [historyFilter, setHistoryFilter] = useState({ startDate: '', endDate: '', targetId: '', status: '' });
  const [pwdModal, setPwdModal] = useState(false);
  const [pwdInput, setPwdInput] = useState('');
  const [pwdError, setPwdError] = useState('');
  const [lvModal, setLvModal] = useState(false);
  const [lateReason, setLateReason] = useState('');
  const [lvForm, setLvForm] = useState({ staffId: '', leaveType: 'Casual Leave', fromDate: karachiToday(), toDate: karachiToday(), reason: '' });

  const { data: stfRes } = useGetStaffQuery({ status: 'Active' });
  const { data: dayAttRes } = useGetAttendanceQuery({ date });
  const { data: allHistoryRes } = useGetAttendanceQuery(historyFilter, { skip: tab !== 'history' });
  const { data: repRes } = useGetAttendanceReportQuery(
    { startDate: historyFilter.startDate, endDate: historyFilter.endDate },
    { skip: tab !== 'summary' }
  );
  const { data: lvRes } = useGetLeavesQuery();
  const { data: myHistRes } = useGetAttendanceQuery({}, { skip: !isTeacher });

  const [markAttendance, { isLoading }] = useMarkAttendanceMutation();
  const [createLeave] = useCreateLeaveMutation();
  const [reviewLeave] = useReviewLeaveMutation();
  const [selfCheck, { isLoading: selfChecking }] = useSelfCheckAttendanceMutation();

  const staff = stfRes?.data || [];

  const existingDay = useMemo(() => dayAttRes?.data || [], [dayAttRes]);
  const leaves = useMemo(() => lvRes?.data || [], [lvRes]);
  const history = useMemo(() => myHistRes?.data || [], [myHistRes]);
  const pendingLeavesCount = leaves.filter((l) => l.status === 'Pending').length;

  useEffect(() => {
    const m = {};
    for (const r of existingDay) {
      m[r.targetId] = {
        status: r.status,
        inTime: r.inTime ?? (r.status === 'Present' || r.status === 'Late' ? '08:00' : ''),
        outTime: r.outTime ?? (r.status === 'Present' || r.status === 'Late' ? '14:00' : ''),
        remarks: r.remarks || '',
        history: r.history || [],
      };
    }
    setDraft(m);
  }, [existingDay, date]);

  if (isTeacher) {
    const todayRec = existingDay[0] || null;
    const myLeaves = leaves;
    const submitSelfLeave = async (e) => {
      e.preventDefault();
      try {
        await createLeave({ ...lvForm, staffId: user?.staffId || 'self' }).unwrap();
        dispatch(pushToast({ message: 'Leave request submitted for approval.' }));
        setLvModal(false);
        setLvForm({ staffId: '', leaveType: 'Casual Leave', fromDate: karachiToday(), toDate: karachiToday(), reason: '' });
      } catch (err) {
        dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to submit leave.' }));
      }
    };
    const handleSelfCheck = async (action) => {
      try {
        const res = await selfCheck(action === 'checkin' ? { action, reason: lateReason } : { action }).unwrap();
        dispatch(pushToast({
          message: action === 'checkin'
            ? `Checked in at ${res.data?.inTime || 'now'} PKT (${res.data?.status}).`
            : `Checked out at ${res.data?.outTime || 'now'} PKT.`,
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
            <div className="text-xs font-bold text-slate-800">Today&apos;s Attendance ({formatPKDate(karachiToday())})</div>
            <div className="text-[11px] text-slate-500 mt-0.5">School on-time cutoff: <strong>08:15 AM PKT</strong> (check-ins after 08:15 AM are marked Late with timestamp).</div>
            <div className="flex flex-wrap items-center gap-4 mt-2 text-xs">
              <span>Status: <strong>{todayRec?.status || 'Not Checked In'}</strong></span>
              <span>In Time: <strong className="font-mono text-emerald-700">{todayRec?.inTime || '—'}</strong></span>
              <span>Out Time: <strong className="font-mono text-slate-800">{todayRec?.outTime || '—'}</strong></span>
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
                    <td className="px-4 py-2.5 font-mono text-emerald-700">{h.inTime || '—'}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-700">{h.outTime || '—'}</td>
                    <td className="px-4 py-2.5 text-slate-500">{h.remarks || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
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

  const markAllPresent = () => {
    const next = { ...draft };
    for (const s of staff) {
      const prev = next[s.id] || {};
      next[s.id] = {
        ...prev,
        status: 'Present',
        inTime: prev.inTime || '08:00',
        outTime: prev.outTime || '14:00',
      };
    }
    setDraft(next);
  };

  const buildRecords = () => staff.map((s) => {
    const st = draft[s.id]?.status || 'Present';
    const isWorking = st === 'Present' || st === 'Late';
    return {
      targetId: s.id,
      status: st,
      inTime: draft[s.id]?.inTime ?? (isWorking ? '08:00' : ''),
      outTime: draft[s.id]?.outTime ?? (isWorking ? '14:00' : ''),
      remarks: draft[s.id]?.remarks || '',
    };
  });

  const hasModifiedSavedRecord = () => {
    return staff.some((s) => {
      const existing = existingDay.find((a) => a.targetId === s.id);
      if (!existing) return false;
      const nextStatus = draft[s.id]?.status || 'Present';
      const nextIn = draft[s.id]?.inTime ?? (nextStatus === 'Present' || nextStatus === 'Late' ? '08:00' : '');
      const nextOut = draft[s.id]?.outTime ?? (nextStatus === 'Present' || nextStatus === 'Late' ? '14:00' : '');
      const nextRemarks = draft[s.id]?.remarks || '';
      return (
        existing.status !== nextStatus ||
        (existing.remarks || '') !== nextRemarks ||
        (existing.inTime || '') !== nextIn ||
        (existing.outTime || '') !== nextOut
      );
    });
  };

  const executeSave = async (password = '') => {
    const records = buildRecords();
    if (!records.length) return;
    try {
      const res = await markAttendance({ date, records, password }).unwrap();
      dispatch(pushToast({ message: `Staff attendance saved for ${formatPKDate(date)} (${res.data.createdCount} marked, ${res.data.correctedCount} updated).` }));
      setPwdModal(false);
      setPwdInput('');
      setPwdError('');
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

  const presentOrLateCount = staff.filter((s) => {
    const st = draft[s.id]?.status || 'Present';
    return st === 'Present' || st === 'Late';
  }).length;
  const absentOrLeaveCount = staff.length - presentOrLateCount;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Staff Attendance & Leave Requests"
        subtitle="Mark daily staff attendance, inspect date-wise records, and manage staff leave approvals (Asia/Karachi)"
      />

      {/* Interactive KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <button
          type="button"
          onClick={() => { setTab('mark'); setKpiFilter('ALL'); }}
          className={`text-left bg-white border rounded-xl p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary-400 ${tab === 'mark' && kpiFilter === 'ALL' ? 'border-primary-500 ring-2 ring-primary-100' : 'border-slate-200/80'}`}
        >
          <div className="text-slate-500 font-medium">Active Staff</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{staff.length}</div>
          <div className="text-[10px] text-primary-600 font-semibold mt-1">Click to view all</div>
        </button>
        <button
          type="button"
          onClick={() => { setTab('mark'); setKpiFilter((f) => (f === 'PRESENT_LATE' ? 'ALL' : 'PRESENT_LATE')); }}
          className={`text-left bg-white border rounded-xl p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary-400 ${tab === 'mark' && kpiFilter === 'PRESENT_LATE' ? 'border-primary-500 ring-2 ring-primary-100' : 'border-slate-200/80'}`}
        >
          <div className="text-slate-500 font-medium">Present / Late ({formatPKDate(date)})</div>
          <div className="text-xl font-bold text-primary-700 mt-1">{presentOrLateCount}</div>
          <div className="text-[10px] text-primary-600 font-semibold mt-1">Click to filter</div>
        </button>
        <button
          type="button"
          onClick={() => { setTab('mark'); setKpiFilter((f) => (f === 'ABSENT_LEAVE' ? 'ALL' : 'ABSENT_LEAVE')); }}
          className={`text-left bg-white border rounded-xl p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-rose-400 ${tab === 'mark' && kpiFilter === 'ABSENT_LEAVE' ? 'border-rose-500 ring-2 ring-rose-100' : 'border-slate-200/80'}`}
        >
          <div className="text-slate-500 font-medium">Absent / On Leave</div>
          <div className="text-xl font-bold text-rose-600 mt-1">{absentOrLeaveCount}</div>
          <div className="text-[10px] text-rose-600 font-semibold mt-1">Click to filter</div>
        </button>
        <button
          type="button"
          onClick={() => setTab('leaves')}
          className={`text-left bg-white border rounded-xl p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-amber-400 ${tab === 'leaves' ? 'border-amber-500 ring-2 ring-amber-100' : 'border-slate-200/80'}`}
        >
          <div className="text-slate-500 font-medium">Pending Leave Requests</div>
          <div className="text-xl font-bold text-amber-600 mt-1">{pendingLeavesCount}</div>
          <div className="text-[10px] text-amber-600 font-semibold mt-1">Click to review</div>
        </button>
      </div>

      {/* Sleek Segmented Tab Bar */}
      <div className="inline-flex flex-wrap gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80">
        {[
          { id: 'mark', label: 'Mark Daily Attendance' },
          { id: 'history', label: 'Attendance Records' },
          { id: 'summary', label: 'Monthly Summary' },
          { id: 'leaves', label: 'Leave Requests', badge: pendingLeavesCount },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
              tab === t.id ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>{t.label}</span>
            {t.badge > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold inline-flex items-center justify-center">
                {t.badge > 99 ? '99+' : t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {tab === 'mark' && (
        <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm overflow-hidden text-xs">
          <div className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/50">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label className="font-semibold text-slate-700 whitespace-nowrap">Date:</label>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="px-3 py-1.5 border rounded-lg bg-white font-medium" />
              </div>
              {existingDay.length > 0 && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium">
                  {isAdmin ? <ShieldCheck className="w-3.5 h-3.5 text-primary-600" /> : <Lock className="w-3.5 h-3.5 text-amber-600" />}
                  {isAdmin
                    ? 'Saved date (Admin can edit without password)'
                    : 'Saved date (Editing requires your password)'}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={markAllPresent}
                disabled={!staff.length}
                className="px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5 text-primary-600" /> Mark All Present
              </button>
              <button
                onClick={handleSaveClick}
                disabled={isLoading || !staff.length}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg shadow-sm transition-colors disabled:opacity-50"
              >
                {isLoading ? 'Saving...' : `Save Attendance (${formatPKDate(date)})`}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto thin-scroll">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-slate-500 text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-4">Emp Code</th>
                  <th className="py-3 px-4">Staff Member</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">In Time</th>
                  <th className="py-3 px-4">Out Time</th>
                  <th className="py-3 px-4">Remarks</th>
                  <th className="py-3 px-4 text-right">Saved</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staff.filter((s) => {
                  const st = draft[s.id]?.status || 'Present';
                  if (kpiFilter === 'PRESENT_LATE') return st === 'Present' || st === 'Late';
                  if (kpiFilter === 'ABSENT_LEAVE') return st === 'Absent' || st === 'Leave';
                  return true;
                }).map((s) => {
                  const val = draft[s.id]?.status || 'Present';
                  const isWorking = val === 'Present' || val === 'Late';
                  const inVal = draft[s.id]?.inTime ?? (isWorking ? '08:00' : '');
                  const outVal = draft[s.id]?.outTime ?? (isWorking ? '14:00' : '');
                  const saved = existingDay.find((a) => a.targetId === s.id);
                  return (
                    <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono text-[11px] font-semibold text-slate-600 whitespace-nowrap">{s.employeeCode}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-900">{s.name}</div>
                        <div className="text-[11px] text-slate-500">{s.designation}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="inline-flex flex-nowrap items-center gap-1 bg-slate-100/90 p-1 rounded-lg border border-slate-200/80">
                          {STATUS_BUTTONS.map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => {
                                const working = st.id === 'Present' || st.id === 'Late';
                                setDraft({
                                  ...draft,
                                  [s.id]: {
                                    ...draft[s.id],
                                    status: st.id,
                                    inTime: working ? (draft[s.id]?.inTime || '08:00') : '',
                                    outTime: working ? (draft[s.id]?.outTime || '14:00') : '',
                                  },
                                });
                              }}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all whitespace-nowrap ${
                                val === st.id ? st.active : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
                              }`}
                            >
                              {st.id}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <input
                          type="time"
                          disabled={!isWorking}
                          value={inVal}
                          onChange={(e) => setDraft({ ...draft, [s.id]: { ...draft[s.id], status: val, inTime: e.target.value } })}
                          className="px-2 py-1.5 border rounded-lg bg-white text-xs disabled:bg-slate-50 disabled:text-slate-400"
                        />
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <input
                          type="time"
                          disabled={!isWorking}
                          value={outVal}
                          onChange={(e) => setDraft({ ...draft, [s.id]: { ...draft[s.id], status: val, outTime: e.target.value } })}
                          className="px-2 py-1.5 border rounded-lg bg-white text-xs disabled:bg-slate-50 disabled:text-slate-400"
                        />
                      </td>
                      <td className="py-3 px-4 min-w-[150px]">
                        <input
                          type="text"
                          placeholder="Optional note..."
                          value={draft[s.id]?.remarks || ''}
                          onChange={(e) => setDraft({ ...draft, [s.id]: { ...draft[s.id], status: val, remarks: e.target.value } })}
                          className="w-full px-2.5 py-1.5 border rounded-lg bg-white text-xs"
                        />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {saved ? <Badge label={saved.status} /> : <span className="text-[11px] text-slate-400">Not saved</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-4 text-xs">
          <div className="bg-white border border-slate-200/80 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 shadow-sm">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">From Date</label>
              <input type="date" value={historyFilter.startDate} onChange={(e) => setHistoryFilter({ ...historyFilter, startDate: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">To Date</label>
              <input type="date" value={historyFilter.endDate} onChange={(e) => setHistoryFilter({ ...historyFilter, endDate: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Staff Member</label>
              <select value={historyFilter.targetId} onChange={(e) => setHistoryFilter({ ...historyFilter, targetId: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                <option value="">All Staff</option>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.employeeCode})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Status</label>
              <select value={historyFilter.status} onChange={(e) => setHistoryFilter({ ...historyFilter, status: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                <option value="">All Statuses</option>
                <option value="Present">Present</option>
                <option value="Absent">Absent</option>
                <option value="Late">Late</option>
                <option value="Leave">Leave</option>
              </select>
            </div>
          </div>

          <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-x-auto thin-scroll">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50/80 border-b text-slate-500 text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Emp Code</th>
                  <th className="py-3 px-4">Staff Name</th>
                  <th className="py-3 px-4">Designation</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">In / Out Time</th>
                  <th className="py-3 px-4">Remarks</th>
                  <th className="py-3 px-4">Recorded At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(allHistoryRes?.data || []).map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-semibold whitespace-nowrap">{formatPKDate(rec.date)}</td>
                    <td className="py-2.5 px-4 font-mono whitespace-nowrap">{rec.employeeCode}</td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">{rec.staffName}</td>
                    <td className="py-2.5 px-4 text-slate-600">{rec.designation}</td>
                    <td className="py-2.5 px-4"><Badge label={rec.status} /></td>
                    <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {rec.inTime || rec.outTime ? `${rec.inTime || '--:--'} - ${rec.outTime || '--:--'}` : '-'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{rec.remarks || '-'}</td>
                    <td className="py-2.5 px-4 text-[11px] text-slate-400 whitespace-nowrap">{rec.updatedAt}</td>
                  </tr>
                ))}
                {(allHistoryRes?.data || []).length === 0 && (
                  <tr><td colSpan={7} className="py-8 text-center text-slate-400">No attendance records match your filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'summary' && (
        <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm text-xs overflow-x-auto thin-scroll">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50/80 border-b text-slate-500 text-[11px] uppercase tracking-wider">
                <th className="py-3 px-4">Emp Code</th>
                <th className="py-3 px-4">Staff Name</th>
                <th className="py-3 px-4">Designation</th>
                <th className="py-3 px-4">Present</th>
                <th className="py-3 px-4">Absent</th>
                <th className="py-3 px-4">Late</th>
                <th className="py-3 px-4">Leave</th>
                <th className="py-3 px-4">Attendance %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(repRes?.data || []).map((r) => (
                <tr key={r.targetId} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono">{r.code}</td>
                  <td className="py-3 px-4 font-semibold text-slate-900">{r.name}</td>
                  <td className="py-3 px-4 text-slate-600">{r.designation}</td>
                  <td className="py-3 px-4 text-primary-700 font-semibold">{r.Present}</td>
                  <td className="py-3 px-4 text-rose-600 font-semibold">{r.Absent}</td>
                  <td className="py-3 px-4 text-amber-600">{r.Late}</td>
                  <td className="py-3 px-4 text-sky-600">{r.Leave}</td>
                  <td className="py-3 px-4"><Badge label={`${r.attendanceRate}%`} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'leaves' && (
        <div className="space-y-3 text-xs">
          <div className="flex justify-end">
            <button
              onClick={() => { setLvForm({ ...lvForm, staffId: staff[0]?.id || '' }); setLvModal(true); }}
              className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg inline-flex items-center gap-1 shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" /> Request Leave
            </button>
          </div>
          <div className="bg-white border border-slate-200/80 rounded-xl shadow-sm overflow-x-auto thin-scroll">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50/80 border-b text-[11px] text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-4">Staff</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Dates</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Status</th>
                  {isPrincipalOrAdmin && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leaves.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-semibold text-slate-900">{l.staffName}</td>
                    <td className="py-3 px-4">{l.leaveType}</td>
                    <td className="py-3 px-4 whitespace-nowrap">{formatPKDate(l.fromDate)} to {formatPKDate(l.toDate)}</td>
                    <td className="py-3 px-4">{l.reason}</td>
                    <td className="py-3 px-4"><Badge label={l.status} /></td>
                    {isPrincipalOrAdmin && (
                      <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                        {l.status === 'Pending' && (
                          <>
                            <button onClick={() => reviewLeave({ id: l.id, status: 'Approved' })} className="p-1.5 bg-primary-50 text-primary-700 rounded hover:bg-primary-100" title="Approve"><Check className="w-4 h-4" /></button>
                            <button onClick={() => reviewLeave({ id: l.id, status: 'Rejected' })} className="p-1.5 bg-rose-50 text-rose-700 rounded hover:bg-rose-100" title="Reject"><X className="w-4 h-4" /></button>
                          </>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
                {leaves.length === 0 && (
                  <tr><td colSpan={6} className="py-8 text-center text-slate-400">No leave requests found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={lvModal} onClose={() => setLvModal(false)} title="Request Staff Leave" maxWidth="max-w-md">
        <form onSubmit={async (e) => { e.preventDefault(); try { await createLeave(lvForm).unwrap(); dispatch(pushToast({ message: 'Leave submitted.' })); setLvModal(false); } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to submit leave.' })); } }} className="space-y-3 text-xs">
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
            <button type="submit" disabled={isLoading} className="px-4 py-2 bg-primary-600 text-white font-semibold rounded-lg">
              {isLoading ? 'Verifying...' : 'Verify & Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
