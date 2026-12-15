import { Link, useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Camera, ChevronLeft, ChevronRight, Edit, Eye, FileText, Plus, Trash2, Upload } from 'lucide-react';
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
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState({ search: searchParams.get('search') || '', classId: '', section: '', status: '', page: 1, limit: 10 });
  const urlSearch = searchParams.get('search') || '';
  useEffect(() => {
    setFilters((f) => (f.search === urlSearch ? f : { ...f, search: urlSearch, page: 1 }));
  }, [urlSearch]);
  const [viewId, setViewId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteReason, setDeleteReason] = useState('');

  const { data: res, isLoading } = useGetStudentsQuery(filters);
  const { data: clsRes } = useGetClassesQuery();
  const { data: profRes } = useGetStudentQuery(viewId, { skip: !viewId });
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
      <PageHeader
        title="Student Directory"
        subtitle={`Manage enrolled, inactive, and transferred students (${pagination.total} total)`}
        actions={!isTeacher && (
          <Link to="/admissions" className="flex items-center gap-1.5 px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg">
            <Plus className="w-4 h-4" /> New Admission
          </Link>
        )}
      />

      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
        <SearchInput
          className="lg:col-span-2"
          placeholder="Search name, admission no, father, phone..."
          value={filters.search}
          onChange={(val) => setFilters({ ...filters, search: val, page: 1 })}
        />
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

      {isLoading ? (
        <TableSkeleton rows={6} cols={6} />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto thin-scroll">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase whitespace-nowrap">
                  <th className="py-3 px-4">Adm No</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Class & Section</th>
                  <th className="py-3 px-4">Father</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">City</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold whitespace-nowrap text-primary-700">{s.admissionNo}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <button type="button" onClick={() => setViewId(s.id)} className="flex items-center gap-2.5 text-left group">
                        <div className="w-8 h-8 rounded-full bg-primary-50 border border-primary-200 text-primary-700 font-bold text-[11px] flex items-center justify-center overflow-hidden shrink-0">
                          {s.photoUrl ? (
                            <img src={s.photoUrl} alt={s.name} className="w-full h-full object-cover" />
                          ) : (
                            (s.name || 'S').charAt(0).toUpperCase()
                          )}
                        </div>
                        <span className="font-semibold text-slate-900 group-hover:text-primary-700 group-hover:underline">{s.name}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">{s.className} - Sec {s.section}</td>
                    <td className="py-3 px-4">{s.fatherName}</td>
                    <td className="py-3 px-4 font-mono whitespace-nowrap">{s.phone}</td>
                    <td className="py-3 px-4">{s.city}</td>
                    <td className="py-3 px-4 whitespace-nowrap"><Badge label={s.status} /></td>
                    <td className="py-3 px-4 text-right whitespace-nowrap"><div className="inline-flex items-center justify-end gap-1">
                      <button onClick={() => setViewId(s.id)} title="View Profile" className="p-1.5 rounded hover:bg-slate-100 text-slate-600"><Eye className="w-4 h-4" /></button>
                      {!isTeacher && <button onClick={() => setEditing({ ...s })} title="Edit Student" className="p-1.5 rounded hover:bg-emerald-50 text-primary-700"><Edit className="w-4 h-4" /></button>}
                      {isAdmin && <button onClick={() => { setDeleting(s); setDeleteReason(''); }} title="Delete (Move to Records Archive)" className="p-1.5 rounded hover:bg-rose-50 text-rose-600"><Trash2 className="w-4 h-4" /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
                {students.length === 0 && (
                  <tr><td colSpan={8} className="py-8 text-center text-slate-400">No students match the selected class, section, or search criteria.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span>
              Page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong> · {pagination.total} student(s)
            </span>
            <div className="flex gap-1">
              <button disabled={pagination.page <= 1} onClick={() => setFilters({ ...filters, page: pagination.page - 1 })} className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors"><ChevronLeft className="w-4 h-4" /></button>
              <button disabled={pagination.page >= pagination.totalPages} onClick={() => setFilters({ ...filters, page: pagination.page + 1 })} className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 transition-colors"><ChevronRight className="w-4 h-4" /></button>
            </div>
          </div>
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
                    <span className="font-mono font-semibold text-primary-700 bg-primary-50 px-2 py-0.5 rounded">{profile.admissionNo}</span>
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
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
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

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Student" maxWidth="max-w-4xl">
        {editing && (
          <form onSubmit={saveEdit} className="space-y-5 text-xs">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 pb-1.5 border-b border-slate-100">Student &amp; Class Details</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Admission No {isAdmin ? '(Admin Editable)' : ''}</label>
                  <input
                    type="text"
                    required
                    readOnly={!isAdmin}
                    value={editing.admissionNo || ''}
                    onChange={(e) => setEditing({ ...editing, admissionNo: e.target.value.toUpperCase() })}
                    className={`w-full px-3 py-2 border rounded-lg font-mono ${!isAdmin ? 'bg-slate-50 text-slate-500' : ''}`}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Student Name *</label>
                  <input type="text" required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" placeholder="Name" />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Gender *</label>
                  <select value={editing.gender || 'Male'} onChange={(e) => setEditing({ ...editing, gender: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Date of Birth</label>
                  <input type="date" value={editing.dateOfBirth || ''} onChange={(e) => setEditing({ ...editing, dateOfBirth: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Class *</label>
                  <select
                    value={editing.classId}
                    onChange={(e) => {
                      const cls = classes.find((c) => c.id === e.target.value);
                      setEditing({ ...editing, classId: e.target.value, section: cls?.sections?.[0] || 'A' });
                    }}
                    className="w-full px-3 py-2 border rounded-lg bg-white"
                  >
                    {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Section *</label>
                  <select value={editing.section} onChange={(e) => setEditing({ ...editing, section: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                    {(editingClass?.sections || ['A']).map((sec) => <option key={sec} value={sec}>Sec {sec}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Previous School</label>
                  <input type="text" value={editing.previousSchool || ''} onChange={(e) => setEditing({ ...editing, previousSchool: e.target.value })} className="w-full px-3 py-2 border rounded-lg" placeholder="Previous School" />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Monthly Discount (PKR)</label>
                  <input type="number" min={0} value={editing.monthlyDiscount || 0} onChange={(e) => setEditing({ ...editing, monthlyDiscount: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 pb-1.5 border-b border-slate-100">Guardian &amp; Contact</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Father Name *</label>
                  <input type="text" required value={editing.fatherName} onChange={(e) => setEditing({ ...editing, fatherName: e.target.value })} className="w-full px-3 py-2 border rounded-lg" placeholder="Father Name" />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Father CNIC</label>
                  <input type="text" inputMode="numeric" maxLength={15} value={editing.fatherCnic || ''} onChange={(e) => setEditing({ ...editing, fatherCnic: formatCNICInput(e.target.value) })} className="w-full px-3 py-2 border rounded-lg font-mono" placeholder="37405-1234567-1" />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Phone / WhatsApp *</label>
                  <input type="text" required inputMode="tel" maxLength={15} value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: formatPakPhoneInput(e.target.value) })} className="w-full px-3 py-2 border rounded-lg font-mono" placeholder="+92 300 1234567" />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">City</label>
                  <input type="text" value={editing.city || ''} onChange={(e) => setEditing({ ...editing, city: e.target.value })} className="w-full px-3 py-2 border rounded-lg" placeholder="Gujrat" />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Address *</label>
                  <input type="text" required value={editing.address} onChange={(e) => setEditing({ ...editing, address: e.target.value })} className="w-full px-3 py-2 border rounded-lg" placeholder="Address" />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Status</label>
                  <select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Transferred">Transferred</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 pb-1.5 border-b border-slate-100">Photo &amp; Documents</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-center gap-3 p-2.5 bg-slate-50 border rounded-xl">
                  <div className="w-12 h-12 rounded-full bg-white border overflow-hidden flex items-center justify-center shrink-0">
                    {editing.photoUrl ? <img src={editing.photoUrl} alt={editing.name} className="w-full h-full object-cover" /> : <Camera className="w-5 h-5 text-slate-400" />}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1">
                      <Upload className="w-3 h-3" /> {uploadingPhoto ? 'Uploading...' : 'Face Photo'}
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
                      <button type="button" onClick={() => setEditing((p) => ({ ...p, photoUrl: '' }))} className="text-rose-600 hover:underline font-semibold">Remove</button>
                    )}
                  </div>
                </div>
                <div className="p-2.5 bg-slate-50 border rounded-xl space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700">Documents ({(editing.documents || []).length})</span>
                    <label className="px-2 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1">
                      <Upload className="w-3 h-3" /> {uploadingDocs ? 'Uploading...' : 'Add'}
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
                  {(editing.documents || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {editing.documents.map((doc) => (
                        <div key={doc.id} className="relative w-12 border rounded bg-white p-0.5 text-center">
                          {isImageDoc(doc) ? (
                            <img src={getDocUrl(doc)} alt={doc.name} className="w-full h-8 object-cover rounded" />
                          ) : (
                            <div className="w-full h-8 flex items-center justify-center bg-slate-100 rounded"><FileText className="w-3.5 h-3.5 text-slate-500" /></div>
                          )}
                          <button
                            type="button"
                            onClick={() => setEditing((p) => ({ ...p, documents: p.documents.filter((d) => d.id !== doc.id) }))}
                            className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-rose-600 text-white flex items-center justify-center text-[9px]"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 bg-primary-600 text-white font-semibold rounded-lg">{saving ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        )}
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
