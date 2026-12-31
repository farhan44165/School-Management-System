import { Link, useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Camera, CheckCircle2, ChevronLeft, ChevronRight, Clock, Edit, Eye, FileText, Filter, GraduationCap, Lock, Plus, Trash2, Upload, Users } from 'lucide-react';
import { useArchiveStudentMutation, useGetClassesQuery, useGetStudentQuery, useGetStudentsQuery, useUpdateStudentMutation, useUploadFileMutation, useUploadFilesMutation } from '../../services/smsApi.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { TableSkeleton } from '../../components/ui/Skeleton.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import SearchInput from '../../components/ui/SearchInput.jsx';
import { compressImageFile, formatCNICInput, formatPakPhoneInput, formatPKDate, formatPKR, getDocUrl, isImageDoc } from '../../utils/pkHelpers.js';

export default function StudentsScreen() {
  const dispatch = useDispatch();
  const { isAdmin, isTeacher } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState(searchParams.get('tab') === 'recent' ? 'recent' : 'all');
  const [filters, setFilters] = useState({ search: searchParams.get('search') || '', classId: '', section: '', status: '', page: 1, limit: 50 });
  const urlSearch = searchParams.get('search') || '';
  const urlStudentId = searchParams.get('studentId') || '';
  const urlAction = searchParams.get('action') || '';
  useEffect(() => {
    setFilters((f) => (f.search === urlSearch ? f : { ...f, search: urlSearch, page: 1 }));
  }, [urlSearch]);
  const [viewId, setViewId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const activeFilterCount = [filters.classId, filters.section, filters.status].filter(Boolean).length;

  const queryParams = tab === 'recent'
    ? { ...filters, recent: 'true', limit: 20, page: 1 }
    : { ...filters, sortBy: isTeacher ? 'rollNo' : 'admissionNo', sortDir: 'asc' };

  const { data: res, isLoading } = useGetStudentsQuery(queryParams);
  const { data: clsRes } = useGetClassesQuery();
  const { data: urlStudentRes } = useGetStudentQuery(urlStudentId, { skip: !urlStudentId });
  const { data: profRes } = useGetStudentQuery(viewId, { skip: !viewId });

  // Open specific student directly when navigated from Academics (e.g. /students?studentId=xxx&action=edit)
  useEffect(() => {
    if (!urlStudentId || !urlStudentRes?.data) return;
    const st = urlStudentRes.data;
    if (st.id !== urlStudentId) return;
    if (urlAction === 'edit' && !isTeacher) {
      setEditing({ ...st });
    } else {
      setViewId(st.id);
    }
    const next = new URLSearchParams(searchParams);
    next.delete('studentId');
    next.delete('action');
    setSearchParams(next, { replace: true });
  }, [urlStudentId, urlAction, urlStudentRes, isTeacher, searchParams, setSearchParams]);
  const [updateStudent, { isLoading: saving }] = useUpdateStudentMutation();
  const [archiveStudent, { isLoading: archiving }] = useArchiveStudentMutation();
  const [uploadFile, { isLoading: uploadingPhoto }] = useUploadFileMutation();
  const [uploadFiles, { isLoading: uploadingDocs }] = useUploadFilesMutation();

  const students = res?.data || [];
  const pagination = res?.pagination || { total: 0, page: 1, totalPages: 1 };
  const classes = clsRes?.data || [];
  const selectedFilterClass = classes.find((c) => c.id === filters.classId);
  const editingClass = classes.find((c) => c.id === editing?.classId);
  const profile = profRes?.data;

  const saveEdit = async (e) => {
    e.preventDefault();
    try {
      await updateStudent(editing).unwrap();
      dispatch(pushToast({ message: 'Student updated.' }));
      setEditing(null);
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Update failed.' }));
    }
  };

  const confirmDelete = async (e) => {
    e.preventDefault();
    if (!deleting) return;
    try {
      await archiveStudent({ id: deleting.id, reason: deleteReason || 'Moved to Records Archive' }).unwrap();
      dispatch(pushToast({ message: `${deleting.name} moved to Records & Archive folder.` }));
      setDeleting(null);
      setDeleteReason('');
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not archive student.' }));
    }
  };

  return (
    <div>
      {/* Header — compact on mobile: title + button on one line */}
      <div className="flex items-center justify-between gap-2 mb-3 no-print sm:hidden">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-slate-900 truncate">Student Directory</h2>
          <p className="text-[11px] text-slate-500 leading-tight">
            {tab === 'recent' ? `${students.length} recent` : `${pagination.total} total`}
          </p>
        </div>
        {!isTeacher && (
          <Link to="/admissions" className="shrink-0 flex items-center gap-1 px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg">
            <Plus className="w-3.5 h-3.5" /> New
          </Link>
        )}
      </div>
      {/* Full header on sm+ */}
      <div className="hidden sm:block">
        <PageHeader
          title="Student Directory"
          subtitle={tab === 'recent' ? `Most recently admitted students (${students.length} shown)` : `Manage enrolled, inactive, and transferred students (${pagination.total} total)`}
          actions={!isTeacher && (
            <Link to="/admissions" className="flex items-center gap-1.5 px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg">
              <Plus className="w-4 h-4" /> New Admission
            </Link>
          )}
        />
      </div>

      <div className="inline-flex flex-wrap gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 mb-4">
        <button
          type="button"
          onClick={() => setTab('all')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${tab === 'all' ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
        >
          <Users className="w-3.5 h-3.5" /> All Students
        </button>
        <button
          type="button"
          onClick={() => setTab('recent')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${tab === 'recent' ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
        >
          <Clock className="w-3.5 h-3.5" /> Recently Added Students
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-3.5 mb-4 text-xs">
        {/* Search + filter-toggle row (always visible) */}
        <div className="flex gap-2">
          <SearchInput
            className="flex-1"
            placeholder={isTeacher ? 'Search name, roll no, father, phone...' : 'Search name, roll no, admission no, father, phone...'}
            value={filters.search}
            onChange={(val) => setFilters({ ...filters, search: val, page: 1 })}
          />
          {/* Filter toggle — mobile only */}
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`sm:hidden relative flex items-center gap-1.5 px-3 py-2 border rounded-lg font-semibold transition-colors shrink-0 ${showFilters ? 'bg-primary-50 border-primary-300 text-primary-700' : 'border-slate-200 text-slate-600'}`}
          >
            <Filter className="w-3.5 h-3.5" />
            Filters
            {activeFilterCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-primary-600 text-white text-[9px] font-bold flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Dropdowns — always visible on sm+, toggle on mobile */}
        <div className={`${showFilters ? 'grid' : 'hidden'} sm:grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-2.5`}>
          <select
            value={filters.classId}
            onChange={(e) => setFilters({ ...filters, classId: e.target.value, section: '', page: 1 })}
            className="px-3 py-2 border border-slate-200 rounded-lg bg-white"
          >
            <option value="">All Classes</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select
            value={filters.section}
            disabled={!filters.classId}
            onChange={(e) => setFilters({ ...filters, section: e.target.value, page: 1 })}
            className="px-3 py-2 border border-slate-200 rounded-lg bg-white disabled:bg-slate-50 disabled:text-slate-400"
          >
            <option value="">{filters.classId ? 'All Sections' : 'Select Class First'}</option>
            {(selectedFilterClass?.sections || []).map((sec) => (
              <option key={sec} value={sec}>Section {sec}</option>
            ))}
          </select>
          <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value, page: 1 })} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
            <option value="">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Inactive">Inactive</option>
            <option value="Transferred">Transferred</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">

          {/* ── Mobile cards (< sm) ───────────────────────────────────── */}
          <div className="sm:hidden divide-y divide-slate-100">
            {students.map((s) => (
              <div key={s.id} className="p-3 flex items-center gap-3">
                {/* Avatar */}
                <button type="button" onClick={() => setViewId(s.id)} className="shrink-0">
                  <div className="w-10 h-10 rounded-full bg-primary-50 border border-primary-200 text-primary-700 font-bold text-sm flex items-center justify-center overflow-hidden">
                    {s.photoUrl ? (
                      <img src={s.photoUrl} alt={s.name} className="w-full h-full object-cover" />
                    ) : (
                      (s.name || 'S').charAt(0).toUpperCase()
                    )}
                  </div>
                </button>

                {/* Info */}
                <button type="button" onClick={() => setViewId(s.id)} className="flex-1 text-left min-w-0">
                  <div className="font-semibold text-slate-900 text-[13px] truncate">{s.name}</div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                    {!isTeacher && <span className="font-mono text-primary-700">{s.admissionNo}</span>}
                    <span className="font-mono font-bold text-slate-700">Roll #{s.rollNo ?? '—'}</span>
                    <span>{s.className} - {s.section}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 truncate">{s.fatherName}</div>
                </button>

                {/* Badge top, icons below */}
                <div className="shrink-0 flex flex-col items-end gap-1">
                  <Badge label={s.status} />
                  <div className="flex items-center gap-0.5">
                    {!isTeacher && (
                      <button onClick={() => setEditing({ ...s })} className="p-1.5 rounded hover:bg-primary-50 text-primary-600 transition-colors">
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isAdmin && (
                      <button onClick={() => { setDeleting(s); setDeleteReason(''); }} className="p-1.5 rounded hover:bg-rose-50 text-rose-500 transition-colors">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {students.length === 0 && (
              <div className="py-10 text-center text-slate-400 text-xs">No students match the selected filters.</div>
            )}
          </div>

          {/* ── Desktop table (≥ sm) ──────────────────────────────────── */}
          <div className="hidden sm:block w-full overflow-x-auto lg:overflow-x-visible thin-scroll">
            <table className="w-full text-left text-[11.5px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10.5px] font-semibold text-slate-500 uppercase whitespace-nowrap">
                  {!isTeacher && <th className="py-2.5 px-2.5">Adm No</th>}
                  <th className="py-2.5 px-2.5">Roll No</th>
                  <th className="py-2.5 px-2.5">Student</th>
                  <th className="py-2.5 px-2.5">Class</th>
                  <th className="py-2.5 px-2.5">Father</th>
                  <th className="py-2.5 px-2.5">Phone</th>
                  {tab === 'recent' ? (
                    <th className="py-2.5 px-2.5">Admitted</th>
                  ) : (
                    <th className="py-2.5 px-2.5">City</th>
                  )}
                  <th className="py-2.5 px-2.5">Status</th>
                  <th className="py-2.5 px-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                    {!isTeacher && (
                      <td className="py-2.5 px-2.5 font-mono font-semibold whitespace-nowrap text-primary-700 text-[11px]">{s.admissionNo}</td>
                    )}
                    <td className="py-2.5 px-2.5 font-mono font-bold whitespace-nowrap text-slate-900">
                      <span className="inline-flex items-center justify-center min-w-[26px] h-6 px-1.5 rounded-md bg-slate-100 border border-slate-200 text-[11px]">
                        {s.rollNo ?? '—'}
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5">
                      <button type="button" onClick={() => setViewId(s.id)} className="flex items-center gap-2 text-left group min-w-0">
                        <div className="w-7 h-7 rounded-full bg-primary-50 border border-primary-200 text-primary-700 font-bold text-[10px] flex items-center justify-center overflow-hidden shrink-0">
                          {s.photoUrl ? (
                            <img src={s.photoUrl} alt={s.name} className="w-full h-full object-cover" />
                          ) : (
                            (s.name || 'S').charAt(0).toUpperCase()
                          )}
                        </div>
                        <span className="font-semibold text-slate-900 group-hover:text-primary-700 group-hover:underline leading-tight">{s.name}</span>
                      </button>
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap text-[11px]">{s.className} - {s.section}</td>
                    <td className="py-2.5 px-2.5 text-slate-700 leading-tight">{s.fatherName}</td>
                    <td className="py-2.5 px-2.5 font-mono whitespace-nowrap text-[11px] text-slate-600">{s.phone}</td>
                    <td className="py-2.5 px-2.5 text-slate-600 whitespace-nowrap text-[11px]">
                      {tab === 'recent' ? formatPKDate(s.admissionDate) : s.city}
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap"><Badge label={s.status} /></td>
                    <td className="py-2.5 px-2.5 text-right whitespace-nowrap"><div className="inline-flex items-center justify-end gap-0.5">
                      <button onClick={() => setViewId(s.id)} title="View Profile" className="p-1.5 rounded hover:bg-slate-100 text-slate-600"><Eye className="w-3.5 h-3.5" /></button>
                      {!isTeacher && <button onClick={() => setEditing({ ...s })} title="Edit Student" className="p-1.5 rounded hover:bg-emerald-50 text-primary-700"><Edit className="w-3.5 h-3.5" /></button>}
                      {isAdmin && <button onClick={() => { setDeleting(s); setDeleteReason(''); }} title="Delete (Move to Records Archive)" className="p-1.5 rounded hover:bg-rose-50 text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
                {students.length === 0 && (
                  <tr><td colSpan={isTeacher ? 8 : 9} className="py-8 text-center text-slate-400">No students match the selected class, section, or search criteria.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {tab === 'all' && (
          <div className="px-4 py-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <span>Show</span>
              {[25, 50, 100, 0].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setFilters({ ...filters, limit: n || pagination.total, page: 1 })}
                  className={`px-2.5 py-1 rounded-lg border font-semibold transition-colors ${
                    (n === 0 ? filters.limit >= pagination.total : filters.limit === n)
                      ? 'bg-primary-600 border-primary-600 text-white'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  {n === 0 ? 'All' : n}
                </button>
              ))}
              <span className="text-slate-400">· {pagination.total} total</span>
            </div>
            <div className="flex items-center gap-2">
              <span>Page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong></span>
              <div className="flex gap-1">
                <button disabled={pagination.page <= 1} onClick={() => setFilters({ ...filters, page: pagination.page - 1 })} className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors"><ChevronLeft className="w-4 h-4" /></button>
                <button disabled={pagination.page >= pagination.totalPages} onClick={() => setFilters({ ...filters, page: pagination.page + 1 })} className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors"><ChevronRight className="w-4 h-4" /></button>
              </div>
            </div>
          </div>
          )}
        </div>
      )}

      <Modal open={Boolean(viewId)} onClose={() => setViewId(null)} title="Student Profile" maxWidth="max-w-2xl">
        {profile && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-50 to-primary-50/40 border border-slate-200 rounded-xl p-4">
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-full bg-primary-600 text-white font-bold text-lg overflow-hidden flex items-center justify-center shrink-0 shadow-sm border border-primary-200">
                  {profile.photoUrl ? (
                    <img src={profile.photoUrl} alt={profile.name} className="w-full h-full object-cover" />
                  ) : (
                    (profile.name || 'S').charAt(0).toUpperCase()
                  )}
                </div>
                <div>
                  <h4 className="text-base font-bold text-slate-900">{profile.name}</h4>
                  <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                    {!isTeacher && (
                      <span className="font-mono font-semibold text-primary-700 bg-primary-50 px-2 py-0.5 rounded">{profile.admissionNo}</span>
                    )}
                    <span className="font-mono font-bold text-slate-800 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">Roll #{profile.rollNo ?? '—'}</span>
                    <span>{profile.className} — Section {profile.section}</span>
                    <span>· Admitted {formatPKDate(profile.admissionDate)}</span>
                  </div>
                </div>
              </div>
              <Badge label={profile.status} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3.5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 border-b border-slate-200 pb-1.5">Guardian &amp; Contact</div>
                <div className="flex justify-between gap-2"><span className="text-slate-500">Father Name</span><strong className="text-slate-900 text-right">{profile.fatherName}</strong></div>
                <div className="flex justify-between gap-2"><span className="text-slate-500">Father CNIC</span><span className="font-mono text-slate-800">{profile.fatherCnic || '—'}</span></div>
                <div className="flex justify-between gap-2"><span className="text-slate-500">Phone / WhatsApp</span><span className="font-mono text-slate-800">{profile.phone || '—'}</span></div>
                <div className="flex justify-between gap-2"><span className="text-slate-500">Email</span><span className="text-slate-800 truncate">{profile.email || '—'}</span></div>
              </div>

              <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3.5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 border-b border-slate-200 pb-1.5">Academic &amp; Address</div>
                <div className="flex justify-between gap-2"><span className="text-slate-500">Address</span><span className="text-slate-800 text-right">{profile.address || '—'}</span></div>
                <div className="flex justify-between gap-2"><span className="text-slate-500">City / Province</span><span className="text-slate-800">{profile.city || '—'}{profile.province ? `, ${profile.province}` : ''}</span></div>
                <div className="flex justify-between gap-2"><span className="text-slate-500">Previous School</span><span className="text-slate-800 text-right">{profile.previousSchool || 'None'}</span></div>
                <div className="flex justify-between gap-2"><span className="text-slate-500">Monthly Discount</span><strong className="text-emerald-700">{formatPKR(profile.monthlyDiscount)}/mo</strong></div>
              </div>
            </div>

            {(profile.documents || []).length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Student Documents ({profile.documents.length})</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {profile.documents.map((doc) => (
                    <a key={doc.id} href={getDocUrl(doc)} target="_blank" rel="noreferrer" className="border rounded-lg p-1.5 bg-slate-50 hover:bg-white text-center block">
                      {isImageDoc(doc) ? (
                        <img src={getDocUrl(doc)} alt={doc.name} className="w-full h-16 object-cover rounded" />
                      ) : (
                        <div className="w-full h-16 flex items-center justify-center bg-slate-100 rounded"><FileText className="w-6 h-6 text-slate-500" /></div>
                      )}
                      <div className="text-[10px] truncate mt-1 text-slate-700 font-medium">{doc.name}</div>
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              {!isTeacher && (
                <button
                  type="button"
                  onClick={() => { setEditing({ ...profile }); setViewId(null); }}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg"
                >
                  Edit Student
                </button>
              )}
              <button type="button" onClick={() => setViewId(null)} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg">
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Student" maxWidth="max-w-3xl">
        {editing && (() => {
          const inputCls = 'w-full px-3 py-2.5 sm:py-2 border border-slate-200 rounded-xl bg-white text-slate-800 placeholder:text-slate-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none transition-all';
          const selectCls = 'w-full px-2.5 sm:px-3 py-2.5 sm:py-2 border border-slate-200 rounded-xl bg-white text-slate-800 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none transition-all';
          const labelCls = 'block text-[11px] font-semibold text-slate-600 mb-1';
          const reqStar = <span className="text-rose-500 ml-0.5">*</span>;
          const netFee = Math.max(0, (editingClass?.monthlyFee || 0) - (Number(editing.monthlyDiscount) || 0));

          return (
            <form onSubmit={saveEdit} className="space-y-4 text-xs">
              {/* Section 1: Student & Class Details */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-primary-50/70 border-b border-primary-100">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-primary-600 text-white flex items-center justify-center shrink-0">
                      <GraduationCap className="w-3.5 h-3.5" />
                    </span>
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-primary-900">Student &amp; Class Details</h3>
                  </div>
                  {editing.admissionNo && (
                    <span className="text-[10px] font-mono font-semibold text-primary-700 bg-white border border-primary-200 px-2 py-0.5 rounded-full shrink-0">
                      {editing.admissionNo}
                    </span>
                  )}
                </div>

                <div className="p-4 space-y-3.5">
                  {/* Profile Photo Row */}
                  <div className="flex items-center gap-3.5 p-3 bg-slate-50/80 border border-slate-200/80 rounded-xl">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                      {editing.photoUrl ? (
                        <img src={editing.photoUrl} alt={editing.name} className="w-full h-full object-cover" />
                      ) : (
                        <Camera className="w-5 h-5 sm:w-6 sm:h-6 text-slate-400" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-slate-800">Profile Photo</div>
                      <div className="text-[10px] text-slate-400 mb-1.5">Passport-size JPG or PNG</div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="h-7 px-2.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1 transition-colors">
                          <Upload className="w-3 h-3" /> {uploadingPhoto ? 'Uploading…' : 'Change Photo'}
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingPhoto}
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (!f) return;
                              try {
                                const prepared = await compressImageFile(f, 640);
                                const res = await uploadFile({ file: prepared, category: 'students', prefix: 'std' }).unwrap();
                                setEditing((p) => ({ ...p, photoUrl: res.data.url }));
                              } catch {
                                /* global errorToastMiddleware surfaces error */
                              }
                            }}
                          />
                        </label>
                        {editing.photoUrl && (
                          <button type="button" onClick={() => setEditing((p) => ({ ...p, photoUrl: '' }))} className="text-rose-600 hover:underline font-semibold cursor-pointer">
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Status Segmented Pills */}
                  <div>
                    <label className={labelCls}>Enrollment Status</label>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
                      {['Active', 'Inactive', 'Transferred'].map((st) => {
                        const active = editing.status === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setEditing({ ...editing, status: st })}
                            className={`py-2 sm:py-1.5 px-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                              active ? 'bg-primary-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {st}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {/* Admission No */}
                    <div className="col-span-2 sm:col-span-1">
                      <label className={labelCls}>Admission No {isAdmin ? '(Editable)' : ''}</label>
                      <div className="relative">
                        <input
                          type="text"
                          required
                          readOnly={!isAdmin}
                          value={editing.admissionNo || ''}
                          onChange={(e) => setEditing({ ...editing, admissionNo: e.target.value.toUpperCase() })}
                          className={`w-full px-3 py-2.5 sm:py-2 border rounded-xl font-mono focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none transition-all ${
                            !isAdmin
                              ? 'bg-primary-50/40 border-primary-100 text-primary-900 font-semibold cursor-not-allowed pr-8'
                              : 'bg-white border-slate-200'
                          }`}
                        />
                        {!isAdmin && (
                          <Lock className="w-3.5 h-3.5 text-primary-400 absolute right-2.5 top-1/2 -translate-y-1/2" title="Read-only Admission ID" />
                        )}
                      </div>
                    </div>

                    {/* Full Name */}
                    <div className="col-span-2 sm:col-span-1">
                      <label className={labelCls}>Student Full Name{reqStar}</label>
                      <input type="text" required placeholder="e.g. Muhammad Ali" value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={inputCls} />
                    </div>

                    {/* Gender Segmented Pills */}
                    <div className="col-span-2 sm:col-span-1">
                      <label className={labelCls}>Gender{reqStar}</label>
                      <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
                        {['Male', 'Female'].map((g) => {
                          const active = (editing.gender || 'Male') === g;
                          return (
                            <button
                              key={g}
                              type="button"
                              onClick={() => setEditing({ ...editing, gender: g })}
                              className={`py-2 sm:py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                                active ? 'bg-primary-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {g}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Date of Birth */}
                    <div className="col-span-2 sm:col-span-1">
                      <label className={labelCls}>Date of Birth</label>
                      <input type="date" value={editing.dateOfBirth || ''} onChange={(e) => setEditing({ ...editing, dateOfBirth: e.target.value })} className={inputCls} />
                    </div>

                    {/* Class + Section */}
                    <div className="col-span-1">
                      <label className={labelCls}>Class{reqStar}</label>
                      <select
                        value={editing.classId}
                        onChange={(e) => {
                          const cls = classes.find((c) => c.id === e.target.value);
                          const maxFee = Number(cls?.monthlyFee) || 0;
                          const nextDiscount = Math.max(0, Math.min(Number(editing.monthlyDiscount) || 0, maxFee));
                          setEditing({ ...editing, classId: e.target.value, section: cls?.sections?.[0] || 'A', monthlyDiscount: nextDiscount });
                        }}
                        className={selectCls}
                      >
                        {classes.map((c) => <option key={c.id} value={c.id}>{c.name} (Rs. {c.monthlyFee})</option>)}
                      </select>
                    </div>
                    <div className="col-span-1">
                      <label className={labelCls}>Section{reqStar}</label>
                      <select value={editing.section} onChange={(e) => setEditing({ ...editing, section: e.target.value })} className={selectCls}>
                        {(editingClass?.sections || ['A']).map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
                      </select>
                    </div>

                    {/* Roll No + Discount */}
                    <div className="col-span-1">
                      <label className={labelCls}>Roll No</label>
                      <input
                        type="number"
                        min={1}
                        placeholder="Auto"
                        value={editing.rollNo ?? ''}
                        onChange={(e) => setEditing({ ...editing, rollNo: e.target.value === '' ? '' : Number(e.target.value) })}
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                    <div className="col-span-1">
                      <label className={labelCls}>Discount (PKR)</label>
                      <input
                        type="number"
                        min={0}
                        max={editingClass?.monthlyFee || 0}
                        step={50}
                        placeholder="0"
                        value={editing.monthlyDiscount ?? 0}
                        onChange={(e) => {
                          if (e.target.value === '') {
                            setEditing({ ...editing, monthlyDiscount: '' });
                            return;
                          }
                          const maxFee = Number(editingClass?.monthlyFee) || 0;
                          const val = Math.max(0, Math.min(Number(e.target.value) || 0, maxFee));
                          setEditing({ ...editing, monthlyDiscount: val });
                        }}
                        className={`${inputCls} tabular-nums`}
                      />
                    </div>

                    {editingClass && (
                      <div className="col-span-2 lg:col-span-4 flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100 text-[11px]">
                        <span className="text-emerald-800 font-medium">
                          Net Monthly Tuition
                          <span className="hidden sm:inline text-emerald-700/70"> (Max discount: Rs. {(editingClass.monthlyFee || 0).toLocaleString()})</span>
                        </span>
                        <span className="font-black text-emerald-800 font-mono text-sm tabular-nums">Rs. {netFee.toLocaleString()}</span>
                      </div>
                    )}

                    {/* Previous School */}
                    <div className="col-span-2 lg:col-span-4">
                      <label className={labelCls}>Previous School (Optional)</label>
                      <input type="text" placeholder="Leave blank if first admission" value={editing.previousSchool || ''} onChange={(e) => setEditing({ ...editing, previousSchool: e.target.value })} className={inputCls} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: Guardian & Contact Information */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                <div className="flex items-center gap-2 px-4 py-2.5 bg-sky-50/80 border-b border-sky-100">
                  <span className="w-6 h-6 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
                    <Users className="w-3.5 h-3.5" />
                  </span>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-sky-900">Guardian &amp; Contact Information</h3>
                </div>

                <div className="p-4 grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="col-span-2 sm:col-span-1">
                    <label className={labelCls}>Father / Guardian Name{reqStar}</label>
                    <input type="text" required placeholder="e.g. Tariq Mahmood" value={editing.fatherName || ''} onChange={(e) => setEditing({ ...editing, fatherName: e.target.value })} className={inputCls} />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className={labelCls}>Father CNIC</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={15}
                      placeholder="37405-1234567-1"
                      value={editing.fatherCnic || ''}
                      onChange={(e) => setEditing({ ...editing, fatherCnic: formatCNICInput(e.target.value) })}
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                  <div className="col-span-1">
                    <label className={labelCls}>Phone / WhatsApp{reqStar}</label>
                    <input type="text" required inputMode="tel" maxLength={15} placeholder="+92 300 1234567" value={editing.phone || ''} onChange={(e) => setEditing({ ...editing, phone: formatPakPhoneInput(e.target.value) })} className={`${inputCls} font-mono px-2.5 sm:px-3`} />
                  </div>
                  <div className="col-span-1">
                    <label className={labelCls}>City</label>
                    <input type="text" placeholder="Gujrat" value={editing.city || ''} onChange={(e) => setEditing({ ...editing, city: e.target.value.replace(/[^a-zA-Z\s.\-']/g, '') })} className={inputCls} />
                  </div>
                  <div className="col-span-2 lg:col-span-4">
                    <label className={labelCls}>Residential Address{reqStar}</label>
                    <input type="text" required placeholder="House #, Street, Mohalla / Sector, City" value={editing.address || ''} onChange={(e) => setEditing({ ...editing, address: e.target.value })} className={inputCls} />
                  </div>
                </div>
              </div>

              {/* Section 3: Documents & Certificates */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 border-b border-slate-200/80">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-slate-700 text-white flex items-center justify-center shrink-0">
                      <FileText className="w-3.5 h-3.5" />
                    </span>
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 truncate">Documents &amp; Certificates</h3>
                  </div>
                  <label className="shrink-0 h-7 px-2.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1 transition-colors">
                    <Upload className="w-3 h-3" /> {uploadingDocs ? 'Uploading…' : 'Add'}
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      multiple
                      disabled={uploadingDocs}
                      className="hidden"
                      onChange={async (e) => {
                        const files = Array.from(e.target.files || []);
                        e.target.value = '';
                        if (!files.length) return;
                        try {
                          const prepared = await Promise.all(files.map((f) => compressImageFile(f, 1000)));
                          const res = await uploadFiles({ files: prepared, category: 'students', prefix: 'sdoc' }).unwrap();
                          const added = (res.data || []).map((saved) => ({
                            id: `sdoc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                            name: saved.originalName || saved.fileName,
                            url: saved.url,
                            mimeType: saved.mimeType,
                            size: saved.size,
                          }));
                          setEditing((p) => ({ ...p, documents: [...(p.documents || []), ...added] }));
                        } catch {
                          /* global errorToastMiddleware surfaces error */
                        }
                      }}
                    />
                  </label>
                </div>

                <div className="p-4">
                  {(editing.documents || []).length === 0 ? (
                    <p className="text-[11px] text-slate-400 text-center py-2">Optional — upload B-Form, Birth Certificate, or Previous Result / SLC (JPG, PNG, PDF).</p>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {editing.documents.map((doc) => (
                        <div key={doc.id} className="relative border border-slate-200 rounded-xl bg-slate-50 p-1.5 text-center">
                          {isImageDoc(doc) ? (
                            <img src={getDocUrl(doc)} alt={doc.name} className="w-full h-14 object-cover rounded-lg" />
                          ) : (
                            <div className="w-full h-14 flex items-center justify-center bg-slate-100 rounded-lg"><FileText className="w-5 h-5 text-slate-500" /></div>
                          )}
                          <div className="text-[9px] truncate mt-1 text-slate-600">{doc.name}</div>
                          <button
                            type="button"
                            onClick={() => setEditing((p) => ({ ...p, documents: p.documents.filter((d) => d.id !== doc.id) }))}
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center text-xs shadow-sm cursor-pointer"
                            title="Remove"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Action buttons */}
              <div className="grid grid-cols-3 sm:flex sm:justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="col-span-1 sm:w-auto h-10 px-5 bg-slate-100 hover:bg-slate-200 rounded-xl font-semibold text-slate-700 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="col-span-2 sm:w-auto h-10 px-5 bg-gradient-to-r from-primary-600 to-teal-600 hover:from-primary-700 hover:to-teal-700 disabled:opacity-50 text-white rounded-xl font-semibold transition-all shadow-md shadow-primary-600/20 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>

      <Modal open={Boolean(deleting)} onClose={() => setDeleting(null)} title="Move Student to Records Archive" maxWidth="max-w-md">
        {deleting && (
          <form onSubmit={confirmDelete} className="space-y-3 text-xs">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
              <strong>{deleting.name}</strong> ({deleting.admissionNo}) will be removed from active students and saved in the <strong>Records & Archive</strong> folder with all fee & exam history. Only <strong>School Admin</strong> can permanently delete archived records with password confirmation.
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Reason for Deletion / Archiving</label>
              <input type="text" value={deleteReason} onChange={(e) => setDeleteReason(e.target.value)} className="w-full px-3 py-2 border rounded-lg" placeholder="e.g., Left school / Duplicate entry" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleting(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" disabled={archiving} className="px-4 py-2 bg-rose-600 text-white font-semibold rounded-lg">
                {archiving ? 'Archiving...' : 'Move to Records'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
