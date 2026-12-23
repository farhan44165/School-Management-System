import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { AlertTriangle, Camera, FileText, Lock, Pencil, Upload } from 'lucide-react';
import {
  useCreateStudentMutation,
  useGetClassesQuery,
  useGetNextAdmNoQuery,
  useGetNextRollNoQuery,
  useGetStudentsQuery,
  useUploadFileMutation,
  useUploadFilesMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import { compressImageFile, formatCNICInput, formatPakPhoneInput, getDocUrl, isImageDoc, karachiToday, ROLE_NAMES } from '../../utils/pkHelpers.js';

const normText = (v) => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
const normCnic = (v) => String(v || '').replace(/\D/g, '');

const EMPTY = []; // stable reference so effects/memos don't re-run every render

export default function AdmissionScreen() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === ROLE_NAMES.ADMIN;

  const [searchParams] = useSearchParams();
  const { data: clsRes } = useGetClassesQuery();
  const { data: admRes } = useGetNextAdmNoQuery();
  const { data: stdRes } = useGetStudentsQuery({ limit: 500 });
  const [createStudent, { isLoading }] = useCreateStudentMutation();
  const [uploadFile, { isLoading: uploadingPhoto }] = useUploadFileMutation();
  const [uploadFiles, { isLoading: uploadingDocs }] = useUploadFilesMutation();

  const classes = clsRes?.data || [];
  const existingStudents = stdRes?.data || EMPTY;
  const initClassId = searchParams.get('classId') || 'cls_1';
  const initSection = searchParams.get('section') || 'A';

  const [customAdmEnabled, setCustomAdmEnabled] = useState(false);
  const [form, setForm] = useState({
    admissionNo: '', rollNo: '', name: '', gender: 'Male', dateOfBirth: '2016-01-15', classId: initClassId, section: initSection,
    admissionDate: karachiToday(), fatherName: '', fatherCnic: '', motherName: '', phone: '',
    address: '', city: '', previousSchool: '', monthlyDiscount: 0, photoUrl: '', documents: [],
  });
  const { data: rollRes } = useGetNextRollNoQuery({ classId: form.classId, section: form.section }, { skip: !form.classId });

  useEffect(() => {
    if (admRes?.admissionNo && !customAdmEnabled) {
      setForm((p) => ({ ...p, admissionNo: admRes.admissionNo }));
    }
  }, [admRes, customAdmEnabled]);

  useEffect(() => {
    if (rollRes?.rollNo) {
      setForm((p) => ({ ...p, rollNo: String(rollRes.rollNo) }));
    }
  }, [rollRes]);

  useEffect(() => {
    if (!classes.length) return;
    if (!classes.some((c) => c.id === form.classId)) {
      const first = classes[0];
      setForm((p) => ({ ...p, classId: first.id, section: first.sections?.[0] || 'A' }));
    }
  }, [classes, form.classId]);

  const selectedClass = classes.find((c) => c.id === form.classId);
  const availableSections = selectedClass?.sections || ['A'];

  const duplicateStudent = useMemo(() => {
    const nName = normText(form.name);
    const nFather = normText(form.fatherName);
    const nCnic = normCnic(form.fatherCnic);
    if (!nName || !nFather) return null;
    return existingStudents.find((s) => {
      if (normText(s.name) !== nName || normText(s.fatherName) !== nFather) return false;
      const sCnic = normCnic(s.fatherCnic);
      if (nCnic && sCnic) return sCnic === nCnic;
      if (!nCnic && !sCnic) return true;
      return false;
    }) || null;
  }, [existingStudents, form.name, form.fatherName, form.fatherCnic]);

  const submit = async (e) => {
    e.preventDefault();
    if (duplicateStudent) {
      dispatch(pushToast({
        type: 'error',
        message: `Duplicate admission blocked: ${duplicateStudent.name} is already admitted in ${duplicateStudent.className || duplicateStudent.classId} (${duplicateStudent.admissionNo}).`,
      }));
      return;
    }
    try {
      const payload = {
        ...form,
        rollNo: form.rollNo ? Number(form.rollNo) : undefined,
        monthlyDiscount: Math.max(0, Math.min(Number(form.monthlyDiscount) || 0, Number(selectedClass?.monthlyFee) || 0)),
        admissionNo: isAdmin && customAdmEnabled ? form.admissionNo : '',
        previousSchool: form.previousSchool.trim() || 'None',
      };
      const res = await createStudent(payload).unwrap();
      dispatch(pushToast({ message: `Admitted ${res.data.name} (Roll #${res.data.rollNo}, ${res.data.admissionNo}).` }));
      navigate('/students');
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Admission failed.' }));
    }
  };

  return (
    <div>
      <PageHeader title="New Student Admission" subtitle="Register student with class, section, Pakistani guardian, CNIC, and address details" />
      <form onSubmit={submit} className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-6 text-xs">
        {duplicateStudent && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Duplicate Student Detected</div>
              <div className="text-[11px] mt-0.5">
                <strong>{duplicateStudent.name}</strong> (Father: <strong>{duplicateStudent.fatherName}</strong>
                {duplicateStudent.fatherCnic ? `, CNIC: ${duplicateStudent.fatherCnic}` : ''}) is already admitted in{' '}
                <strong>{duplicateStudent.className || duplicateStudent.classId} - Sec {duplicateStudent.section}</strong> ({duplicateStudent.admissionNo}).
                A student cannot be admitted twice at the same time.
              </div>
            </div>
          </div>
        )}

        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 pb-1.5 border-b border-slate-100">Student &amp; Class Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-slate-600">Admission No (Auto)</label>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setCustomAdmEnabled((v) => !v)}
                    className="text-[10px] font-semibold text-primary-700 hover:underline inline-flex items-center gap-0.5"
                  >
                    <Pencil className="w-2.5 h-2.5" /> {customAdmEnabled ? 'Use Auto' : 'Edit ID'}
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  type="text"
                  required
                  readOnly={!isAdmin || !customAdmEnabled}
                  placeholder="Auto-assigned"
                  value={form.admissionNo}
                  onChange={(e) => setForm({ ...form, admissionNo: e.target.value.toUpperCase() })}
                  className={`w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:border-primary-600 focus:outline-none ${(!isAdmin || !customAdmEnabled) ? 'bg-slate-50 text-slate-600 cursor-not-allowed pr-8' : 'bg-white'}`}
                />
                {(!isAdmin || !customAdmEnabled) && (
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" title="Auto-assigned unique ID" />
                )}
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Student Full Name *</label>
              <input type="text" required placeholder="e.g. Muhammad Ali" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:border-primary-600 focus:outline-none" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Gender *</label>
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:border-primary-600 focus:outline-none">
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Date of Birth</label>
              <input type="date" max={karachiToday()} value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:border-primary-600 focus:outline-none" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Class *</label>
              <select
                value={form.classId}
                onChange={(e) => {
                  const cls = classes.find((c) => c.id === e.target.value);
                  const maxFee = Number(cls?.monthlyFee) || 0;
                  const nextDiscount = Math.max(0, Math.min(Number(form.monthlyDiscount) || 0, maxFee));
                  setForm({ ...form, classId: e.target.value, section: cls?.sections?.[0] || 'A', monthlyDiscount: nextDiscount });
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:border-primary-600 focus:outline-none"
              >
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name} (Rs. {c.monthlyFee})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Section *</label>
              <select required value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:border-primary-600 focus:outline-none">
                {availableSections.map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Roll No (Starts at 1 / Sec)</label>
              <input
                type="number"
                min={1}
                placeholder="Auto"
                value={form.rollNo}
                onChange={(e) => setForm({ ...form, rollNo: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:border-primary-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Previous School (Optional)</label>
              <input type="text" placeholder="Leave blank if first admission" value={form.previousSchool} onChange={(e) => setForm({ ...form, previousSchool: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:border-primary-600 focus:outline-none" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Monthly Fee Discount (PKR)</label>
              <input
                type="number"
                min={0}
                max={selectedClass?.monthlyFee || 0}
                step={50}
                placeholder="0"
                value={form.monthlyDiscount}
                onChange={(e) => {
                  if (e.target.value === '') {
                    setForm({ ...form, monthlyDiscount: '' });
                    return;
                  }
                  const maxFee = Number(selectedClass?.monthlyFee) || 0;
                  const val = Math.max(0, Math.min(Number(e.target.value) || 0, maxFee));
                  setForm({ ...form, monthlyDiscount: val });
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:border-primary-600 focus:outline-none"
              />
              {selectedClass && (
                <p className="text-[10px] text-slate-400 mt-1">
                  Max: Rs. {selectedClass.monthlyFee?.toLocaleString()} (full tuition fee). Net monthly: Rs. {Math.max(0, (selectedClass.monthlyFee || 0) - (Number(form.monthlyDiscount) || 0)).toLocaleString()}
                </p>
              )}
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 pb-1.5 border-b border-slate-100">Guardian &amp; Contact Information</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Father / Guardian Name *</label>
              <input type="text" required placeholder="e.g. Tariq Mahmood" value={form.fatherName} onChange={(e) => setForm({ ...form, fatherName: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:border-primary-600 focus:outline-none" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Father CNIC</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={15}
                placeholder="37405-1234567-1"
                value={form.fatherCnic}
                onChange={(e) => setForm({ ...form, fatherCnic: formatCNICInput(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:border-primary-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Phone / WhatsApp *</label>
              <input type="text" required inputMode="tel" maxLength={15} placeholder="+92 300 1234567" value={form.phone} onChange={(e) => setForm({ ...form, phone: formatPakPhoneInput(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:border-primary-600 focus:outline-none" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">City</label>
              <input type="text" placeholder="Gujrat" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value.replace(/[^a-zA-Z\s.\-']/g, '') })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:border-primary-600 focus:outline-none" />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Residential Address *</label>
              <input type="text" required placeholder="House #, Street, Mohalla / Sector, City" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:border-primary-600 focus:outline-none" />
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 pb-1.5 border-b border-slate-100">Student Photo &amp; Documents</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex items-center gap-4 p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="w-16 h-16 rounded-full bg-white border border-slate-300 overflow-hidden flex items-center justify-center shrink-0">
                {form.photoUrl ? (
                  <img src={form.photoUrl} alt="Student face" className="w-full h-full object-cover" />
                ) : (
                  <Camera className="w-6 h-6 text-slate-400" />
                )}
              </div>
              <div className="flex-1">
                <div className="font-semibold text-slate-800">Student Face Photo</div>
                <div className="text-[11px] text-slate-500 mb-1.5">Upload passport-size / face photo (JPG or PNG).</div>
                <div className="flex items-center gap-2">
                  <label className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1">
                    <Upload className="w-3 h-3" /> {uploadingPhoto ? 'Uploading...' : 'Choose Photo'}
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
                          setForm((p) => ({ ...p, photoUrl: res.data.url }));
                        } catch {
                          /* global errorToastMiddleware surfaces error */
                        }
                      }}
                    />
                  </label>
                  {form.photoUrl && (
                    <button type="button" onClick={() => setForm((p) => ({ ...p, photoUrl: '' }))} className="text-rose-600 hover:underline font-semibold">
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">Documents (B-Form, Birth Cert, Previous Result / SLC)</span>
                <label className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1">
                  <Upload className="w-3 h-3" /> {uploadingDocs ? 'Uploading...' : 'Add Files'}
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
                        setForm((p) => ({ ...p, documents: [...(p.documents || []), ...added] }));
                      } catch {
                        /* global errorToastMiddleware surfaces error */
                      }
                    }}
                  />
                </label>
              </div>
              {(form.documents || []).length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {form.documents.map((doc) => (
                    <div key={doc.id} className="relative w-16 border rounded-lg bg-white p-1 text-center">
                      {isImageDoc(doc) ? (
                        <img src={getDocUrl(doc)} alt={doc.name} className="w-full h-10 object-cover rounded" />
                      ) : (
                        <div className="w-full h-10 flex items-center justify-center bg-slate-100 rounded"><FileText className="w-4 h-4 text-slate-500" /></div>
                      )}
                      <div className="text-[9px] truncate mt-0.5 text-slate-600">{doc.name}</div>
                      <button
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, documents: p.documents.filter((d) => d.id !== doc.id) }))}
                        className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center text-[10px]"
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

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button type="button" onClick={() => navigate('/students')} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-lg font-semibold text-slate-700 transition-colors">Cancel</button>
          <button type="submit" disabled={isLoading || Boolean(duplicateStudent)} className="px-5 py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg font-semibold transition-colors">
            {isLoading ? 'Saving...' : 'Complete Admission'}
          </button>
        </div>
      </form>
    </div>
  );
}
