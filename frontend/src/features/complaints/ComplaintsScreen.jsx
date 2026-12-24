import { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Edit, MessageSquareWarning, Plus, Send, MessageCircle, Trash2, Search, X, AlertCircle, CheckCircle2, Clock, BarChart3 } from 'lucide-react';
import {
  useCreateComplaintMutation,
  useDeleteComplaintMutation,
  useGetComplaintRecipientsQuery,
  useGetComplaintsQuery,
  useReplyComplaintMutation,
  useUpdateComplaintMutation,
  useUpdateComplaintStatusMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { TableSkeleton } from '../../components/ui/Skeleton.jsx';
import { ROLE_NAMES } from '../../utils/pkHelpers.js';

const CATEGORIES = [
  'General',
  'Facility & Maintenance',
  'Salary / Payroll',
  'Timetable / Academics',
  'Student / Discipline',
  'IT / Equipment',
];

const STATUS_OPTIONS = ['Open', 'In Progress', 'Resolved'];

const statusStyle = (s) => {
  if (s === 'Open')        return { pill: 'bg-rose-100 text-rose-700 border border-rose-200',      accent: 'border-l-rose-500', marker: 'bg-rose-50 text-rose-600' };
  if (s === 'In Progress') return { pill: 'bg-amber-100 text-amber-700 border border-amber-200',   accent: 'border-l-amber-500', marker: 'bg-amber-50 text-amber-600' };
  if (s === 'Resolved')    return { pill: 'bg-emerald-100 text-emerald-700 border border-emerald-200', accent: 'border-l-emerald-500', marker: 'bg-emerald-50 text-emerald-600' };
  if (s === 'Closed')      return { pill: 'bg-slate-100 text-slate-500 border border-slate-200',   accent: 'border-l-slate-400', marker: 'bg-slate-50 text-slate-500' };
  return                          { pill: 'bg-slate-100 text-slate-600 border border-slate-200',   accent: 'border-l-slate-400', marker: 'bg-slate-50 text-slate-500' };
};

export default function ComplaintsScreen() {
  const dispatch = useDispatch();
  const { user, isAdmin, isPrincipal, isOfficeStaff } = useAuth();

  const [search, setSearch]           = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen]   = useState(false);
  const [editing, setEditing]         = useState(null);
  const [deleting, setDeleting]       = useState(null);
  const [activeId, setActiveId]       = useState(null);
  const [replyText, setReplyText]     = useState('');
  const [form, setForm] = useState({
    recipientRole: ROLE_NAMES.PRINCIPAL,
    recipientUserId: '',
    category: 'General',
    priority: 'Normal',
    subject: '',
    description: '',
  });

  const { data: recRes } = useGetComplaintRecipientsQuery();
  const { data: cmpRes, isLoading } = useGetComplaintsQuery({ search });
  const [createComplaint,  { isLoading: creating }]       = useCreateComplaintMutation();
  const [updateComplaint,  { isLoading: savingEdit }]     = useUpdateComplaintMutation();
  const [deleteComplaint,  { isLoading: deletingCmp }]    = useDeleteComplaintMutation();
  const [replyComplaint,   { isLoading: replying }]       = useReplyComplaintMutation();
  const [updateStatus,     { isLoading: updatingStatus }] = useUpdateComplaintStatusMutation();

  const principals  = recRes?.data?.principals  || [];
  const officeStaff = recRes?.data?.officeStaff || [];
  const allComplaints = cmpRes?.data || [];
  const complaints = statusFilter
    ? allComplaints.filter((complaint) => complaint.status === statusFilter)
    : allComplaints;

  const activeComplaint = useMemo(
    () => complaints.find((c) => c.id === activeId) || null,
    [complaints, activeId]
  );

  const recipientOptions = form.recipientRole === ROLE_NAMES.STAFF ? officeStaff : principals;

  // ── Permission helpers ────────────────────────────────────────
  const canChangeStatus = (c) => {
    if (!c) return false;
    if (isAdmin || isPrincipal) return true;
    if (isOfficeStaff && c.recipientRole === ROLE_NAMES.STAFF)
      return !c.recipientUserId || c.recipientUserId === user?.id;
    return false;
  };

  const canEdit = (c) => Boolean(c && (isAdmin || c.submittedBy === user?.id));

  // Admin/Principal/Staff can delete any; others only their own Open complaints
  const canDelete = (c) => {
    if (!c) return false;
    if (isAdmin || isPrincipal || isOfficeStaff) return true;
    return c.submittedBy === user?.id && c.status === 'Open';
  };

  // ── Handlers ──────────────────────────────────────────────────
  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await createComplaint(form).unwrap();
      dispatch(pushToast({ message: 'Complaint submitted successfully.' }));
      setCreateOpen(false);
      setForm({ recipientRole: ROLE_NAMES.PRINCIPAL, recipientUserId: '', category: 'General', priority: 'Normal', subject: '', description: '' });
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not submit complaint.' }));
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await updateComplaint({ id: editing.id, category: editing.category, priority: editing.priority, subject: editing.subject, description: editing.description }).unwrap();
      dispatch(pushToast({ message: `Updated ${editing.ticketNo}.` }));
      setEditing(null);
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not update complaint.' }));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    try {
      await deleteComplaint(deleting.id).unwrap();
      dispatch(pushToast({ message: `Deleted ${deleting.ticketNo}.` }));
      if (activeId === deleting.id) setActiveId(null);
      setDeleting(null);
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not delete.' }));
    }
  };

  const handleReply = async (e) => {
    e.preventDefault();
    if (!activeComplaint || !replyText.trim()) return;
    try {
      await replyComplaint({ id: activeComplaint.id, text: replyText }).unwrap();
      setReplyText('');
      dispatch(pushToast({ message: 'Reply posted.' }));
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not post reply.' }));
    }
  };

  const handleStatusChange = async (id, nextStatus) => {
    try {
      await updateStatus({ id, status: nextStatus }).unwrap();
      dispatch(pushToast({ message: `Status → ${nextStatus}.` }));
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not update status.' }));
    }
  };

  // ── Counts ────────────────────────────────────────────────────
  const counts = {
    total:      allComplaints.length,
    open:       allComplaints.filter((c) => c.status === 'Open').length,
    inProgress: allComplaints.filter((c) => c.status === 'In Progress').length,
    resolved:   allComplaints.filter((c) => c.status === 'Resolved').length,
  };

  const kpis = [
    { label: 'Total',       value: counts.total,      color: 'text-slate-800',   bg: 'bg-white',     icon: <BarChart3    className="w-4 h-4 text-slate-400" />,  filter: '' },
    { label: 'Open',        value: counts.open,       color: 'text-rose-600',   bg: 'bg-rose-50',    icon: <AlertCircle className="w-4 h-4 text-rose-400" />,   filter: 'Open' },
    { label: 'In Progress', value: counts.inProgress, color: 'text-amber-600',  bg: 'bg-amber-50',   icon: <Clock       className="w-4 h-4 text-amber-400" />,  filter: 'In Progress' },
    { label: 'Resolved',    value: counts.resolved,   color: 'text-emerald-700',bg: 'bg-emerald-50', icon: <CheckCircle2 className="w-4 h-4 text-emerald-500" />,filter: 'Resolved' },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Complaints & Issue Portal"
        subtitle={
          isAdmin
            ? 'All complaints across all roles — Teachers, Staff, and Principal'
            : 'Submit and track complaints directly with Principal or Office Staff'
        }
        actions={(
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" /> New Complaint
          </button>
        )}
      />

      {/* ── Complaint summary filters ── */}
      <div className="grid grid-cols-4 gap-1.5 sm:gap-3">
        {kpis.map((k) => {
          const selected = Boolean(k.filter) && statusFilter === k.filter;
          return (
            <button
              key={k.label}
              type="button"
              onClick={() => setStatusFilter(selected ? '' : k.filter)}
              className={`${k.bg} border rounded-xl p-2 sm:p-4 text-left transition-all ${
                selected
                  ? 'border-primary-400 ring-2 ring-primary-200 shadow-sm'
                  : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
              }`}
            >
              <div className="flex items-center justify-between mb-1 sm:mb-1.5">
                <span className="[&>svg]:w-3.5 [&>svg]:h-3.5 sm:[&>svg]:w-4 sm:[&>svg]:h-4">{k.icon}</span>
                {selected && (
                  <span className="w-1.5 h-1.5 rounded-full bg-primary-500" />
                )}
              </div>
              <div className={`text-base sm:text-xl font-bold leading-tight ${k.color}`}>{k.value}</div>
              <div className="text-[9px] leading-tight sm:text-xs text-slate-500 truncate" title={k.label}>{k.label}</div>
            </button>
          );
        })}
      </div>

      {/* ── Search + Status filter ── */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ticket, subject, sender..."
            className="w-full pl-9 pr-8 py-2 border border-slate-200 bg-white rounded-lg text-xs"
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-slate-200 bg-white rounded-lg text-xs"
        >
          <option value="">All Statuses</option>
          {STATUS_OPTIONS.map((st) => <option key={st} value={st}>{st}</option>)}
        </select>
      </div>

      {/* ── Complaints List ── */}
      {isLoading ? (
        <TableSkeleton rows={4} cols={3} />
      ) : complaints.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl py-14 text-center">
          <MessageCircle className="w-9 h-9 text-slate-300 mx-auto mb-2" />
          <div className="font-semibold text-slate-500 text-sm">No complaints found</div>
          <p className="text-[11px] text-slate-400 mt-1">
            {statusFilter ? `No "${statusFilter}" complaints.` : 'Click "New Complaint" to submit one.'}
          </p>
          {statusFilter && (
            <button type="button" onClick={() => setStatusFilter('')} className="mt-3 text-xs text-primary-600 hover:underline font-semibold">
              Clear filter
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {complaints.map((c) => {
            const ss = statusStyle(c.status);
            return (
              <div
                key={c.id}
                className={`w-full bg-white border border-slate-200 border-l-4 ${ss.accent} rounded-xl p-2 sm:p-4 hover:shadow-md transition-all cursor-pointer`}
                onClick={() => { setActiveId(c.id); setReplyText(''); }}
              >
                <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1.7fr)_minmax(0,0.9fr)] xl:grid-cols-[minmax(155px,0.8fr)_minmax(230px,1.4fr)_minmax(280px,1.25fr)_auto] gap-1 sm:gap-3 xl:gap-4 items-center">
                  <div className="min-w-0 flex items-center gap-1.5 sm:gap-2.5">
                    <span className={`hidden sm:flex w-9 h-9 rounded-lg shrink-0 items-center justify-center ${ss.marker}`}>
                      <MessageSquareWarning className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[8px] sm:text-[11px] font-bold text-primary-700 truncate">{c.ticketNo}</span>
                        <span className={`px-1 py-0.5 rounded-full text-[8px] sm:px-1.5 sm:text-[10px] font-semibold ${ss.pill}`}>{c.status}</span>
                      </div>
                      {c.priority === 'Urgent' && (
                        <span className="inline-block mt-1 px-1 py-0.5 rounded-full text-[8px] sm:px-1.5 sm:text-[10px] font-semibold bg-rose-100 text-rose-700 border border-rose-200">Urgent</span>
                      )}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <h3 className="font-semibold text-slate-900 text-[10px] sm:text-sm truncate">{c.subject}</h3>
                    <p className="mt-0.5 sm:mt-1 text-[9px] sm:text-xs text-slate-500 leading-relaxed line-clamp-2">{c.description}</p>
                  </div>

                  <div className="min-w-0 grid grid-cols-3 gap-x-1 sm:gap-x-3 gap-y-1 bg-slate-50/80 border border-slate-100 rounded-lg px-1 sm:px-3 py-1.5 sm:py-2">
                    <div className="min-w-0">
                      <div className="text-[6px] sm:text-[9px] uppercase tracking-wide text-slate-400 truncate">Category</div>
                      <div className="text-[7px] sm:text-[11px] font-medium text-slate-700 truncate" title={c.category}>{c.category}</div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[6px] sm:text-[9px] uppercase tracking-wide text-slate-400 truncate">By</div>
                      <div className="text-[7px] sm:text-[11px] font-medium text-slate-700 truncate" title={c.submittedByName}>{c.submittedByName}</div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[6px] sm:text-[9px] uppercase tracking-wide text-slate-400 truncate">To</div>
                      <div className="text-[7px] sm:text-[11px] font-medium text-slate-700 truncate" title={c.recipientName}>{c.recipientName}</div>
                    </div>
                  </div>

                  <div className="min-w-0 flex flex-col items-end gap-1 xl:border-l xl:border-slate-100 xl:pl-4" onClick={(e) => e.stopPropagation()}>
                    <span className="hidden sm:block text-[10px] text-slate-400 whitespace-nowrap">{c.createdAt}</span>
                    <span className="sm:hidden text-[7px] text-slate-400 whitespace-nowrap" title={c.createdAt}>{c.createdAt.split(' ')[0]}</span>
                    <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                      {(c.replies || []).length > 0 && (
                        <span className="hidden sm:inline-flex mr-1 items-center gap-1 text-[10px] text-slate-500">
                          <MessageCircle className="w-3 h-3" /> {c.replies.length}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => { setActiveId(c.id); setReplyText(''); }}
                        className="p-1 sm:px-2.5 sm:py-1 rounded-lg bg-primary-50 text-primary-700 hover:bg-primary-100 font-semibold text-[11px] inline-flex items-center gap-1 border border-primary-100"
                        aria-label="View complaint discussion"
                      >
                        <MessageCircle className="w-3 h-3" /><span className="hidden sm:inline">View</span>
                      </button>
                      {canEdit(c) && (
                        <button
                          type="button"
                          onClick={() => setEditing({ ...c })}
                          className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-primary-700 sm:p-1.5"
                          title="Edit"
                          aria-label="Edit complaint"
                        >
                          <Edit className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        </button>
                      )}
                      {canDelete(c) && (
                        <button
                          type="button"
                          onClick={() => setDeleting(c)}
                          className="p-1 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 sm:p-1.5"
                          title="Delete"
                          aria-label="Delete complaint"
                        >
                          <Trash2 className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── New Complaint Modal ── */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Submit New Complaint" maxWidth="max-w-lg">
        <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Send To *</label>
              <select
                value={form.recipientRole}
                onChange={(e) => setForm({ ...form, recipientRole: e.target.value, recipientUserId: '' })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value={ROLE_NAMES.PRINCIPAL}>Principal</option>
                <option value={ROLE_NAMES.STAFF}>Office Staff</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                {form.recipientRole === ROLE_NAMES.STAFF ? 'Select Staff Member' : 'Select Principal'}
              </label>
              <select
                value={form.recipientUserId}
                onChange={(e) => setForm({ ...form, recipientUserId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">All {form.recipientRole === ROLE_NAMES.STAFF ? 'Office Staff' : 'Principals'}</option>
                {recipientOptions.map((u) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.designation})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                {CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Priority</label>
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="Normal">Normal</option>
                <option value="Urgent">🔴 Urgent</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Subject *</label>
            <input
              type="text" required
              placeholder="e.g., Projector not working / Salary discrepancy"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Description *</label>
            <textarea
              required rows={4}
              placeholder="Describe the issue in detail..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg resize-none"
            />
          </div>

          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-500 flex items-start gap-2">
            <MessageSquareWarning className="w-4 h-4 text-primary-600 shrink-0 mt-0.5" />
            <span>Recipient and School Admin can view and track this complaint.</span>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg font-semibold">Cancel</button>
            <button type="submit" disabled={creating} className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-semibold">
              {creating ? 'Submitting...' : 'Submit Complaint'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Discussion Modal ── */}
      <Modal
        open={Boolean(activeComplaint)}
        onClose={() => setActiveId(null)}
        title={activeComplaint ? `${activeComplaint.ticketNo} — ${activeComplaint.subject}` : ''}
        maxWidth="max-w-xl"
      >
        {activeComplaint && (
          <div className="space-y-4 text-xs">
            {/* Meta */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${statusStyle(activeComplaint.status).pill}`}>{activeComplaint.status}</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700 font-semibold text-[11px]">{activeComplaint.category}</span>
                  {activeComplaint.priority === 'Urgent' && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-700 border border-rose-200">🔴 Urgent</span>}
                </div>
                {canChangeStatus(activeComplaint) && (
                  <select
                    disabled={updatingStatus}
                    value={activeComplaint.status}
                    onChange={(e) => handleStatusChange(activeComplaint.id, e.target.value)}
                    className="px-2.5 py-1 border border-slate-300 rounded-lg bg-white text-xs font-semibold"
                  >
                    {STATUS_OPTIONS.map((st) => <option key={st} value={st}>{st}</option>)}
                  </select>
                )}
              </div>
              <p className="text-slate-700 leading-relaxed">{activeComplaint.description}</p>
              <div className="text-[11px] text-slate-400 flex flex-wrap justify-between gap-2 pt-1 border-t border-slate-200/70">
                <span>From: <strong className="text-slate-700">{activeComplaint.submittedByName}</strong> ({activeComplaint.submittedByRole})</span>
                <span>To: <strong className="text-slate-700">{activeComplaint.recipientName}</strong> · {activeComplaint.createdAt}</span>
              </div>
            </div>

            {/* Thread */}
            <div>
              <div className="text-[11px] font-bold uppercase text-slate-500 mb-2">Discussion ({(activeComplaint.replies || []).length})</div>
              <div className="space-y-2 max-h-56 overflow-y-auto thin-scroll pr-1">
                {(activeComplaint.replies || []).length === 0 ? (
                  <div className="text-center py-5 text-slate-400 bg-slate-50 rounded-xl border border-slate-100">No replies yet. Start the discussion below.</div>
                ) : (
                  activeComplaint.replies.map((r) => (
                    <div key={r.id} className={`p-3 rounded-xl border ${r.userId === user?.id ? 'bg-primary-50 border-primary-100 ml-6' : 'bg-white border-slate-200 mr-6'}`}>
                      <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                        <span className="font-semibold text-slate-800">{r.userName} <span className="font-normal">({r.userRole})</span></span>
                        <span>{r.timestamp}</span>
                      </div>
                      <p className="text-slate-700 leading-relaxed">{r.text}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Reply + action buttons */}
            <form onSubmit={handleReply} className="flex gap-2 pt-2 border-t border-slate-100">
              <input
                type="text" required
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a reply..."
                className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs"
              />
              <button type="submit" disabled={replying} className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg inline-flex items-center gap-1.5 text-xs">
                <Send className="w-3.5 h-3.5" /> {replying ? '...' : 'Reply'}
              </button>
            </form>

            {/* Edit / Delete inside discussion */}
            {(canEdit(activeComplaint) || canDelete(activeComplaint)) && (
              <div className="flex gap-2 pt-1">
                {canEdit(activeComplaint) && (
                  <button type="button" onClick={() => { setActiveId(null); setEditing({ ...activeComplaint }); }}
                    className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5">
                    <Edit className="w-3.5 h-3.5" /> Edit Complaint
                  </button>
                )}
                {canDelete(activeComplaint) && (
                  <button type="button" onClick={() => { setActiveId(null); setDeleting(activeComplaint); }}
                    className="flex-1 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5">
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* ── Edit Modal ── */}
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing ? `Edit ${editing.ticketNo}` : ''} maxWidth="max-w-lg">
        {editing && (
          <form onSubmit={handleSaveEdit} className="space-y-3.5 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category</label>
                <select value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Priority</label>
                <select value={editing.priority} onChange={(e) => setEditing({ ...editing, priority: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  <option value="Normal">Normal</option>
                  <option value="Urgent">🔴 Urgent</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Subject *</label>
              <input type="text" required value={editing.subject} onChange={(e) => setEditing({ ...editing, subject: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Description *</label>
              <textarea required rows={4} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg resize-none" />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg font-semibold">Cancel</button>
              <button type="submit" disabled={savingEdit} className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-semibold">{savingEdit ? 'Saving...' : 'Save Changes'}</button>
            </div>
          </form>
        )}
      </Modal>

      {/* ── Delete Modal ── */}
      <Modal open={Boolean(deleting)} onClose={() => setDeleting(null)} title="Delete Complaint" maxWidth="max-w-sm">
        {deleting && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900 leading-relaxed">
              Delete <strong>{deleting.ticketNo}</strong> — &ldquo;{deleting.subject}&rdquo;?
              {(isAdmin || isPrincipal || isOfficeStaff) && deleting.submittedBy !== user?.id && (
                <div className="mt-1.5 text-[11px] text-rose-700">You are deleting another user&apos;s complaint as {user?.role}.</div>
              )}
              <div className="mt-1 text-[11px] text-rose-600">This is permanently recorded in Audit History.</div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleting(null)} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg font-semibold">Cancel</button>
              <button type="button" disabled={deletingCmp} onClick={handleConfirmDelete} className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold">
                {deletingCmp ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
