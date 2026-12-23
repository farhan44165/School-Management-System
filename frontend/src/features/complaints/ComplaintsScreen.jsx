import { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Edit, MessageSquareWarning, Plus, Send, MessageCircle, Trash2 } from 'lucide-react';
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
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import SearchInput from '../../components/ui/SearchInput.jsx';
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

const STATUS_OPTIONS = ['Open', 'In Progress', 'Resolved', 'Closed'];

export default function ComplaintsScreen() {
  const dispatch = useDispatch();
  const { user, isAdmin, isPrincipal, isOfficeStaff } = useAuth();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [form, setForm] = useState({
    recipientRole: ROLE_NAMES.PRINCIPAL,
    recipientUserId: '',
    category: 'General',
    priority: 'Normal',
    subject: '',
    description: '',
  });

  const { data: recRes } = useGetComplaintRecipientsQuery();
  const { data: cmpRes, isLoading } = useGetComplaintsQuery({ status: statusFilter, search });
  const [createComplaint, { isLoading: creating }] = useCreateComplaintMutation();
  const [updateComplaint, { isLoading: savingEdit }] = useUpdateComplaintMutation();
  const [deleteComplaint, { isLoading: deletingCmp }] = useDeleteComplaintMutation();
  const [replyComplaint, { isLoading: replying }] = useReplyComplaintMutation();
  const [updateStatus, { isLoading: updatingStatus }] = useUpdateComplaintStatusMutation();

  const principals = recRes?.data?.principals || [];
  const officeStaff = recRes?.data?.officeStaff || [];
  const complaints = cmpRes?.data || [];

  const activeComplaint = useMemo(
    () => complaints.find((c) => c.id === activeId) || null,
    [complaints, activeId]
  );

  const recipientOptions = form.recipientRole === ROLE_NAMES.STAFF ? officeStaff : principals;

  const canChangeStatus = (c) => {
    if (!c) return false;
    if (isAdmin || isPrincipal) return true;
    if (isOfficeStaff && c.recipientRole === ROLE_NAMES.STAFF) {
      return !c.recipientUserId || c.recipientUserId === user?.id;
    }
    return false;
  };

  const canEdit = (c) => Boolean(c && (isAdmin || c.submittedBy === user?.id));
  const canDelete = (c) => Boolean(c && (isAdmin || (c.submittedBy === user?.id && c.status === 'Open')));

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await updateComplaint({
        id: editing.id,
        category: editing.category,
        priority: editing.priority,
        subject: editing.subject,
        description: editing.description,
      }).unwrap();
      dispatch(pushToast({ message: `Updated complaint ${editing.ticketNo}.` }));
      setEditing(null);
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not update complaint.' }));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    try {
      await deleteComplaint(deleting.id).unwrap();
      dispatch(pushToast({ message: `Deleted complaint ${deleting.ticketNo}.` }));
      if (activeId === deleting.id) setActiveId(null);
      setDeleting(null);
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not delete complaint.' }));
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await createComplaint(form).unwrap();
      dispatch(pushToast({ message: 'Complaint submitted successfully.' }));
      setCreateOpen(false);
      setForm({
        recipientRole: ROLE_NAMES.PRINCIPAL,
        recipientUserId: '',
        category: 'General',
        priority: 'Normal',
        subject: '',
        description: '',
      });
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not submit complaint.' }));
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
      dispatch(pushToast({ message: `Status updated to ${nextStatus}.` }));
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not update status.' }));
    }
  };

  const openCount = complaints.filter((c) => c.status === 'Open').length;
  const inProgressCount = complaints.filter((c) => c.status === 'In Progress').length;
  const resolvedCount = complaints.filter((c) => c.status === 'Resolved' || c.status === 'Closed').length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Complaints & Issue Portal"
        subtitle={
          isAdmin
            ? 'All complaints & discussions across Teachers, Office Staff, and Principal'
            : 'Submit complaints or discuss issues directly with Principal or Office Staff'
        }
        actions={(
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> New Complaint / Issue
          </button>
        )}
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-slate-500">Total Visible</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{complaints.length}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-slate-500">Open</div>
          <div className="text-xl font-bold text-rose-600 mt-1">{openCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-slate-500">In Progress</div>
          <div className="text-xl font-bold text-amber-600 mt-1">{inProgressCount}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-slate-500">Resolved / Closed</div>
          <div className="text-xl font-bold text-emerald-700 mt-1">{resolvedCount}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center gap-3 text-xs">
        <SearchInput
          className="flex-1 min-w-[220px]"
          placeholder="Search ticket #, subject, sender, recipient..."
          value={search}
          onChange={setSearch}
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Statuses</option>
          {STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>
      </div>

      {/* Complaints List */}
      {isLoading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto lg:overflow-x-visible text-[11.5px]">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] font-semibold text-slate-500 uppercase whitespace-nowrap">
                <th className="py-2.5 px-2.5">Ticket</th>
                <th className="py-2.5 px-2.5">Subject &amp; Category</th>
                <th className="py-2.5 px-2.5">Submitted By</th>
                <th className="py-2.5 px-2.5">Addressed To</th>
                <th className="py-2.5 px-2.5">Priority</th>
                <th className="py-2.5 px-2.5">Status</th>
                <th className="py-2.5 px-2.5 text-center">Replies</th>
                <th className="py-2.5 px-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {complaints.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-2.5 font-mono font-semibold text-primary-700 whitespace-nowrap text-[11px]">{c.ticketNo}</td>
                  <td className="py-2.5 px-2.5">
                    <div className="font-semibold text-slate-900 leading-tight">{c.subject}</div>
                    <div className="text-[10.5px] text-slate-500">{c.category} · {c.createdAt}</div>
                  </td>
                  <td className="py-2.5 px-2.5">
                    <div className="font-medium text-slate-800">{c.submittedByName}</div>
                    <div className="text-[10.5px] text-slate-400">{c.submittedByRole}</div>
                  </td>
                  <td className="py-2.5 px-2.5">
                    <div className="font-medium text-slate-800">{c.recipientName}</div>
                    <div className="text-[10.5px] text-slate-400">{c.recipientRole}</div>
                  </td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${c.priority === 'Urgent' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'}`}>
                      {c.priority}
                    </span>
                  </td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap"><Badge label={c.status} /></td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap font-semibold text-slate-600 text-center">
                    {(c.replies || []).length}
                  </td>
                  <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => { setActiveId(c.id); setReplyText(''); }}
                        title="Open Discussion"
                        className="px-2 py-1 rounded-lg bg-primary-50 text-primary-700 hover:bg-primary-100 font-semibold inline-flex items-center gap-1 text-[10.5px]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Open
                      </button>
                      {canEdit(c) && (
                        <button
                          type="button"
                          onClick={() => setEditing({ ...c })}
                          title="Edit Complaint"
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-primary-700"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canDelete(c) && (
                        <button
                          type="button"
                          onClick={() => setDeleting(c)}
                          title="Delete Complaint"
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {complaints.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    No complaints or issues found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* New Complaint Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Submit Complaint / Issue" maxWidth="max-w-lg">
        <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Whom to Complain *</label>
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
                Select {form.recipientRole === ROLE_NAMES.STAFF ? 'Office Staff Member' : 'Principal'}
              </label>
              <select
                value={form.recipientUserId}
                onChange={(e) => setForm({ ...form, recipientUserId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">
                  All {form.recipientRole === ROLE_NAMES.STAFF ? 'Office Staff' : 'Principals'}
                </option>
                {recipientOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.designation})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="Normal">Normal</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Subject / Issue Title *</label>
            <input
              type="text"
              required
              placeholder="e.g., Classroom projector not working / Salary discrepancy"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Description *</label>
            <textarea
              required
              rows={4}
              placeholder="Describe the issue in detail..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-500 flex items-center gap-2">
            <MessageSquareWarning className="w-4 h-4 text-primary-600 shrink-0" />
            <span>Note: Selected recipient and School Admin will both be able to view and track this complaint.</span>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 bg-slate-100 rounded-lg">
              Cancel
            </button>
            <button type="submit" disabled={creating} className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-semibold">
              {creating ? 'Submitting...' : 'Submit Complaint'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Discussion & Resolution Modal */}
      <Modal
        open={Boolean(activeComplaint)}
        onClose={() => setActiveId(null)}
        title={activeComplaint ? `${activeComplaint.ticketNo} — ${activeComplaint.subject}` : 'Complaint Discussion'}
        maxWidth="max-w-xl"
      >
        {activeComplaint && (
          <div className="space-y-4 text-xs">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge label={activeComplaint.status} />
                  <span className="px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700 font-semibold text-[11px]">
                    {activeComplaint.category}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${activeComplaint.priority === 'Urgent' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>
                    {activeComplaint.priority}
                  </span>
                </div>
                {canChangeStatus(activeComplaint) && (
                  <select
                    disabled={updatingStatus}
                    value={activeComplaint.status}
                    onChange={(e) => handleStatusChange(activeComplaint.id, e.target.value)}
                    className="px-2.5 py-1 border border-slate-300 rounded-lg bg-white font-semibold"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                )}
              </div>
              <p className="text-slate-700 leading-relaxed">{activeComplaint.description}</p>
              <div className="text-[11px] text-slate-500 flex flex-wrap justify-between gap-2 pt-1 border-t border-slate-200/70">
                <span>From: <strong>{activeComplaint.submittedByName}</strong> ({activeComplaint.submittedByRole})</span>
                <span>To: <strong>{activeComplaint.recipientName}</strong> · {activeComplaint.createdAt}</span>
              </div>
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto thin-scroll">
              <div className="text-[11px] font-bold uppercase text-slate-500">Discussion Thread ({(activeComplaint.replies || []).length})</div>
              {(activeComplaint.replies || []).length === 0 ? (
                <div className="text-center py-4 text-slate-400 bg-slate-50 rounded-lg">No replies yet. Start the discussion below.</div>
              ) : (
                activeComplaint.replies.map((r) => (
                  <div key={r.id} className="p-3 rounded-lg border border-slate-200 bg-white">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                      <span className="font-semibold text-slate-800">{r.userName} ({r.userRole})</span>
                      <span>{r.timestamp}</span>
                    </div>
                    <p className="text-slate-700">{r.text}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleReply} className="flex gap-2 pt-2 border-t">
              <input
                type="text"
                required
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a reply or update..."
                className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={replying}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" /> {replying ? 'Sending...' : 'Reply'}
              </button>
            </form>
          </div>
        )}
      </Modal>
      {/* Edit Complaint Modal */}
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing ? `Edit ${editing.ticketNo}` : 'Edit Complaint'} maxWidth="max-w-lg">
        {editing && (
          <form onSubmit={handleSaveEdit} className="space-y-3.5 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category</label>
                <select
                  value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Priority</label>
                <select
                  value={editing.priority}
                  onChange={(e) => setEditing({ ...editing, priority: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Normal">Normal</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Subject / Issue Title *</label>
              <input
                type="text"
                required
                value={editing.subject}
                onChange={(e) => setEditing({ ...editing, subject: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Description *</label>
              <textarea
                required
                rows={4}
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" disabled={savingEdit} className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-semibold">
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Delete Complaint Modal */}
      <Modal open={Boolean(deleting)} onClose={() => setDeleting(null)} title="Delete Complaint" maxWidth="max-w-md">
        {deleting && (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900">
              Are you sure you want to delete <strong>{deleting.ticketNo}</strong> — &ldquo;{deleting.subject}&rdquo;? This action will be recorded in Audit History.
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleting(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
              <button type="button" disabled={deletingCmp} onClick={handleConfirmDelete} className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold">
                {deletingCmp ? 'Deleting...' : 'Delete Complaint'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
