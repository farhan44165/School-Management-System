import { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { CheckCircle2, Edit, Plus, Printer, RotateCcw, Search, Trash2, UserCheck } from 'lucide-react';
import {
  useGetFeeInvoicesQuery, useGetFeePaymentsQuery, useGetFeeStructuresQuery,
  useGenerateMonthlyInvoicesMutation, useCreateFeeInvoiceMutation, useUpdateFeeInvoiceMutation, useDeleteFeeInvoiceMutation, useCollectFeePaymentMutation,
  useRecordFeeRefundMutation, useUpdateFeeStructureMutation, useGetClassesQuery,
  useGetStudentsQuery, useGetSettingsQuery,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import SearchInput from '../../components/ui/SearchInput.jsx';
import { formatPKDate, formatPKR, karachiMonth, matchesSearch, PAY_METHODS } from '../../utils/pkHelpers.js';

const EMPTY = []; // stable reference so effects/memos don't re-run every render

export default function FeesScreen() {
  const dispatch = useDispatch();
  const { isPrincipalOrAdmin } = useAuth();
  const [tab, setTab] = useState('invoices');
  const [filters, setFilters] = useState({ search: '', status: '', classId: '', section: '', month: '' });
  const [bulkMonth, setBulkMonth] = useState(karachiMonth());

  // Smart Single Challan state
  const [singleModal, setSingleModal] = useState(false);
  const [challanClassId, setChallanClassId] = useState('');
  const [challanSection, setChallanSection] = useState('');
  const [challanSearch, setChallanSearch] = useState('');
  const [singleForm, setSingleForm] = useState({
    studentId: '', month: karachiMonth(), title: 'Monthly Tuition Fee', amount: 6000, discount: 0, arrears: 0,
  });

  const [payModal, setPayModal] = useState(null);
  const [payForm, setPayForm] = useState({ amount: '', method: 'Cash', referenceNo: '', notes: '' });
  const [refundModal, setRefundModal] = useState(null);
  const [refundForm, setRefundForm] = useState({ amount: '', reason: '' });
  const [receipt, setReceipt] = useState(null);
  const [challanView, setChallanView] = useState(null);
  const [editFs, setEditFs] = useState(null);
  const [editInv, setEditInv] = useState(null);

  const { data: invRes } = useGetFeeInvoicesQuery(filters);
  const { data: payRes } = useGetFeePaymentsQuery();
  const { data: strRes } = useGetFeeStructuresQuery();
  const { data: clsRes } = useGetClassesQuery();
  const { data: stdRes } = useGetStudentsQuery({ status: 'Active', limit: 1000 });
  const { data: setRes } = useGetSettingsQuery();

  const [generateMonthly] = useGenerateMonthlyInvoicesMutation();
  const [createInvoice, { isLoading: creatingInv }] = useCreateFeeInvoiceMutation();
  const [updateInvoice, { isLoading: updatingInv }] = useUpdateFeeInvoiceMutation();
  const [deleteInvoice] = useDeleteFeeInvoiceMutation();
  const [collectPayment] = useCollectFeePaymentMutation();
  const [recordRefund] = useRecordFeeRefundMutation();
  const [updateStructure] = useUpdateFeeStructureMutation();

  const invoices = invRes?.data || [];
  const classes = clsRes?.data || [];
  const structures = strRes?.data || [];
  const students = stdRes?.data || EMPTY;
  const school = setRes?.data?.settings;

  const filterClassObj = classes.find((c) => c.id === filters.classId);
  const challanClassObj = classes.find((c) => c.id === challanClassId);

  // Filter students strictly by selected Class + Section + Name/RollNo/Phone search
  const matchingChallanStudents = useMemo(() => {
    if (!challanClassId) return [];
    let list = students.filter((s) => s.classId === challanClassId);
    if (challanSection) list = list.filter((s) => s.section === challanSection);
    if (challanSearch.trim()) {
      list = list.filter((s) => matchesSearch(challanSearch, s.name, s.fatherName, s.admissionNo, s.phone));
    }
    return list;
  }, [students, challanClassId, challanSection, challanSearch]);

  const selectedChallanStudent = useMemo(
    () => students.find((s) => s.id === singleForm.studentId) || null,
    [students, singleForm.studentId]
  );

  const openSingleModal = () => {
    const defaultCls = classes[0];
    const defaultSec = defaultCls?.sections?.[0] || 'A';
    setChallanClassId(defaultCls?.id || '');
    setChallanSection(defaultSec);
    setChallanSearch('');
    const fs = structures.find((f) => f.classId === defaultCls?.id);
    setSingleForm({
      studentId: '',
      month: karachiMonth(),
      title: 'Monthly Tuition Fee',
      amount: fs?.tuitionFee || defaultCls?.monthlyFee || 6000,
      discount: 0,
      arrears: 0,
    });
    setSingleModal(true);
  };

  const selectStudentForChallan = (student) => {
    const fs = structures.find((f) => f.classId === student.classId);
    const cls = classes.find((c) => c.id === student.classId);
    setSingleForm((prev) => ({
      ...prev,
      studentId: student.id,
      amount: fs?.tuitionFee || cls?.monthlyFee || prev.amount,
      discount: Number(student.monthlyDiscount) || 0,
    }));
  };

  const handleCreateSingleChallan = async (e) => {
    e.preventDefault();
    if (!selectedChallanStudent) {
      return dispatch(pushToast({ type: 'error', message: 'Please select a student from the filtered class & section list.' }));
    }
    try {
      const res = await createInvoice({
        studentId: selectedChallanStudent.id,
        month: singleForm.month,
        discount: Number(singleForm.discount),
        arrears: Number(singleForm.arrears),
        items: [{ title: singleForm.title, amount: Number(singleForm.amount) }],
      }).unwrap();
      dispatch(pushToast({ message: `Fee Challan ${res.data.invoiceNo} generated for ${selectedChallanStudent.name}.` }));
      setSingleModal(false);
      setChallanView({
        ...res.data,
        studentName: selectedChallanStudent.name,
        admissionNo: selectedChallanStudent.admissionNo,
        fatherName: selectedChallanStudent.fatherName,
        phone: selectedChallanStudent.phone,
        address: selectedChallanStudent.address,
        className: selectedChallanStudent.className || challanClassObj?.name || '',
        section: selectedChallanStudent.section,
      });
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to create challan.' }));
    }
  };

  const totalBilled = invoices.reduce((s, i) => s + Number(i.totalAmount || 0), 0);
  const totalCollected = invoices.reduce((s, i) => s + Number(i.paidAmount || 0), 0);
  const totalBalance = invoices.reduce((s, i) => s + Number(i.balance || 0), 0);
  const pct = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;

  return (
    <div>
      <PageHeader
        title="Fee Management (PKR)"
        subtitle="Monthly challans auto-generate on the 1st of every month · Collect partial/full payments & print receipts"
        actions={
          <div className="flex flex-wrap lg:flex-nowrap items-center gap-2">
            <button
              type="button"
              onClick={openSingleModal}
              className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" /> Create Fee Challan
            </button>
            <div className="inline-flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 shrink-0">
              <input
                type="month"
                value={filters.month || bulkMonth}
                onChange={(e) => { setBulkMonth(e.target.value); setFilters((f) => ({ ...f, month: e.target.value })); }}
                className="text-xs outline-none bg-transparent w-[132px]"
                title="Filter & Generate by Month"
              />
              {filters.month && (
                <button type="button" onClick={() => setFilters((f) => ({ ...f, month: '' }))} className="text-[11px] font-semibold text-primary-700 hover:underline px-0.5 cursor-pointer">All</button>
              )}
            </div>
            <button
              type="button"
              onClick={async () => {
                try {
                  const r = await generateMonthly({ month: bulkMonth }).unwrap();
                  dispatch(pushToast({ message: `Generated ${r.data.generated} invoice(s) for ${bulkMonth}.` }));
                } catch (err) {
                  dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to generate challans.' }));
                }
              }}
              className="px-3 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" /> Generate Monthly Challans
            </button>
          </div>
        }
      />

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-5 text-xs no-print">
        <div className="bg-white border rounded-xl p-4"><div className="text-slate-500">Total Billed (Filtered)</div><div className="text-xl font-bold text-slate-900 mt-1">{formatPKR(totalBilled)}</div></div>
        <div className="bg-white border rounded-xl p-4"><div className="text-slate-500">Collected</div><div className="text-xl font-bold text-emerald-700 mt-1">{formatPKR(totalCollected)}</div></div>
        <div className="bg-white border rounded-xl p-4"><div className="text-slate-500">Outstanding Dues</div><div className="text-xl font-bold text-amber-700 mt-1">{formatPKR(totalBalance)}</div></div>
        <div className="bg-white border rounded-xl p-4"><div className="text-slate-500">Collection Rate</div><div className="text-xl font-bold text-primary-700 mt-1">{pct}%</div></div>
      </div>

      <div className="flex flex-wrap gap-2 mb-5 border-b pb-3 no-print">
        {[{ id: 'invoices', label: 'Fee Invoices & Challans' }, { id: 'payments', label: 'Payments & Refunds' }, { id: 'structures', label: 'Class Fee Structures' }].map((t) => (
          <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${tab === t.id ? 'bg-primary-600 text-white shadow-sm' : 'bg-white border text-slate-600 hover:bg-slate-50'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'invoices' && (
        <div className="space-y-4">
          <div className="bg-white border rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input type="text" placeholder="Search invoice #, student, roll no..." value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} className="w-full pl-9 pr-3 py-2 border rounded-lg" />
            </div>
            <select value={filters.classId} onChange={(e) => setFilters({ ...filters, classId: e.target.value, section: '' })} className="px-3 py-2 border rounded-lg">
              <option value="">All Classes</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select
              value={filters.section}
              disabled={!filters.classId}
              onChange={(e) => setFilters({ ...filters, section: e.target.value })}
              className="px-3 py-2 border rounded-lg disabled:bg-slate-50 disabled:text-slate-400"
            >
              <option value="">{filters.classId ? 'All Sections' : 'Select Class First'}</option>
              {(filterClassObj?.sections || []).map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
            </select>
            <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} className="px-3 py-2 border rounded-lg">
              <option value="">All Statuses</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Partial">Partial</option>
              <option value="Paid">Paid</option>
            </select>
          </div>

          <div className="bg-white border rounded-xl shadow-sm overflow-x-auto lg:overflow-x-visible thin-scroll text-[11.5px]">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50 border-b text-slate-500 text-[10.5px] uppercase whitespace-nowrap">
                  <th className="py-2.5 px-2">Invoice</th>
                  <th className="py-2.5 px-2">Student</th>
                  <th className="py-2.5 px-2">Class</th>
                  <th className="py-2.5 px-2">Month</th>
                  <th className="py-2.5 px-2">Total</th>
                  <th className="py-2.5 px-2">Paid</th>
                  <th className="py-2.5 px-2">Balance</th>
                  <th className="py-2.5 px-2">Status</th>
                  <th className="py-2.5 px-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2 px-2 font-mono text-[10.5px] font-semibold whitespace-nowrap">{inv.invoiceNo}</td>
                    <td className="py-2 px-2 font-semibold text-slate-900 leading-tight">{inv.studentName}</td>
                    <td className="py-2 px-2 whitespace-nowrap text-[11px]">{inv.className}{inv.section ? ` (${inv.section})` : ''}</td>
                    <td className="py-2 px-2 whitespace-nowrap font-mono text-[10.5px]">{inv.month}</td>
                    <td className="py-2 px-2 whitespace-nowrap text-[11px]">{formatPKR(inv.totalAmount)}</td>
                    <td className="py-2 px-2 text-primary-700 font-medium whitespace-nowrap text-[11px]">{formatPKR(inv.paidAmount)}</td>
                    <td className="py-2 px-2 font-bold whitespace-nowrap text-[11px]">{formatPKR(inv.balance)}</td>
                    <td className="py-2 px-2 whitespace-nowrap"><Badge label={inv.status} /></td>
                    <td className="py-2 px-2 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button onClick={() => setChallanView(inv)} title="Print Challan" className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded"><Printer className="w-3.5 h-3.5" /></button>
                        <button
                          onClick={() => setEditInv({
                            ...inv,
                            items: (inv.items && inv.items.length) ? inv.items.map((it) => ({ ...it })) : [{ title: 'Monthly Tuition Fee', amount: inv.totalAmount }],
                          })}
                          title="Edit Challan"
                          className="p-1.5 bg-slate-100 hover:bg-emerald-50 text-primary-700 rounded"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        {inv.paidAmount === 0 && (
                          <button
                            onClick={async () => {
                              try {
                                await deleteInvoice(inv.id).unwrap();
                                dispatch(pushToast({ message: `Deleted challan ${inv.invoiceNo}.` }));
                              } catch (err) {
                                dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not delete challan.' }));
                              }
                            }}
                            title="Delete Unpaid Challan"
                            className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {inv.balance > 0 && <button onClick={() => { setPayModal(inv); setPayForm({ amount: inv.balance, method: 'Cash', referenceNo: '', notes: '' }); }} className="px-2 py-1 bg-primary-600 hover:bg-primary-700 text-white rounded font-semibold text-[10.5px]">Collect</button>}
                        {isPrincipalOrAdmin && inv.paidAmount > 0 && <button onClick={() => { setRefundModal(inv); setRefundForm({ amount: inv.paidAmount, reason: '' }); }} title="Refund Payment" className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded inline-flex items-center gap-0.5 text-[10.5px]"><RotateCcw className="w-3 h-3" /> Refund</button>}
                      </div>
                    </td>
                  </tr>
                ))}
                {invoices.length === 0 && (
                  <tr><td colSpan={9} className="py-8 text-center text-slate-400">No fee challans found for the selected filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'payments' && (
        <div className="bg-white border rounded-xl shadow-sm overflow-x-auto thin-scroll text-xs">
          <table className="w-full text-left">
            <thead><tr className="bg-slate-50 border-b text-slate-500 text-[11px] uppercase whitespace-nowrap"><th className="py-2.5 px-2.5">Receipt</th><th className="py-2.5 px-2.5">Type</th><th className="py-2.5 px-2.5">Student</th><th className="py-2.5 px-2.5">Amount</th><th className="py-2.5 px-2.5">Method</th><th className="py-2.5 px-2.5">Date</th><th className="py-2.5 px-2.5 text-right">Print</th></tr></thead>
            <tbody className="divide-y">
              {(payRes?.data || []).filter((p) => {
                if (filters.month && !(p.paymentDate || '').startsWith(filters.month)) return false;
                if (filters.search) {
                  const q = filters.search.toLowerCase().trim();
                  if (!p.receiptNo.toLowerCase().includes(q) && !(p.studentName || '').toLowerCase().includes(q) && !(p.admissionNo || '').toLowerCase().includes(q)) return false;
                }
                return true;
              }).map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 px-2.5 font-mono font-semibold whitespace-nowrap">{p.receiptNo}</td>
                  <td className="py-2.5 px-2.5"><Badge label={p.type} /></td>
                  <td className="py-2.5 px-2.5">{p.studentName} ({p.admissionNo})</td>
                  <td className={`py-2.5 px-2.5 font-bold ${p.amount < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{formatPKR(p.amount)}</td>
                  <td className="py-2.5 px-2.5">{p.method} {p.referenceNo ? `(${p.referenceNo})` : ''}</td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap">{formatPKDate(p.paymentDate)}</td>
                  <td className="py-2.5 px-2.5 text-right"><button onClick={() => setReceipt(p)} className="text-primary-700 hover:underline inline-flex items-center gap-1"><Printer className="w-3.5 h-3.5" /> Receipt</button></td>
                </tr>
              ))}
              {(payRes?.data || []).filter((p) => (!filters.month || (p.paymentDate || '').startsWith(filters.month))).length === 0 && (
                <tr><td colSpan={7} className="py-8 text-center text-slate-400">No payments or refunds recorded for {filters.month || 'the selected filter'}.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'structures' && (
        <div className="bg-white border rounded-xl shadow-sm overflow-x-auto thin-scroll text-xs">
          <table className="w-full text-left">
            <thead><tr className="bg-slate-50 border-b text-slate-500 text-[11px] uppercase whitespace-nowrap"><th className="py-2.5 px-2.5">Class</th><th className="py-2.5 px-2.5">Tuition</th><th className="py-2.5 px-2.5">Admission</th><th className="py-2.5 px-2.5">Exam</th><th className="py-2.5 px-2.5">Lab</th><th className="py-2.5 px-2.5">Sports</th>{isPrincipalOrAdmin && <th className="py-2.5 px-2.5 text-right">Edit</th>}</tr></thead>
            <tbody className="divide-y">
              {(strRes?.data || []).map((fs) => (
                <tr key={fs.id}>
                  <td className="py-2.5 px-2.5 font-semibold">{fs.className}</td>
                  <td className="py-2.5 px-2.5">{formatPKR(fs.tuitionFee)}</td>
                  <td className="py-2.5 px-2.5">{formatPKR(fs.admissionFee)}</td>
                  <td className="py-2.5 px-2.5">{formatPKR(fs.examFee)}</td>
                  <td className="py-2.5 px-2.5">{formatPKR(fs.labFee)}</td>
                  <td className="py-2.5 px-2.5">{formatPKR(fs.sportsFee)}</td>
                  {isPrincipalOrAdmin && (
                    <td className="py-2.5 px-2.5 text-right">
                      <button onClick={() => setEditFs({ ...fs })} className="px-2.5 py-1 bg-primary-50 text-primary-700 hover:bg-primary-100 border border-primary-200 rounded-lg font-semibold">Edit Fees</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Smart Single Fee Challan Modal (Compact 2-Column No-Scroll Layout) */}
      <Modal open={singleModal} onClose={() => setSingleModal(false)} title="Create Student Fee Challan" maxWidth="max-w-4xl">
        <form onSubmit={handleCreateSingleChallan} className="text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left Column: Class, Section, Search & Student Picker */}
            <div className="lg:col-span-6 space-y-3">
              <div className="grid grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">1. Class *</label>
                  <select
                    required
                    value={challanClassId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      const cls = classes.find((c) => c.id === nextId);
                      setChallanClassId(nextId);
                      setChallanSection(cls?.sections?.[0] || '');
                      setSingleForm((f) => ({ ...f, studentId: '' }));
                    }}
                    className="w-full px-2.5 py-2 border bg-white rounded-lg"
                  >
                    <option value="">Choose Class...</option>
                    {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">2. Section *</label>
                  <select
                    value={challanSection}
                    onChange={(e) => {
                      setChallanSection(e.target.value);
                      setSingleForm((f) => ({ ...f, studentId: '' }));
                    }}
                    className="w-full px-2.5 py-2 border bg-white rounded-lg"
                  >
                    <option value="">All Sections</option>
                    {(challanClassObj?.sections || ['A']).map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
                  </select>
                </div>
                <div className="col-span-2">
                  <SearchInput
                    value={challanSearch}
                    onChange={setChallanSearch}
                    placeholder="Search student name, roll no, or phone..."
                  />
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-500 uppercase mb-1.5">
                  Students in {challanClassObj?.name || 'Class'} {challanSection ? `— Sec ${challanSection}` : ''} ({matchingChallanStudents.length})
                </div>
                <div className="max-h-52 overflow-y-auto thin-scroll border border-slate-200 rounded-xl divide-y">
                  {matchingChallanStudents.map((s) => {
                    const isSelected = singleForm.studentId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => selectStudentForChallan(s)}
                        className={`w-full text-left px-3 py-2 flex items-center justify-between transition-colors ${isSelected ? 'bg-primary-50 border-l-4 border-primary-600' : 'hover:bg-slate-50'}`}
                      >
                        <div>
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                            {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-primary-600" />}
                            {s.name}
                            <span className="font-mono text-[11px] text-slate-500">({s.admissionNo})</span>
                          </div>
                          <div className="text-[11px] text-slate-500">Father: {s.fatherName} · Sec {s.section}</div>
                        </div>
                        <div className="font-mono text-[11px] text-slate-600">{s.phone}</div>
                      </button>
                    );
                  })}
                  {matchingChallanStudents.length === 0 && (
                    <div className="p-4 text-center text-slate-400">No active students found in this Class &amp; Section.</div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column: Selected Student + Fee Challan Fields */}
            <div className="lg:col-span-6 flex flex-col justify-between space-y-3">
              <div className="space-y-3">
                {selectedChallanStudent ? (
                  <div className="bg-primary-50/70 border border-primary-200 rounded-xl p-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-primary-900 flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-primary-700" />
                        {selectedChallanStudent.name} ({selectedChallanStudent.admissionNo})
                      </span>
                      <span className="px-2 py-0.5 bg-white border border-primary-200 rounded text-[11px] font-semibold text-primary-800">
                        {challanClassObj?.name} - Sec {selectedChallanStudent.section}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Father: <strong>{selectedChallanStudent.fatherName}</strong> · {selectedChallanStudent.phone}
                    </div>
                  </div>
                ) : (
                  <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3 text-[11px] text-amber-800">
                    Select a student from the list on the left to auto-fill their fee challan.
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Challan Month</label>
                    <input type="month" required value={singleForm.month} onChange={(e) => setSingleForm({ ...singleForm, month: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Fee Item Title</label>
                    <input type="text" required value={singleForm.title} onChange={(e) => setSingleForm({ ...singleForm, title: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div><label className="block text-[11px] font-semibold text-slate-600 mb-1">Amount (Rs.)</label><input type="number" required min={1} value={singleForm.amount} onChange={(e) => setSingleForm({ ...singleForm, amount: e.target.value })} className="w-full px-2.5 py-2 border rounded-lg" /></div>
                  <div><label className="block text-[11px] font-semibold text-slate-600 mb-1">Discount (Rs.)</label><input type="number" min={0} value={singleForm.discount} onChange={(e) => setSingleForm({ ...singleForm, discount: e.target.value })} className="w-full px-2.5 py-2 border rounded-lg" /></div>
                  <div><label className="block text-[11px] font-semibold text-slate-600 mb-1">Arrears (Rs.)</label><input type="number" min={0} value={singleForm.arrears} onChange={(e) => setSingleForm({ ...singleForm, arrears: e.target.value })} className="w-full px-2.5 py-2 border rounded-lg" /></div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-200 bg-slate-50/70 p-3 rounded-xl">
                <div className="text-xs text-slate-600">
                  Net Payable: <strong className="text-base text-primary-700">{formatPKR(Math.max(0, Number(singleForm.amount || 0) - Number(singleForm.discount || 0) + Number(singleForm.arrears || 0)))}</strong>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setSingleModal(false)} className="px-4 py-2 bg-white border border-slate-200 rounded-lg font-semibold">Cancel</button>
                  <button type="submit" disabled={creatingInv || !selectedChallanStudent} className="px-5 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-semibold disabled:opacity-50">
                    {creatingInv ? 'Generating...' : 'Generate Challan'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>
      </Modal>

      {/* Printable Fee Challan Modal */}
      <Modal open={Boolean(challanView)} onClose={() => setChallanView(null)} title="Official Student Fee Challan" maxWidth="max-w-lg" printable>
        {challanView && (
          <div className="space-y-4 text-xs">
            <div className="print-sheet border p-5 rounded-xl space-y-3">
              <div className="text-center border-b pb-3">
                <h4 className="font-bold text-base text-slate-900">{school?.schoolName || 'My School'}</h4>
                <p className="text-[11px] text-slate-500">{school?.address} · {school?.phone}</p>
                <div className="mt-1.5 inline-block px-3 py-0.5 bg-slate-900 text-white rounded text-[11px] font-semibold">FEE CHALLAN ({challanView.month})</div>
              </div>
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-lg">
                <div><strong>Challan No:</strong> <span className="font-mono">{challanView.invoiceNo}</span></div>
                <div><strong>Due Date:</strong> {formatPKDate(challanView.dueDate)}</div>
                <div><strong>Student:</strong> {challanView.studentName}</div>
                <div><strong>Roll/Adm No:</strong> <span className="font-mono">{challanView.admissionNo}</span></div>
                <div><strong>Class/Sec:</strong> {challanView.className} {challanView.section ? `- Sec ${challanView.section}` : ''}</div>
                <div><strong>Phone:</strong> <span className="font-mono">{challanView.phone || '-'}</span></div>
                <div className="col-span-2"><strong>Address:</strong> {challanView.address || '-'}</div>
              </div>
              <div className="border-t pt-2 space-y-1">
                {(challanView.items || []).map((it, i) => (
                  <div key={i} className="flex justify-between"><span>{it.title}</span><span>{formatPKR(it.amount)}</span></div>
                ))}
                {challanView.discount > 0 && <div className="flex justify-between text-emerald-700"><span>Discount / Scholarship</span><span>-{formatPKR(challanView.discount)}</span></div>}
                {challanView.arrears > 0 && <div className="flex justify-between text-amber-700"><span>Previous Arrears</span><span>+{formatPKR(challanView.arrears)}</span></div>}
                <div className="flex justify-between font-bold text-sm border-t pt-2"><span>Total Payable</span><span>{formatPKR(challanView.totalAmount)}</span></div>
                <div className="flex justify-between text-[11px] text-slate-500"><span>Paid: {formatPKR(challanView.paidAmount)}</span><span>Remaining Balance: <strong>{formatPKR(challanView.balance)}</strong></span></div>
              </div>
              <p className="text-[10px] text-slate-400 text-center border-t pt-2">{school?.feeSettings?.voucherFooterNote}</p>
            </div>
            <div className="flex justify-end gap-2 no-print">
              <button onClick={() => window.print()} className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold inline-flex items-center gap-1"><Printer className="w-3.5 h-3.5" /> Print Challan</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(payModal)} onClose={() => setPayModal(null)} title={`Collect Fee — ${payModal?.invoiceNo}`} maxWidth="max-w-md">
        {payModal && (
          <form onSubmit={async (e) => { e.preventDefault(); try { const res = await collectPayment({ invoiceId: payModal.id, amount: Number(payForm.amount), method: payForm.method, referenceNo: payForm.referenceNo, notes: payForm.notes }).unwrap(); dispatch(pushToast({ message: `Receipt ${res.data.payment.receiptNo} issued.` })); setPayModal(null); setReceipt({ ...res.data.payment, studentName: payModal.studentName, admissionNo: payModal.admissionNo, invoiceNo: payModal.invoiceNo }); } catch {} }} className="space-y-3 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg">Student: <strong>{payModal.studentName}</strong> · Balance: <strong>{formatPKR(payModal.balance)}</strong></div>
            <input type="number" required min={1} max={payModal.balance} value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            <select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })} className="w-full px-3 py-2 border rounded-lg">{PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}</select>
            <input type="text" placeholder="Reference No (Optional)" value={payForm.referenceNo} onChange={(e) => setPayForm({ ...payForm, referenceNo: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setPayModal(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button><button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">Confirm Payment</button></div>
          </form>
        )}
      </Modal>

      <Modal open={Boolean(refundModal)} onClose={() => setRefundModal(null)} title="Record Fee Refund" maxWidth="max-w-md">
        {refundModal && (
          <form onSubmit={async (e) => { e.preventDefault(); try { await recordRefund({ invoiceId: refundModal.id, amount: Number(refundForm.amount), reason: refundForm.reason }).unwrap(); dispatch(pushToast({ message: 'Refund recorded.' })); setRefundModal(null); } catch {} }} className="space-y-3 text-xs">
            <input type="number" required min={1} max={refundModal.paidAmount} value={refundForm.amount} onChange={(e) => setRefundForm({ ...refundForm, amount: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            <input type="text" required placeholder="Refund Reason" value={refundForm.reason} onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setRefundModal(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button><button type="submit" className="px-4 py-2 bg-rose-600 text-white rounded-lg font-semibold">Record Refund</button></div>
          </form>
        )}
      </Modal>

      <Modal open={Boolean(receipt)} onClose={() => setReceipt(null)} title="Official Fee Receipt" maxWidth="max-w-md" printable>
        {receipt && (
          <div className="space-y-4 text-xs">
            <div className="print-sheet border p-5 rounded-lg space-y-2">
              <div className="text-center border-b pb-2">
                <h4 className="font-bold text-sm">{school?.schoolName || 'My School'}</h4>
                <p className="text-[11px] text-slate-500">{school?.address} · {school?.phone}</p>
              </div>
              <div className="flex justify-between"><span>Receipt: <strong className="font-mono">{receipt.receiptNo}</strong></span><span>{formatPKDate(receipt.paymentDate)}</span></div>
              <div>Student: <strong>{receipt.studentName}</strong> ({receipt.admissionNo})</div>
              <div>Method: <strong>{receipt.method}</strong> {receipt.referenceNo ? `(${receipt.referenceNo})` : ''}</div>
              <div className="p-2.5 bg-slate-50 rounded flex justify-between font-bold"><span>Amount {receipt.amount < 0 ? 'Refunded' : 'Received'}</span><span>{formatPKR(Math.abs(receipt.amount))}</span></div>
            </div>
            <div className="flex justify-end gap-2 no-print"><button onClick={() => window.print()} className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">Print Receipt</button></div>
          </div>
        )}
      </Modal>

      {/* Edit Class Fee Structure Modal (All Fields) */}
      <Modal open={Boolean(editFs)} onClose={() => setEditFs(null)} title={`Edit Fee Structure — ${editFs?.className || ''}`} maxWidth="max-w-md">
        {editFs && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await updateStructure({
                classId: editFs.classId,
                tuitionFee: Number(editFs.tuitionFee) || 0,
                admissionFee: Number(editFs.admissionFee) || 0,
                examFee: Number(editFs.examFee) || 0,
                labFee: Number(editFs.labFee) || 0,
                sportsFee: Number(editFs.sportsFee) || 0,
              }).unwrap();
              dispatch(pushToast({ message: `Fee structure updated for ${editFs.className}.` }));
              setEditFs(null);
            }}
            className="space-y-3 text-xs"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Tuition Fee (Rs.)</label>
                <input type="number" min={0} required value={editFs.tuitionFee} onChange={(e) => setEditFs({ ...editFs, tuitionFee: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Admission Fee (Rs.)</label>
                <input type="number" min={0} required value={editFs.admissionFee} onChange={(e) => setEditFs({ ...editFs, admissionFee: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Exam Fee (Rs.)</label>
                <input type="number" min={0} required value={editFs.examFee} onChange={(e) => setEditFs({ ...editFs, examFee: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Lab / Computer Fee (Rs.)</label>
                <input type="number" min={0} required value={editFs.labFee} onChange={(e) => setEditFs({ ...editFs, labFee: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">Sports / Activity Fee (Rs.)</label>
                <input type="number" min={0} required value={editFs.sportsFee} onChange={(e) => setEditFs({ ...editFs, sportsFee: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditFs(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-semibold">Save Fee Structure</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Fee Challan Modal */}
      <Modal open={Boolean(editInv)} onClose={() => setEditInv(null)} title={`Edit Fee Challan — ${editInv?.invoiceNo || ''}`} maxWidth="max-w-lg">
        {editInv && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await updateInvoice({
                  id: editInv.id,
                  month: editInv.month,
                  dueDate: editInv.dueDate,
                  items: editInv.items,
                  discount: Number(editInv.discount) || 0,
                  arrears: Number(editInv.arrears) || 0,
                }).unwrap();
                dispatch(pushToast({ message: `Challan ${editInv.invoiceNo} updated.` }));
                setEditInv(null);
              } catch (err) {
                dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to update challan.' }));
              }
            }}
            className="space-y-3 text-xs"
          >
            <div className="p-3 bg-slate-50 border rounded-lg flex justify-between items-center">
              <div>
                <div className="font-bold text-slate-900">{editInv.studentName}</div>
                <div className="text-[11px] text-slate-500">{editInv.className} {editInv.section ? `- Sec ${editInv.section}` : ''} · {editInv.admissionNo}</div>
              </div>
              <Badge label={editInv.status} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Month</label>
                <input type="month" required value={editInv.month} onChange={(e) => setEditInv({ ...editInv, month: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Due Date</label>
                <input type="date" required value={editInv.dueDate} onChange={(e) => setEditInv({ ...editInv, dueDate: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold text-slate-600">Fee Line Items</label>
                <button
                  type="button"
                  onClick={() => setEditInv({ ...editInv, items: [...editInv.items, { title: 'Extra Fee', amount: 0 }] })}
                  className="text-[11px] font-semibold text-primary-700 hover:underline"
                >
                  + Add Item
                </button>
              </div>
              {editInv.items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    required
                    value={it.title}
                    onChange={(e) => {
                      const next = [...editInv.items];
                      next[idx] = { ...next[idx], title: e.target.value };
                      setEditInv({ ...editInv, items: next });
                    }}
                    className="col-span-7 px-2.5 py-1.5 border rounded-lg"
                    placeholder="Fee title"
                  />
                  <input
                    type="number"
                    min={0}
                    required
                    value={it.amount}
                    onChange={(e) => {
                      const next = [...editInv.items];
                      next[idx] = { ...next[idx], amount: Number(e.target.value) || 0 };
                      setEditInv({ ...editInv, items: next });
                    }}
                    className="col-span-4 px-2.5 py-1.5 border rounded-lg"
                  />
                  {editInv.items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setEditInv({ ...editInv, items: editInv.items.filter((_, i) => i !== idx) })}
                      className="col-span-1 text-rose-600 font-bold text-center"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Discount (Rs.)</label>
                <input type="number" min={0} value={editInv.discount} onChange={(e) => setEditInv({ ...editInv, discount: Number(e.target.value) || 0 })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Arrears (Rs.)</label>
                <input type="number" min={0} value={editInv.arrears} onChange={(e) => setEditInv({ ...editInv, arrears: Number(e.target.value) || 0 })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t">
              <div className="text-slate-600">
                New Total:{' '}
                <strong className="text-primary-700 text-sm">
                  {formatPKR(Math.max(0, editInv.items.reduce((s, i) => s + (Number(i.amount) || 0), 0) - Number(editInv.discount || 0) + Number(editInv.arrears || 0)))}
                </strong>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditInv(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
                <button type="submit" disabled={updatingInv} className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-semibold">
                  {updatingInv ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
