import { useEffect, useMemo, useState } from 'react';
import { Camera, CheckCircle2, Edit, Eye, FileText, Printer, Search, Trash2, UserCheck, X } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { pushToast } from '../../components/ui/toastSlice.js';
import { useClearDocumentLogsMutation, useDeleteDocumentLogMutation, useGetClassesQuery, useGetDocumentLogsQuery, useGetSettingsQuery, useGetStudentQuery, useGetStudentsQuery, useLogDocumentMutation, useUpdateStudentMutation, useUploadFileMutation } from '../../services/smsApi.js';
import Modal from '../../components/ui/Modal.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Badge from '../../components/ui/Badge.jsx';
import { TableSkeleton } from '../../components/ui/Skeleton.jsx';
import { compressImageFile, formatCNICInput, formatPakPhoneInput, formatPKDate, formatPKR, karachiToday } from '../../utils/pkHelpers.js';

const DOC_TYPES = [
  { id: 'idcard', label: 'Student ID Card' },
  { id: 'admission', label: 'Admission Form' },
  { id: 'fee', label: 'Fee Challan / Receipt' },
  { id: 'leaving', label: 'School Leaving Certificate (SLC)' },
  { id: 'bonafide', label: 'Character / Bonafide Certificate' },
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

  const { data: clsRes } = useGetClassesQuery();
  const { data: stdRes, isLoading } = useGetStudentsQuery({ limit: 1000 });
  const { data: setRes } = useGetSettingsQuery();
  const { data: detailRes } = useGetStudentQuery(studentId, { skip: !studentId });
  const { data: docLogRes } = useGetDocumentLogsQuery();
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

  const filteredStudents = useMemo(() => {
    let list = allStudents;
    if (classId) list = list.filter((s) => s.classId === classId);
    if (section) list = list.filter((s) => s.section === section);
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      list = list.filter(
        (s) =>
          (s.name || '').toLowerCase().includes(q) ||
          (s.admissionNo || '').toLowerCase().includes(q) ||
          (s.phone || '').toLowerCase().includes(q) ||
          (s.fatherName || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [allStudents, classId, section, search]);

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
          activeTab === 'generate' ? (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={async () => {
                if (!student) return;
                const docTitle = DOC_TYPES.find((d) => d.id === docType)?.label || docType;
                try {
                  await logDocument({
                    docType,
                    docTitle,
                    certNo: certFields.certNo,
                    studentId: student.id,
                    studentName: student.name,
                    admissionNo: student.admissionNo,
                    classId: student.classId,
                    className: student.className,
                    section: student.section,
                    certFields: (docType === 'leaving' || docType === 'bonafide') ? certFields : null,
                    invoiceId: docType === 'fee' ? selectedInvoiceId : '',
                  }).unwrap();
                  dispatch(pushToast({ message: `Saved ${docTitle} record for ${student.name}.` }));
                } catch (err) {
                  dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to save document record.' }));
                }
              }}
              disabled={!student}
              className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4 text-primary-600" /> Save to Record
            </button>
            <button
              onClick={async () => {
                if (student) {
                  const docTitle = DOC_TYPES.find((d) => d.id === docType)?.label || docType;
                  try {
                    await logDocument({
                      docType,
                      docTitle,
                      certNo: certFields.certNo,
                      studentId: student.id,
                      studentName: student.name,
                      admissionNo: student.admissionNo,
                      classId: student.classId,
                      className: student.className,
                      section: student.section,
                      certFields: (docType === 'leaving' || docType === 'bonafide') ? certFields : null,
                      invoiceId: docType === 'fee' ? selectedInvoiceId : '',
                    }).unwrap();
                  } catch {}
                }
                window.print();
              }}
              disabled={!student}
              className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50"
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
          {/* Document Controls & Smart Student Search */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 mb-6 space-y-4 text-xs no-print shadow-sm">
            {/* Document Type Tabs */}
            <div className="flex flex-wrap gap-2 pb-3 border-b border-slate-100">
              {DOC_TYPES.map((d) => (
                <button
                  key={d.id}
                  onClick={() => setDocType(d.id)}
                  className={`px-3.5 py-2 rounded-lg font-semibold inline-flex items-center gap-1.5 transition-colors ${
                    docType === d.id ? 'bg-primary-600 text-white shadow-sm' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" /> {d.label}
                </button>
              ))}
            </div>

            {/* Smart Class + Section + Search Student Picker */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Filter by Class</label>
                <select
                  value={classId}
                  onChange={(e) => { setClassId(e.target.value); setSection(''); }}
                  className="w-full px-3 py-2 border bg-white rounded-lg"
                >
                  <option value="">All Classes</option>
                  {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Filter by Section</label>
                <select
                  value={section}
                  disabled={!classId}
                  onChange={(e) => setSection(e.target.value)}
                  className="w-full px-3 py-2 border bg-white rounded-lg disabled:bg-slate-100 disabled:text-slate-400"
                >
                  <option value="">{classId ? 'All Sections' : 'Select Class First'}</option>
                  {(activeClassObj?.sections || []).map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Search Student (Name, Roll/Adm No, Phone, Father)</label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Type student name, admission no, or phone..."
                    className="w-full pl-9 pr-3 py-2 border bg-white rounded-lg"
                  />
            {search && (<button type="button" onClick={() => setSearch('')} title="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"><X className="w-3.5 h-3.5" /></button>)}
                </div>
              </div>
            </div>

            {/* Matching Student Results List */}
            <div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase mb-1.5">
                Select Student ({filteredStudents.length} matching)
              </div>
              <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-xl divide-y">
                {filteredStudents.map((s) => {
                  const active = student?.id === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setStudentId(s.id)}
                      className={`w-full text-left px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 transition-colors ${
                        active ? 'bg-emerald-50 border-l-4 border-primary-600' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {active && <CheckCircle2 className="w-4 h-4 text-primary-600 shrink-0" />}
                        <div>
                          <span className="font-semibold text-slate-900">{s.name}</span>{' '}
                          <span className="font-mono text-[11px] text-slate-500">({s.admissionNo})</span>
                          <div className="text-[11px] text-slate-500">Father: {s.fatherName} · {s.className} - Sec {s.section}</div>
                        </div>
                      </div>
                      <div className="text-right font-mono text-[11px] text-slate-600">
                        <div>{s.phone}</div>
                        <Badge label={s.status} />
                      </div>
                    </button>
                  );
                })}
                {filteredStudents.length === 0 && (
                  <div className="p-4 text-center text-slate-400">No students found matching your filters.</div>
                )}
              </div>
            </div>

            {student && (
              <div className="bg-emerald-50/60 border border-emerald-200 rounded-lg px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-emerald-900 inline-flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-emerald-700" />
                  Selected: {student.name} ({student.admissionNo}) — {student.className} Sec {student.section}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-emerald-800 font-mono">{student.phone}</span>
                  {canEditStudent && (
                    <button
                      type="button"
                      onClick={() => setEditingStudent({ ...student })}
                      className="px-2.5 py-1 bg-white hover:bg-emerald-100 text-primary-700 border border-emerald-300 rounded-md text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <Edit className="w-3 h-3" /> Edit Student
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStudentId('')}
                    className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 rounded-md text-[11px] font-semibold inline-flex items-center gap-1"
                    title="Clear selected student"
                  >
                    <X className="w-3 h-3" /> Clear
                  </button>
                </div>
              </div>
            )}

            {/* Fee Invoice selector when docType === 'fee' */}
            {docType === 'fee' && student && (
              <div className="pt-2 border-t flex flex-wrap items-center gap-3">
                <label className="font-semibold text-slate-700">Select Fee Challan / Invoice:</label>
                {studentInvoices.length > 0 ? (
                  <select value={selectedInvoiceId} onChange={(e) => setSelectedInvoiceId(e.target.value)} className="px-3 py-2 border rounded-lg bg-white">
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

            {/* Editable fields for SLC & Bonafide */}
            {student && (docType === 'leaving' || docType === 'bonafide') && (
              <div className="pt-3 border-t grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Certificate No</label>
                  <input type="text" value={certFields.certNo} onChange={(e) => setCertFields({ ...certFields, certNo: e.target.value })} className="w-full px-3 py-1.5 border rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Issue Date</label>
                  <input type="date" value={certFields.issueDate} onChange={(e) => setCertFields({ ...certFields, issueDate: e.target.value })} className="w-full px-3 py-1.5 border rounded-lg" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Conduct & Character</label>
                  <input type="text" value={certFields.conduct} onChange={(e) => setCertFields({ ...certFields, conduct: e.target.value })} className="w-full px-3 py-1.5 border rounded-lg" />
                </div>
                {docType === 'leaving' ? (
                  <>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Reason for Leaving</label>
                      <input type="text" value={certFields.reason} onChange={(e) => setCertFields({ ...certFields, reason: e.target.value })} className="w-full px-3 py-1.5 border rounded-lg" />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Dues Clearance Statement</label>
                      <input type="text" value={certFields.duesNote} onChange={(e) => setCertFields({ ...certFields, duesNote: e.target.value })} className="w-full px-3 py-1.5 border rounded-lg" />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Principal Remarks</label>
                      <input type="text" value={certFields.remarks} onChange={(e) => setCertFields({ ...certFields, remarks: e.target.value })} className="w-full px-3 py-1.5 border rounded-lg" />
                    </div>
                  </>
                ) : (
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] text-slate-500 mb-1">Purpose of Bonafide Certificate</label>
                    <input type="text" value={certFields.bonafidePurpose} onChange={(e) => setCertFields({ ...certFields, bonafidePurpose: e.target.value })} className="w-full px-3 py-1.5 border rounded-lg" />
                  </div>
                )}
              </div>
            )}
          </div>

          {!student && (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center text-slate-500 text-xs no-print">
              <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <div className="font-semibold text-slate-700 text-sm">Select a student above to generate a document</div>
              <p className="text-[11px] text-slate-400 mt-1">Once you select a student, their document preview, certificate fields, and print/save actions will appear here.</p>
            </div>
          )}

          {/* Printable Preview Area */}
          {student && school && (
            <div className="flex justify-center text-xs">
              {docType === 'idcard' && (
                <div className="print-sheet id-card-print bg-white border-2 border-primary-700 rounded-2xl w-full max-w-[360px] overflow-hidden shadow-md">
                  <div className="bg-gradient-to-r from-primary-700 to-emerald-800 text-white p-4 text-center">
                    {school.logoUrl && (
                      <img src={school.logoUrl} alt={school.schoolName} className="w-10 h-10 rounded-xl object-cover bg-white mx-auto mb-1.5 border border-white/40 shadow-sm" />
                    )}
                    <h3 className="font-bold text-sm uppercase tracking-wide">{school.schoolName}</h3>
                    <p className="text-[10px] text-emerald-100 mt-0.5">{school.address}</p>
                    <p className="text-[10px] text-emerald-200 font-semibold mt-0.5">STUDENT IDENTITY CARD</p>
                  </div>
                  <div className="p-5 text-center space-y-2.5">
                    {student.photoUrl ? (
                      <img src={student.photoUrl} alt={student.name} className="w-20 h-20 rounded-2xl object-cover border-2 border-primary-600 mx-auto shadow-sm" />
                    ) : (
                      <div className="w-20 h-20 rounded-2xl bg-primary-100 border-2 border-primary-600 text-primary-700 font-bold text-2xl flex items-center justify-center mx-auto">
                        {(student.name || 'S').split(' ').filter(Boolean).map((n) => n[0]).slice(0, 2).join('')}
                      </div>
                    )}
                    <div>
                      <div className="font-bold text-base text-slate-900">{student.name}</div>
                      <div className="text-primary-700 font-semibold">{student.className} — Section {student.section}</div>
                    </div>
                    <div className="bg-slate-50 p-3.5 rounded-xl text-left space-y-1.5 border border-slate-200">
                      <div className="flex justify-between"><span className="text-slate-500">Roll / Adm No:</span><strong className="font-mono">{student.admissionNo}</strong></div>
                      <div className="flex justify-between"><span className="text-slate-500">Father Name:</span><strong>{student.fatherName}</strong></div>
                      <div className="flex justify-between"><span className="text-slate-500">Phone:</span><strong className="font-mono">{student.phone}</strong></div>
                      <div className="pt-1 border-t text-[11px] text-slate-600"><strong>Address:</strong> {student.address}, {student.city}</div>
                    </div>
                    <div className="pt-2 flex justify-between items-center text-[10px] text-slate-400">
                      <span>{school.phone}</span>
                      <span className="font-semibold text-slate-600">Principal Signature</span>
                    </div>
                  </div>
                </div>
              )}

              {docType === 'admission' && (
                <div className="print-sheet bg-white border-2 border-slate-300 rounded-xl p-6 sm:p-8 max-w-2xl w-full space-y-5 shadow-sm">
                  <div className="text-center border-b-2 border-slate-200 pb-4">
                    {school.logoUrl && (
                      <img src={school.logoUrl} alt={school.schoolName} className="w-12 h-12 rounded-xl object-cover mx-auto mb-2 border border-slate-200" />
                    )}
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
                    <div className="sm:col-span-2"><span className="text-slate-500">Residential Address:</span> <strong>{student.address}</strong></div>
                    <div className="sm:col-span-2"><span className="text-slate-500">Previous School:</span> <strong>{student.previousSchool}</strong></div>
                  </div>
                  <div className="pt-8 flex justify-between font-semibold text-slate-600 border-t">
                    <span>Parent / Guardian Signature</span>
                    <span>Principal Signature</span>
                  </div>
                </div>
              )}

              {docType === 'fee' && (
                selectedInvoice ? (
                  <div className="print-sheet bg-white border-2 border-slate-800 rounded-xl p-6 max-w-xl w-full space-y-4 shadow-sm">
                    <div className="text-center border-b pb-3">
                      <h2 className="text-lg font-bold uppercase">{school.schoolName}</h2>
                      <p className="text-[11px] text-slate-500">{school.address} · {school.phone}</p>
                      <div className="mt-1.5 inline-block px-3 py-0.5 bg-slate-900 text-white rounded text-[11px] font-semibold">
                        STUDENT FEE CHALLAN / RECEIPT ({selectedInvoice.month})
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-lg border">
                      <div><strong>Challan No:</strong> <span className="font-mono">{selectedInvoice.invoiceNo}</span></div>
                      <div><strong>Due Date:</strong> {formatPKDate(selectedInvoice.dueDate)}</div>
                      <div><strong>Student:</strong> {student.name}</div>
                      <div><strong>Roll / Adm No:</strong> <span className="font-mono">{student.admissionNo}</span></div>
                      <div><strong>Class / Sec:</strong> {student.className} - Sec {student.section}</div>
                      <div><strong>Phone:</strong> <span className="font-mono">{student.phone}</span></div>
                      <div className="col-span-2"><strong>Address:</strong> {student.address}</div>
                    </div>
                    <div className="space-y-1.5 border-t pt-3">
                      {(selectedInvoice.items || []).map((it, idx) => (
                        <div key={idx} className="flex justify-between"><span>{it.title}</span><span>{formatPKR(it.amount)}</span></div>
                      ))}
                      {selectedInvoice.discount > 0 && <div className="flex justify-between text-emerald-700"><span>Discount</span><span>-{formatPKR(selectedInvoice.discount)}</span></div>}
                      {selectedInvoice.arrears > 0 && <div className="flex justify-between text-amber-700"><span>Arrears</span><span>+{formatPKR(selectedInvoice.arrears)}</span></div>}
                      <div className="flex justify-between font-bold text-sm border-t pt-2"><span>Total Payable</span><span>{formatPKR(selectedInvoice.totalAmount)}</span></div>
                      <div className="flex justify-between text-emerald-700 font-semibold"><span>Paid Amount</span><span>{formatPKR(selectedInvoice.paidAmount)}</span></div>
                      <div className="flex justify-between text-rose-700 font-bold"><span>Remaining Balance</span><span>{formatPKR(selectedInvoice.balance)}</span></div>
                    </div>
                    <p className="text-[10px] text-slate-400 text-center border-t pt-2">{school.feeSettings?.voucherFooterNote}</p>
                  </div>
                ) : (
                  <div className="bg-white border rounded-xl p-8 text-center text-slate-400 max-w-md w-full">
                    No fee invoices found for {student.name}. Create a challan in Fee Management first.
                  </div>
                )
              )}

              {docType === 'leaving' && (
                <div className="print-sheet bg-white border-2 border-slate-800 rounded-xl p-6 sm:p-8 max-w-2xl w-full space-y-5 shadow-sm">
                  <div className="text-center border-b-2 border-slate-800 pb-4">
                    <h2 className="text-xl font-bold uppercase">{school.schoolName}</h2>
                    <p className="text-slate-500 text-[11px]">{school.address} · Reg: {school.registrationNo}</p>
                    <h3 className="font-bold text-base text-primary-800 mt-2 underline">SCHOOL LEAVING CERTIFICATE</h3>
                  </div>
                  <div className="flex justify-between font-medium">
                    <span>Certificate No: <strong className="font-mono">{certFields.certNo}</strong></span>
                    <span>Issue Date: <strong>{formatPKDate(certFields.issueDate)}</strong></span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-800">
                    This is to certify that <strong className="underline">{student.name}</strong>, Son/Daughter of{' '}
                    <strong className="underline">{student.fatherName}</strong> (Admission No:{' '}
                    <strong className="font-mono">{student.admissionNo}</strong>), born on{' '}
                    <strong>{formatPKDate(student.dateOfBirth)}</strong>, was a bona fide student of{' '}
                    <strong>{student.className} (Section {student.section})</strong> from <strong>{formatPKDate(student.admissionDate)}</strong>.
                  </p>
                  <div className="bg-slate-50 p-3.5 rounded-lg border space-y-1.5">
                    <div><strong>Reason for Leaving:</strong> {certFields.reason}</div>
                    <div><strong>Conduct & Character:</strong> {certFields.conduct}</div>
                    <div><strong>Dues Status:</strong> {certFields.duesNote}</div>
                    <div><strong>Remarks:</strong> {certFields.remarks}</div>
                  </div>
                  <div className="pt-10 flex justify-between font-semibold text-slate-600">
                    <span>Office Incharge</span>
                    <span>Principal ({school.schoolName})</span>
                  </div>
                </div>
              )}

              {docType === 'bonafide' && (
                <div className="print-sheet bg-white border-2 border-primary-800 rounded-xl p-6 sm:p-8 max-w-2xl w-full space-y-5 shadow-sm">
                  <div className="text-center border-b-2 border-primary-800 pb-4">
                    <h2 className="text-xl font-bold uppercase">{school.schoolName}</h2>
                    <p className="text-slate-500 text-[11px]">{school.address} · Reg: {school.registrationNo}</p>
                    <h3 className="font-bold text-base text-primary-800 mt-2 underline">BONAFIDE / CHARACTER CERTIFICATE</h3>
                  </div>
                  <div className="flex justify-between font-medium">
                    <span>Ref No: <strong className="font-mono">{certFields.certNo}</strong></span>
                    <span>Date: <strong>{formatPKDate(certFields.issueDate)}</strong></span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-800">
                    It is certified that <strong className="underline">{student.name}</strong>, Son/Daughter of{' '}
                    <strong className="underline">{student.fatherName}</strong> (Admission No:{' '}
                    <strong className="font-mono">{student.admissionNo}</strong>), is a regular and bona fide student of{' '}
                    <strong>{student.className} (Section {student.section})</strong> at <strong>{school.schoolName}</strong>.
                  </p>
                  <div className="bg-slate-50 p-3.5 rounded-lg border space-y-1.5">
                    <div><strong>Conduct & Character:</strong> {certFields.conduct}</div>
                    <div><strong>Issued For:</strong> {certFields.bonafidePurpose}</div>
                  </div>
                  <div className="pt-10 flex justify-between font-semibold text-slate-600">
                    <span>Class Teacher / Office</span>
                    <span>Principal ({school.schoolName})</span>
                  </div>
                </div>
              )}
            </div>
          )}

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
