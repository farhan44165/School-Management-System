import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { Download, Eye, Filter, FolderArchive, History, Lock, RotateCcw, Trash2 } from 'lucide-react';
import {
  useClearHistoryMutation,
  useGetRecordsQuery,
  usePermanentDeleteArchivedStudentMutation,
  useRestoreArchivedStudentMutation,
  useRestoreArchivedUserMutation,
  usePermanentDeleteArchivedUserMutation,
  useRestoreDocumentLogMutation,
  usePermanentDeleteDocumentLogMutation,
  useRestoreResultCardMutation,
  usePermanentDeleteResultCardMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { TableSkeleton } from '../../components/ui/Skeleton.jsx';
import SearchInput from '../../components/ui/SearchInput.jsx';
import { downloadCSV, formatPKR, ROLE_NAMES } from '../../utils/pkHelpers.js';

const MODULE_COLORS = {
  Auth:          'bg-violet-100 text-violet-700 border-violet-200',
  Students:      'bg-sky-100 text-sky-700 border-sky-200',
  Staff:         'bg-orange-100 text-orange-700 border-orange-200',
  Fees:          'bg-emerald-100 text-emerald-700 border-emerald-200',
  Finance:       'bg-lime-100 text-lime-700 border-lime-200',
  Attendance:    'bg-cyan-100 text-cyan-700 border-cyan-200',
  Academics:     'bg-indigo-100 text-indigo-700 border-indigo-200',
  Examinations:  'bg-pink-100 text-pink-700 border-pink-200',
  Timetable:     'bg-amber-100 text-amber-700 border-amber-200',
  Events:        'bg-rose-100 text-rose-700 border-rose-200',
  Documents:     'bg-teal-100 text-teal-700 border-teal-200',
  Communication: 'bg-blue-100 text-blue-700 border-blue-200',
  Complaints:    'bg-red-100 text-red-700 border-red-200',
  Users:         'bg-primary-100 text-primary-700 border-primary-200',
  Records:       'bg-slate-200 text-slate-700 border-slate-300',
  Settings:      'bg-gray-100 text-gray-700 border-gray-200',
};

function ModuleBadge({ module }) {
  const cls = MODULE_COLORS[module] || 'bg-slate-100 text-slate-600 border-slate-200';
  return (
    <span className={`inline-block px-2 py-0.5 rounded-md border text-[10.5px] font-semibold whitespace-nowrap ${cls}`}>
      {module}
    </span>
  );
}

export default function RecordsScreen() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user, isPrincipalOrAdmin } = useAuth();
  const isAdmin = user?.role === ROLE_NAMES.ADMIN;

  const [tab, setTab] = useState('history');
  const [clearModal, setClearModal] = useState(false);
  const [clearCreds, setClearCreds] = useState({ adminEmail: '', password: '' });
  const [clearError, setClearError] = useState(''); // deleted | history
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [viewingRecord, setViewingRecord] = useState(null);
  const [permDeleteTarget, setPermDeleteTarget] = useState(null);
  const [adminPassword, setAdminPassword] = useState('');
  const [pwdError, setPwdError] = useState('');

  const { data: res, isLoading } = useGetRecordsQuery({ search, module: moduleFilter });
  const [restoreStudent, { isLoading: restoring }] = useRestoreArchivedStudentMutation();
  const [permanentDelete, { isLoading: deleting }] = usePermanentDeleteArchivedStudentMutation();
  const [restoreUser, { isLoading: restoringUser }] = useRestoreArchivedUserMutation();
  const [permanentDeleteUser, { isLoading: deletingUser }] = usePermanentDeleteArchivedUserMutation();
  const [clearHistory, { isLoading: clearingHistory }] = useClearHistoryMutation();
  const [restoreDocLog] = useRestoreDocumentLogMutation();
  const [permDeleteDocLog] = usePermanentDeleteDocumentLogMutation();
  const [restoreResultCard] = useRestoreResultCardMutation();
  const [permDeleteResultCard] = usePermanentDeleteResultCardMutation();

  const deletedStudents = res?.data?.deletedStudents || [];
  const deletedUsers = res?.data?.deletedUsers || [];
  const deletedDocuments = res?.data?.deletedDocuments || [];
  const deletedResultCards = res?.data?.deletedResultCards || [];
  const complaints = res?.data?.complaints || [];
  const archivedSessions = res?.data?.archivedSessions || [];
  const auditLogs = res?.data?.auditLogs || [];
  const stats = res?.data?.stats || { archivedStudentsCount: 0, activeStudentsCount: 0, totalAuditCount: 0 };

  const handleRestore = async (rec) => {
    try {
      await restoreStudent(rec.id).unwrap();
      dispatch(pushToast({ message: `${rec.name} restored to Active Students.` }));
      setViewingRecord(null);
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Restore failed.' }));
    }
  };

  const handleRestoreUser = async (rec) => {
    try {
      await restoreUser(rec.id).unwrap();
      dispatch(pushToast({ message: `${rec.name} restored to Active Users.` }));
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Restore failed.' }));
    }
  };

  const handlePermanentDelete = async (e) => {
    e.preventDefault();
    if (!permDeleteTarget) return;
    setPwdError('');
    try {
      const r = permDeleteTarget.kind === 'user'
        ? await permanentDeleteUser({ id: permDeleteTarget.id, password: adminPassword }).unwrap()
        : await permanentDelete({ id: permDeleteTarget.id, password: adminPassword }).unwrap();
      dispatch(pushToast({ message: r.message }));
      setPermDeleteTarget(null);
      setAdminPassword('');
      setViewingRecord(null);
    } catch (err) {
      setPwdError(err?.data?.message || 'Incorrect Admin password.');
    }
  };

  return (
    <div>
      {/* ── Mobile header ─────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-2 mb-4 sm:hidden">
        <div>
          <h2 className="text-base font-bold text-slate-900">Records & Archive</h2>
          <p className="text-[11px] text-slate-500">Deleted records, restore controls &amp; audit trail</p>
        </div>
      </div>
      {/* ── Desktop header ────────────────────────────────────────── */}
      <div className="hidden sm:block">
        <PageHeader
          title="Records & Archive"
          subtitle="Deleted student records with full preserved history, restore controls, and complete school audit trail"
        />
      </div>

      {/* ── Stat cards — 3 cols always ────────────────────────────── */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-5 text-xs">
        <button
          type="button"
          onClick={() => setTab('deleted')}
          className="text-left bg-white border border-slate-200 rounded-xl p-3 sm:p-4 flex flex-col justify-between gap-2 transition-all hover:-translate-y-0.5 hover:border-rose-400 hover:shadow-sm"
        >
          <div className="flex items-start justify-between gap-1">
            <div className="text-[10px] sm:text-xs text-slate-500 leading-tight">Archived / Deleted Students</div>
            <FolderArchive className="w-5 h-5 sm:w-7 sm:h-7 text-rose-400 shrink-0" />
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-bold text-rose-700">{stats.archivedStudentsCount}</div>
            <div className="text-[9px] sm:text-[10px] text-rose-600 font-semibold mt-0.5 leading-tight">Click to open Deleted Folder</div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => navigate('/students')}
          className="text-left bg-white border border-slate-200 rounded-xl p-3 sm:p-4 flex flex-col justify-between gap-2 transition-all hover:-translate-y-0.5 hover:border-primary-400 hover:shadow-sm"
        >
          <div className="flex items-start justify-between gap-1">
            <div className="text-[10px] sm:text-xs text-slate-500 leading-tight">Active Students</div>
            <RotateCcw className="w-5 h-5 sm:w-7 sm:h-7 text-primary-400 shrink-0" />
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-bold text-primary-700">{stats.activeStudentsCount}</div>
            <div className="text-[9px] sm:text-[10px] text-primary-600 font-semibold mt-0.5 leading-tight">Click to open Student Directory</div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setTab('history')}
          className="text-left bg-white border border-slate-200 rounded-xl p-3 sm:p-4 flex flex-col justify-between gap-2 transition-all hover:-translate-y-0.5 hover:border-indigo-400 hover:shadow-sm"
        >
          <div className="flex items-start justify-between gap-1">
            <div className="text-[10px] sm:text-xs text-slate-500 leading-tight">Saved Audit History Events</div>
            <History className="w-5 h-5 sm:w-7 sm:h-7 text-indigo-400 shrink-0" />
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-bold text-slate-900">{stats.totalAuditCount}</div>
            <div className="text-[9px] sm:text-[10px] text-indigo-600 font-semibold mt-0.5 leading-tight">Click to view Audit Trail</div>
          </div>
        </button>
      </div>

      {/* ── Tab bar — scrollable on mobile, no visible scrollbar ──── */}
      <div className="mb-4">
        <div className="overflow-x-auto pb-0 -mx-1 px-1" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
          <div className="flex items-center gap-2 whitespace-nowrap w-max">
            {[
              { id: 'history',      label: `Complete School History (${auditLogs.length})` },
              { id: 'sessions',     label: `Archived Sessions (${archivedSessions.length})` },
              { id: 'deleted',      label: `Deleted Students Folder (${deletedStudents.length})` },
              { id: 'deletedUsers', label: `Deleted Users & Staff (${deletedUsers.length})` },
              { id: 'deletedDocs',  label: `Deleted Docs & Result Cards (${deletedDocuments.length + deletedResultCards.length})` },
              { id: 'complaints',   label: `Complaints (${complaints.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  tab === t.id ? 'bg-primary-600 text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {t.label}
              </button>
            ))}
            {tab === 'history' && isAdmin && (
              <button
                type="button"
                onClick={() => { setClearCreds({ adminEmail: user?.email || '', password: '' }); setClearError(''); setClearModal(true); }}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 inline-flex items-center gap-1 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" /> Clear History
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Search + filter bar ───────────────────────────────────── */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 mb-4 text-xs">
        <div className="flex gap-2">
          <SearchInput
            className="flex-1"
            placeholder="Search records or history..."
            value={search}
            onChange={setSearch}
          />
          {tab === 'history' && (
            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              className="px-2 py-2 border border-slate-200 rounded-lg bg-white text-xs max-w-[130px] sm:max-w-none"
            >
              <option value="">All Modules</option>
              {['Auth','Students','Records','Academics','Attendance','Fees','Finance','Staff','Examinations','Timetable','Events','Documents','Communication','Complaints','Users','Settings'].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          )}
          {tab === 'history' && (
            <button
              type="button"
              disabled={!auditLogs.length}
              onClick={() => {
                downloadCSV('school-audit-history.csv', auditLogs.map((l) => ({
                  Timestamp: l.timestamp, Module: l.module, Action: l.action,
                  User: l.userName, Role: l.role, Details: l.details,
                })));
                dispatch(pushToast({ message: `Exported ${auditLogs.length} audit event(s).` }));
              }}
              className="shrink-0 flex items-center gap-1 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold rounded-lg disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : tab === 'deletedUsers' ? (
        <div className="bg-white border rounded-xl shadow-sm overflow-x-auto thin-scroll text-[11.5px]">
          <table className="w-full text-left" style={{ minWidth: '580px' }}>
            <thead>
              <tr className="bg-slate-50 border-b text-slate-500 text-[10.5px] uppercase whitespace-nowrap">
                <th className="py-2.5 px-2.5">User Name</th>
                <th className="py-2.5 px-2.5">Email / Phone</th>
                <th className="py-2.5 px-2.5">Role</th>
                <th className="py-2.5 px-2.5">Deleted By</th>
                <th className="py-2.5 px-2.5">Reason</th>
                <th className="py-2.5 px-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {deletedUsers.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <td className="py-2 px-2.5 font-semibold text-slate-900">{u.name}</td>
                  <td className="py-2 px-2.5">
                    <div className="break-all">{u.email}</div>
                    <div className="text-[10.5px] text-slate-400 font-mono">{u.phone || '-'}</div>
                  </td>
                  <td className="py-2 px-2.5">
                    <Badge label={u.role} />
                    {u.employeeCode && <div className="font-mono text-[10px] text-slate-500 mt-0.5">{u.employeeCode}</div>}
                  </td>
                  <td className="py-2 px-2.5">
                    <div className="font-medium text-slate-700">{u.deletedBy?.name}</div>
                    <div className="text-[10px] text-slate-400">{u.deletedAt}</div>
                  </td>
                  <td className="py-2 px-2.5 text-slate-600">{u.reason || '-'}</td>
                  <td className="py-2 px-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1">
                      {isPrincipalOrAdmin && (
                        <button onClick={() => handleRestoreUser(u)} disabled={restoringUser} title="Restore" className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded font-semibold inline-flex items-center gap-1 text-[10.5px]">
                          <RotateCcw className="w-3 h-3" /> Restore
                        </button>
                      )}
                      {isAdmin && (
                        <button onClick={() => { setPermDeleteTarget({ ...u, kind: 'user' }); setAdminPassword(''); setPwdError(''); }} title="Delete Forever" className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {deletedUsers.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No deleted users in Records Archive yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : tab === 'deleted' ? (
        <div className="bg-white border rounded-xl shadow-sm overflow-x-auto thin-scroll text-[11.5px]">
          <table className="w-full text-left" style={{ minWidth: '620px' }}>
            <thead>
              <tr className="bg-slate-50 border-b text-slate-500 text-[10.5px] uppercase whitespace-nowrap">
                <th className="py-2.5 px-2.5">Adm No</th>
                <th className="py-2.5 px-2.5">Student</th>
                <th className="py-2.5 px-2.5">Class</th>
                <th className="py-2.5 px-2.5">Father / Phone</th>
                <th className="py-2.5 px-2.5">Deleted By</th>
                <th className="py-2.5 px-2.5">History</th>
                <th className="py-2.5 px-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {deletedStudents.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="py-2 px-2.5 font-mono font-semibold whitespace-nowrap text-primary-700 text-[11px]">{r.admissionNo}</td>
                  <td className="py-2 px-2.5 font-semibold text-slate-900">{r.name}</td>
                  <td className="py-2 px-2.5 whitespace-nowrap text-[11px]">{r.className} - {r.section}</td>
                  <td className="py-2 px-2.5">
                    <div>{r.fatherName}</div>
                    <div className="text-[10.5px] text-slate-400 font-mono">{r.phone}</div>
                  </td>
                  <td className="py-2 px-2.5">
                    <div className="font-medium text-slate-700">{r.deletedBy?.name}</div>
                    <div className="text-[10px] text-slate-400">{r.deletedAt}</div>
                  </td>
                  <td className="py-2 px-2.5">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10.5px] inline-block leading-tight">
                      {r.history?.invoices?.length || 0} Inv · {r.history?.payments?.length || 0} Pay · {r.history?.examMarks?.length || 0} Mrk
                    </span>
                  </td>
                  <td className="py-2 px-2.5 text-right whitespace-nowrap"><div className="inline-flex items-center justify-end gap-1">
                    <button onClick={() => setViewingRecord(r)} title="View History" className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded">
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    {isPrincipalOrAdmin && (
                      <button onClick={() => handleRestore(r)} disabled={restoring} title="Restore Student" className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded font-semibold inline-flex items-center gap-1 text-[10.5px]">
                        <RotateCcw className="w-3 h-3" /> Restore
                      </button>
                    )}
                    {isAdmin && (
                      <button onClick={() => { setPermDeleteTarget(r); setAdminPassword(''); setPwdError(''); }} title="Delete Forever" className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    </div>
                  </td>
                </tr>
              ))}
              {deletedStudents.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No deleted students in the Records Archive folder yet. When a student is deleted from the Students directory, their complete profile and history are saved here.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : tab === 'sessions' ? (
        <div className="bg-white border rounded-xl shadow-sm overflow-x-auto thin-scroll text-[11.5px]">
          <table className="w-full text-left" style={{ minWidth: '560px' }}>
            <thead>
              <tr className="bg-slate-50 border-b text-slate-500 text-[10.5px] uppercase whitespace-nowrap">
                <th className="py-2.5 px-2.5">Archived At</th>
                <th className="py-2.5 px-2.5">Source Session</th>
                <th className="py-2.5 px-2.5">Source Class</th>
                <th className="py-2.5 px-2.5">Promoted To</th>
                <th className="py-2.5 px-2.5">Students</th>
                <th className="py-2.5 px-2.5">Promoted By</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {archivedSessions.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="py-2 px-2.5 font-mono text-[10.5px] text-slate-500 whitespace-nowrap">{a.archivedAt}</td>
                  <td className="py-2 px-2.5 font-semibold text-slate-800 whitespace-nowrap">{a.sourceSessionName || '-'}</td>
                  <td className="py-2 px-2.5 whitespace-nowrap">{a.sourceClassName} — Sec {a.sourceSection}</td>
                  <td className="py-2 px-2.5 font-semibold text-primary-700">{a.targetLabel}</td>
                  <td className="py-2 px-2.5 font-mono font-bold">{a.studentCount ?? (a.students || []).length}</td>
                  <td className="py-2 px-2.5 text-slate-600 whitespace-nowrap">{a.promotedBy || '-'}</td>
                </tr>
              ))}
              {archivedSessions.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    No archived session promotions yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : tab === 'complaints' ? (
        <div className="bg-white border rounded-xl shadow-sm overflow-x-auto thin-scroll text-[11.5px]">
          <table className="w-full text-left" style={{ minWidth: '700px' }}>
            <thead>
              <tr className="bg-slate-50 border-b text-slate-500 text-[10.5px] uppercase whitespace-nowrap">
                <th className="py-2.5 px-2.5">Ticket</th>
                <th className="py-2.5 px-2.5">Subject &amp; Category</th>
                <th className="py-2.5 px-2.5">Submitted By</th>
                <th className="py-2.5 px-2.5">Addressed To</th>
                <th className="py-2.5 px-2.5">Priority</th>
                <th className="py-2.5 px-2.5">Status</th>
                <th className="py-2.5 px-2.5 text-center">Replies</th>
                <th className="py-2.5 px-2.5 text-right">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {complaints.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="py-2 px-2.5 font-mono font-semibold text-primary-700 whitespace-nowrap text-[11px]">{c.ticketNo}</td>
                  <td className="py-2 px-2.5">
                    <div className="font-semibold text-slate-900 leading-tight">{c.subject}</div>
                    <div className="text-[10.5px] text-slate-500">{c.category}</div>
                  </td>
                  <td className="py-2 px-2.5">
                    <div className="font-medium text-slate-800">{c.submittedByName}</div>
                    <div className="text-[10px] text-slate-400">{c.submittedByRole}</div>
                  </td>
                  <td className="py-2 px-2.5">
                    <div className="font-medium text-slate-800">{c.recipientName}</div>
                    <div className="text-[10px] text-slate-400">{c.recipientRole}</div>
                  </td>
                  <td className="py-2 px-2.5 whitespace-nowrap">
                    <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${c.priority === 'Urgent' ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-700'}`}>
                      {c.priority}
                    </span>
                  </td>
                  <td className="py-2 px-2.5 whitespace-nowrap"><Badge label={c.status} /></td>
                  <td className="py-2 px-2.5 text-center font-semibold text-slate-600">{(c.replies || []).length}</td>
                  <td className="py-2 px-2.5 text-right text-[10.5px] text-slate-500 whitespace-nowrap">{c.updatedAt || c.createdAt}</td>
                </tr>
              ))}
              {complaints.length === 0 && (
                <tr><td colSpan={8} className="py-10 text-center text-slate-400">No complaints recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      ) : tab === 'history' ? (
        <div className="bg-white border rounded-xl shadow-sm overflow-hidden text-[11.5px]">
          {/* Mobile cards */}
          <div className="sm:hidden divide-y divide-slate-100">
            {auditLogs.map((a) => (
              <div key={a.id} className="p-3 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <ModuleBadge module={a.module} />
                  <span className="font-mono text-[10px] text-slate-400 shrink-0">{a.timestamp}</span>
                </div>
                <div className="font-mono text-[10.5px] font-semibold text-slate-700">{a.action}</div>
                <div className="text-[11px] text-slate-800">{a.details}</div>
                <div className="text-[10px] text-slate-500">{a.userName} · {a.role}</div>
              </div>
            ))}
            {auditLogs.length === 0 && (
              <div className="py-8 text-center text-slate-400 text-xs">No activity history matches your search.</div>
            )}
          </div>
          {/* Desktop table */}
          <div className="hidden sm:block overflow-x-auto thin-scroll">
            <table className="w-full text-left" style={{ minWidth: '700px' }}>
              <thead>
                <tr className="bg-slate-50 border-b text-slate-500 text-[10.5px] uppercase whitespace-nowrap">
                  <th className="py-2.5 px-2.5">Timestamp</th>
                  <th className="py-2.5 px-2.5">Module</th>
                  <th className="py-2.5 px-2.5">Action</th>
                  <th className="py-2.5 px-2.5">User</th>
                  <th className="py-2.5 px-2.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {auditLogs.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="py-2 px-2.5 text-slate-500 whitespace-nowrap font-mono text-[10.5px]">{a.timestamp}</td>
                    <td className="py-2 px-2.5"><ModuleBadge module={a.module} /></td>
                    <td className="py-2 px-2.5 font-mono text-[10.5px] font-semibold text-slate-700 break-words">{a.action}</td>
                    <td className="py-2 px-2.5">{a.userName} <span className="text-[10px] text-slate-400">({a.role})</span></td>
                    <td className="py-2 px-2.5 text-slate-800">{a.details}</td>
                  </tr>
                ))}
                {auditLogs.length === 0 && (
                  <tr><td colSpan={5} className="py-8 text-center text-slate-400">No activity history matches your search.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {tab === 'deletedDocs' && !isLoading && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto lg:overflow-x-visible thin-scroll text-[11.5px]">
            <div className="px-3 py-2.5 border-b bg-slate-50 font-bold text-slate-800">Archived / Deleted Issued Documents ({deletedDocuments.length})</div>
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50 border-b text-[10.5px] text-slate-500 uppercase whitespace-nowrap">
                  <th className="py-2 px-2.5">Deleted At</th>
                  <th className="py-2 px-2.5">Document</th>
                  <th className="py-2 px-2.5">Ref / Cert No</th>
                  <th className="py-2 px-2.5">Student</th>
                  <th className="py-2 px-2.5">Deleted By</th>
                  {isPrincipalOrAdmin && <th className="py-2 px-2.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {deletedDocuments.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="py-2 px-2.5 font-mono text-[10.5px] text-slate-500 whitespace-nowrap">{d.deletedAt}</td>
                    <td className="py-2 px-2.5 font-semibold text-primary-700">{d.docTitle}</td>
                    <td className="py-2 px-2.5 font-mono whitespace-nowrap text-[11px]">{d.certNo || '-'}</td>
                    <td className="py-2 px-2.5">{d.studentName} <span className="text-[10.5px] text-slate-400 font-mono">({d.admissionNo})</span></td>
                    <td className="py-2 px-2.5">{d.deletedBy} <span className="text-[10px] text-slate-400">({d.deletedByRole})</span></td>
                    {isPrincipalOrAdmin && (
                      <td className="py-2 px-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const r = await restoreDocLog(d.id).unwrap();
                              dispatch(pushToast({ message: r.message || 'Document restored.' }));
                              } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Document restore failed.' })); }
                            }}
                            title="Restore"
                            className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded font-semibold inline-flex items-center gap-1 text-[10.5px]"
                          >
                            <RotateCcw className="w-3 h-3" /> Restore
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                const r = await permDeleteDocLog(d.id).unwrap();
                                dispatch(pushToast({ message: r.message || 'Permanently deleted.' }));
                              } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Permanent delete failed.' })); }
                              }}
                              title="Permanent Delete"
                              className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {deletedDocuments.length === 0 && (
                  <tr><td colSpan={6} className="py-6 text-center text-slate-400">No archived document records.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto lg:overflow-x-visible thin-scroll text-[11.5px]">
            <div className="px-3 py-2.5 border-b bg-slate-50 font-bold text-slate-800">Archived / Deleted Result Cards ({deletedResultCards.length})</div>
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50 border-b text-[10.5px] text-slate-500 uppercase whitespace-nowrap">
                  <th className="py-2 px-2.5">Deleted At</th>
                  <th className="py-2 px-2.5">Exam</th>
                  <th className="py-2 px-2.5">Student</th>
                  <th className="py-2 px-2.5">Score &amp; Grade</th>
                  <th className="py-2 px-2.5">Deleted By</th>
                  {isPrincipalOrAdmin && <th className="py-2 px-2.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {deletedResultCards.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-2 px-2.5 font-mono text-[10.5px] text-slate-500 whitespace-nowrap">{c.deletedAt}</td>
                    <td className="py-2 px-2.5 font-semibold text-primary-700">{c.examName}</td>
                    <td className="py-2 px-2.5">{c.studentName} <span className="text-[10.5px] text-slate-400 font-mono">({c.admissionNo})</span></td>
                    <td className="py-2 px-2.5 whitespace-nowrap">{c.totalObtained}/{c.totalMax} ({c.percentage}%) · <strong>{c.grade}</strong></td>
                    <td className="py-2 px-2.5">{c.deletedBy} <span className="text-[10px] text-slate-400">({c.deletedByRole})</span></td>
                    {isPrincipalOrAdmin && (
                      <td className="py-2 px-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const r = await restoreResultCard(c.id).unwrap();
                              dispatch(pushToast({ message: r.message || 'Result Card restored.' }));
                              } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Result Card restore failed.' })); }
                            }}
                            title="Restore"
                            className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded font-semibold inline-flex items-center gap-1 text-[10.5px]"
                          >
                            <RotateCcw className="w-3 h-3" /> Restore
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                const r = await permDeleteResultCard(c.id).unwrap();
                                dispatch(pushToast({ message: r.message || 'Permanently deleted.' }));
                              } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Permanent delete failed.' })); }
                              }}
                              className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded font-semibold inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" /> Permanent Delete
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {deletedResultCards.length === 0 && (
                  <tr><td colSpan={6} className="py-6 text-center text-slate-400">No archived Result Cards.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Full Preserved Student History Modal */}
      <Modal open={Boolean(viewingRecord)} onClose={() => setViewingRecord(null)} title={`Archived Student History — ${viewingRecord?.name || ''}`} maxWidth="max-w-3xl">
        {viewingRecord && (
          <div className="space-y-4 text-xs">
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 flex flex-wrap justify-between gap-2">
              <div>
                <div className="font-bold text-rose-900">Deleted on {viewingRecord.deletedAt}</div>
                <div className="text-rose-800">By: {viewingRecord.deletedBy?.name} ({viewingRecord.deletedBy?.role}) · Reason: {viewingRecord.reason}</div>
              </div>
              <div className="flex gap-2">
                {isPrincipalOrAdmin && (
                  <button onClick={() => handleRestore(viewingRecord)} className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg font-semibold">Restore Student</button>
                )}
                {isAdmin && (
                  <button onClick={() => { setPermDeleteTarget(viewingRecord); setAdminPassword(''); setPwdError(''); }} className="px-3 py-1.5 bg-rose-600 text-white rounded-lg font-semibold">Permanent Delete</button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border">
              <div><strong>Admission No:</strong> <span className="font-mono">{viewingRecord.admissionNo}</span></div>
              <div><strong>Class & Section:</strong> {viewingRecord.className} - Sec {viewingRecord.section}</div>
              <div><strong>Father Name:</strong> {viewingRecord.fatherName}</div>
              <div><strong>Phone:</strong> <span className="font-mono">{viewingRecord.phone}</span></div>
              <div className="col-span-2"><strong>Address:</strong> {viewingRecord.studentSnapshot?.address}, {viewingRecord.studentSnapshot?.city}</div>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 mb-2">Preserved Fee Invoices ({viewingRecord.history?.invoices?.length || 0})</h4>
              <div className="border rounded-lg overflow-x-auto thin-scroll">
                <table className="w-full text-left">
                  <thead><tr className="bg-slate-50 text-[11px] uppercase text-slate-500"><th className="py-2 px-3">Invoice</th><th className="py-2 px-3">Month</th><th className="py-2 px-3">Total</th><th className="py-2 px-3">Paid</th><th className="py-2 px-3">Status</th></tr></thead>
                  <tbody className="divide-y">
                    {(viewingRecord.history?.invoices || []).map((i) => (
                      <tr key={i.id}><td className="py-2 px-3 font-mono">{i.invoiceNo}</td><td className="py-2 px-3">{i.month}</td><td className="py-2 px-3">{formatPKR(i.totalAmount)}</td><td className="py-2 px-3">{formatPKR(i.paidAmount)}</td><td className="py-2 px-3"><Badge label={i.status} /></td></tr>
                    ))}
                    {(viewingRecord.history?.invoices || []).length === 0 && <tr><td colSpan={5} className="py-3 text-center text-slate-400">No invoices recorded.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 mb-2">Preserved Audit Events ({viewingRecord.history?.auditEvents?.length || 0})</h4>
              <div className="max-h-40 overflow-y-auto border rounded-lg divide-y">
                {(viewingRecord.history?.auditEvents || []).map((ev) => (
                  <div key={ev.id} className="p-2.5 flex justify-between gap-2">
                    <div><span className="font-semibold">{ev.action}:</span> {ev.details}</div>
                    <span className="text-[11px] text-slate-400 whitespace-nowrap">{ev.timestamp}</span>
                  </div>
                ))}
                {(viewingRecord.history?.auditEvents || []).length === 0 && <div className="p-3 text-center text-slate-400">No audit events recorded.</div>}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Admin Password Confirmation for Permanent Delete */}
      <Modal open={Boolean(permDeleteTarget)} onClose={() => setPermDeleteTarget(null)} title="Admin Password Required — Permanent Delete" maxWidth="max-w-md">
        {permDeleteTarget && (
          <form onSubmit={handlePermanentDelete} className="space-y-3 text-xs">
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900 flex items-start gap-2">
              <Lock className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                You are about to <strong>permanently erase</strong> <strong>{permDeleteTarget.name}</strong> ({permDeleteTarget.admissionNo || permDeleteTarget.email}) from Records Archive. This cannot be undone.
              </div>
            </div>
            {pwdError && <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg">{pwdError}</div>}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Enter Admin Password ({user?.email})</label>
              <input type="password" required autoFocus value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} className="w-full px-3 py-2 border rounded-lg" placeholder="Admin password" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPermDeleteTarget(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" disabled={deleting} className="px-4 py-2 bg-rose-600 text-white font-semibold rounded-lg">
                {(deleting || deletingUser) ? 'Deleting...' : 'Confirm Permanent Delete'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Admin ID & Password Confirmation for Clearing History */}
      <Modal open={clearModal} onClose={() => setClearModal(false)} title="Admin Verification — Clear School History" maxWidth="max-w-md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setClearError('');
            try {
              await clearHistory(clearCreds).unwrap();
              dispatch(pushToast({ message: 'Complete school history cleared.' }));
              setClearModal(false);
            } catch (err) {
              setClearError(err?.data?.message || 'Verification failed.');
            }
          }}
          className="space-y-3 text-xs"
        >
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900 flex items-start gap-2">
            <Lock className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>Only <strong>School Admin</strong> can clear the school audit history. Enter your Admin ID (email) and password to confirm.</div>
          </div>
          {clearError && <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-lg">{clearError}</div>}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Admin ID (Email)</label>
            <input type="email" required value={clearCreds.adminEmail} onChange={(e) => setClearCreds({ ...clearCreds, adminEmail: e.target.value })} className="w-full px-3 py-2 border rounded-lg" placeholder="admin@school.edu.pk" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Admin Password</label>
            <input type="password" required autoFocus value={clearCreds.password} onChange={(e) => setClearCreds({ ...clearCreds, password: e.target.value })} className="w-full px-3 py-2 border rounded-lg" placeholder="Enter Admin password" />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setClearModal(false)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
            <button type="submit" disabled={clearingHistory} className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-lg">
              {clearingHistory ? 'Clearing...' : 'Confirm Clear History'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
