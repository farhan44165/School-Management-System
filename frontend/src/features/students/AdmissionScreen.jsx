import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {
  AlertTriangle, ArrowLeft, Camera, CheckCircle2, FileText,
  GraduationCap, Lock, Pencil, Upload, Users,
} from 'lucide-react';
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

  const netFee = Math.max(0, (selectedClass?.monthlyFee || 0) - (Number(form.monthlyDiscount) || 0));
  const inputCls = 'w-full px-3 py-2.5 sm:py-2 border border-slate-200 rounded-xl sm:rounded-lg bg-white text-slate-800 placeholder:text-slate-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none transition-all';
  const selectCls = 'w-full px-2.5 sm:px-3 py-2.5 sm:py-2 border border-slate-200 rounded-xl sm:rounded-lg bg-white text-slate-800 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none transition-all';
  const labelCls = 'block text-[11px] font-semibold text-slate-600 mb-1';
  const reqStar = <span className="text-rose-500 ml-0.5">*</span>;

  return (
    <div>
      {/* Compact mobile header */}
      <div className="flex items-center justify-between gap-2 mb-3 no-print sm:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-primary-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-primary-600/20">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 truncate leading-tight">New Admission</h2>
            <p className="text-[11px] text-slate-500 leading-tight">Register a new student</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('/students')}
          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>
      </div>

      {/* Full header on sm+ */}
      <div className="hidden sm:block">
        <PageHeader title="New Student Admission" subtitle="Register student with class, section, Pakistani guardian, CNIC, and address details" />
      </div>

      <form onSubmit={submit} className="space-y-3.5 sm:space-y-6 sm:bg-white sm:border sm:border-slate-200 sm:rounded-2xl sm:p-6 sm:shadow-sm text-xs">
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

        {/* Section 1: Student & Class Details (Primary / Teal accent) */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm sm:bg-transparent sm:border-0 sm:rounded-none sm:overflow-visible sm:shadow-none">
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-primary-50/70 border-b border-primary-100 sm:px-0 sm:py-0 sm:pb-2 sm:mb-3 sm:bg-transparent sm:border-b sm:border-slate-100">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-6 h-6 rounded-lg bg-primary-600 text-white flex items-center justify-center shrink-0 sm:hidden">
                <GraduationCap className="w-3.5 h-3.5" />
              </span>
              <h3 className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-primary-900 sm:text-slate-500">Student &amp; Class Details</h3>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setCustomAdmEnabled((v) => !v)}
                className="sm:hidden text-[11px] font-semibold text-primary-700 hover:underline inline-flex items-center gap-1 shrink-0"
              >
                <Pencil className="w-3 h-3" /> {customAdmEnabled ? 'Auto ID' : 'Edit ID'}
              </button>
            )}
          </div>

          <div className="p-4 sm:p-0 grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {/* Admission No */}
            <div className="col-span-2 sm:col-span-1">
              <div className="flex items-center justify-between mb-1">
                <label className={labelCls + ' mb-0'}>Admission No (Auto)</label>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setCustomAdmEnabled((v) => !v)}
                    className="hidden sm:inline-flex text-[10px] font-semibold text-primary-700 hover:underline items-center gap-0.5"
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
                  className={`w-full px-3 py-2.5 sm:py-2 border rounded-xl sm:rounded-lg font-mono focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none transition-all ${
                    (!isAdmin || !customAdmEnabled)
                      ? 'bg-primary-50/40 border-primary-100 text-primary-900 font-semibold cursor-not-allowed pr-8'
                      : 'bg-white border-slate-200'
                  }`}
                />
                {(!isAdmin || !customAdmEnabled) && (
                  <Lock className="w-3.5 h-3.5 text-primary-400 absolute right-2.5 top-1/2 -translate-y-1/2" title="Auto-assigned unique ID" />
                )}
              </div>
            </div>

            {/* Full Name */}
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls}>Student Full Name{reqStar}</label>
              <input type="text" required placeholder="e.g. Muhammad Ali" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} />
            </div>

            {/* Gender — quick tap pills on mobile, select on desktop */}
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls}>Gender{reqStar}</label>
              <div className="sm:hidden grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200">
                {['Male', 'Female'].map((g) => {
                  const active = form.gender === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setForm({ ...form, gender: g })}
                      className={`py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? 'bg-primary-600 text-white shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {g}
                    </button>
                  );
                })}
              </div>
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className={`hidden sm:block ${selectCls}`}>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </select>
            </div>

            {/* Date of Birth */}
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls}>Date of Birth</label>
              <input type="date" max={karachiToday()} value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} className={inputCls} />
            </div>

            {/* Class + Section paired on mobile */}
            <div className="col-span-1">
              <label className={labelCls}>Class{reqStar}</label>
              <select
                value={form.classId}
                onChange={(e) => {
                  const cls = classes.find((c) => c.id === e.target.value);
                  const maxFee = Number(cls?.monthlyFee) || 0;
                  const nextDiscount = Math.max(0, Math.min(Number(form.monthlyDiscount) || 0, maxFee));
                  setForm({ ...form, classId: e.target.value, section: cls?.sections?.[0] || 'A', monthlyDiscount: nextDiscount });
                }}
                className={selectCls}
              >
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name} (Rs. {c.monthlyFee})</option>)}
              </select>
            </div>
            <div className="col-span-1">
              <label className={labelCls}>Section{reqStar}</label>
              <select required value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} className={selectCls}>
                {availableSections.map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
              </select>
            </div>

            {/* Roll No + Discount paired on mobile */}
            <div className="col-span-1">
              <label className={labelCls}>
                <span className="sm:hidden">Roll No</span>
                <span className="hidden sm:inline">Roll No (Starts at 1 / Sec)</span>
              </label>
              <input
                type="number"
                min={1}
                placeholder="Auto"
                value={form.rollNo}
                onChange={(e) => setForm({ ...form, rollNo: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div className="col-span-1 sm:order-last">
              <label className={labelCls}>
                <span className="sm:hidden">Discount (PKR)</span>
                <span className="hidden sm:inline">Monthly Fee Discount (PKR)</span>
              </label>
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
                className={inputCls}
              />
              {selectedClass && (
                <p className="hidden sm:block text-[10px] text-slate-400 mt-1">
                  Max: Rs. {selectedClass.monthlyFee?.toLocaleString()} (full tuition fee). Net monthly: Rs. {netFee.toLocaleString()}
                </p>
              )}
            </div>

            {selectedClass && (
              <div className="col-span-2 sm:hidden flex items-center justify-between px-3 py-2 rounded-xl bg-primary-50/70 border border-primary-100 text-[11px]">
                <span className="text-slate-600 font-medium">Net Monthly Tuition</span>
                <span className="font-bold text-primary-700 font-mono">Rs. {netFee.toLocaleString()}</span>
              </div>
            )}

            {/* Previous School */}
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls}>Previous School (Optional)</label>
              <input type="text" placeholder="Leave blank if first admission" value={form.previousSchool} onChange={(e) => setForm({ ...form, previousSchool: e.target.value })} className={inputCls} />
            </div>
          </div>
        </div>

        {/* Section 2: Guardian & Contact Information (Sky accent) */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm sm:bg-transparent sm:border-0 sm:rounded-none sm:overflow-visible sm:shadow-none">
          <div className="flex items-center gap-2 px-4 py-2.5 bg-sky-50/80 border-b border-sky-100 sm:px-0 sm:py-0 sm:pb-2 sm:mb-3 sm:bg-transparent sm:border-b sm:border-slate-100">
            <span className="w-6 h-6 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0 sm:hidden">
              <Users className="w-3.5 h-3.5" />
            </span>
            <h3 className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-sky-900 sm:text-slate-500">Guardian &amp; Contact Information</h3>
          </div>

          <div className="p-4 sm:p-0 grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls}>Father / Guardian Name{reqStar}</label>
              <input type="text" required placeholder="e.g. Tariq Mahmood" value={form.fatherName} onChange={(e) => setForm({ ...form, fatherName: e.target.value })} className={inputCls} />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls}>Father CNIC</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={15}
                placeholder="37405-1234567-1"
                value={form.fatherCnic}
                onChange={(e) => setForm({ ...form, fatherCnic: formatCNICInput(e.target.value) })}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div className="col-span-1">
              <label className={labelCls}>Phone / WhatsApp{reqStar}</label>
              <input type="text" required inputMode="tel" maxLength={15} placeholder="+92 300 1234567" value={form.phone} onChange={(e) => setForm({ ...form, phone: formatPakPhoneInput(e.target.value) })} className={`${inputCls} font-mono px-2.5 sm:px-3`} />
            </div>
            <div className="col-span-1">
              <label className={labelCls}>City</label>
              <input type="text" placeholder="Gujrat" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value.replace(/[^a-zA-Z\s.\-']/g, '') })} className={inputCls} />
            </div>
            <div className="col-span-2 sm:col-span-2 lg:col-span-4">
              <label className={labelCls}>Residential Address{reqStar}</label>
              <input type="text" required placeholder="House #, Street, Mohalla / Sector, City" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className={inputCls} />
            </div>
          </div>
        </div>

        {/* Section 3: Student Photo & Documents (Emerald accent) */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm sm:bg-transparent sm:border-0 sm:rounded-none sm:overflow-visible sm:shadow-none">
          <div className="flex items-center gap-2 px-4 py-2.5 bg-emerald-50/80 border-b border-emerald-100 sm:px-0 sm:py-0 sm:pb-2 sm:mb-3 sm:bg-transparent sm:border-b sm:border-slate-100">
            <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 sm:hidden">
              <Camera className="w-3.5 h-3.5" />
            </span>
            <h3 className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-emerald-900 sm:text-slate-500">Student Photo &amp; Documents</h3>
          </div>

          <div className="p-4 sm:p-0 grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            <div className="flex items-center gap-3.5 p-3.5 bg-primary-50/40 sm:bg-slate-50 border border-dashed border-primary-300 sm:border-solid sm:border-slate-200 rounded-xl">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-white border-2 border-primary-200 sm:border sm:border-slate-300 overflow-hidden flex items-center justify-center shrink-0 shadow-sm">
                {form.photoUrl ? (
                  <img src={form.photoUrl} alt="Student face" className="w-full h-full object-cover" />
                ) : (
                  <Camera className="w-5 h-5 sm:w-6 sm:h-6 text-primary-500 sm:text-slate-400" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-slate-800">Student Face Photo</div>
                <div className="text-[11px] text-slate-500 mb-2">Passport-size JPG or PNG.</div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="px-3 py-1.5 sm:px-2.5 sm:py-1 bg-primary-600 hover:bg-primary-700 sm:bg-white sm:hover:bg-slate-100 text-white sm:text-slate-700 sm:border sm:border-slate-300 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors shadow-sm sm:shadow-none">
                    <Upload className="w-3.5 h-3.5 sm:w-3 sm:h-3" /> {uploadingPhoto ? 'Uploading...' : 'Choose Photo'}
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

            <div className="p-3.5 bg-emerald-50/40 sm:bg-slate-50 border border-dashed border-emerald-300 sm:border-solid sm:border-slate-200 rounded-xl space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-800">Documents</div>
                  <div className="text-[11px] text-slate-500">B-Form, Birth Cert, Previous Result / SLC</div>
                </div>
                <label className="self-start sm:self-auto shrink-0 px-3 py-1.5 sm:px-2.5 sm:py-1 bg-emerald-600 hover:bg-emerald-700 sm:bg-white sm:hover:bg-slate-100 text-white sm:text-slate-700 sm:border sm:border-slate-300 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors shadow-sm sm:shadow-none">
                  <Upload className="w-3.5 h-3.5 sm:w-3 sm:h-3" /> {uploadingDocs ? 'Uploading...' : 'Add Files'}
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
                    <div key={doc.id} className="relative w-16 border border-emerald-200 sm:border-slate-200 rounded-lg bg-white p-1 text-center shadow-sm">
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

        {/* Action buttons — prominent full-width pair on mobile, right-aligned on sm+ */}
        <div className="grid grid-cols-3 sm:flex sm:justify-end gap-2.5 sm:gap-2 pt-1 sm:pt-2 sm:border-t sm:border-slate-100 pb-3 sm:pb-0">
          <button
            type="button"
            onClick={() => navigate('/students')}
            className="col-span-1 sm:w-auto px-4 py-3 sm:py-2 bg-white sm:bg-slate-100 border border-slate-200 sm:border-0 hover:bg-slate-100 sm:hover:bg-slate-200 rounded-xl sm:rounded-lg font-semibold text-slate-700 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isLoading || Boolean(duplicateStudent)}
            className="col-span-2 sm:w-auto px-4 sm:px-5 py-3 sm:py-2 bg-gradient-to-r from-primary-600 to-teal-600 hover:from-primary-700 hover:to-teal-700 sm:bg-none sm:bg-primary-600 sm:hover:bg-primary-700 disabled:opacity-50 text-white rounded-xl sm:rounded-lg font-semibold transition-all shadow-md shadow-primary-600/20 sm:shadow-none inline-flex items-center justify-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            {isLoading ? 'Saving...' : 'Complete Admission'}
          </button>
        </div>
      </form>
    </div>
  );
}
