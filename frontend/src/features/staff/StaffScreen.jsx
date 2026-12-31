import { useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  Briefcase, Camera, CheckCheck, Edit, Eye, FileText, GraduationCap,
  KeyRound, Plus, Printer, SlidersHorizontal, Upload, Users, Wallet,
} from 'lucide-react';
import {
  useGetStaffQuery, useCreateStaffMutation, useUpdateStaffMutation, useGetSubjectsQuery,
  useGetPayrollQuery, useGeneratePayrollMutation, useUpdatePayrollMutation, useBulkUpdatePayrollStatusMutation, useGetSettingsQuery,
  useUploadFileMutation, useUploadFilesMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import SearchInput from '../../components/ui/SearchInput.jsx';
import { calculateAgeFromDob, compressImageFile, formatCNICInput, formatPakPhoneInput, formatPKR, getDocUrl, isImageDoc, karachiToday, karachiMonth, PAY_METHODS } from '../../utils/pkHelpers.js';

export default function StaffScreen() {
  const dispatch = useDispatch();
  const { isAdmin, isPrincipalOrAdmin, isOfficeStaff, isTeacher } = useAuth();
  const canManageStaff = isPrincipalOrAdmin || isOfficeStaff;
  const [tab, setTab] = useState(isTeacher ? 'payroll' : 'directory');
  const [showFilters, setShowFilters] = useState(false);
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
      <div className="space-y-4 sm:space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight truncate">My Salary &amp; Payslips</h1>
            <p className="text-xs text-slate-500 mt-0.5 hidden sm:block">View your monthly salary package and print official salary slips</p>
          </div>
        </div>

        {myProfile && (
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a6560] via-[#0d8a8e] to-[#0a7a7e] text-white shadow-lg">
            <div className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full bg-white/8 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-20 -left-16 w-64 h-64 rounded-full bg-teal-200/8 blur-3xl" />
            <div className="relative px-4 pt-4 pb-3 sm:px-5 sm:pt-5">
              <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest uppercase text-white/60 mb-1">Gross Monthly Salary</p>
              <p className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums leading-none">{formatPKR(myGross)}</p>
              <p className="text-[10px] text-white/60 mt-1.5 font-mono">{myProfile.employeeCode}</p>
            </div>
            <div className="relative mx-4 sm:mx-5 border-t border-white/10" />
            <div className="relative grid grid-cols-3 divide-x divide-white/10">
              <div className="px-3 py-3 sm:px-4 sm:py-4">
                <p className="text-[9px] sm:text-[10px] font-semibold text-white/60 uppercase tracking-wide mb-1">Basic</p>
                <p className="text-xs sm:text-sm font-bold tabular-nums text-white truncate">{formatPKR(myProfile.basicSalary)}</p>
              </div>
              <div className="px-3 py-3 sm:px-4 sm:py-4">
                <p className="text-[9px] sm:text-[10px] font-semibold text-white/60 uppercase tracking-wide mb-1">Allowances</p>
                <p className="text-xs sm:text-sm font-bold tabular-nums text-white truncate">{formatPKR(myProfile.allowances)}</p>
              </div>
              <div className="px-3 py-3 sm:px-4 sm:py-4">
                <p className="text-[9px] sm:text-[10px] font-semibold text-white/60 uppercase tracking-wide mb-1">Slips</p>
                <p className="text-xs sm:text-sm font-bold tabular-nums text-white truncate">{payrolls.length}</p>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Salary Slip Cards */}
        <div className="sm:hidden rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden divide-y divide-slate-100">
          <div className="px-4 py-3 bg-slate-50/80 text-xs font-bold text-slate-700">My Monthly Salary Slips</div>
          {payrolls.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">No salary slips have been issued yet.</div>
          ) : payrolls.map((p) => (
            <div key={p.id} className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-bold font-mono text-slate-900">{p.month}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{p.paymentMethod} · {p.paidAt || p.paidDate || 'Not received'}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-black text-slate-900 tabular-nums">{formatPKR(p.netSalary)}</p>
                  <div className="mt-1"><Badge label={p.status} /></div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                <span>Basic {formatPKR(p.basicSalary)}{p.allowances > 0 ? ` · +${formatPKR(p.allowances)}` : ''}{p.deductions > 0 ? ` · -${formatPKR(p.deductions)}` : ''}</span>
                <button type="button" onClick={() => setSalarySlip(p)} className="px-2.5 py-1 bg-primary-50 text-primary-700 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer">
                  <Printer className="w-3 h-3" /> Slip
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Salary Slip Table */}
        <div className="hidden sm:block bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden text-xs">
          <div className="px-4 py-3.5 border-b border-slate-100 font-bold text-slate-800">My Monthly Salary Slips</div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">
                  <th className="py-3 px-4">Month</th>
                  <th className="py-3 px-4">Basic</th>
                  <th className="py-3 px-4">Allowances</th>
                  <th className="py-3 px-4">Deductions</th>
                  <th className="py-3 px-4 text-right">Net Salary</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Received</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Slip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payrolls.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold whitespace-nowrap">{p.month}</td>
                    <td className="py-3 px-4 tabular-nums whitespace-nowrap">{formatPKR(p.basicSalary)}</td>
                    <td className="py-3 px-4 tabular-nums whitespace-nowrap">{formatPKR(p.allowances)}</td>
                    <td className="py-3 px-4 text-rose-600 tabular-nums whitespace-nowrap">{p.deductions > 0 ? `-${formatPKR(p.deductions)}` : '—'}</td>
                    <td className="py-3 px-4 font-bold text-slate-900 text-right tabular-nums whitespace-nowrap">{formatPKR(p.netSalary)}</td>
                    <td className="py-3 px-4 whitespace-nowrap">{p.paymentMethod}</td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 whitespace-nowrap">{p.paidAt || p.paidDate || '—'}</td>
                    <td className="py-3 px-4 whitespace-nowrap"><Badge label={p.status} /></td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button type="button" onClick={() => setSalarySlip(p)} className="text-primary-700 hover:underline inline-flex items-center gap-1 font-semibold cursor-pointer">
                        <Printer className="w-3.5 h-3.5" /> Slip
                      </button>
                    </td>
                  </tr>
                ))}
                {payrolls.length === 0 && (
                  <tr><td colSpan={9} className="py-10 text-center text-slate-400">No salary slips have been issued yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <Modal open={Boolean(salarySlip)} onClose={() => setSalarySlip(null)} title="Official Salary Slip" maxWidth="max-w-md" printable>
          {salarySlip && (
            <div className="space-y-4 text-xs">
              <div className="print-sheet border p-5 rounded-xl space-y-2.5">
                <div className="text-center border-b pb-2">
                  <h4 className="font-bold text-sm">{school?.schoolName || 'My School'}</h4>
                  <p className="text-[11px] text-slate-500">Salary Slip — Month: {salarySlip.month}</p>
                </div>
                <div className="flex justify-between"><span>Employee: <strong>{salarySlip.staffName}</strong></span><span className="font-mono">{salarySlip.employeeCode}</span></div>
                <div className="flex justify-between"><span>Basic Salary:</span><span className="tabular-nums">{formatPKR(salarySlip.basicSalary)}</span></div>
                <div className="flex justify-between"><span>Allowances:</span><span className="tabular-nums">{formatPKR(salarySlip.allowances)}</span></div>
                <div className="flex justify-between"><span>Deductions:</span><span className="tabular-nums">{formatPKR(salarySlip.deductions)}</span></div>
                <div className="p-2.5 bg-emerald-50 rounded-lg flex justify-between font-bold text-sm"><span>Net Salary ({salarySlip.paymentMethod} · {salarySlip.status})</span><span className="tabular-nums">{formatPKR(salarySlip.netSalary)}</span></div>
                {(salarySlip.paidAt || salarySlip.paidDate) && <div className="text-[11px] text-slate-500 text-right">Received: <span className="font-mono font-semibold text-slate-700">{salarySlip.paidAt || salarySlip.paidDate}</span></div>}
              </div>
              <div className="flex justify-end no-print"><button type="button" onClick={() => window.print()} className="h-9 px-4 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold cursor-pointer">Print Salary Slip</button></div>
            </div>
          )}
        </Modal>
      </div>
    );
  }

  const teacherCount = activeStaff.filter((s) => s.isTeacher).length;
  const supportCount = activeStaff.length - teacherCount;
  const activeFilterCount = tab === 'directory'
    ? (search.trim() ? 1 : 0) + (facultyFilter !== 'all' ? 1 : 0) + (statusFilter ? 1 : 0)
    : (search.trim() ? 1 : 0) + (payrollStatusFilter ? 1 : 0);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* ── Header ── */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight truncate">Staff &amp; Payroll</h1>
          <p className="text-xs text-slate-500 mt-0.5 hidden sm:block">Employees, teacher salaries, portal logins &amp; monthly slips</p>
        </div>
        {canManageStaff && (
          <button
            type="button"
            onClick={() => setStfModal(true)}
            className="h-9 px-3 sm:px-4 bg-primary-600 hover:bg-primary-700 active:bg-primary-800 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Staff</span>
          </button>
        )}
      </div>

      {/* ── Hero KPI Card ── */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a6560] via-[#0d8a8e] to-[#0a7a7e] text-white shadow-lg no-print">
        <div className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full bg-white/8 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-16 w-64 h-64 rounded-full bg-teal-200/8 blur-3xl" />

        <div className="relative px-4 pt-4 pb-3 sm:px-5 sm:pt-5">
          <div className="flex items-center gap-1.5 mb-1">
            <Wallet className="w-3.5 h-3.5 text-white/60" />
            <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest uppercase text-white/60">Monthly Salary Budget</p>
          </div>
          <p className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums leading-none">
            {formatPKR(monthlyLiability)}
          </p>
          <p className="text-[10px] text-white/50 mt-1 hidden sm:block">Combined basic &amp; allowances for {activeStaff.length} active staff</p>
        </div>

        <div className="relative mx-3.5 sm:mx-5 border-t border-white/10" />

        <div className="relative grid grid-cols-3 divide-x divide-white/10">
          <button
            type="button"
            onClick={() => { setTab('directory'); setFacultyFilter('all'); setStatusFilter('Active'); }}
            className="text-left px-3 py-2 sm:px-4 sm:py-3.5 hover:bg-white/5 active:bg-white/10 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-1 mb-0.5">
              <span className="w-4 h-4 rounded-full bg-emerald-400/20 flex items-center justify-center shrink-0">
                <Users className="w-2.5 h-2.5 text-emerald-300" />
              </span>
              <span className="text-[9px] sm:text-[10px] font-semibold text-white/60 uppercase tracking-wide truncate">Active</span>
            </div>
            <p className="text-sm sm:text-lg font-bold tabular-nums text-white">{activeStaff.length}</p>
          </button>

          <button
            type="button"
            onClick={() => { setTab('directory'); setFacultyFilter('teachers'); setStatusFilter('Active'); }}
            className="text-left px-3 py-2 sm:px-4 sm:py-3.5 hover:bg-white/5 active:bg-white/10 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-1 mb-0.5">
              <span className="w-4 h-4 rounded-full bg-sky-400/20 flex items-center justify-center shrink-0">
                <GraduationCap className="w-2.5 h-2.5 text-sky-300" />
              </span>
              <span className="text-[9px] sm:text-[10px] font-semibold text-white/60 uppercase tracking-wide truncate">Teachers</span>
            </div>
            <p className="text-sm sm:text-lg font-bold tabular-nums text-white">{teacherCount}</p>
          </button>

          <button
            type="button"
            onClick={() => { setTab('directory'); setFacultyFilter('nonteachers'); setStatusFilter('Active'); }}
            className="text-left px-3 py-2 sm:px-4 sm:py-3.5 hover:bg-white/5 active:bg-white/10 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-1 mb-0.5">
              <span className="w-4 h-4 rounded-full bg-amber-400/20 flex items-center justify-center shrink-0">
                <Briefcase className="w-2.5 h-2.5 text-amber-300" />
              </span>
              <span className="text-[9px] sm:text-[10px] font-semibold text-white/60 uppercase tracking-wide truncate">Support</span>
            </div>
            <p className="text-sm sm:text-lg font-bold tabular-nums text-white">{supportCount}</p>
          </button>
        </div>
      </div>

      {/* ── Tabs + Filter Toggle ── */}
      <div className="flex items-center gap-2 no-print">
        <div className="flex gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 flex-1 sm:flex-none min-w-0">
          {[
            { id: 'directory', label: 'Staff & Salaries', count: staff.length, Icon: Users },
            { id: 'payroll', label: 'Payroll & Slips', count: payrolls.length, Icon: FileText },
          ].map(({ id, label, count, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex-1 sm:flex-none px-2.5 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${tab === id
                ? 'bg-white text-primary-700 shadow-sm ring-1 ring-black/5'
                : 'text-slate-500 hover:text-slate-800'
                }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{label}</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none tabular-nums hidden sm:inline ${tab === id ? 'bg-primary-100 text-primary-700' : 'bg-slate-200 text-slate-500'
                }`}>{count}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          aria-expanded={showFilters}
          title="Search & Filters"
          className={`relative h-[42px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all shrink-0 sm:ml-auto ${showFilters || activeFilterCount > 0
            ? 'bg-primary-600 text-white border-primary-600 shadow-sm'
            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 shadow-sm'
            }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Filters</span>
          {activeFilterCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none bg-white/25 text-white tabular-nums">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {tab === 'directory' && (
        <div className="space-y-3">
          {/* Expandable Filters */}
          {showFilters && (
            <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 text-xs shadow-sm no-print">
              <SearchInput
                className="col-span-2"
                placeholder="Search name, code, designation, phone..."
                value={search}
                onChange={setSearch}
              />
              <select value={facultyFilter} onChange={(e) => setFacultyFilter(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-primary-400">
                <option value="all">All Staff</option>
                <option value="teachers">Teachers</option>
                <option value="nonteachers">Support Staff</option>
              </select>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-primary-400">
                <option value="">All Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          )}

          {/* Mobile Staff Cards */}
          <div className="sm:hidden rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden divide-y divide-slate-100">
            {filteredStaff.length === 0 ? (
              <div className="py-12 flex flex-col items-center gap-3 text-center px-4">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center">
                  <Users className="w-6 h-6 text-slate-400" />
                </div>
                <p className="text-sm font-medium text-slate-500">No matching staff found</p>
              </div>
            ) : filteredStaff.map((s) => {
              const gross = Number(s.basicSalary || 0) + Number(s.allowances || 0);
              return (
                <div
                  key={s.id}
                  onClick={() => setViewStf(s)}
                  className="p-4 active:bg-slate-50 transition-colors cursor-pointer space-y-2.5"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full bg-primary-50 border border-primary-200 text-primary-700 font-bold text-sm flex items-center justify-center overflow-hidden shrink-0">
                      {s.photoUrl ? (
                        <img src={s.photoUrl} alt={s.name} className="w-full h-full object-cover" />
                      ) : (
                        (s.name || 'E').charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-bold text-slate-900 truncate">{s.name}</p>
                        <span className="text-[10px] font-mono font-semibold text-primary-700 bg-primary-50 px-1.5 py-0.5 rounded shrink-0">{s.employeeCode}</span>
                      </div>
                      <p className="text-xs text-slate-500 truncate mt-0.5">{s.designation}</p>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">{s.email || s.phone}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-black text-slate-900 tabular-nums">{formatPKR(gross)}</p>
                      <div className="mt-1"><Badge label={s.status} /></div>
                    </div>
                  </div>
                  <div
                    className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100"
                    onClick={(ev) => ev.stopPropagation()}
                  >
                    <span className="text-[10px] text-slate-400 tabular-nums">
                      Basic {formatPKR(s.basicSalary)}{Number(s.allowances) > 0 ? ` · +${formatPKR(s.allowances)}` : ''}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setViewStf(s)}
                        className="w-8 h-8 rounded-lg text-slate-500 hover:text-primary-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer transition-colors"
                        title="View Details"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {canManageStaff && (
                        <button
                          type="button"
                          onClick={() => setEditStf({ ...s })}
                          className="w-8 h-8 rounded-lg text-slate-500 hover:text-primary-700 hover:bg-primary-50 flex items-center justify-center cursor-pointer transition-colors"
                          title="Edit Staff"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Staff Table */}
          <div className="hidden sm:block bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden text-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">
                    <th className="py-3.5 px-4">Code</th>
                    <th className="py-3.5 px-4">Name &amp; Login</th>
                    <th className="py-3.5 px-4">Designation</th>
                    <th className="py-3.5 px-4 text-right">Basic</th>
                    <th className="py-3.5 px-4 text-right">Allowances</th>
                    <th className="py-3.5 px-4 text-right">Gross Salary</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStaff.length === 0 ? (
                    <tr><td colSpan={8} className="py-10 text-center text-slate-400 text-sm">No matching staff found.</td></tr>
                  ) : filteredStaff.map((s) => (
                    <tr key={s.id} onClick={() => setViewStf(s)} className="hover:bg-slate-50/70 transition-colors cursor-pointer">
                      <td className="py-3.5 px-4 font-mono font-semibold text-primary-700 whitespace-nowrap">{s.employeeCode}</td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5 text-left">
                          <div className="w-8 h-8 rounded-full bg-primary-50 border border-primary-200 text-primary-700 font-bold text-[11px] flex items-center justify-center overflow-hidden shrink-0">
                            {s.photoUrl ? (
                              <img src={s.photoUrl} alt={s.name} className="w-full h-full object-cover" />
                            ) : (
                              (s.name || 'E').charAt(0).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">{s.name}</div>
                            <div className="text-[11px] text-slate-400 truncate">{s.email || s.phone}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{s.designation}</td>
                      <td className="py-3.5 px-4 text-right tabular-nums whitespace-nowrap">{formatPKR(s.basicSalary)}</td>
                      <td className="py-3.5 px-4 text-right tabular-nums whitespace-nowrap text-slate-600">{formatPKR(s.allowances)}</td>
                      <td className="py-3.5 px-4 text-right font-bold tabular-nums whitespace-nowrap text-slate-900">{formatPKR(Number(s.basicSalary) + Number(s.allowances || 0))}</td>
                      <td className="py-3.5 px-4 whitespace-nowrap"><Badge label={s.status} /></td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap" onClick={(ev) => ev.stopPropagation()}>
                        <div className="inline-flex items-center gap-0.5">
                          <button type="button" onClick={() => setViewStf(s)} title="View Details" className="w-8 h-8 rounded-lg text-slate-400 hover:text-primary-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer transition-colors"><Eye className="w-4 h-4" /></button>
                          {canManageStaff && (
                            <button type="button" onClick={() => setEditStf({ ...s })} title="Edit Staff" className="w-8 h-8 rounded-lg text-slate-400 hover:text-primary-700 hover:bg-primary-50 flex items-center justify-center cursor-pointer transition-colors"><Edit className="w-4 h-4" /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'payroll' && (prRes?.onLeaveHeld || []).length > 0 && (
        <div className="bg-amber-50/90 border border-amber-200 rounded-2xl p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div>
              <div className="font-bold text-amber-900">Staff on Leave — Salary Slips Held ({prRes.onLeaveHeld.length})</div>
              <div className="text-[11px] text-amber-800">Auto-payroll skips staff on approved leave. You can release a slip manually if needed.</div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {prRes.onLeaveHeld.map((h) => (
              <div key={h.staffId} className="bg-white border border-amber-200 rounded-xl p-3 flex items-center justify-between gap-2">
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
                      } catch { }
                    }}
                    className="px-2.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer transition-colors"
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
        <div className="space-y-3 text-xs">
          {/* Compact Month + Run Payroll Bar */}
          <div className="bg-white border border-slate-200 p-2.5 sm:px-3.5 sm:py-3 rounded-2xl shadow-sm flex items-center gap-2 sm:gap-3">
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              aria-label="Payroll Month"
              className="flex-1 sm:flex-none sm:w-44 h-9 px-3 border border-slate-200 rounded-xl bg-slate-50/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-400 font-semibold text-slate-700"
            />
            <span className="hidden md:inline text-[11px] text-slate-400 truncate">
              {payMethod} · {initPayrollStatus === 'Paid' ? 'Starts Paid' : 'Starts Pending'}
            </span>
            <button
              type="button"
              onClick={async () => {
                try {
                  const r = await generatePayroll({ month, paymentMethod: payMethod, status: initPayrollStatus }).unwrap();
                  dispatch(pushToast({ message: `Generated ${r.data.created} salary record(s) for ${month} (${initPayrollStatus}).` }));
                } catch { }
              }}
              className="h-9 px-3.5 sm:px-4 sm:ml-auto bg-primary-600 hover:bg-primary-700 active:bg-primary-800 text-white font-semibold rounded-xl shadow-sm cursor-pointer transition-colors inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Run Payroll</span>
            </button>
          </div>

          {/* Expandable Search & Payroll Defaults */}
          {showFilters && (
            <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 shadow-sm no-print">
              <SearchInput
                className="col-span-2"
                placeholder="Search employee name or code..."
                value={search}
                onChange={setSearch}
              />
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                aria-label="Default Payment Method"
                className="px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-primary-400"
              >
                {PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <select
                value={initPayrollStatus}
                onChange={(e) => setInitPayrollStatus(e.target.value)}
                aria-label="Initial Payroll Status"
                className="px-3 py-2 border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-primary-400"
              >
                <option value="Pending">Start Pending</option>
                <option value="Paid">Start Paid</option>
              </select>
            </div>
          )}

          {/* Status Filter + Bulk Actions — single compact row on mobile, zero scrollbar */}
          {payrolls.length > 0 && (
            <div className="flex items-center justify-between gap-2">
              {/* Mobile: compact status dropdown */}
              <select
                value={payrollStatusFilter}
                onChange={(e) => setPayrollStatusFilter(e.target.value)}
                aria-label="Filter payroll status"
                className="sm:hidden flex-1 min-w-0 h-9 px-2.5 border border-slate-200 rounded-xl bg-white text-xs font-semibold text-slate-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary-400"
              >
                <option value="">All ({payrolls.length})</option>
                {['Pending', 'Paid', 'Delivered', 'On Hold'].map((st) => (
                  <option key={st} value={st}>
                    {st} ({payrolls.filter((p) => p.status === st).length})
                  </option>
                ))}
              </select>

              {/* Desktop: crisp wrapping status pills */}
              <div className="hidden sm:flex flex-wrap items-center gap-1.5">
                {['', 'Pending', 'Paid', 'Delivered', 'On Hold'].map((st) => {
                  const cnt = st ? payrolls.filter((p) => p.status === st).length : payrolls.length;
                  return (
                    <button
                      key={st || 'ALL'}
                      type="button"
                      onClick={() => setPayrollStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-xl font-semibold transition-colors cursor-pointer whitespace-nowrap border ${
                        payrollStatusFilter === st
                          ? 'bg-primary-600 text-white border-primary-600 shadow-sm'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {st || 'All'} <span className={payrollStatusFilter === st ? 'text-white/80' : 'text-slate-400'}>({cnt})</span>
                    </button>
                  );
                })}
              </div>

              {isPrincipalOrAdmin && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const r = await bulkUpdatePayrollStatus({ month, status: 'Paid' }).unwrap();
                        dispatch(pushToast({ message: `Marked ${r.data.updated} slip(s) as Paid.` }));
                      } catch { }
                    }}
                    title="Mark All Paid"
                    className="h-9 px-2.5 sm:px-3 rounded-xl bg-primary-50 text-primary-700 border border-primary-200 hover:bg-primary-100 font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                    <span className="sm:hidden">Paid</span>
                    <span className="hidden sm:inline">Mark All Paid</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const r = await bulkUpdatePayrollStatus({ month, status: 'Delivered' }).unwrap();
                        dispatch(pushToast({ message: `Marked ${r.data.updated} slip(s) as Delivered.` }));
                      } catch { }
                    }}
                    title="Mark All Delivered"
                    className="h-9 px-2.5 sm:px-3 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                    <span className="sm:hidden">Delivered</span>
                    <span className="hidden sm:inline">Mark All Delivered</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Mobile Payroll Cards */}
          <div className="sm:hidden rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden divide-y divide-slate-100">
            {filteredPayrolls.length === 0 ? (
              <div className="py-10 px-4 text-center text-slate-400">No payroll records found for {month}. Click &quot;Run Payroll&quot; above.</div>
            ) : filteredPayrolls.map((p) => (
              <div key={p.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-bold text-slate-900 capitalize truncate">{p.staffName}</p>
                      <span className="text-[10px] font-mono font-semibold text-primary-700 bg-primary-50 px-1.5 py-0.5 rounded shrink-0">{p.employeeCode}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">{p.paymentMethod} · {p.paidAt || p.paidDate || 'Not received'}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-black text-slate-900 tabular-nums">{formatPKR(p.netSalary)}</p>
                    <p className="text-[10px] text-slate-400 tabular-nums mt-0.5">
                      Basic {formatPKR(p.basicSalary)}{p.deductions > 0 ? ` · -${formatPKR(p.deductions)}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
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
                      className="h-8 px-2.5 border border-slate-200 rounded-lg bg-white text-[11px] font-semibold"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Paid">Paid</option>
                      <option value="Delivered">Delivered</option>
                      <option value="On Hold">On Hold</option>
                    </select>
                  ) : (
                    <Badge label={p.status} />
                  )}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isPrincipalOrAdmin && (
                      <button type="button" onClick={() => setEditSlip({ ...p })} className="w-8 h-8 rounded-lg text-slate-500 hover:text-primary-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer" title="Edit Salary Slip">
                        <Edit className="w-4 h-4" />
                      </button>
                    )}
                    <button type="button" onClick={() => setSalarySlip(p)} className="h-8 px-2.5 bg-primary-50 text-primary-700 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer">
                      <Printer className="w-3.5 h-3.5" /> Slip
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Payroll Table */}
          <div className="hidden sm:block bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto thin-scroll">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">
                    <th className="py-3.5 px-3">Code</th>
                    <th className="py-3.5 px-3">Employee</th>
                    <th className="py-3.5 px-3 text-right">Basic</th>
                    <th className="py-3.5 px-3 text-right">Allowances</th>
                    <th className="py-3.5 px-3 text-right">Deductions</th>
                    <th className="py-3.5 px-3 text-right">Net Salary</th>
                    <th className="py-3.5 px-3">Method</th>
                    <th className="py-3.5 px-3">Received</th>
                    <th className="py-3.5 px-3">Status</th>
                    <th className="py-3.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPayrolls.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3 font-mono text-[11px] whitespace-nowrap">{p.employeeCode}</td>
                      <td className="py-3 px-3 font-semibold max-w-[160px] truncate" title={p.staffName}>{p.staffName}</td>
                      <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">{formatPKR(p.basicSalary)}</td>
                      <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">{formatPKR(p.allowances)}</td>
                      <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap text-rose-600">{p.deductions > 0 ? `-${formatPKR(p.deductions)}` : '—'}</td>
                      <td className="py-3 px-3 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">{formatPKR(p.netSalary)}</td>
                      <td className="py-3 px-3 whitespace-nowrap">{p.paymentMethod}</td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">{p.paidAt || p.paidDate || '—'}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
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
                            className="px-2 py-1 border border-slate-200 rounded-lg bg-white text-[11px] font-semibold"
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
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {isPrincipalOrAdmin && (
                            <button type="button" onClick={() => setEditSlip({ ...p })} className="w-7 h-7 rounded-lg text-slate-400 hover:text-primary-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer" title="Edit Salary Slip">
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button type="button" onClick={() => setSalarySlip(p)} className="text-primary-700 hover:underline inline-flex items-center gap-1 font-semibold cursor-pointer">
                            <Printer className="w-3.5 h-3.5" /> Slip
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredPayrolls.length === 0 && <tr><td colSpan={10} className="py-10 text-center text-slate-400">No payroll records found for {month}. Click &quot;Run Payroll&quot; above.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Add Staff Modal (AdmissionScreen style) */}
      <Modal open={stfModal} onClose={() => setStfModal(false)} title="Add New Staff Member" maxWidth="max-w-2xl">
        {(() => {
          const inputCls = 'w-full px-3 py-2.5 sm:py-2 border border-slate-200 rounded-xl sm:rounded-lg bg-white text-slate-800 placeholder:text-slate-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-100 focus:outline-none transition-all';
          const labelCls = 'block text-[11px] font-semibold text-slate-600 mb-1';
          const reqStar = <span className="text-rose-500 ml-0.5">*</span>;
          const grossPreview = Number(stfForm.basicSalary || 0) + Number(stfForm.allowances || 0);

          return (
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
              className="space-y-4 text-xs max-h-[78vh] overflow-y-auto pr-0.5"
            >
              {/* Section 1: Staff & Role Details */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                <div className="flex items-center gap-2 px-4 py-2.5 bg-primary-50/70 border-b border-primary-100">
                  <span className="w-6 h-6 rounded-lg bg-primary-600 text-white flex items-center justify-center shrink-0">
                    <Briefcase className="w-3.5 h-3.5" />
                  </span>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-primary-900">Staff &amp; Role Details</h3>
                </div>

                <div className="p-4 space-y-3.5">
                  {/* Face Photo Row */}
                  <div className="flex items-center gap-3.5 p-3 bg-slate-50/80 border border-slate-200/80 rounded-xl">
                    <div className="w-14 h-14 rounded-2xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                      {stfForm.photoUrl ? (
                        <img src={stfForm.photoUrl} alt="Staff face" className="w-full h-full object-cover" />
                      ) : (
                        <Camera className="w-5 h-5 text-slate-400" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-slate-800">Profile Photo</p>
                      <p className="text-[10px] text-slate-400 mb-1.5">Passport-size JPG or PNG</p>
                      <div className="flex items-center gap-2">
                        <label className="h-7 px-2.5 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg font-semibold text-slate-700 cursor-pointer inline-flex items-center gap-1 transition-colors">
                          <Upload className="w-3 h-3" /> Choose
                          <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePhotoUpload(e.target.files?.[0], setStfForm)} />
                        </label>
                        {stfForm.photoUrl && (
                          <button type="button" onClick={() => setStfForm((p) => ({ ...p, photoUrl: '' }))} className="text-rose-600 hover:underline font-semibold cursor-pointer">
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Role Segmented Pills */}
                  <div>
                    <label className={labelCls}>Staff Role{reqStar}</label>
                    <div className={`grid gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 ${isAdmin ? 'grid-cols-3' : 'grid-cols-2'}`}>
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
                            className={`py-2 px-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                              active ? 'bg-primary-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {r.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {isAdmin && (
                      <div className="col-span-2 sm:col-span-1">
                        <label className={labelCls}>Employee ID (Optional)</label>
                        <input type="text" placeholder="Auto (EMP-XXX)" value={stfForm.employeeCode} onChange={(e) => setStfForm({ ...stfForm, employeeCode: e.target.value })} className={`${inputCls} font-mono`} />
                      </div>
                    )}
                    <div className={isAdmin ? 'col-span-2 sm:col-span-1' : 'col-span-2'}>
                      <label className={labelCls}>Full Name{reqStar}</label>
                      <input type="text" required placeholder="e.g., Ayesha Siddiqui" value={stfForm.name} onChange={(e) => setStfForm({ ...stfForm, name: e.target.value })} className={inputCls} />
                    </div>
                    {!stfForm.isTeacher && (
                      <div className="col-span-2 sm:col-span-1">
                        <label className={labelCls}>Designation{reqStar}</label>
                        <input type="text" required placeholder="e.g., Accounts Clerk" value={stfForm.designation} onChange={(e) => setStfForm({ ...stfForm, designation: e.target.value })} className={inputCls} />
                      </div>
                    )}
                    <div className={!stfForm.isTeacher ? 'col-span-2 sm:col-span-1' : 'col-span-2'}>
                      <label className={labelCls}>Qualification</label>
                      <input type="text" placeholder="e.g., M.Sc Physics, B.Ed" value={stfForm.qualification} onChange={(e) => setStfForm({ ...stfForm, qualification: e.target.value })} className={inputCls} />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label className={labelCls}>Gender{reqStar}</label>
                      <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
                        {['Male', 'Female'].map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setStfForm({ ...stfForm, gender: g })}
                            className={`py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                              stfForm.gender === g ? 'bg-primary-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="col-span-1">
                      <label className={labelCls}>Date of Birth</label>
                      <input
                        type="date"
                        max={karachiToday()}
                        value={stfForm.dob}
                        onChange={(e) => {
                          const dob = e.target.value;
                          setStfForm((p) => ({ ...p, dob, age: calculateAgeFromDob(dob) }));
                        }}
                        className={inputCls}
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-2">
                      <label className={labelCls}>Age (Years)</label>
                      <input type="number" min={18} max={90} placeholder="Auto from DOB" value={stfForm.age} onChange={(e) => setStfForm({ ...stfForm, age: e.target.value })} className={inputCls} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: Contact & Address */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                <div className="flex items-center gap-2 px-4 py-2.5 bg-sky-50/80 border-b border-sky-100">
                  <span className="w-6 h-6 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
                    <Users className="w-3.5 h-3.5" />
                  </span>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-sky-900">Contact &amp; Address</h3>
                </div>
                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Father Name</label>
                    <input type="text" placeholder="e.g., Muhammad Tariq" value={stfForm.fatherName} onChange={(e) => setStfForm({ ...stfForm, fatherName: e.target.value })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>CNIC</label>
                    <input type="text" inputMode="numeric" maxLength={15} placeholder="34201-1234567-1" value={stfForm.cnic} onChange={(e) => setStfForm({ ...stfForm, cnic: formatCNICInput(e.target.value) })} className={`${inputCls} font-mono`} />
                  </div>
                  <div>
                    <label className={labelCls}>Primary Phone / WhatsApp{reqStar}</label>
                    <input type="text" required inputMode="tel" maxLength={15} placeholder="+92 300 1234567" value={stfForm.phone} onChange={(e) => setStfForm({ ...stfForm, phone: formatPakPhoneInput(e.target.value) })} className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Emergency / Secondary Phone</label>
                    <input type="text" inputMode="tel" maxLength={15} placeholder="+92 321 7654321" value={stfForm.secondaryPhone} onChange={(e) => setStfForm({ ...stfForm, secondaryPhone: formatPakPhoneInput(e.target.value) })} className={inputCls} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelCls}>Home Address</label>
                    <input type="text" placeholder="House / Street / Mohalla / City" value={stfForm.address} onChange={(e) => setStfForm({ ...stfForm, address: e.target.value })} className={inputCls} />
                  </div>
                </div>
              </div>

              {/* Section 3: Salary & Portal Login */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                <div className="flex items-center gap-2 px-4 py-2.5 bg-emerald-50/80 border-b border-emerald-100">
                  <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Wallet className="w-3.5 h-3.5" />
                  </span>
                  <h3 className="text-[11px] font-bold uppercase tracking-wider text-emerald-900">Salary &amp; Portal Login</h3>
                </div>
                <div className="p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>Basic Salary (Rs.){reqStar}</label>
                      <input type="number" min={0} required placeholder="45000" value={stfForm.basicSalary} onChange={(e) => setStfForm({ ...stfForm, basicSalary: Number(e.target.value) })} className={`${inputCls} tabular-nums`} />
                    </div>
                    <div>
                      <label className={labelCls}>Allowances (Rs.)</label>
                      <input type="number" min={0} placeholder="5000" value={stfForm.allowances} onChange={(e) => setStfForm({ ...stfForm, allowances: Number(e.target.value) })} className={`${inputCls} tabular-nums`} />
                    </div>
                  </div>
                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100 text-[11px]">
                    <span className="text-emerald-800 font-medium">Gross Monthly Salary</span>
                    <span className="font-black text-emerald-800 font-mono text-sm tabular-nums">{formatPKR(grossPreview)}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className={labelCls}>Login Email (Auto if blank)</label>
                      <input type="email" placeholder="Auto from school domain" value={stfForm.email} onChange={(e) => setStfForm({ ...stfForm, email: e.target.value })} className={inputCls} />
                    </div>
                    <div>
                      <label className={labelCls}>Password (Auto if blank)</label>
                      <input type="text" placeholder="Default: Teacher@123 / Staff@123" value={stfForm.password} onChange={(e) => setStfForm({ ...stfForm, password: e.target.value })} className={inputCls} />
                    </div>
                  </div>
                  {stfForm.isTeacher && subjects.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-600">Assign Subjects</span>
                        <span className="text-[10px] font-semibold text-primary-700 bg-primary-50 px-2 py-0.5 rounded-full">
                          {stfForm.assignedSubjects.length} selected
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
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
                              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-primary-600 text-white border-primary-600 shadow-sm'
                                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-primary-400 hover:bg-white'
                              }`}
                            >
                              {sub.name} <span className={selected ? 'text-white/75' : 'text-slate-400'}>({sub.code})</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Section 4: Documents & Certificates */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 border-b border-slate-200/80">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-slate-700 text-white flex items-center justify-center shrink-0">
                      <FileText className="w-3.5 h-3.5" />
                    </span>
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 truncate">Documents &amp; Certificates</h3>
                  </div>
                  <label className="h-7 px-2.5 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg font-semibold text-slate-700 cursor-pointer inline-flex items-center gap-1 shrink-0 transition-colors">
                    <Upload className="w-3 h-3" /> Add
                    <input type="file" accept="image/*,.pdf" multiple className="hidden" onChange={(e) => handleDocsUpload(e.target.files, setStfForm)} />
                  </label>
                </div>
                <div className="p-4">
                  {(stfForm.documents || []).length === 0 ? (
                    <p className="text-[11px] text-slate-400 text-center py-2">Optional — upload CNIC, degrees, or experience letters (JPG, PNG, PDF).</p>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {stfForm.documents.map((doc) => (
                        <div key={doc.id} className="relative border border-slate-200 rounded-xl bg-slate-50 p-1.5 text-center">
                          {isImageDoc(doc) ? (
                            <img src={getDocUrl(doc)} alt={doc.name} className="w-full h-14 object-cover rounded-lg" />
                          ) : (
                            <div className="w-full h-14 flex items-center justify-center bg-slate-100 rounded-lg"><FileText className="w-5 h-5 text-slate-500" /></div>
                          )}
                          <div className="text-[9px] truncate mt-1 text-slate-600">{doc.name}</div>
                          <button
                            type="button"
                            onClick={() => setStfForm((p) => ({ ...p, documents: p.documents.filter((d) => d.id !== doc.id) }))}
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

              {/* Footer Actions */}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setStfModal(false)}
                  className="flex-1 sm:flex-none h-10 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingStaff}
                  className="flex-1 sm:flex-none h-10 px-5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold shadow-sm disabled:opacity-60 cursor-pointer transition-colors"
                >
                  {creatingStaff ? 'Creating…' : 'Save & Create Login'}
                </button>
              </div>
            </form>
          );
        })()}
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
      <Modal open={Boolean(viewStf)} onClose={() => setViewStf(null)} title="Staff Profile" maxWidth="max-w-lg">
        {viewStf && (() => {
          const grossSalary = Number(viewStf.basicSalary || 0) + Number(viewStf.allowances || 0);
          const infoRows = [
            ['Father Name', viewStf.fatherName || '—'],
            ['Portal Email', <span className="font-mono break-all">{viewStf.email || '—'}</span>],
            ['Primary Phone', <span className="font-mono whitespace-nowrap">{viewStf.phone || '—'}</span>],
            ...(viewStf.secondaryPhone ? [['Secondary Phone', <span className="font-mono whitespace-nowrap">{viewStf.secondaryPhone}</span>]] : []),
            ['CNIC', <span className="font-mono whitespace-nowrap">{viewStf.cnic || '—'}</span>],
            ['DOB / Age', `${viewStf.dob || '—'}${viewStf.age ? ` (${viewStf.age} yrs)` : ''}`],
            ['Gender', viewStf.gender || '—'],
            ['Qualification', viewStf.qualification || '—'],
            ['Joining Date', <span className="font-mono whitespace-nowrap">{viewStf.joiningDate || '—'}</span>],
            ['Address', viewStf.address || '—'],
          ];
          return (
            <div className="space-y-4 text-xs max-h-[78vh] overflow-y-auto pr-0.5">
              {/* Profile Header */}
              <div className="flex items-start gap-3.5">
                <div className="w-14 h-14 rounded-2xl bg-primary-50 border border-primary-200 text-primary-700 overflow-hidden flex items-center justify-center shrink-0">
                  {viewStf.photoUrl ? (
                    <img src={viewStf.photoUrl} alt={viewStf.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-xl font-black uppercase">{(viewStf.name || 'S')[0]}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-base font-bold text-slate-900 capitalize leading-tight">{viewStf.name}</h4>
                    <span className="text-[10px] font-mono font-semibold text-primary-700 bg-primary-50 border border-primary-100 px-1.5 py-0.5 rounded-md">{viewStf.employeeCode}</span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {viewStf.designation} · {viewStf.department || 'Academics'}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    <Badge label={viewStf.isTeacher ? 'Teaching Faculty' : 'Support Staff'} />
                    <Badge label={viewStf.status} />
                  </div>
                </div>
              </div>

              {/* Salary Summary Card */}
              <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50/70 border border-emerald-200/80 overflow-hidden">
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700/80">Gross Monthly Salary</p>
                    <p className="text-2xl font-black text-emerald-800 tabular-nums leading-tight mt-0.5">{formatPKR(grossSalary)}</p>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-emerald-100/80 text-emerald-700 flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                </div>
                <div className="grid grid-cols-2 divide-x divide-emerald-200/70 border-t border-emerald-200/70 bg-white/60">
                  <div className="px-4 py-2.5">
                    <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Basic Salary</p>
                    <p className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">{formatPKR(viewStf.basicSalary)}</p>
                  </div>
                  <div className="px-4 py-2.5">
                    <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide">Allowances</p>
                    <p className="text-sm font-bold text-primary-700 tabular-nums mt-0.5">{formatPKR(viewStf.allowances)}</p>
                  </div>
                </div>
              </div>

              {/* Personal & Contact Info */}
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-white">
                {infoRows.map(([label, val]) => (
                  <div key={label} className="px-4 py-2.5 flex items-start justify-between gap-4">
                    <span className="text-slate-400 font-medium shrink-0">{label}</span>
                    <span className="font-semibold text-slate-800 text-right">{val}</span>
                  </div>
                ))}
              </div>

              {/* Attached Documents */}
              {(viewStf.documents || []).length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-700">Attached Documents ({viewStf.documents.length})</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {viewStf.documents.map((doc) => (
                      <a key={doc.id} href={getDocUrl(doc)} target="_blank" rel="noreferrer" className="border border-slate-200 rounded-xl p-2 bg-slate-50 hover:bg-white hover:border-primary-300 text-center block transition-colors">
                        {isImageDoc(doc) ? (
                          <img src={getDocUrl(doc)} alt={doc.name} className="w-full h-16 object-cover rounded-lg" />
                        ) : (
                          <div className="w-full h-16 flex items-center justify-center bg-slate-100 rounded-lg"><FileText className="w-6 h-6 text-slate-500" /></div>
                        )}
                        <div className="text-[10px] truncate mt-1.5 text-slate-700 font-medium">{doc.name}</div>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Footer Actions */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setViewStf(null)}
                  className="flex-1 sm:flex-none h-10 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs cursor-pointer transition-colors"
                >
                  Close
                </button>
                {isPrincipalOrAdmin && (
                  <button
                    type="button"
                    onClick={() => { const target = viewStf; setViewStf(null); setEditStf({ ...target, documents: target.documents || [] }); }}
                    className="flex-1 sm:flex-none h-10 px-5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold text-xs inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition-colors"
                  >
                    <Edit className="w-3.5 h-3.5" /> Edit Profile
                  </button>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Edit Staff Modal */}
      <Modal open={Boolean(editStf)} onClose={() => setEditStf(null)} title="Edit Staff Profile & Salary" maxWidth="max-w-2xl">
        {editStf && (
          <form onSubmit={async (e) => { e.preventDefault(); try { await updateStaff(editStf).unwrap(); dispatch(pushToast({ message: 'Staff updated.' })); setEditStf(null); } catch { } }} className="space-y-3 text-xs max-h-[78vh] overflow-y-auto pr-1">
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
