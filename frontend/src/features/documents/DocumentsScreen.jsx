import { useEffect, useMemo, useState } from 'react';
import { Camera, CheckCircle2, Edit, Eye, FileText, Printer, Search, SlidersHorizontal, Trash2, UserCheck, X } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { pushToast } from '../../components/ui/toastSlice.js';
import { useClearDocumentLogsMutation, useDeleteDocumentLogMutation, useGetClassesQuery, useGetDocumentLogsQuery, useGetSettingsQuery, useGetStudentQuery, useGetStudentsQuery, useGetStaffQuery, useLogDocumentMutation, useUpdateStudentMutation, useUploadFileMutation } from '../../services/smsApi.js';
import Modal from '../../components/ui/Modal.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Badge from '../../components/ui/Badge.jsx';
import { TableSkeleton } from '../../components/ui/Skeleton.jsx';
import { compressImageFile, formatCNICInput, formatPakPhoneInput, formatPKDate, formatPKR, karachiToday, matchesSearch } from '../../utils/pkHelpers.js';

const DOC_TYPES = [
  { id: 'idcard',    label: 'Student ID Card',                   target: 'student' },
  { id: 'staffcard', label: 'Staff / Teacher ID Card',           target: 'staff'   },
  { id: 'admission', label: 'Admission Form',                    target: 'student' },
  { id: 'fee',       label: 'Fee Challan / Receipt',             target: 'student' },
  { id: 'leaving',   label: 'School Leaving Certificate (SLC)',  target: 'student' },
  { id: 'bonafide',  label: 'Character / Bonafide Certificate',  target: 'student' },
];

const EMPTY = []; // stable reference so effects/memos don't re-run every render

