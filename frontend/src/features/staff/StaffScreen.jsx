import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Camera, CheckCheck, Edit, Eye, FileText, KeyRound, Plus, Printer, Trash2, Upload } from 'lucide-react';
import {
  useGetStaffQuery, useCreateStaffMutation, useUpdateStaffMutation, useGetSubjectsQuery,
  useGetPayrollQuery, useGeneratePayrollMutation, useUpdatePayrollMutation, useBulkUpdatePayrollStatusMutation, useGetSettingsQuery,
  useUploadFileMutation, useUploadFilesMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import SearchInput from '../../components/ui/SearchInput.jsx';
import { calculateAgeFromDob, compressImageFile, formatCNICInput, formatPakPhoneInput, formatPKR, getDocUrl, isImageDoc, karachiToday, karachiMonth, PAY_METHODS } from '../../utils/pkHelpers.js';

export default function StaffScreen() {
  const dispatch = useDispatch();
  const { isAdmin, isPrincipalOrAdmin, isOfficeStaff, isTeacher } = useAuth();
  const canManageStaff = isPrincipalOrAdmin || isOfficeStaff;
  const [tab, setTab] = useState(isTeacher ? 'payroll' : 'directory');
  const [search, setSearch] = useState('');
  const [facultyFilter, setFacultyFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('');
  const [month, setMonth] = useState(karachiMonth());
  const [payMethod, setPayMethod] = useState('Bank Transfer');
  const [initPayrollStatus, setInitPayrollStatus] = useState('Pending');
  const [payrollStatusFilter, setPayrollStatusFilter] = useState('');
  const [editSlip, setEditSlip] = useState(null);
  const [stfModal, setStfModal] = useState(false);
  const [viewStf, setViewStf] = useState(null);
  const [editStf, setEditStf] = useState(null);
  const [salarySlip, setSalarySlip] = useState(null);
  const [createdCreds, setCreatedCreds] = useState(null);
  const emptyStaffForm = {
    name: '', fatherName: '', employeeCode: '', email: '', password: '', designation: 'Subject Teacher',
    qualification: '', gender: 'Male', dob: '', age: '', cnic: '', phone: '', secondaryPhone: '',
    address: '', department: 'Academics', basicSalary: 45000, allowances: 5000,
    isTeacher: true, portalRole: 'Office Staff', assignedSubjects: [], photoUrl: '', documents: [],
  };
  const [stfForm, setStfForm] = useState(emptyStaffForm);

  const [uploadFile] = useUploadFileMutation();
  const [uploadFiles] = useUploadFilesMutation();

  const handlePhotoUpload = async (file, setter) => {
    if (!file) return;
    try {
      const prepared = await compressImageFile(file, 640);
      const res = await uploadFile({ file: prepared, category: 'staff', prefix: 'stf' }).unwrap();
      setter((prev) => ({ ...prev, photoUrl: res.data.url }));
    } catch {
      dispatch(pushToast({ type: 'error', message: 'Could not upload photo.' }));
    }
  };

  const handleDocsUpload = async (fileList, setter) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    try {
      const prepared = await Promise.all(files.map((f) => compressImageFile(f, 1000)));
      const res = await uploadFiles({ files: prepared, category: 'staff', prefix: 'stfdoc' }).unwrap();
      const added = (res.data || []).map((saved) => ({
        id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: saved.originalName || saved.fileName,
        url: saved.url,
        mimeType: saved.mimeType,
        size: saved.size,
      }));
      setter((prev) => ({ ...prev, documents: [...(prev.documents || []), ...added] }));
    } catch {
      dispatch(pushToast({ type: 'error', message: 'Could not upload document file(s).' }));
    }
  };

  const { data: stfRes } = useGetStaffQuery();
  const { data: prRes } = useGetPayrollQuery({ month: isTeacher ? '' : month });
  const { data: setRes } = useGetSettingsQuery();
  const { data: subRes } = useGetSubjectsQuery();
  const subjects = subRes?.data || [];

  const [createStaff, { isLoading: creatingStaff }] = useCreateStaffMutation();
  const [updateStaff] = useUpdateStaffMutation();
  const [generatePayroll] = useGeneratePayrollMutation();
  const [updatePayroll, { isLoading: updatingSlip }] = useUpdatePayrollMutation();
  const [bulkUpdatePayrollStatus] = useBulkUpdatePayrollStatusMutation();

  const staff = stfRes?.data || [];
  const payrolls = prRes?.data || [];
  const school = setRes?.data?.settings;

  const activeStaff = staff.filter((s) => s.status === 'Active');
  const q = search.toLowerCase().trim();
  const filteredStaff = staff.filter((s) => {
    if (facultyFilter === 'teachers' && !s.isTeacher) return false;
    if (facultyFilter === 'nonteachers' && s.isTeacher) return false;
    if (statusFilter && s.status !== statusFilter) return false;
    if (q && !(s.name || '').toLowerCase().includes(q) && !(s.employeeCode || '').toLowerCase().includes(q) && !(s.designation || '').toLowerCase().includes(q) && !(s.phone || '').toLowerCase().includes(q)) return false;
    return true;
  });
  const filteredPayrolls = payrolls.filter((p) => (!payrollStatusFilter || p.status === payrollStatusFilter) && (!q || (p.staffName || '').toLowerCase().includes(q) || (p.employeeCode || '').toLowerCase().includes(q)));
  const monthlyLiability = activeStaff.reduce((sum, s) => sum + Number(s.basicSalary || 0) + Number(s.allowances || 0), 0);

  // Dedicated Salary-Only View for Teachers
  if (isTeacher) {
    const myProfile = staff[0] || null;
    const myGross = myProfile ? Number(myProfile.basicSalary || 0) + Number(myProfile.allowances || 0) : 0;
    return (
      <div className="space-y-5">
        <PageHeader
          title="My Salary & Payslips"
          subtitle="View your monthly salary package and print your official salary slips"
        />

        {myProfile && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-slate-500">Basic Salary ({myProfile.employeeCode})</div>
              <div className="text-xl font-bold text-slate-900 mt-1">{formatPKR(myProfile.basicSalary)}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-slate-500">Monthly Allowances</div>
              <div className="text-xl font-bold text-primary-700 mt-1">{formatPKR(myProfile.allowances)}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-slate-500">Gross Monthly Salary</div>
              <div className="text-xl font-bold text-emerald-700 mt-1">{formatPKR(myGross)}</div>
            </div>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto text-xs">
          <div className="px-4 py-3 border-b border-slate-100 font-bold text-slate-800">My Monthly Salary Slips</div>
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50 border-b text-[10px] text-slate-500 uppercase tracking-wide whitespace-nowrap">
                <th className="py-2.5 px-2.5">Month</th>
                <th className="py-2.5 px-2.5">Basic</th>
                <th className="py-2.5 px-2.5">Allowances</th>
                <th className="py-2.5 px-2.5">Deductions</th>
                <th className="py-2.5 px-2.5">Net Salary</th>
                <th className="py-2.5 px-2.5">Method</th>
                <th className="py-2.5 px-2.5">Received</th>
                <th className="py-2.5 px-2.5">Status</th>
                <th className="py-2.5 px-2.5 text-right">Slip</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {payrolls.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-2.5 font-mono font-semibold whitespace-nowrap">{p.month}</td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap">{formatPKR(p.basicSalary)}</td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap">{formatPKR(p.allowances)}</td>
                  <td className="py-2.5 px-2.5 text-rose-600 whitespace-nowrap">{p.deductions > 0 ? `-${formatPKR(p.deductions)}` : '-'}</td>
                  <td className="py-2.5 px-2.5 font-bold text-slate-900 whitespace-nowrap">{formatPKR(p.netSalary)}</td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap">{p.paymentMethod}</td>
                  <td className="py-2.5 px-2.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">{p.paidAt || p.paidDate || '—'}</td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap"><Badge label={p.status} /></td>
                  <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                    <button onClick={() => setSalarySlip(p)} className="text-primary-700 hover:underline inline-flex items-center gap-1 font-semibold">
                      <Printer className="w-3.5 h-3.5" /> Slip
                    </button>
                  </td>
                </tr>
              ))}
              {payrolls.length === 0 && (
                <tr><td colSpan={9} className="py-8 text-center text-slate-400">No salary slips have been issued yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <Modal open={Boolean(salarySlip)} onClose={() => setSalarySlip(null)} title="Official Salary Slip" maxWidth="max-w-md" printable>
          {salarySlip && (
            <div className="space-y-4 text-xs">
              <div className="print-sheet border p-5 rounded-lg space-y-2.5">
                <div className="text-center border-b pb-2">
                  <h4 className="font-bold text-sm">{school?.schoolName || 'My School'}</h4>
                  <p className="text-[11px] text-slate-500">Salary Slip — Month: {salarySlip.month}</p>
                </div>
                <div className="flex justify-between"><span>Employee: <strong>{salarySlip.staffName}</strong></span><span className="font-mono">{salarySlip.employeeCode}</span></div>
                <div className="flex justify-between"><span>Basic Salary:</span><span>{formatPKR(salarySlip.basicSalary)}</span></div>
                <div className="flex justify-between"><span>Allowances:</span><span>{formatPKR(salarySlip.allowances)}</span></div>
                <div className="flex justify-between"><span>Deductions:</span><span>{formatPKR(salarySlip.deductions)}</span></div>
                <div className="p-2.5 bg-emerald-50 rounded flex justify-between font-bold text-sm"><span>Net Salary ({salarySlip.paymentMethod} · {salarySlip.status})</span><span>{formatPKR(salarySlip.netSalary)}</span></div>
                {(salarySlip.paidAt || salarySlip.paidDate) && <div className="text-[11px] text-slate-500 text-right">Received: <span className="font-mono font-semibold text-slate-700">{salarySlip.paidAt || salarySlip.paidDate}</span></div>}
              </div>
              <div className="flex justify-end no-print"><button onClick={() => window.print()} className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">Print Salary Slip</button></div>
            </div>
          )}
        </Modal>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Staff, Teachers & Payroll"
        subtitle="Manage employees, teacher salaries, auto-generated portal logins, and monthly salary slips"
        actions={canManageStaff && <button onClick={() => setStfModal(true)} className="px-3.5 py-2 bg-primary-600 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1"><Plus className="w-4 h-4" /> Add Staff</button>}
      />

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5 text-xs no-print">
        <div className="bg-white border rounded-xl p-4"><div className="text-slate-500">Active Staff</div><div className="text-xl font-bold mt-1">{activeStaff.length}</div></div>
        <div className="bg-white border rounded-xl p-4"><div className="text-slate-500">Teaching Faculty</div><div className="text-xl font-bold text-primary-700 mt-1">{activeStaff.filter((s) => s.isTeacher).length}</div></div>
        <div className="bg-white border rounded-xl p-4"><div className="text-slate-500">Monthly Salary Budget</div><div className="text-xl font-bold text-slate-900 mt-1">{formatPKR(monthlyLiability)}</div></div>
      </div>

      <div className="inline-flex flex-wrap gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 mb-5 no-print">
        {[{ id: 'directory', label: 'Staff & Salaries' }, { id: 'payroll', label: 'Monthly Payroll & Slips' }].map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)} className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${tab === t.id ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{t.label}</button>
        ))}
      </div>

      {tab === 'directory' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs no-print">
            <SearchInput
              className="sm:col-span-2"
              placeholder="Search teacher or staff name, code, designation, phone..."
              value={search}
              onChange={setSearch}
            />
            <select value={facultyFilter} onChange={(e) => setFacultyFilter(e.target.value)} className="px-3 py-2 border rounded-lg bg-white">
              <option value="all">All Staff &amp; Teachers</option>
              <option value="teachers">Teaching Faculty Only</option>
              <option value="nonteachers">Admin &amp; Support Staff</option>
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 border rounded-lg bg-white">
              <option value="">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
          <div className="bg-white border rounded-xl shadow-sm overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead><tr className="bg-slate-50 border-b text-[11px] text-slate-500 uppercase"><th className="py-3 px-4">Code</th><th className="py-3 px-4">Name &amp; Login</th><th className="py-3 px-4">Designation</th><th className="py-3 px-4">Basic</th><th className="py-3 px-4">Allowances</th><th className="py-3 px-4">Gross Salary</th><th className="py-3 px-4">Status</th><th className="py-3 px-4 text-right">Actions</th></tr></thead>
            <tbody className="divide-y">
              {filteredStaff.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3 px-4 font-mono font-semibold text-primary-700">{s.employeeCode}</td>
                  <td className="py-3 px-4">
                    <button type="button" onClick={() => setViewStf(s)} className="flex items-center gap-2.5 text-left group">
                      <div className="w-8 h-8 rounded-full bg-primary-50 border border-primary-200 text-primary-700 font-bold text-[11px] flex items-center justify-center overflow-hidden shrink-0">
                        {s.photoUrl ? (
                          <img src={s.photoUrl} alt={s.name} className="w-full h-full object-cover" />
                        ) : (
                          (s.name || 'E').charAt(0).toUpperCase()
                        )}
                      </div>
                      <div>
                        <div className="font-semibold text-slate-900 group-hover:text-primary-700 group-hover:underline">{s.name}</div>
                        <div className="text-[11px] text-slate-400">{s.email || s.phone}</div>
                      </div>
                    </button>
                  </td>
                  <td className="py-3 px-4">{s.designation}</td>
                  <td className="py-3 px-4">{formatPKR(s.basicSalary)}</td>
                  <td className="py-3 px-4">{formatPKR(s.allowances)}</td>
                  <td className="py-3 px-4 font-bold">{formatPKR(Number(s.basicSalary) + Number(s.allowances || 0))}</td>
                  <td className="py-3 px-4"><Badge label={s.status} /></td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button type="button" onClick={() => setViewStf(s)} title="View Details" className="p-1.5 text-slate-600 hover:text-primary-700 hover:bg-slate-100 rounded"><Eye className="w-4 h-4" /></button>
                      {canManageStaff && (
                        <button type="button" onClick={() => setEditStf({ ...s })} title="Edit Staff" className="p-1.5 text-primary-700 hover:bg-emerald-50 rounded"><Edit className="w-4 h-4" /></button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {tab === 'payroll' && (prRes?.onLeaveHeld || []).length > 0 && (
        <div className="mb-4 bg-amber-50/90 border border-amber-200 rounded-xl p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div>
              <div className="font-bold text-amber-900">Staff on Leave — Salary Slips Held ({prRes.onLeaveHeld.length})</div>
              <div className="text-[11px] text-amber-800">Auto-payroll on the 1st of the month skips staff/teachers on approved leave. You can release a slip manually if needed.</div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {prRes.onLeaveHeld.map((h) => (
              <div key={h.staffId} className="bg-white border border-amber-200 rounded-lg p-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">{h.staffName} <span className="font-mono text-[10px] text-slate-400">({h.employeeCode})</span></div>
                  <div className="text-[11px] text-amber-800 truncate">{h.leaveType} · {h.fromDate} to {h.toDate}</div>
                </div>
                {isPrincipalOrAdmin && (
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await generatePayroll({ month, staffId: h.staffId, includeOnLeave: true, status: 'Pending' }).unwrap();
                        dispatch(pushToast({ message: `Released salary slip for ${h.staffName}.` }));
                      } catch {}
                    }}
                    className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-[11px] font-semibold shrink-0"
                  >
                    Release Slip
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {tab === 'payroll' && (
        <div className="space-y-4 text-xs">
          <div className="bg-white border border-slate-200 p-4 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-slate-800">Monthly Payroll &amp; Salary Slips</div>
                <div className="text-[11px] text-slate-500">Generate salary slips for {month} and track payment &amp; delivery timestamps.</div>
              </div>
              <SearchInput
                className="w-full sm:w-64"
                placeholder="Search employee name or code..."
                value={search}
                onChange={setSearch}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end pt-2 border-t border-slate-100">
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Payroll Month</label>
                <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-white" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Payment Method</label>
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-white">
                  {PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Initial Status</label>
                <select value={initPayrollStatus} onChange={(e) => setInitPayrollStatus(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-white">
                  <option value="Pending">Start as Pending</option>
                  <option value="Paid">Start as Paid</option>
                </select>
              </div>
              <button
                onClick={async () => {
                  try {
                    const r = await generatePayroll({ month, paymentMethod: payMethod, status: initPayrollStatus }).unwrap();
                    dispatch(pushToast({ message: `Generated ${r.data.created} salary record(s) for ${month} (${initPayrollStatus}).` }));
                  } catch {}
                }}
                className="w-full px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg transition-colors"
              >
                Run Payroll
              </button>
            </div>
          </div>

          {payrolls.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white border rounded-xl px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {['', 'Pending', 'Paid', 'Delivered', 'On Hold'].map((st) => {
                  const cnt = st ? payrolls.filter((p) => p.status === st).length : payrolls.length;
                  return (
                    <button
                      key={st || 'ALL'}
                      type="button"
                      onClick={() => setPayrollStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${payrollStatusFilter === st ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                    >
                      {st || 'All'} ({cnt})
                    </button>
                  );
                })}
              </div>
              {isPrincipalOrAdmin && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const r = await bulkUpdatePayrollStatus({ month, status: 'Paid' }).unwrap();
                        dispatch(pushToast({ message: `Marked ${r.data.updated} slip(s) as Paid.` }));
                      } catch {}
                    }}
                    className="px-2.5 py-1 rounded-lg bg-primary-50 text-primary-700 border border-primary-200 hover:bg-primary-100 font-semibold inline-flex items-center gap-1"
                  >
                    <CheckCheck className="w-3.5 h-3.5" /> Mark All Paid
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const r = await bulkUpdatePayrollStatus({ month, status: 'Delivered' }).unwrap();
                        dispatch(pushToast({ message: `Marked ${r.data.updated} slip(s) as Delivered.` }));
                      } catch {}
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 font-semibold inline-flex items-center gap-1"
                  >
                    <CheckCheck className="w-3.5 h-3.5" /> Mark All Delivered
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="bg-white border rounded-xl shadow-sm overflow-x-auto thin-scroll">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50 border-b text-[10px] text-slate-500 uppercase tracking-wide">
                  <th className="py-2.5 px-2.5 whitespace-nowrap">Code</th>
                  <th className="py-2.5 px-2.5">Employee</th>
                  <th className="py-2.5 px-2.5 whitespace-nowrap">Basic</th>
                  <th className="py-2.5 px-2.5 whitespace-nowrap">Allowances</th>
                  <th className="py-2.5 px-2.5 whitespace-nowrap">Deductions</th>
                  <th className="py-2.5 px-2.5 whitespace-nowrap">Net Salary</th>
                  <th className="py-2.5 px-2.5 whitespace-nowrap">Method</th>
                  <th className="py-2.5 px-2.5">Received</th>
                  <th className="py-2.5 px-2.5 whitespace-nowrap">Status</th>
                  <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredPayrolls.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-2.5 font-mono text-[11px] whitespace-nowrap">{p.employeeCode}</td>
                    <td className="py-2.5 px-2.5 font-semibold max-w-[140px] truncate" title={p.staffName}>{p.staffName}</td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">{formatPKR(p.basicSalary)}</td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">{formatPKR(p.allowances)}</td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap text-rose-600">{p.deductions > 0 ? `-${formatPKR(p.deductions)}` : '-'}</td>
                    <td className="py-2.5 px-2.5 font-bold text-slate-900 whitespace-nowrap">{formatPKR(p.netSalary)}</td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">{p.paymentMethod}</td>
                    <td className="py-2.5 px-2.5 font-mono text-[11px] text-slate-600 whitespace-nowrap">{p.paidAt || p.paidDate || '—'}</td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      {isPrincipalOrAdmin ? (
                        <select
                          value={p.status}
                          onChange={async (e) => {
                            try {
                              await updatePayroll({ id: p.id, status: e.target.value }).unwrap();
                              dispatch(pushToast({ message: `${p.staffName} salary marked as ${e.target.value}.` }));
                            } catch (err) {
                              dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Status update failed.' }));
                            }
                          }}
                          className="px-1.5 py-1 border rounded-lg bg-white text-[11px] font-semibold"
                        >
                          <option value="Pending">Pending</option>
                          <option value="Paid">Paid</option>
                          <option value="Delivered">Delivered</option>
                          <option value="On Hold">On Hold</option>
                        </select>
                      ) : (
                        <Badge label={p.status} />
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {isPrincipalOrAdmin && (
                          <button onClick={() => setEditSlip({ ...p })} className="text-slate-600 hover:text-primary-700 p-1 rounded hover:bg-slate-100" title="Edit Salary Slip">
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button onClick={() => setSalarySlip(p)} className="text-primary-700 hover:underline inline-flex items-center gap-1 font-semibold">
                          <Printer className="w-3.5 h-3.5" /> Slip
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredPayrolls.length === 0 && <tr><td colSpan={10} className="py-6 text-center text-slate-400">No payroll records found for {month}. Click &quot;Run Payroll&quot; above.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Staff Modal */}
      <Modal open={stfModal} onClose={() => setStfModal(false)} title="Add Staff / Teacher / Principal (+ Portal Login)" maxWidth="max-w-2xl">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const res = await createStaff(stfForm).unwrap();
              dispatch(pushToast({ message: `Added ${res.data?.name} (${res.data?.employeeCode}).` }));
              setStfModal(false);
              setStfForm(emptyStaffForm);
              if (res.data?.portalCredentials) setCreatedCreds({ ...res.data.portalCredentials, employeeCode: res.data.employeeCode, name: res.data.name });
            } catch (err) {
              dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to add staff member.' }));
            }
          }}
          className="space-y-3.5 text-xs max-h-[78vh] overflow-y-auto pr-1"
        >
          <div className="p-2.5 bg-primary-50 border border-primary-100 rounded-lg text-[11px] text-primary-900">
            A unique Employee ID (e.g. <strong>EMP-007</strong>) and portal login using your school email domain are automatically created.
          </div>

          {/* Face Photo Upload */}
          <div className="flex items-center gap-4 p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="w-16 h-16 rounded-full bg-white border border-slate-300 overflow-hidden flex items-center justify-center shrink-0">
              {stfForm.photoUrl ? (
                <img src={stfForm.photoUrl} alt="Staff face" className="w-full h-full object-cover" />
              ) : (
                <Camera className="w-6 h-6 text-slate-400" />
              )}
            </div>
            <div className="flex-1">
              <div className="font-semibold text-slate-800">Face Photo</div>
              <div className="text-[11px] text-slate-500 mb-1.5">Upload passport-size / face photo (JPG or PNG).</div>
              <div className="flex items-center gap-2">
                <label className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1">
                  <Upload className="w-3 h-3" /> Choose Photo
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePhotoUpload(e.target.files?.[0], setStfForm)} />
                </label>
                {stfForm.photoUrl && (
                  <button type="button" onClick={() => setStfForm((p) => ({ ...p, photoUrl: '' }))} className="text-rose-600 hover:underline font-semibold">
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {isAdmin && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Employee ID (Optional)</label>
                <input type="text" placeholder="Auto (EMP-XXX)" value={stfForm.employeeCode} onChange={(e) => setStfForm({ ...stfForm, employeeCode: e.target.value })} className="w-full px-3 py-2 border rounded-lg font-mono" />
              </div>
            )}
            <div className={isAdmin ? '' : 'sm:col-span-2'}>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Full Name *</label>
              <input type="text" required placeholder="e.g., Ayesha Siddiqui" value={stfForm.name} onChange={(e) => setStfForm({ ...stfForm, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Father Name</label>
              <input type="text" placeholder="e.g., Muhammad Tariq" value={stfForm.fatherName} onChange={(e) => setStfForm({ ...stfForm, fatherName: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">CNIC</label>
              <input type="text" maxLength={15} placeholder="34201-1234567-1" value={stfForm.cnic} onChange={(e) => setStfForm({ ...stfForm, cnic: formatCNICInput(e.target.value) })} className="w-full px-3 py-2 border rounded-lg font-mono" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Select Staff Role *</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: 'Teacher', label: 'Teacher', isT: true, desig: 'Subject Teacher' },
                  { id: 'Office Staff', label: 'Office Staff', isT: false, desig: 'Accounts Clerk' },
                  ...(isAdmin ? [{ id: 'Principal', label: 'Principal', isT: false, desig: 'Principal' }] : []),
                ].map((r) => {
                  const active = (r.isT && stfForm.isTeacher) || (!r.isT && !stfForm.isTeacher && stfForm.portalRole === r.id);
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setStfForm((p) => ({ ...p, isTeacher: r.isT, portalRole: r.id, designation: r.desig }))}
                      className={`py-2 px-3 rounded-lg border font-semibold text-center transition-colors ${active ? 'bg-primary-600 text-white border-primary-600' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}`}
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>
            </div>
            {!stfForm.isTeacher && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Staff Designation *</label>
                <input type="text" required placeholder="e.g., Accounts Clerk / Front Desk / Principal" value={stfForm.designation} onChange={(e) => setStfForm({ ...stfForm, designation: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
            )}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Qualification</label>
              <input type="text" placeholder="e.g., M.Sc Physics, B.Ed" value={stfForm.qualification} onChange={(e) => setStfForm({ ...stfForm, qualification: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Date of Birth</label>
              <input
                type="date"
                max={karachiToday()} value={stfForm.dob}
                onChange={(e) => {
                  const dob = e.target.value;
                  setStfForm((p) => ({ ...p, dob, age: calculateAgeFromDob(dob) }));
                }}
                className="w-full px-3 py-2 border rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Age (Years)</label>
                <input type="number" min={18} max={90} placeholder="Age" value={stfForm.age} onChange={(e) => setStfForm({ ...stfForm, age: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Gender</label>
                <select value={stfForm.gender} onChange={(e) => setStfForm({ ...stfForm, gender: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Primary Phone / WhatsApp *</label>
              <input type="text" required inputMode="tel" maxLength={15} placeholder="+92 300 1234567" value={stfForm.phone} onChange={(e) => setStfForm({ ...stfForm, phone: formatPakPhoneInput(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Secondary / Emergency Phone</label>
              <input type="text" inputMode="tel" maxLength={15} placeholder="+92 321 7654321" value={stfForm.secondaryPhone} onChange={(e) => setStfForm({ ...stfForm, secondaryPhone: formatPakPhoneInput(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Home Address</label>
              <input type="text" placeholder="House / Street / Mohalla / City" value={stfForm.address} onChange={(e) => setStfForm({ ...stfForm, address: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Login Email (Auto if blank)</label>
              <input type="email" placeholder="Auto from name & school domain" value={stfForm.email} onChange={(e) => setStfForm({ ...stfForm, email: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Portal Password (Auto if blank)</label>
              <input type="text" placeholder="Default: Teacher@123 / Staff@123" value={stfForm.password} onChange={(e) => setStfForm({ ...stfForm, password: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Basic Salary (Rs. / Month) *</label>
              <input type="number" min={0} required placeholder="45000" value={stfForm.basicSalary} onChange={(e) => setStfForm({ ...stfForm, basicSalary: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Monthly Allowances (Rs.)</label>
              <input type="number" min={0} placeholder="5000" value={stfForm.allowances} onChange={(e) => setStfForm({ ...stfForm, allowances: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
          </div>



          {stfForm.isTeacher && subjects.length > 0 && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="text-[11px] font-semibold text-slate-700">
                Assign Subjects (Select 1 or more — {stfForm.assignedSubjects.length} selected)
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                {subjects.map((sub) => {
                  const selected = stfForm.assignedSubjects.includes(sub.id);
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setStfForm((prev) => ({
                          ...prev,
                          assignedSubjects: selected
                            ? prev.assignedSubjects.filter((id) => id !== sub.id)
                            : [...prev.assignedSubjects, sub.id],
                        }));
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                        selected
                          ? 'bg-primary-600 text-white border-primary-600'
                          : 'bg-white text-slate-600 border-slate-300 hover:border-primary-400'
                      }`}
                    >
                      {sub.name} ({sub.code})
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Document Photos Upload */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-700">Documents &amp; Certificates (CNIC, Degrees, Experience Letters)</span>
              <label className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1">
                <Upload className="w-3 h-3" /> Add Document(s)
                <input type="file" accept="image/*,.pdf" multiple className="hidden" onChange={(e) => handleDocsUpload(e.target.files, setStfForm)} />
              </label>
            </div>
            {(stfForm.documents || []).length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {stfForm.documents.map((doc) => (
                  <div key={doc.id} className="relative w-20 border rounded-lg bg-white p-1 text-center">
                    {isImageDoc(doc) ? (
                      <img src={getDocUrl(doc)} alt={doc.name} className="w-full h-12 object-cover rounded" />
                    ) : (
                      <div className="w-full h-12 flex items-center justify-center bg-slate-100 rounded"><FileText className="w-5 h-5 text-slate-500" /></div>
                    )}
                    <div className="text-[9px] truncate mt-0.5 text-slate-600">{doc.name}</div>
                    <button
                      type="button"
                      onClick={() => setStfForm((p) => ({ ...p, documents: p.documents.filter((d) => d.id !== doc.id) }))}
                      className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center text-[10px]"
                      title="Remove"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setStfModal(false)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
            <button type="submit" disabled={creatingStaff} className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">
              {creatingStaff ? 'Creating...' : 'Save & Create Login'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Portal Credentials Confirmation Modal */}
      <Modal open={Boolean(createdCreds)} onClose={() => setCreatedCreds(null)} title="Portal Login Created" maxWidth="max-w-sm">
        {createdCreds && (
          <div className="space-y-3 text-xs">
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg space-y-1.5">
              <div className="font-bold text-emerald-900 flex items-center gap-1.5"><KeyRound className="w-4 h-4" /> {createdCreds.name} ({createdCreds.employeeCode})</div>
              <div>Role: <strong>{createdCreds.role}</strong></div>
              <div>Login Email: <strong className="font-mono select-all">{createdCreds.email}</strong></div>
              <div>Temporary Password: <strong className="font-mono select-all">{createdCreds.password}</strong></div>
            </div>
            <p className="text-[11px] text-slate-500">
              They can sign in with this email &amp; password and update it anytime via <strong>Profile → Change Password</strong>.
            </p>
            <div className="flex justify-end">
              <button onClick={() => setCreatedCreds(null)} className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">Done</button>
            </div>
          </div>
        )}
      </Modal>

      {/* View Teacher / Staff Details Modal */}
      <Modal open={Boolean(viewStf)} onClose={() => setViewStf(null)} title="Teacher / Staff Profile" maxWidth="max-w-xl">
        {viewStf && (
          <div className="space-y-4 text-xs max-h-[78vh] overflow-y-auto pr-1">
            <div className="flex items-start justify-between gap-3 border-b pb-3">
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-full bg-primary-50 border border-primary-200 overflow-hidden flex items-center justify-center shrink-0">
                  {viewStf.photoUrl ? (
                    <img src={viewStf.photoUrl} alt={viewStf.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-lg font-bold text-primary-700">{(viewStf.name || 'S')[0]}</span>
                  )}
                </div>
                <div>
                  <h4 className="text-base font-bold text-slate-900">{viewStf.name}</h4>
                  <p className="text-slate-500">
                    <span className="font-mono font-semibold text-primary-700">{viewStf.employeeCode}</span> · {viewStf.designation} ({viewStf.department || 'Academics'})
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Badge label={viewStf.isTeacher ? 'Teaching Faculty' : 'Support Staff'} />
                <Badge label={viewStf.status} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-100">
              <div><span className="text-slate-400">Father Name:</span> <strong>{viewStf.fatherName || '—'}</strong></div>
              <div><span className="text-slate-400">Portal Email:</span> <strong className="font-mono">{viewStf.email || '—'}</strong></div>
              <div><span className="text-slate-400">Primary Phone:</span> <strong className="font-mono">{viewStf.phone || '—'}</strong></div>
              <div><span className="text-slate-400">Secondary Phone:</span> <strong className="font-mono">{viewStf.secondaryPhone || '—'}</strong></div>
              <div><span className="text-slate-400">CNIC:</span> <strong className="font-mono">{viewStf.cnic || '—'}</strong></div>
              <div><span className="text-slate-400">DOB / Age:</span> <strong>{viewStf.dob || '—'}{viewStf.age ? ` (${viewStf.age} yrs)` : ''}</strong></div>
              <div><span className="text-slate-400">Gender:</span> <strong>{viewStf.gender || '—'}</strong></div>
              <div><span className="text-slate-400">Qualification:</span> <strong>{viewStf.qualification || '—'}</strong></div>
              <div><span className="text-slate-400">Joining Date:</span> <strong>{viewStf.joiningDate || '—'}</strong></div>
              <div className="col-span-2"><span className="text-slate-400">Address:</span> <strong>{viewStf.address || '—'}</strong></div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-center">
              <div className="p-2.5 bg-white border rounded-lg">
                <div className="text-[11px] text-slate-400">Basic Salary</div>
                <div className="font-bold text-slate-800 mt-0.5">{formatPKR(viewStf.basicSalary)}</div>
              </div>
              <div className="p-2.5 bg-white border rounded-lg">
                <div className="text-[11px] text-slate-400">Allowances</div>
                <div className="font-bold text-primary-700 mt-0.5">{formatPKR(viewStf.allowances)}</div>
              </div>
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg">
                <div className="text-[11px] text-emerald-700">Gross Salary</div>
                <div className="font-bold text-emerald-800 mt-0.5">{formatPKR(Number(viewStf.basicSalary || 0) + Number(viewStf.allowances || 0))}</div>
              </div>
            </div>
            {(viewStf.documents || []).length > 0 && (
              <div className="space-y-1.5">
                <div className="font-semibold text-slate-700">Attached Documents ({viewStf.documents.length})</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {viewStf.documents.map((doc) => (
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
            <div className="flex justify-end gap-2 pt-2">
              {isPrincipalOrAdmin && (
                <button
                  type="button"
                  onClick={() => { const target = viewStf; setViewStf(null); setEditStf({ ...target, documents: target.documents || [] }); }}
                  className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold inline-flex items-center gap-1"
                >
                  <Edit className="w-3.5 h-3.5" /> Edit Profile
                </button>
              )}
              <button type="button" onClick={() => setViewStf(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Close</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Staff Modal */}
      <Modal open={Boolean(editStf)} onClose={() => setEditStf(null)} title="Edit Staff Profile & Salary" maxWidth="max-w-2xl">
        {editStf && (
          <form onSubmit={async (e) => { e.preventDefault(); try { await updateStaff(editStf).unwrap(); dispatch(pushToast({ message: 'Staff updated.' })); setEditStf(null); } catch {} }} className="space-y-3 text-xs max-h-[78vh] overflow-y-auto pr-1">
            <div className="flex items-center gap-4 p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="w-14 h-14 rounded-full bg-white border border-slate-300 overflow-hidden flex items-center justify-center shrink-0">
                {editStf.photoUrl ? (
                  <img src={editStf.photoUrl} alt={editStf.name} className="w-full h-full object-cover" />
                ) : (
                  <Camera className="w-5 h-5 text-slate-400" />
                )}
              </div>
              <div className="flex items-center gap-2">
                <label className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1">
                  <Upload className="w-3 h-3" /> Change Photo
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePhotoUpload(e.target.files?.[0], setEditStf)} />
                </label>
                {editStf.photoUrl && (
                  <button type="button" onClick={() => setEditStf((p) => ({ ...p, photoUrl: '' }))} className="text-rose-600 hover:underline font-semibold">
                    Remove
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Full Name *</label>
                <input type="text" required value={editStf.name} onChange={(e) => setEditStf({ ...editStf, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Father Name</label>
                <input type="text" value={editStf.fatherName || ''} onChange={(e) => setEditStf({ ...editStf, fatherName: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Designation *</label>
                <input type="text" required value={editStf.designation} onChange={(e) => setEditStf({ ...editStf, designation: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Qualification</label>
                <input type="text" value={editStf.qualification || ''} onChange={(e) => setEditStf({ ...editStf, qualification: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Primary Phone *</label>
                <input type="text" required maxLength={15} value={editStf.phone || ''} onChange={(e) => setEditStf({ ...editStf, phone: formatPakPhoneInput(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Secondary Phone</label>
                <input type="text" maxLength={15} value={editStf.secondaryPhone || ''} onChange={(e) => setEditStf({ ...editStf, secondaryPhone: formatPakPhoneInput(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">CNIC</label>
                <input type="text" maxLength={15} value={editStf.cnic || ''} onChange={(e) => setEditStf({ ...editStf, cnic: formatCNICInput(e.target.value) })} className="w-full px-3 py-2 border rounded-lg font-mono" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">DOB</label>
                  <input type="date" max={karachiToday()} value={editStf.dob || ''} onChange={(e) => setEditStf({ ...editStf, dob: e.target.value, age: calculateAgeFromDob(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Age</label>
                  <input type="number" min={18} max={90} value={editStf.age || ''} onChange={(e) => setEditStf({ ...editStf, age: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Address</label>
                <input type="text" value={editStf.address || ''} onChange={(e) => setEditStf({ ...editStf, address: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Basic Salary (Rs. / Month) *</label>
                <input type="number" min={0} required value={editStf.basicSalary} onChange={(e) => setEditStf({ ...editStf, basicSalary: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Monthly Allowances (Rs.)</label>
                <input type="number" min={0} value={editStf.allowances} onChange={(e) => setEditStf({ ...editStf, allowances: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Status</label>
              <select value={editStf.status} onChange={(e) => setEditStf({ ...editStf, status: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white"><option value="Active">Active</option><option value="Inactive">Inactive</option></select>
            </div>
            {editStf.isTeacher && subjects.length > 0 && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="text-[11px] font-semibold text-slate-700">Assigned Subjects ({(editStf.assignedSubjects || []).length} selected)</div>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {subjects.map((sub) => {
                    const cur = editStf.assignedSubjects || [];
                    const selected = cur.includes(sub.id);
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setEditStf({ ...editStf, assignedSubjects: selected ? cur.filter((id) => id !== sub.id) : [...cur, sub.id] })}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${selected ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-slate-600 border-slate-300 hover:border-primary-400'}`}
                      >
                        {sub.name} ({sub.code})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-700">Documents &amp; Certificates</span>
                <label className="px-2.5 py-1 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1">
                  <Upload className="w-3 h-3" /> Add Document(s)
                  <input type="file" accept="image/*,.pdf" multiple className="hidden" onChange={(e) => handleDocsUpload(e.target.files, setEditStf)} />
                </label>
              </div>
              {(editStf.documents || []).length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {editStf.documents.map((doc) => (
                    <div key={doc.id} className="relative w-20 border rounded-lg bg-white p-1 text-center">
                      {isImageDoc(doc) ? (
                        <img src={getDocUrl(doc)} alt={doc.name} className="w-full h-12 object-cover rounded" />
                      ) : (
                        <div className="w-full h-12 flex items-center justify-center bg-slate-100 rounded"><FileText className="w-5 h-5 text-slate-500" /></div>
                      )}
                      <div className="text-[9px] truncate mt-0.5 text-slate-600">{doc.name}</div>
                      <button
                        type="button"
                        onClick={() => setEditStf((p) => ({ ...p, documents: p.documents.filter((d) => d.id !== doc.id) }))}
                        className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-rose-600 text-white flex items-center justify-center text-[10px]"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditStf(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button><button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">Save Changes</button></div>
          </form>
        )}
      </Modal>

      {/* Edit Salary Slip Modal */}
      <Modal open={Boolean(editSlip)} onClose={() => setEditSlip(null)} title={`Edit Salary Slip — ${editSlip?.staffName || ''}`} maxWidth="max-w-md">
        {editSlip && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await updatePayroll({
                  id: editSlip.id,
                  basicSalary: Number(editSlip.basicSalary),
                  allowances: Number(editSlip.allowances || 0),
                  bonus: Number(editSlip.bonus || 0),
                  deductions: Number(editSlip.deductions || 0),
                  paymentMethod: editSlip.paymentMethod,
                  status: editSlip.status,
                  remarks: editSlip.remarks || '',
                }).unwrap();
                dispatch(pushToast({ message: `Salary slip updated for ${editSlip.staffName}.` }));
                setEditSlip(null);
              } catch (err) {
                dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not update slip.' }));
              }
            }}
            className="space-y-3 text-xs"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Basic Salary (Rs.)</label>
                <input type="number" min={0} required value={editSlip.basicSalary} onChange={(e) => setEditSlip({ ...editSlip, basicSalary: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Allowances (Rs.)</label>
                <input type="number" min={0} value={editSlip.allowances || 0} onChange={(e) => setEditSlip({ ...editSlip, allowances: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Bonus (Rs.)</label>
                <input type="number" min={0} value={editSlip.bonus || 0} onChange={(e) => setEditSlip({ ...editSlip, bonus: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Deductions (Rs.)</label>
                <input type="number" min={0} value={editSlip.deductions || 0} onChange={(e) => setEditSlip({ ...editSlip, deductions: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Payment Method</label>
                <select value={editSlip.paymentMethod} onChange={(e) => setEditSlip({ ...editSlip, paymentMethod: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                  {PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Salary Status</label>
                <select value={editSlip.status} onChange={(e) => setEditSlip({ ...editSlip, status: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                  <option value="Pending">Pending</option>
                  <option value="Paid">Paid</option>
                  <option value="Delivered">Delivered</option>
                  <option value="On Hold">On Hold</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Remarks / Delivery Note</label>
              <input type="text" value={editSlip.remarks || ''} onChange={(e) => setEditSlip({ ...editSlip, remarks: e.target.value })} placeholder="e.g. Bank ref or cash handed over" className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div className="p-2.5 bg-slate-50 rounded-lg flex justify-between font-bold">
              <span>Net Payable:</span>
              <span className="text-primary-700">
                {formatPKR(Math.max(0, Number(editSlip.basicSalary || 0) + Number(editSlip.allowances || 0) + Number(editSlip.bonus || 0) - Number(editSlip.deductions || 0)))}
              </span>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditSlip(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" disabled={updatingSlip} className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">
                {updatingSlip ? 'Saving...' : 'Save Slip'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Printable Salary Slip */}
      <Modal open={Boolean(salarySlip)} onClose={() => setSalarySlip(null)} title="Official Salary Slip" maxWidth="max-w-md" printable>
        {salarySlip && (
          <div className="space-y-4 text-xs">
            <div className="print-sheet border p-5 rounded-lg space-y-2.5">
              <div className="text-center border-b pb-2">
                <h4 className="font-bold text-sm">{school?.schoolName || 'My School'}</h4>
                <p className="text-[11px] text-slate-500">Salary Slip — Month: {salarySlip.month}</p>
              </div>
              <div className="flex justify-between"><span>Employee: <strong>{salarySlip.staffName}</strong></span><span className="font-mono">{salarySlip.employeeCode}</span></div>
              <div className="flex justify-between"><span>Basic Salary:</span><span>{formatPKR(salarySlip.basicSalary)}</span></div>
              <div className="flex justify-between"><span>Allowances:</span><span>{formatPKR(salarySlip.allowances)}</span></div>
              <div className="flex justify-between"><span>Deductions:</span><span>{formatPKR(salarySlip.deductions)}</span></div>
              <div className="p-2.5 bg-emerald-50 rounded flex justify-between font-bold text-sm"><span>Net Salary ({salarySlip.paymentMethod} · {salarySlip.status})</span><span>{formatPKR(salarySlip.netSalary)}</span></div>
                {(salarySlip.paidAt || salarySlip.paidDate) && <div className="text-[11px] text-slate-500 text-right">Received: <span className="font-mono font-semibold text-slate-700">{salarySlip.paidAt || salarySlip.paidDate}</span></div>}
            </div>
            <div className="flex justify-end no-print"><button onClick={() => window.print()} className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">Print Salary Slip</button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}