export default function DocumentsScreen() {
  const dispatch = useDispatch();
  const [activeTab, setActiveTab] = useState('generate');
  const [docType, setDocType] = useState('idcard');
  const [classId, setClassId] = useState('');
  const [section, setSection] = useState('');
  const [search, setSearch] = useState('');
  const [studentId, setStudentId] = useState('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [staffId, setStaffId] = useState('');
  const [staffSearch, setStaffSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [studentLimit, setStudentLimit] = useState(25);
  const [studentPage, setStudentPage] = useState(1);
  const [showCustomize, setShowCustomize] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const { data: clsRes } = useGetClassesQuery();
  const { data: stdRes, isLoading } = useGetStudentsQuery({ limit: 1000 });
  const { data: setRes } = useGetSettingsQuery();
  const { data: detailRes } = useGetStudentQuery(studentId, { skip: !studentId });
  const { data: docLogRes } = useGetDocumentLogsQuery();
  const { data: staffRes } = useGetStaffQuery();
  const { isPrincipalOrAdmin, isOfficeStaff } = useAuth();
  const canEditStudent = isPrincipalOrAdmin || isOfficeStaff;
  const [logDocument] = useLogDocumentMutation();
  const [deleteDocumentLog] = useDeleteDocumentLogMutation();
  const [clearDocumentLogs] = useClearDocumentLogsMutation();
  const [updateStudent, { isLoading: savingStudent }] = useUpdateStudentMutation();
  const [uploadFile, { isLoading: uploadingPhoto }] = useUploadFileMutation();
  const [editingStudent, setEditingStudent] = useState(null);

  const classes = clsRes?.data || [];
  const allStudents = stdRes?.data || EMPTY;
  const school = setRes?.data?.settings;
  const activeClassObj = classes.find((c) => c.id === classId);
  const allStaff = staffRes?.data || EMPTY;
  const isStaffDoc = DOC_TYPES.find((d) => d.id === docType)?.target === 'staff';

  const filteredStaff = useMemo(() => {
    if (!staffSearch.trim()) return allStaff;
    return allStaff.filter((s) => matchesSearch(staffSearch, s.name, s.employeeCode, s.phone, s.designation));
  }, [allStaff, staffSearch]);

  const selectedStaff = staffId ? (allStaff.find((s) => s.id === staffId) || null) : null;

  const filteredStudents = useMemo(() => {
    let list = allStudents;
    if (classId) list = list.filter((s) => s.classId === classId);
    if (section) list = list.filter((s) => s.section === section);
    if (search.trim()) {
      list = list.filter((s) => matchesSearch(search, s.name, s.admissionNo, s.phone, s.fatherName));
    }
    return list;
  }, [allStudents, classId, section, search]);

  // Reset to page 1 whenever filters change
  useEffect(() => { setStudentPage(1); }, [classId, section, search]);

  const student = studentId ? (allStudents.find((s) => s.id === studentId) || null) : null;
  const studentInvoices = detailRes?.data?.invoices || [];
  const selectedInvoice = studentInvoices.find((i) => i.id === selectedInvoiceId) || studentInvoices[0] || null;

  const [certFields, setCertFields] = useState({
    certNo: '',
    issueDate: karachiToday(),
    conduct: 'Good & Satisfactory',
    reason: 'Parent Relocation / Higher Studies',
    duesNote: 'All school dues have been cleared up to date.',
    remarks: 'We wish them success in future academic endeavors.',
    bonafidePurpose: 'Passport / Scholarship / Official Verification',
  });

  useEffect(() => {
    if (student) {
      setCertFields((prev) => ({
        ...prev,
        certNo: `${docType === 'bonafide' ? 'BON' : 'SLC'}-${student.admissionNo}`,
      }));
    }
  }, [student?.id, docType]);

  useEffect(() => {
    if (studentInvoices.length > 0) {
      setSelectedInvoiceId(studentInvoices[0].id);
    } else {
      setSelectedInvoiceId('');
    }
  }, [student?.id, studentInvoices.length]);

  return (
    <div>
      <PageHeader
        title="Printable School Documents"
        subtitle="Search any student by Class, Section, Name, Roll No, or Phone to generate and print official documents"
        actions={
          (activeTab === 'generate' && (student || selectedStaff)) ? (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={async () => {
                if (!student && !selectedStaff) return;
                const docTitle = DOC_TYPES.find((d) => d.id === docType)?.label || docType;
                try {
                  await logDocument({
                    docType, docTitle, certNo: certFields.certNo,
                    studentId: student?.id || '',
                    studentName: student?.name || selectedStaff?.name || '',
                    admissionNo: student?.admissionNo || selectedStaff?.employeeCode || '',
                    classId: student?.classId || '',
                    className: student?.className || selectedStaff?.designation || '',
                    section: student?.section || '',
                    certFields: (docType === 'leaving' || docType === 'bonafide') ? certFields : null,
                    invoiceId: docType === 'fee' ? selectedInvoiceId : '',
                  }).unwrap();
                  dispatch(pushToast({ message: `Saved ${docTitle} record for ${student?.name || selectedStaff?.name}.` }));
                } catch (err) {
                  dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to save document record.' }));
                }
              }}
              className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4 text-primary-600" /> Save to Record
            </button>
            <button
              onClick={async () => {
                if (student || selectedStaff) {
                  const docTitle = DOC_TYPES.find((d) => d.id === docType)?.label || docType;
                  try {
                    await logDocument({
                      docType, docTitle, certNo: certFields.certNo,
                      studentId: student?.id || '',
                      studentName: student?.name || selectedStaff?.name || '',
                      admissionNo: student?.admissionNo || selectedStaff?.employeeCode || '',
                      classId: student?.classId || '',
                      className: student?.className || selectedStaff?.designation || '',
                      section: student?.section || '',
                      certFields: (docType === 'leaving' || docType === 'bonafide') ? certFields : null,
                      invoiceId: docType === 'fee' ? selectedInvoiceId : '',
                    }).unwrap();
                  } catch {}
                }
                window.print();
              }}
              className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" /> Print / Save PDF
            </button>
          </div>
          ) : null
        }
      />

      {isLoading ? (
        <TableSkeleton rows={5} cols={4} />
      ) : (
        <>
          {/* Top-level Tabs: Generate Document vs Issued Documents History */}
          <div className="inline-flex flex-wrap gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 mb-5 no-print">
            <button
              type="button"
              onClick={() => setActiveTab('generate')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'generate' ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Generate Document
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                activeTab === 'history' ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Issued Documents History
              <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-primary-100 text-primary-700 font-bold">
                {(docLogRes?.data || []).length}
              </span>
            </button>
          </div>

          {activeTab === 'generate' && (
          <>
          {/* Document Type — hidden-scrollbar horizontal strip */}
          <div className="flex gap-2 mb-5 overflow-x-auto hide-scroll no-print -mx-4 px-4 sm:mx-0 sm:px-0">
            {DOC_TYPES.map((d) => (
              <button
                key={d.id}
                onClick={() => { setDocType(d.id); setStudentId(''); setStaffId(''); }}
                className={`shrink-0 px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  docType === d.id ? 'bg-primary-600 text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" /> {d.label}
              </button>
            ))}
          </div>

          {/* ── STAFF picker (staffcard only) ─────────────────────── */}
          {isStaffDoc && (
            <div className="mb-5 no-print">
              <div className="mb-3">
                <label className="block text-xs text-slate-600 mb-1">Search Staff (Name, Code, Phone, Designation)</label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={staffSearch}
                    onChange={(e) => setStaffSearch(e.target.value)}
                    placeholder="Type name, employee code, or designation..."
                    className="w-full pl-9 pr-8 py-2 border border-slate-200 bg-white rounded-lg text-xs"
                  />
                  {staffSearch && (
                    <button type="button" onClick={() => setStaffSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-2">
                Select Staff ({filteredStaff.length} matching)
              </div>
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                {filteredStaff.map((s) => {
                  const active = selectedStaff?.id === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setStaffId(s.id);
                        setPreviewOpen(true);
                      }}
                      className={`w-full text-left p-3 flex items-center gap-3 transition-colors ${active ? 'bg-primary-50' : 'hover:bg-slate-50'}`}
                    >
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0 border overflow-hidden ${active ? 'bg-primary-600 border-primary-600 text-white' : 'bg-primary-50 border-primary-200 text-primary-700'}`}>
                        {s.photoUrl ? <img src={s.photoUrl} alt={s.name} className="w-full h-full object-cover" /> : (s.name || 'S').charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-slate-900 text-[13px] truncate">
                          {s.name} <span className="font-mono font-normal text-slate-400 text-[11px]">({s.employeeCode})</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate">{s.designation}{s.department ? ` · ${s.department}` : ''}</div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="font-mono text-[11px] text-slate-500">{s.phone}</span>
                        <Badge label={s.status} />
                      </div>
                    </button>
                  );
                })}
                {filteredStaff.length === 0 && (
                  <div className="py-8 text-center text-slate-400 text-xs">No staff found.</div>
                )}
              </div>
            </div>
          )}

          {/* ── STUDENT filters + picker (all non-staff docs) ───── */}
          {!isStaffDoc && (
            <>
            {/* Search + Filters toggle row */}
            <div className="flex gap-2 mb-2 no-print">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, roll no, admission no, father..."
                  className="w-full pl-9 pr-8 py-2 border border-slate-200 bg-white rounded-lg text-xs"
                />
                {search && (
                  <button type="button" onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                className={`shrink-0 px-3 py-2 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${showFilters ? 'bg-primary-50 border-primary-300 text-primary-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" /> Filters
              </button>
            </div>

            {/* Collapsible Class + Section */}
            {showFilters && (
              <div className="flex gap-2 mb-2 no-print">
                <select
                  value={classId}
                  onChange={(e) => { setClassId(e.target.value); setSection(''); }}
                  className="flex-1 px-3 py-2 border border-slate-200 bg-white rounded-lg text-xs"
                >
                  <option value="">All Classes</option>
                  {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <select
                  value={section}
                  disabled={!classId}
                  onChange={(e) => setSection(e.target.value)}
                  className="flex-1 px-3 py-2 border border-slate-200 bg-white rounded-lg text-xs disabled:bg-slate-50 disabled:text-slate-400"
                >
                  <option value="">{classId ? 'All Sections' : 'Class First'}</option>
                  {(activeClassObj?.sections || []).map((sec) => <option key={sec} value={sec}>Sec {sec}</option>)}
                </select>
              </div>
            )}

            <div className="mb-4 no-print">
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-2">
                Select Student ({filteredStudents.length} matching)
              </div>
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                {filteredStudents.length === 0 && (
                  <div className="py-8 text-center text-slate-400 text-xs">No students found matching your filters.</div>
                )}
                {filteredStudents.slice((studentPage - 1) * studentLimit, studentPage * studentLimit).map((s) => {
                  const active = student?.id === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setStudentId(s.id);
                        setPreviewOpen(true);
                      }}
                      className={`w-full text-left p-3 flex items-center gap-3 transition-colors ${active ? 'bg-primary-50' : 'hover:bg-slate-50'}`}
                    >
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold shrink-0 border ${active ? 'bg-primary-600 border-primary-600 text-white' : 'bg-primary-50 border-primary-200 text-primary-700'}`}>
                        {(s.name || 'S').charAt(0).toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-slate-900 text-[13px] truncate">
                          {s.name} <span className="font-mono font-normal text-slate-400 text-[11px]">({s.admissionNo})</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 truncate">{s.fatherName} · {s.className} - Sec {s.section}</div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="font-mono text-[11px] text-slate-500">{s.phone}</span>
                        <Badge label={s.status} />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Pagination bar */}
              {filteredStudents.length > 0 && (() => {
                const totalPages = Math.ceil(filteredStudents.length / studentLimit);
                return (
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex items-center gap-1">
                      <span className="text-[11px]">Show</span>
                      {[25, 50, 100].map((n) => (
                        <button key={n} type="button" onClick={() => { setStudentLimit(n); setStudentPage(1); }}
                          className={`px-2 py-0.5 rounded font-semibold transition-colors ${studentLimit === n ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>
                          {n}
                        </button>
                      ))}
                      <button type="button" onClick={() => { setStudentLimit(filteredStudents.length); setStudentPage(1); }}
                        className={`px-2 py-0.5 rounded font-semibold transition-colors ${studentLimit >= filteredStudents.length ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}>
                        All
                      </button>
                      <span className="text-slate-400 text-[11px] ml-1">· {filteredStudents.length} total</span>
                    </div>
                    {totalPages > 1 && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px]">Page {studentPage} of {totalPages}</span>
                        <button type="button" disabled={studentPage === 1} onClick={() => setStudentPage((p) => p - 1)}
                          className="w-6 h-6 flex items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-sm">‹</button>
                        <button type="button" disabled={studentPage === totalPages} onClick={() => setStudentPage((p) => p + 1)}
                          className="w-6 h-6 flex items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-sm">›</button>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Selected Student Banner */}
            {student && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 mb-4 no-print">
                <span className="font-semibold text-emerald-900 text-xs inline-flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-emerald-700" />
                  {student.name} ({student.admissionNo}) — {student.className} Sec {student.section}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-emerald-800 font-mono">{student.phone}</span>
                  {canEditStudent && (
                    <button type="button" onClick={() => setEditingStudent({ ...student })} className="px-2.5 py-1 bg-white hover:bg-emerald-100 text-primary-700 border border-emerald-300 rounded-md text-[11px] font-semibold inline-flex items-center gap-1">
                      <Edit className="w-3 h-3" /> Edit Student
                    </button>
                  )}
                  <button type="button" onClick={() => setStudentId('')} className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 rounded-md text-[11px] font-semibold inline-flex items-center gap-1">
                    <X className="w-3 h-3" /> Clear
                  </button>
                </div>
              </div>
            )}

            {/* Fee Invoice selector */}
            {docType === 'fee' && student && (
              <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center gap-3 mb-4 no-print text-xs">
                <label className="font-semibold text-slate-700">Select Fee Challan / Invoice:</label>
                {studentInvoices.length > 0 ? (
                  <select value={selectedInvoiceId} onChange={(e) => setSelectedInvoiceId(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
                    {studentInvoices.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNo} — {inv.month} ({formatPKR(inv.totalAmount)}) [{inv.status}]
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-amber-700">No fee challans found for this student yet. Create one in Fee Management.</span>
                )}
              </div>
            )}

            {/* ── Customize Document panel (all types when student selected) ── */}
            {student && (
              <div className="bg-white border border-slate-200 rounded-xl mb-4 no-print overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowCustomize((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  <span className="inline-flex items-center gap-1.5"><Edit className="w-3.5 h-3.5 text-primary-600" /> Customize Document</span>
                  <span className={`text-slate-400 transition-transform duration-200 ${showCustomize ? 'rotate-180' : ''}`}>▼</span>
                </button>
                {showCustomize && (
                  <div className="border-t border-slate-100 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {/* Fields for ALL doc types */}
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Issue Date</label>
                      <input type="date" value={certFields.issueDate} onChange={(e) => setCertFields({ ...certFields, issueDate: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Certificate / Ref No</label>
                      <input type="text" value={certFields.certNo} onChange={(e) => setCertFields({ ...certFields, certNo: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono" />
                    </div>

                    {/* SLC + Bonafide */}
                    {(docType === 'leaving' || docType === 'bonafide') && (
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Conduct & Character</label>
                        <input type="text" value={certFields.conduct} onChange={(e) => setCertFields({ ...certFields, conduct: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
                      </div>
                    )}
                    {docType === 'leaving' && (
                      <>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">Reason for Leaving</label>
                          <input type="text" value={certFields.reason} onChange={(e) => setCertFields({ ...certFields, reason: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">Dues Clearance Note</label>
                          <input type="text" value={certFields.duesNote} onChange={(e) => setCertFields({ ...certFields, duesNote: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
                        </div>
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">Principal Remarks</label>
                          <input type="text" value={certFields.remarks} onChange={(e) => setCertFields({ ...certFields, remarks: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
                        </div>
                      </>
                    )}
                    {docType === 'bonafide' && (
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] text-slate-500 mb-1">Purpose of Certificate</label>
                        <input type="text" value={certFields.bonafidePurpose} onChange={(e) => setCertFields({ ...certFields, bonafidePurpose: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
                      </div>
                    )}
                    {/* Edit student profile link */}
                    {canEditStudent && (
                      <div className="sm:col-span-2 pt-1 border-t border-slate-100">
                        <button type="button" onClick={() => setEditingStudent({ ...student })} className="inline-flex items-center gap-1.5 text-primary-700 text-[11px] font-semibold hover:underline">
                          <Edit className="w-3 h-3" /> Edit student profile (name, photo, address, class…)
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            </>
          )}

          {/* ── DOCUMENT PREVIEW MODAL ── */}
          <Modal
            open={previewOpen && !!(student || selectedStaff) && !!school}
            onClose={() => { setPreviewOpen(false); setShowCustomize(false); }}
            title={DOC_TYPES.find((d) => d.id === docType)?.label || 'Document Preview'}
            maxWidth="max-w-xl"
            printable
          >
            {/* Customize panel inside modal */}
            {(student || selectedStaff) && school && (
              <>
                <div className="bg-white border border-slate-200 rounded-xl mb-4 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowCustomize((v) => !v)}
                    className="w-full flex items-center justify-between px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5"><Edit className="w-3.5 h-3.5 text-primary-600" /> Customize Document</span>
                    <span className={`text-slate-400 transition-transform duration-200 ${showCustomize ? 'rotate-180' : ''}`}>▼</span>
                  </button>
                  {showCustomize && (
                    <div className="border-t border-slate-100 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Issue Date</label>
                        <input type="date" value={certFields.issueDate} onChange={(e) => setCertFields({ ...certFields, issueDate: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Certificate / Ref No</label>
                        <input type="text" value={certFields.certNo} onChange={(e) => setCertFields({ ...certFields, certNo: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono" />
                      </div>
                      {(docType === 'leaving' || docType === 'bonafide') && (
                        <div>
                          <label className="block text-[11px] text-slate-500 mb-1">Conduct & Character</label>
                          <input type="text" value={certFields.conduct} onChange={(e) => setCertFields({ ...certFields, conduct: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
                        </div>
                      )}
                      {docType === 'leaving' && (<>
                        <div><label className="block text-[11px] text-slate-500 mb-1">Reason for Leaving</label><input type="text" value={certFields.reason} onChange={(e) => setCertFields({ ...certFields, reason: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" /></div>
                        <div><label className="block text-[11px] text-slate-500 mb-1">Dues Clearance Note</label><input type="text" value={certFields.duesNote} onChange={(e) => setCertFields({ ...certFields, duesNote: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" /></div>
                        <div><label className="block text-[11px] text-slate-500 mb-1">Principal Remarks</label><input type="text" value={certFields.remarks} onChange={(e) => setCertFields({ ...certFields, remarks: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" /></div>
                      </>)}
                      {docType === 'bonafide' && (
                        <div className="sm:col-span-2"><label className="block text-[11px] text-slate-500 mb-1">Purpose of Certificate</label><input type="text" value={certFields.bonafidePurpose} onChange={(e) => setCertFields({ ...certFields, bonafidePurpose: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" /></div>
                      )}
                      {docType === 'fee' && studentInvoices.length > 0 && (
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] text-slate-500 mb-1">Select Fee Challan / Invoice</label>
                          <select value={selectedInvoiceId} onChange={(e) => setSelectedInvoiceId(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                            {studentInvoices.map((inv) => <option key={inv.id} value={inv.id}>{inv.invoiceNo} — {inv.month} ({formatPKR(inv.totalAmount)}) [{inv.status}]</option>)}
                          </select>
                        </div>
                      )}
                      {canEditStudent && student && (
                        <div className="sm:col-span-2 pt-1 border-t border-slate-100">
                          <button type="button" onClick={() => { setPreviewOpen(false); setEditingStudent({ ...student }); }} className="inline-flex items-center gap-1.5 text-primary-700 text-[11px] font-semibold hover:underline">
                            <Edit className="w-3 h-3" /> Edit student profile (name, photo, address, class…)
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Staff ID Card */}
                {isStaffDoc && selectedStaff && (
                  <div className="flex justify-center text-xs mb-5">
                    <div className="print-sheet id-card-print bg-white border-2 border-primary-700 rounded-2xl w-full max-w-[360px] overflow-hidden shadow-md">
                      <div className="bg-gradient-to-r from-primary-700 to-emerald-800 text-white p-4 text-center">
                        {school.logoUrl && <img src={school.logoUrl} alt={school.schoolName} className="w-10 h-10 rounded-xl object-cover bg-white mx-auto mb-1.5 border border-white/40 shadow-sm" />}
                        <h3 className="font-bold text-sm uppercase tracking-wide">{school.schoolName}</h3>
                        <p className="text-[10px] text-emerald-100 mt-0.5">{school.address}</p>
                        <p className="text-[10px] text-emerald-200 font-semibold mt-0.5">STAFF IDENTITY CARD</p>
                      </div>
                      <div className="p-5 text-center space-y-2.5">
                        {selectedStaff.photoUrl ? <img src={selectedStaff.photoUrl} alt={selectedStaff.name} className="w-20 h-20 rounded-2xl object-cover border-2 border-primary-600 mx-auto shadow-sm" /> : (
                          <div className="w-20 h-20 rounded-2xl bg-primary-100 border-2 border-primary-600 text-primary-700 font-bold text-2xl flex items-center justify-center mx-auto">{(selectedStaff.name || 'S').split(' ').filter(Boolean).map((n) => n[0]).slice(0, 2).join('')}</div>
                        )}
                        <div><div className="font-bold text-base text-slate-900">{selectedStaff.name}</div><div className="text-primary-700 font-semibold">{selectedStaff.designation}</div></div>
                        <div className="bg-slate-50 p-3.5 rounded-xl text-left space-y-1.5 border border-slate-200">
                          <div className="flex justify-between"><span className="text-slate-500">Employee Code:</span><strong className="font-mono">{selectedStaff.employeeCode}</strong></div>
                          {selectedStaff.department && <div className="flex justify-between"><span className="text-slate-500">Department:</span><strong>{selectedStaff.department}</strong></div>}
                          <div className="flex justify-between"><span className="text-slate-500">Phone:</span><strong className="font-mono">{selectedStaff.phone}</strong></div>
                          {selectedStaff.email && <div className="flex justify-between"><span className="text-slate-500">Email:</span><strong className="truncate max-w-[160px]">{selectedStaff.email}</strong></div>}
                        </div>
                        <div className="pt-2 flex justify-between items-center text-[10px] text-slate-400"><span>{school.phone}</span><span className="font-semibold text-slate-600">Principal Signature</span></div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Student doc previews */}
                {student && (
                  <div className="flex justify-center text-xs mb-5">
                    {docType === 'idcard' && (
                      <div className="print-sheet id-card-print bg-white border-2 border-primary-700 rounded-2xl w-full max-w-[360px] overflow-hidden shadow-md">
                        <div className="bg-gradient-to-r from-primary-700 to-emerald-800 text-white p-4 text-center">
                          {school.logoUrl && <img src={school.logoUrl} alt={school.schoolName} className="w-10 h-10 rounded-xl object-cover bg-white mx-auto mb-1.5 border border-white/40 shadow-sm" />}
                          <h3 className="font-bold text-sm uppercase tracking-wide">{school.schoolName}</h3>
                          <p className="text-[10px] text-emerald-100 mt-0.5">{school.address}</p>
                          <p className="text-[10px] text-emerald-200 font-semibold mt-0.5">STUDENT IDENTITY CARD</p>
                        </div>
                        <div className="p-5 text-center space-y-2.5">
                          {student.photoUrl ? <img src={student.photoUrl} alt={student.name} className="w-20 h-20 rounded-2xl object-cover border-2 border-primary-600 mx-auto shadow-sm" /> : (
                            <div className="w-20 h-20 rounded-2xl bg-primary-100 border-2 border-primary-600 text-primary-700 font-bold text-2xl flex items-center justify-center mx-auto">{(student.name || 'S').split(' ').filter(Boolean).map((n) => n[0]).slice(0, 2).join('')}</div>
                          )}
                          <div><div className="font-bold text-base text-slate-900">{student.name}</div><div className="text-primary-700 font-semibold">{student.className} — Section {student.section}</div></div>
                          <div className="bg-slate-50 p-3.5 rounded-xl text-left space-y-1.5 border border-slate-200">
                            <div className="flex justify-between"><span className="text-slate-500">Roll / Adm No:</span><strong className="font-mono">{student.admissionNo}</strong></div>
                            <div className="flex justify-between"><span className="text-slate-500">Father Name:</span><strong>{student.fatherName}</strong></div>
                            <div className="flex justify-between"><span className="text-slate-500">Phone:</span><strong className="font-mono">{student.phone}</strong></div>
                            <div className="pt-1 border-t text-[11px] text-slate-600"><strong>Address:</strong> {student.address}, {student.city}</div>
                          </div>
                          <div className="pt-2 flex justify-between items-center text-[10px] text-slate-400"><span>{school.phone}</span><span className="font-semibold text-slate-600">Principal Signature</span></div>
                        </div>
                      </div>
                    )}
                    {docType === 'admission' && (
                      <div className="print-sheet bg-white border-2 border-slate-300 rounded-xl p-6 max-w-2xl w-full space-y-5 shadow-sm">
                        <div className="text-center border-b-2 border-slate-200 pb-4">
                          {school.logoUrl && <img src={school.logoUrl} alt={school.schoolName} className="w-12 h-12 rounded-xl object-cover mx-auto mb-2 border border-slate-200" />}
                          <h2 className="text-xl font-bold text-slate-900 uppercase">{school.schoolName}</h2>
                          <p className="text-slate-500 text-[11px]">{school.address} · {school.phone} · Reg: {school.registrationNo}</p>
                          <p className="text-primary-700 font-bold text-sm mt-2 uppercase">Official Student Admission Form</p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border">
                          <div><span className="text-slate-500">Admission No:</span> <strong className="font-mono">{student.admissionNo}</strong></div>
                          <div><span className="text-slate-500">Admission Date:</span> <strong>{formatPKDate(student.admissionDate)}</strong></div>
                          <div><span className="text-slate-500">Student Name:</span> <strong>{student.name}</strong></div>
                          <div><span className="text-slate-500">Class & Section:</span> <strong>{student.className} — Sec {student.section}</strong></div>
                          <div><span className="text-slate-500">Gender:</span> <strong>{student.gender}</strong></div>
                          <div><span className="text-slate-500">Date of Birth:</span> <strong>{formatPKDate(student.dateOfBirth)}</strong></div>
                          <div><span className="text-slate-500">Father Name:</span> <strong>{student.fatherName}</strong></div>
                          <div><span className="text-slate-500">Father CNIC:</span> <strong className="font-mono">{student.fatherCnic || '-'}</strong></div>
                          <div><span className="text-slate-500">Contact Phone:</span> <strong className="font-mono">{student.phone}</strong></div>
                          <div><span className="text-slate-500">City:</span> <strong>{student.city}</strong></div>
                          <div className="sm:col-span-2"><span className="text-slate-500">Address:</span> <strong>{student.address}</strong></div>
                          <div className="sm:col-span-2"><span className="text-slate-500">Previous School:</span> <strong>{student.previousSchool}</strong></div>
                        </div>
                        <div className="pt-8 flex justify-between font-semibold text-slate-600 border-t"><span>Parent / Guardian Signature</span><span>Principal Signature</span></div>
                      </div>
                    )}
                    {docType === 'fee' && (selectedInvoice ? (
                      <div className="print-sheet bg-white border-2 border-slate-800 rounded-xl p-6 max-w-xl w-full space-y-4 shadow-sm">
                        <div className="text-center border-b pb-3"><h2 className="text-lg font-bold uppercase">{school.schoolName}</h2><p className="text-[11px] text-slate-500">{school.address} · {school.phone}</p><div className="mt-1.5 inline-block px-3 py-0.5 bg-slate-900 text-white rounded text-[11px] font-semibold">STUDENT FEE CHALLAN / RECEIPT ({selectedInvoice.month})</div></div>
                        <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-lg border"><div><strong>Challan No:</strong> <span className="font-mono">{selectedInvoice.invoiceNo}</span></div><div><strong>Due Date:</strong> {formatPKDate(selectedInvoice.dueDate)}</div><div><strong>Student:</strong> {student.name}</div><div><strong>Adm No:</strong> <span className="font-mono">{student.admissionNo}</span></div><div><strong>Class:</strong> {student.className} - Sec {student.section}</div><div><strong>Phone:</strong> <span className="font-mono">{student.phone}</span></div></div>
                        <div className="space-y-1.5 border-t pt-3">{(selectedInvoice.items || []).map((it, idx) => <div key={idx} className="flex justify-between"><span>{it.title}</span><span>{formatPKR(it.amount)}</span></div>)}{selectedInvoice.discount > 0 && <div className="flex justify-between text-emerald-700"><span>Discount</span><span>-{formatPKR(selectedInvoice.discount)}</span></div>}{selectedInvoice.arrears > 0 && <div className="flex justify-between text-amber-700"><span>Arrears</span><span>+{formatPKR(selectedInvoice.arrears)}</span></div>}<div className="flex justify-between font-bold text-sm border-t pt-2"><span>Total Payable</span><span>{formatPKR(selectedInvoice.totalAmount)}</span></div><div className="flex justify-between text-emerald-700 font-semibold"><span>Paid</span><span>{formatPKR(selectedInvoice.paidAmount)}</span></div><div className="flex justify-between text-rose-700 font-bold"><span>Balance</span><span>{formatPKR(selectedInvoice.balance)}</span></div></div>
                        <p className="text-[10px] text-slate-400 text-center border-t pt-2">{school.feeSettings?.voucherFooterNote}</p>
                      </div>
                    ) : <div className="bg-white border rounded-xl p-8 text-center text-slate-400 max-w-md w-full">No fee invoices found for {student.name}.</div>)}
                    {docType === 'leaving' && (
                      <div className="print-sheet bg-white border-2 border-slate-800 rounded-xl p-6 sm:p-8 max-w-2xl w-full space-y-5 shadow-sm">
                        <div className="text-center border-b-2 border-slate-800 pb-4"><h2 className="text-xl font-bold uppercase">{school.schoolName}</h2><p className="text-slate-500 text-[11px]">{school.address} · Reg: {school.registrationNo}</p><h3 className="font-bold text-base text-primary-800 mt-2 underline">SCHOOL LEAVING CERTIFICATE</h3></div>
                        <div className="flex justify-between font-medium"><span>Certificate No: <strong className="font-mono">{certFields.certNo}</strong></span><span>Issue Date: <strong>{formatPKDate(certFields.issueDate)}</strong></span></div>
                        <p className="text-sm leading-relaxed text-slate-800">This is to certify that <strong className="underline">{student.name}</strong>, Son/Daughter of <strong className="underline">{student.fatherName}</strong> (Admission No: <strong className="font-mono">{student.admissionNo}</strong>), born on <strong>{formatPKDate(student.dateOfBirth)}</strong>, was a bona fide student of <strong>{student.className} (Section {student.section})</strong> from <strong>{formatPKDate(student.admissionDate)}</strong>.</p>
                        <div className="bg-slate-50 p-3.5 rounded-lg border space-y-1.5"><div><strong>Reason for Leaving:</strong> {certFields.reason}</div><div><strong>Conduct & Character:</strong> {certFields.conduct}</div><div><strong>Dues Status:</strong> {certFields.duesNote}</div><div><strong>Remarks:</strong> {certFields.remarks}</div></div>
                        <div className="pt-10 flex justify-between font-semibold text-slate-600"><span>Office Incharge</span><span>Principal ({school.schoolName})</span></div>
                      </div>
                    )}
                    {docType === 'bonafide' && (
                      <div className="print-sheet bg-white border-2 border-primary-800 rounded-xl p-6 sm:p-8 max-w-2xl w-full space-y-5 shadow-sm">
                        <div className="text-center border-b-2 border-primary-800 pb-4"><h2 className="text-xl font-bold uppercase">{school.schoolName}</h2><p className="text-slate-500 text-[11px]">{school.address} · Reg: {school.registrationNo}</p><h3 className="font-bold text-base text-primary-800 mt-2 underline">BONAFIDE / CHARACTER CERTIFICATE</h3></div>
                        <div className="flex justify-between font-medium"><span>Ref No: <strong className="font-mono">{certFields.certNo}</strong></span><span>Date: <strong>{formatPKDate(certFields.issueDate)}</strong></span></div>
                        <p className="text-sm leading-relaxed text-slate-800">It is certified that <strong className="underline">{student.name}</strong>, Son/Daughter of <strong className="underline">{student.fatherName}</strong> (Admission No: <strong className="font-mono">{student.admissionNo}</strong>), is a regular and bona fide student of <strong>{student.className} (Section {student.section})</strong> at <strong>{school.schoolName}</strong>.</p>
                        <div className="bg-slate-50 p-3.5 rounded-lg border space-y-1.5"><div><strong>Conduct & Character:</strong> {certFields.conduct}</div><div><strong>Issued For:</strong> {certFields.bonafidePurpose}</div></div>
                        <div className="pt-10 flex justify-between font-semibold text-slate-600"><span>Class Teacher / Office</span><span>Principal ({school.schoolName})</span></div>
                      </div>
                    )}
                  </div>
                )}

                {/* Action buttons below document */}
                <div className="flex gap-3 justify-center pt-2 no-print">
                  <button
                    type="button"
                    onClick={async () => {
                      const docTitle = DOC_TYPES.find((d) => d.id === docType)?.label || docType;
                      try {
                        await logDocument({ docType, docTitle, certNo: certFields.certNo, studentId: student?.id || '', studentName: student?.name || selectedStaff?.name || '', admissionNo: student?.admissionNo || selectedStaff?.employeeCode || '', classId: student?.classId || '', className: student?.className || selectedStaff?.designation || '', section: student?.section || '', certFields: (docType === 'leaving' || docType === 'bonafide') ? certFields : null, invoiceId: docType === 'fee' ? selectedInvoiceId : '' }).unwrap();
                        dispatch(pushToast({ message: `Saved to record.` }));
                      } catch (err) {
                        dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to save.' }));
                      }
                    }}
                    className="px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-primary-600" /> Save to Record
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const docTitle = DOC_TYPES.find((d) => d.id === docType)?.label || docType;
                      try { await logDocument({ docType, docTitle, certNo: certFields.certNo, studentId: student?.id || '', studentName: student?.name || selectedStaff?.name || '', admissionNo: student?.admissionNo || selectedStaff?.employeeCode || '', classId: student?.classId || '', className: student?.className || selectedStaff?.designation || '', section: student?.section || '', certFields: (docType === 'leaving' || docType === 'bonafide') ? certFields : null, invoiceId: docType === 'fee' ? selectedInvoiceId : '' }).unwrap(); } catch {}
                      window.print();
                    }}
                    className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-2"
                  >
                    <Printer className="w-4 h-4" /> Print / Save PDF
                  </button>
                </div>
              </>
            )}
          </Modal>

          </>
          )}

          {/* Issued Documents History Table */}
          {activeTab === 'history' && (
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden no-print">
            <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Issued Documents History</h3>
                <p className="text-[11px] text-slate-500">Click any saved record to view &amp; re-print it. Deleted records are archived in Records &amp; Archive for Admin/Principal restore.</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-primary-50 text-primary-700 border border-primary-200 text-xs font-semibold">
                  {(docLogRes?.data || []).length} Record(s)
                </span>
                {canEditStudent && (docLogRes?.data || []).length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      try { const res = await clearDocumentLogs().unwrap(); dispatch(pushToast({ message: res.message || 'Document history archived.' })); } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to clear history.' })); }
                    }}
                    className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Clear History
                  </button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto thin-scroll text-xs">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-slate-50 border-b text-[11px] text-slate-500 uppercase whitespace-nowrap">
                    <th className="py-2 px-3">Date & Time (PKT)</th>
                    <th className="py-2 px-3">Document Type</th>
                    <th className="py-2 px-3">Ref / Cert No</th>
                    <th className="py-2 px-3">Student</th>
                    <th className="py-2 px-3">Class & Section</th>
                    <th className="py-2 px-3">Issued By</th>
                    <th className="py-2 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(docLogRes?.data || []).map((log) => (
                    <tr
                      key={log.id}
                      onClick={() => {
                        setDocType(log.docType || 'idcard');
                        if (log.studentId) setStudentId(log.studentId);
                        if (log.certFields) setCertFields((p) => ({ ...p, ...log.certFields }));
                        if (log.invoiceId) setSelectedInvoiceId(log.invoiceId);
                        setActiveTab('generate');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                        dispatch(pushToast({ message: `Loaded ${log.docTitle} for ${log.studentName}.` }));
                      }}
                      className="hover:bg-emerald-50/50 cursor-pointer transition-colors"
                    >
                      <td className="py-2 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">{log.issuedAt}</td>
                      <td className="py-2 px-3 font-semibold text-primary-700 whitespace-nowrap">{log.docTitle}</td>
                      <td className="py-2 px-3 font-mono whitespace-nowrap">{log.certNo || '-'}</td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span className="font-semibold text-slate-900">{log.studentName}</span>{' '}
                        <span className="font-mono text-[11px] text-slate-400">({log.admissionNo})</span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">{log.className}{log.section ? ` - Sec ${log.section}` : ''}</td>
                      <td className="py-2 px-3 whitespace-nowrap">{log.issuedBy} <span className="text-[11px] text-slate-400">({log.issuedByRole})</span></td>
                      <td className="py-2 px-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setDocType(log.docType || 'idcard');
                              if (log.studentId) setStudentId(log.studentId);
                              if (log.certFields) setCertFields((p) => ({ ...p, ...log.certFields }));
                              if (log.invoiceId) setSelectedInvoiceId(log.invoiceId);
                              setActiveTab('generate');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            title="View Document"
                            className="p-1.5 text-primary-700 hover:bg-primary-50 rounded"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {canEditStudent && (
                            <button
                              type="button"
                              onClick={async () => {
                                try { const res = await deleteDocumentLog(log.id).unwrap(); dispatch(pushToast({ message: res.message || 'Record moved to archive.' })); } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Delete failed.' })); }
                              }}
                              title="Delete Record (Archives for Restore)"
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {(docLogRes?.data || []).length === 0 && (
                    <tr><td colSpan={7} className="py-8 text-center text-slate-400">No documents saved or printed yet. Click &quot;Save to Record&quot; or &quot;Print / Save PDF&quot; above.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          )}

          {/* Quick Edit Student Modal from Documents */}
          <Modal open={Boolean(editingStudent)} onClose={() => setEditingStudent(null)} title={`Edit Student — ${editingStudent?.name || ''}`} maxWidth="max-w-lg">
            {editingStudent && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await updateStudent({
                      id: editingStudent.id,
                      name: editingStudent.name,
                      fatherName: editingStudent.fatherName,
                      fatherCnic: editingStudent.fatherCnic,
                      phone: editingStudent.phone,
                      classId: editingStudent.classId,
                      section: editingStudent.section,
                      status: editingStudent.status,
                      city: editingStudent.city,
                      address: editingStudent.address,
                      photoUrl: editingStudent.photoUrl,
                    }).unwrap();
                    dispatch(pushToast({ message: 'Student profile updated.' }));
                    setEditingStudent(null);
                  } catch (err) {
                    dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Update failed.' }));
                  }
                }}
                className="space-y-3 text-xs"
              >
                <div className="flex items-center gap-3 p-2.5 bg-slate-50 rounded-xl border">
                  <div className="w-14 h-14 rounded-xl border bg-white flex items-center justify-center overflow-hidden shrink-0">
                    {editingStudent.photoUrl ? (
                      <img src={editingStudent.photoUrl} alt={editingStudent.name} className="w-full h-full object-cover" />
                    ) : (
                      <Camera className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="font-semibold text-slate-800">Student Photo (shown on ID Card)</div>
                    <label className="inline-block mt-1 px-2.5 py-1 bg-white border border-slate-300 rounded-md cursor-pointer hover:bg-slate-100 text-[11px] font-medium">
                      {uploadingPhoto ? 'Uploading...' : 'Upload Photo'}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingPhoto}
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          try {
                            const prepared = await compressImageFile(file, 640);
                            const res = await uploadFile({ file: prepared, category: 'students', prefix: 'std' }).unwrap();
                            setEditingStudent((prev) => ({ ...prev, photoUrl: res.data.url }));
                          } catch {
                            /* global errorToastMiddleware surfaces error */
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="block text-[11px] text-slate-500 mb-1">Student Name</label><input type="text" required value={editingStudent.name} onChange={(e) => setEditingStudent({ ...editingStudent, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                  <div><label className="block text-[11px] text-slate-500 mb-1">Father Name</label><input type="text" required value={editingStudent.fatherName} onChange={(e) => setEditingStudent({ ...editingStudent, fatherName: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                  <div><label className="block text-[11px] text-slate-500 mb-1">Father CNIC</label><input type="text" value={editingStudent.fatherCnic || ''} onChange={(e) => setEditingStudent({ ...editingStudent, fatherCnic: formatCNICInput(e.target.value) })} className="w-full px-3 py-2 border rounded-lg font-mono" /></div>
                  <div><label className="block text-[11px] text-slate-500 mb-1">Phone</label><input type="text" required value={editingStudent.phone} onChange={(e) => setEditingStudent({ ...editingStudent, phone: formatPakPhoneInput(e.target.value) })} className="w-full px-3 py-2 border rounded-lg font-mono" /></div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Class</label>
                    <select value={editingStudent.classId} onChange={(e) => setEditingStudent({ ...editingStudent, classId: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                      {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Section</label>
                    <select value={editingStudent.section} onChange={(e) => setEditingStudent({ ...editingStudent, section: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                      {(classes.find((c) => c.id === editingStudent.classId)?.sections || ['A', 'B']).map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
                    </select>
                  </div>
                </div>
                <div><label className="block text-[11px] text-slate-500 mb-1">Address</label><input type="text" value={editingStudent.address || ''} onChange={(e) => setEditingStudent({ ...editingStudent, address: e.target.value })} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setEditingStudent(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
                  <button type="submit" disabled={savingStudent} className="px-4 py-2 bg-primary-600 text-white font-semibold rounded-lg">{savingStudent ? 'Saving...' : 'Save Changes'}</button>
                </div>
              </form>
            )}
          </Modal>
        </>
      )}
    </div>
  );
}
