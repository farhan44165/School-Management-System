import { useEffect, useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  ArrowDownLeft, ArrowUpRight, BookOpen, Calendar, CheckCircle2, ChevronDown,
  ChevronLeft, ChevronRight, CreditCard, Edit2, Plus, Printer, RotateCcw, Search,
  SlidersHorizontal, Trash2, UserCheck, X,
} from 'lucide-react';
import {
  useGetFeeInvoicesQuery, useGetFeePaymentsQuery, useGetFeeStructuresQuery,
  useGenerateMonthlyInvoicesMutation, useCreateFeeInvoiceMutation, useUpdateFeeInvoiceMutation,
  useDeleteFeeInvoiceMutation, useCollectFeePaymentMutation,
  useRecordFeeRefundMutation, useUpdateFeeStructureMutation, useGetClassesQuery,
  useGetStudentsQuery, useGetSettingsQuery,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import SearchInput from '../../components/ui/SearchInput.jsx';
import { formatPKDate, formatPKR, karachiMonth, matchesSearch, PAY_METHODS } from '../../utils/pkHelpers.js';

const EMPTY = [];
const inp =
  'w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-primary-400 transition-colors placeholder:text-slate-400';
const lbl = 'block text-xs font-semibold text-slate-600 mb-1.5';

const AVATAR_PALETTE = [
  'bg-violet-100 text-violet-700',
  'bg-sky-100 text-sky-700',
  'bg-teal-100 text-teal-700',
  'bg-rose-100 text-rose-700',
  'bg-amber-100 text-amber-700',
  'bg-emerald-100 text-emerald-700',
  'bg-blue-100 text-blue-700',
  'bg-orange-100 text-orange-700',
];

function getAvatar(name) {
  const safe = (name || '?').trim();
  const initials = safe.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?';
  return { initials, color: AVATAR_PALETTE[(safe.charCodeAt(0) || 0) % AVATAR_PALETTE.length] };
}

/* Match exact Academics page sequence first; fallback orders early-years then numeric class order */
const EARLY_RANK = {
  playgroup: 0, pg: 0,
  nursery: 1,
  prep: 2, kg: 2, kindergarten: 2,
};

function classRank(name = '') {
  const lower = String(name).trim().toLowerCase();
  if (lower in EARLY_RANK) return [0, EARLY_RANK[lower], lower];
  for (const [key, r] of Object.entries(EARLY_RANK)) {
    if (lower.startsWith(key)) return [0, r, lower];
  }
  const numMatch = lower.match(/\d+/);
  if (numMatch) return [1, parseInt(numMatch[0], 10), lower];
  return [2, 0, lower];
}

function sortStructuresByAcademics(structures, classes) {
  const orderMap = new Map();
  classes.forEach((c, idx) => orderMap.set(c.id, idx));

  return [...structures].sort((a, b) => {
    const ia = orderMap.has(a.classId) ? orderMap.get(a.classId) : Infinity;
    const ib = orderMap.has(b.classId) ? orderMap.get(b.classId) : Infinity;
    if (ia !== ib) return ia - ib;
    const ra = classRank(a.className);
    const rb = classRank(b.className);
    if (ra[0] !== rb[0]) return ra[0] - rb[0];
    if (ra[1] !== rb[1]) return ra[1] - rb[1];
    return ra[2].localeCompare(rb[2]);
  });
}

function formatMonthLabel(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || 'All Months';
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-PK', { month: 'short', year: 'numeric' });
}

const STATUS_TEXT = {
  Paid: 'text-primary-600',
  Partial: 'text-amber-600',
  Unpaid: 'text-rose-500',
};

const STATUS_DOT = {
  Paid: 'bg-primary-500',
  Partial: 'bg-amber-400',
  Unpaid: 'bg-rose-400',
};

/* Compact styled select pill for the filter bar */
function CompactSelect({ value, onChange, disabled, children }) {
  const isSet = Boolean(value);
  return (
    <div className="relative min-w-0">
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full h-9 appearance-none pl-2.5 pr-7 text-xs font-medium rounded-xl border transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary-400 disabled:opacity-45 disabled:cursor-not-allowed ${
          isSet
            ? 'bg-primary-50 border-primary-300 text-primary-800'
            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
        }`}
      >
        {children}
      </select>
      <ChevronDown className={`w-3.5 h-3.5 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none ${isSet ? 'text-primary-600' : 'text-slate-400'}`} />
    </div>
  );
}

/* Compact collapsible filter panel (defined outside so search never loses focus) */
function CollapsibleFilterPanel({ searchVal, onSearch, searchPlaceholder, activeCount, onClearAll, children }) {
  return (
    <div className="bg-slate-50/90 border border-slate-200/80 rounded-2xl p-2.5 space-y-2 no-print">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          placeholder={searchPlaceholder}
          value={searchVal}
          onChange={(e) => onSearch(e.target.value)}
          className="w-full h-9 pl-8 pr-8 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-primary-400 transition-all placeholder:text-slate-400"
        />
        {searchVal && (
          <button
            type="button"
            onClick={() => onSearch('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {children}
      </div>

      {activeCount > 0 && (
        <div className="flex justify-end pt-0.5">
          <button
            type="button"
            onClick={onClearAll}
            className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3 h-3" /> Reset filters
          </button>
        </div>
      )}
    </div>
  );
}

export default function FeesScreen() {
  const dispatch = useDispatch();
  const { isPrincipalOrAdmin } = useAuth();

  const [tab, setTab] = useState('challans');
  const [filters, setFilters] = useState({ search: '', status: '', classId: '', section: '', month: '' });
  const [bulkMonth, setBulkMonth] = useState(karachiMonth());
  const [showFilters, setShowFilters] = useState(false);

  const [paySearch, setPaySearch] = useState('');
  const [showPayFilters, setShowPayFilters] = useState(false);
  const [payTypeFilter, setPayTypeFilter] = useState('');

  /* Accordion state for Structures tab */
  const [expandedFsId, setExpandedFsId] = useState(null);

  /* Pagination & Sorting state */
  const [pageSize, setPageSize] = useState(10); // 10 | 20 | 30 | 'all'
  const [currentPage, setCurrentPage] = useState(1);
  const [sortBy, setSortBy] = useState('class'); // 'class' | 'newest' | 'balance'

  const [payPageSize, setPayPageSize] = useState(10);
  const [payPage, setPayPage] = useState(1);

  /* Modals */
  const [selectedInv, setSelectedInv] = useState(null);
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
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [challanView, setChallanView] = useState(null);
  const [editFs, setEditFs] = useState(null);
  const [editInv, setEditInv] = useState(null);

  const { data: invRes, isFetching: loadingInv } = useGetFeeInvoicesQuery(filters);
  const { data: payRes } = useGetFeePaymentsQuery();
  const { data: strRes } = useGetFeeStructuresQuery();
  const { data: clsRes } = useGetClassesQuery();
  const { data: stdRes } = useGetStudentsQuery({ status: 'Active', limit: 1000 });
  const { data: setRes } = useGetSettingsQuery();

  const [generateMonthly, { isLoading: generatingBulk }] = useGenerateMonthlyInvoicesMutation();
  const [createInvoice, { isLoading: creatingInv }] = useCreateFeeInvoiceMutation();
  const [updateInvoice, { isLoading: updatingInv }] = useUpdateFeeInvoiceMutation();
  const [deleteInvoice, { isLoading: deletingInv }] = useDeleteFeeInvoiceMutation();
  const [collectPayment, { isLoading: collectingPay }] = useCollectFeePaymentMutation();
  const [recordRefund, { isLoading: recordingRefund }] = useRecordFeeRefundMutation();
  const [updateStructure, { isLoading: updatingFs }] = useUpdateFeeStructureMutation();

  const invoices = invRes?.data || EMPTY;
  const payments = payRes?.data || EMPTY;
  const classes = clsRes?.data || EMPTY;
  const structures = strRes?.data || EMPTY;
  const students = stdRes?.data || EMPTY;
  const school = setRes?.data?.settings;

  const filterClassObj = classes.find((c) => c.id === filters.classId);
  const challanClassObj = classes.find((c) => c.id === challanClassId);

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
    [students, singleForm.studentId],
  );

  const sortedStructures = useMemo(
    () => sortStructuresByAcademics(structures, classes),
    [structures, classes],
  );

  /* Sort challans cleanly instead of raw invoiceNo descending */
  const sortedInvoices = useMemo(() => {
    const classOrderMap = new Map();
    classes.forEach((c, idx) => classOrderMap.set(c.id, idx));

    return [...invoices].sort((a, b) => {
      if (sortBy === 'newest') {
        return a.invoiceNo < b.invoiceNo ? 1 : a.invoiceNo > b.invoiceNo ? -1 : 0;
      }
      if (sortBy === 'balance') {
        const diff = Number(b.balance || 0) - Number(a.balance || 0);
        if (diff !== 0) return diff;
      }
      // Default: Academics class order -> Section -> Student Name -> Month (newest first)
      const ia = classOrderMap.has(a.classId) ? classOrderMap.get(a.classId) : Infinity;
      const ib = classOrderMap.has(b.classId) ? classOrderMap.get(b.classId) : Infinity;
      if (ia !== ib) return ia - ib;
      const ra = classRank(a.className);
      const rb = classRank(b.className);
      if (ra[0] !== rb[0]) return ra[0] - rb[0];
      if (ra[1] !== rb[1]) return ra[1] - rb[1];
      const secCmp = String(a.section || '').localeCompare(String(b.section || ''));
      if (secCmp !== 0) return secCmp;
      const nameCmp = String(a.studentName || '').localeCompare(String(b.studentName || ''));
      if (nameCmp !== 0) return nameCmp;
      return String(b.month || '').localeCompare(String(a.month || ''));
    });
  }, [invoices, classes, sortBy]);

  /* Reset to page 1 when filters/search/sort change */
  useEffect(() => {
    setCurrentPage(1);
  }, [filters.search, filters.status, filters.classId, filters.section, filters.month, sortBy, pageSize]);

  useEffect(() => {
    setPayPage(1);
  }, [paySearch, payTypeFilter, filters.month, payPageSize]);

  const totalInvPages = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(sortedInvoices.length / pageSize));
  const safeInvPage = Math.min(currentPage, totalInvPages);
  const visibleInvoices = useMemo(() => {
    if (pageSize === 'all') return sortedInvoices;
    const start = (safeInvPage - 1) * pageSize;
    return sortedInvoices.slice(start, start + pageSize);
  }, [sortedInvoices, safeInvPage, pageSize]);

  const paymentMonths = useMemo(() => {
    const set = new Set();
    for (const p of payments) {
      if (p.paymentDate && p.paymentDate.length >= 7) set.add(p.paymentDate.slice(0, 7));
    }
    return [...set].sort().reverse();
  }, [payments]);

  const filteredPayments = useMemo(() => payments.filter((p) => {
    if (filters.month && !(p.paymentDate || '').startsWith(filters.month)) return false;
    if (payTypeFilter === 'Payment' && Number(p.amount) < 0) return false;
    if (payTypeFilter === 'Refund' && Number(p.amount) >= 0) return false;
    if (paySearch.trim()) {
      return matchesSearch(paySearch, p.receiptNo, p.studentName, p.admissionNo, p.method, p.referenceNo);
    }
    return true;
  }), [payments, filters.month, paySearch, payTypeFilter]);

  const totalPayPages = payPageSize === 'all' ? 1 : Math.max(1, Math.ceil(filteredPayments.length / payPageSize));
  const safePayPage = Math.min(payPage, totalPayPages);
  const visiblePayments = useMemo(() => {
    if (payPageSize === 'all') return filteredPayments;
    const start = (safePayPage - 1) * payPageSize;
    return filteredPayments.slice(start, start + payPageSize);
  }, [filteredPayments, safePayPage, payPageSize]);

  const paymentStats = useMemo(() => {
    let collected = 0;
    let refunded = 0;
    for (const p of filteredPayments) {
      const amt = Number(p.amount || 0);
      if (amt >= 0) collected += amt;
      else refunded += Math.abs(amt);
    }
    return { collected, refunded, net: collected - refunded };
  }, [filteredPayments]);

  const statusCounts = useMemo(() => {
    const counts = { All: invoices.length, Paid: 0, Partial: 0, Unpaid: 0 };
    for (const inv of invoices) {
      if (inv.status === 'Paid') counts.Paid += 1;
      else if (inv.status === 'Partial') counts.Partial += 1;
      else if (inv.status === 'Unpaid') counts.Unpaid += 1;
    }
    return counts;
  }, [invoices]);

  const totalBilled = invoices.reduce((s, i) => s + Number(i.totalAmount || 0), 0);
  const totalCollected = invoices.reduce((s, i) => s + Number(i.paidAmount || 0), 0);
  const totalBalance = invoices.reduce((s, i) => s + Number(i.balance || 0), 0);
  const pct = totalBilled > 0 ? Math.min(100, Math.round((totalCollected / totalBilled) * 100)) : 0;

  const activeChallanFilterCount = [filters.search.trim(), filters.classId, filters.section, filters.status].filter(Boolean).length;
  const activePayFilterCount = [paySearch.trim(), filters.month, payTypeFilter].filter(Boolean).length;

  const isFilterOpen = tab === 'challans' ? showFilters : tab === 'payments' ? showPayFilters : false;
  const activeFilterBadge = tab === 'challans' ? activeChallanFilterCount : tab === 'payments' ? activePayFilterCount : 0;

  const toggleActiveFilters = () => {
    if (tab === 'challans') setShowFilters((v) => !v);
    else if (tab === 'payments') setShowPayFilters((v) => !v);
  };

  const openSingleModal = () => {
    const def = classes[0];
    setChallanClassId(def?.id || '');
    setChallanSection(def?.sections?.[0] || '');
    setChallanSearch('');
    const fs = structures.find((f) => f.classId === def?.id);
    setSingleForm({
      studentId: '',
      month: filters.month || karachiMonth(),
      title: 'Monthly Tuition Fee',
      amount: fs?.tuitionFee || def?.monthlyFee || 6000,
      discount: 0,
      arrears: 0,
    });
    setSingleModal(true);
  };

  const selectStudentForChallan = (s) => {
    const fs = structures.find((f) => f.classId === s.classId);
    const cls = classes.find((c) => c.id === s.classId);
    setSingleForm((prev) => ({
      ...prev,
      studentId: s.id,
      amount: fs?.tuitionFee || cls?.monthlyFee || prev.amount,
      discount: Number(s.monthlyDiscount) || 0,
    }));
  };

  const handleCreateSingleChallan = async (e) => {
    e.preventDefault();
    if (!selectedChallanStudent) {
      return dispatch(pushToast({ type: 'error', message: 'Please select a student first.' }));
    }
    try {
      const res = await createInvoice({
        studentId: selectedChallanStudent.id,
        month: singleForm.month,
        discount: Number(singleForm.discount),
        arrears: Number(singleForm.arrears),
        items: [{ title: singleForm.title, amount: Number(singleForm.amount) }],
      }).unwrap();
      dispatch(pushToast({ message: `Challan ${res.data.invoiceNo} generated for ${selectedChallanStudent.name}.` }));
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
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed.' }));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteInvoice(deleteTarget.id).unwrap();
      dispatch(pushToast({ message: `Deleted ${deleteTarget.invoiceNo}.` }));
      setDeleteTarget(null);
      setSelectedInv(null);
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not delete.' }));
    }
  };

  const openEditChallan = (inv) => {
    setSelectedInv(null);
    setEditInv({
      ...inv,
      items: inv.items?.length
        ? inv.items.map((it) => ({ ...it }))
        : [{ title: 'Monthly Tuition Fee', amount: inv.totalAmount }],
    });
  };

  return (
    <div className="space-y-3.5">

      {/* ── Compact Header ── */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-lg sm:text-xl font-bold text-slate-900">Fee Management</h1>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openSingleModal}
            className="h-9 px-3 sm:px-4 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Challan
          </button>
          <button
            type="button"
            disabled={generatingBulk}
            onClick={async () => {
              try {
                const target = filters.month || bulkMonth;
                const r = await generateMonthly({ month: target }).unwrap();
                dispatch(pushToast({ message: `Generated ${r.data.generated} challan(s) for ${target}.` }));
              } catch (err) {
                dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed.' }));
              }
            }}
            className="h-9 px-3 sm:px-4 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors disabled:opacity-60"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{generatingBulk ? 'Generating...' : 'Generate Monthly'}</span>
            <span className="sm:hidden">{generatingBulk ? 'Wait...' : 'Generate'}</span>
          </button>
        </div>
      </div>

      {/* ── Main Green Summary Card ── */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a6560] via-[#0d8a8e] to-[#0a7a7e] text-white shadow-lg">
        <div className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full bg-white/5 blur-3xl" />
        <div className="relative flex items-start justify-between gap-3 px-4 pt-4 pb-3 sm:px-5">
          <button
            type="button"
            onClick={() => {
              setTab('challans');
              setFilters((f) => ({ ...f, status: '' }));
            }}
            title="View all challans"
            className="min-w-0 text-left rounded-xl -m-1 p-1 hover:bg-white/10 active:bg-white/15 transition-colors cursor-pointer"
          >
            <p className="text-[10px] font-semibold tracking-widest uppercase text-white/60 mb-0.5">
              Fee Management (PKR)
            </p>
            <p className="text-2xl sm:text-3xl font-black tabular-nums leading-tight truncate">
              {formatPKR(totalBilled)}
            </p>
            <p className="text-[10px] text-white/55 mt-0.5">
              Total billed {filters.month ? `· ${formatMonthLabel(filters.month)}` : '(all months)'}
            </p>
          </button>
          <div className="shrink-0 bg-white/10 hover:bg-white/15 border border-white/20 rounded-xl px-2.5 sm:px-3 py-2 inline-flex items-center gap-1.5 backdrop-blur-sm transition-colors">
            <input
              type="month"
              aria-label="Filter by month"
              value={filters.month || bulkMonth}
              onChange={(e) => {
                const val = e.target.value;
                if (val) setBulkMonth(val);
                setFilters((f) => ({ ...f, month: val }));
              }}
              className="text-xs outline-none bg-transparent text-white w-[112px] sm:w-[122px] cursor-pointer [color-scheme:dark]"
            />
            {filters.month && (
              <button
                type="button"
                onClick={() => setFilters((f) => ({ ...f, month: '' }))}
                title="Show all months"
                className="text-white/60 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
        <div className="relative mx-4 sm:mx-5 border-t border-white/10" />
        <div className="relative grid grid-cols-3 divide-x divide-white/10">
          <button
            type="button"
            onClick={() => {
              setTab('payments');
              setPayTypeFilter('Payment');
            }}
            title="View collected payments"
            className="px-3 py-3 sm:px-4 sm:py-3.5 min-w-0 text-left hover:bg-white/10 active:bg-white/15 transition-colors cursor-pointer"
          >
            <p className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wide text-white/60 mb-1">Collected</p>
            <p className="text-xs sm:text-sm font-bold tabular-nums truncate text-white">{formatPKR(totalCollected)}</p>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('challans');
              setFilters((f) => ({ ...f, status: 'Unpaid' }));
            }}
            title="View unpaid challans"
            className="px-3 py-3 sm:px-4 sm:py-3.5 min-w-0 text-left hover:bg-white/10 active:bg-white/15 transition-colors cursor-pointer"
          >
            <p className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wide text-white/60 mb-1">Outstanding</p>
            <p className="text-xs sm:text-sm font-bold tabular-nums truncate text-white">{formatPKR(totalBalance)}</p>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('challans');
              setFilters((f) => ({ ...f, status: 'Paid' }));
            }}
            title="View paid challans"
            className="px-3 py-3 sm:px-4 sm:py-3.5 min-w-0 text-left hover:bg-white/10 active:bg-white/15 transition-colors cursor-pointer"
          >
            <p className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wide text-white/60 mb-1">Collected Rate</p>
            <p className="text-xs sm:text-sm font-bold tabular-nums text-white">{pct}%</p>
            <div className="mt-1.5 h-1 bg-white/20 rounded-full overflow-hidden">
              <div className="h-full bg-white/80 rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
            </div>
          </button>
        </div>
      </div>

      {/* ── Tabs + Inline Filters Button ── */}
      <div className="flex items-center gap-2 no-print">
        <div className="flex-1 flex gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 min-w-0">
          {[
            { id: 'challans', icon: CreditCard, label: 'Challans' },
            { id: 'payments', icon: RotateCcw, label: 'Payments' },
            { id: 'structures', icon: BookOpen, label: 'Structures' },
          ].map(({ id, icon: Icon, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex-1 py-2 px-1.5 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap ${
                tab === id
                  ? 'bg-white text-primary-700 shadow-sm ring-1 ring-black/5'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {tab !== 'structures' && (
          <button
            type="button"
            onClick={toggleActiveFilters}
            aria-expanded={isFilterOpen}
            title="Search & Filters"
            className={`relative h-[42px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-all shrink-0 ${
              isFilterOpen || activeFilterBadge > 0
                ? 'bg-primary-600 text-white border-primary-600 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 shadow-sm'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">Filters</span>
            {activeFilterBadge > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none bg-white/25 text-white tabular-nums">
                {activeFilterBadge}
              </span>
            )}
          </button>
        )}
      </div>

      {/* ══════════════════════════════════════════
          TAB: CHALLANS
      ══════════════════════════════════════════ */}
      {tab === 'challans' && (
        <div className="space-y-2.5">
          {/* Compact Expandable Filter Drawer */}
          {showFilters && (
            <CollapsibleFilterPanel
              searchVal={filters.search}
              onSearch={(v) => setFilters((f) => ({ ...f, search: v }))}
              searchPlaceholder="Search student, invoice #, roll no..."
              activeCount={activeChallanFilterCount}
              onClearAll={() => {
                setFilters((f) => ({ ...f, search: '', classId: '', section: '', status: '' }));
                setSortBy('class');
              }}
            >
              <CompactSelect
                value={filters.classId}
                onChange={(val) => setFilters((f) => ({ ...f, classId: val, section: '' }))}
              >
                <option value="">All Classes</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </CompactSelect>
              <CompactSelect
                value={filters.section}
                disabled={!filters.classId}
                onChange={(val) => setFilters((f) => ({ ...f, section: val }))}
              >
                <option value="">All Sections</option>
                {(filterClassObj?.sections || []).map((s) => <option key={s} value={s}>Sec {s}</option>)}
              </CompactSelect>
              <div className="col-span-2 sm:col-span-1">
                <CompactSelect
                  value={sortBy}
                  onChange={setSortBy}
                >
                  <option value="class">Sort: Class Order</option>
                  <option value="newest">Sort: Newest Invoice</option>
                  <option value="balance">Sort: Highest Balance</option>
                </CompactSelect>
              </div>
            </CollapsibleFilterPanel>
          )}

          {/* Quick clickable status pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-print">
            {[
              { value: '', label: 'All', count: statusCounts.All },
              { value: 'Unpaid', label: 'Unpaid', count: statusCounts.Unpaid, dot: 'bg-rose-400' },
              { value: 'Partial', label: 'Partial', count: statusCounts.Partial, dot: 'bg-amber-400' },
              { value: 'Paid', label: 'Paid', count: statusCounts.Paid, dot: 'bg-primary-500' },
            ].map((pill) => {
              const active = filters.status === pill.value;
              return (
                <button
                  key={pill.label}
                  type="button"
                  onClick={() => setFilters((f) => ({ ...f, status: pill.value }))}
                  className={`h-7 px-2.5 rounded-full text-[11px] font-semibold border transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {pill.dot && <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-white' : pill.dot}`} />}
                  <span>{pill.label}</span>
                  <span className={`tabular-nums ${active ? 'text-white/70' : 'text-slate-400'}`}>{pill.count}</span>
                </button>
              );
            })}
          </div>

          {/* Mobile & Tablet — Clean Clickable Banking-Style List */}
          <div className="lg:hidden bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden divide-y divide-slate-100">
            {visibleInvoices.length === 0 ? (
              <div className="py-12 px-4 flex flex-col items-center text-center gap-1.5">
                <CreditCard className="w-8 h-8 text-slate-200" />
                <p className="text-sm font-semibold text-slate-500 mt-1">
                  {loadingInv ? 'Loading challans...' : 'No challans found'}
                </p>
                <p className="text-xs text-slate-400">Tap Filters to adjust your search.</p>
              </div>
            ) : visibleInvoices.map((inv) => {
              const { initials, color } = getAvatar(inv.studentName);
              const invTotal = Number(inv.totalAmount || 0);
              const invBal = Number(inv.balance || 0);

              return (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => setSelectedInv(inv)}
                  className="w-full px-3.5 py-3 flex items-center gap-3 text-left hover:bg-slate-50 active:bg-slate-100/80 transition-colors cursor-pointer"
                >
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${color}`}>
                    {initials}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate leading-snug">
                      {inv.studentName}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {`${inv.className}${inv.section ? ` (${inv.section})` : ''} · ${formatMonthLabel(inv.month)}`}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-slate-900 tabular-nums leading-snug">
                      {formatPKR(invTotal)}
                    </p>
                    <p className={`text-[11px] font-semibold mt-0.5 inline-flex items-center justify-end gap-1 ${STATUS_TEXT[inv.status] || 'text-slate-500'}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[inv.status] || 'bg-slate-400'}`} />
                      {inv.status === 'Partial' && invBal > 0 ? `Due ${formatPKR(invBal)}` : inv.status}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                </button>
              );
            })}
          </div>

          {/* Desktop Table — Clean Clickable Rows */}
          <div className="hidden lg:block bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap">
                    <th className="py-3.5 px-4">Student &amp; Invoice</th>
                    <th className="py-3.5 px-4">Class</th>
                    <th className="py-3.5 px-4">Month</th>
                    <th className="py-3.5 px-4 text-right">Total</th>
                    <th className="py-3.5 px-4 text-right">Paid</th>
                    <th className="py-3.5 px-4 text-right">Balance</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        {loadingInv ? 'Loading challans...' : 'No challans found.'}
                      </td>
                    </tr>
                  ) : visibleInvoices.map((inv) => {
                    const { initials, color } = getAvatar(inv.studentName);
                    const invTotal = Number(inv.totalAmount || 0);
                    const invPaid = Number(inv.paidAmount || 0);
                    const invBal = Number(inv.balance || 0);

                    return (
                      <tr
                        key={inv.id}
                        onClick={() => setSelectedInv(inv)}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${color}`}>
                              {initials}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">{inv.studentName}</p>
                              <p className="font-mono text-[11px] text-slate-400">{inv.invoiceNo}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 text-xs font-medium whitespace-nowrap">
                            {inv.className}{inv.section ? ` (${inv.section})` : ''}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap font-medium">
                          {formatMonthLabel(inv.month)}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatPKR(invTotal)}
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-primary-700 tabular-nums whitespace-nowrap">
                          {formatPKR(invPaid)}
                        </td>
                        <td className={`py-3 px-4 text-right font-bold tabular-nums whitespace-nowrap ${invBal > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
                          {formatPKR(invBal)}
                        </td>
                        <td className="py-3 px-4"><Badge label={inv.status} /></td>
                        <td className="py-3 px-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setChallanView(inv)}
                              title="Print"
                              className="w-8 h-8 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditChallan(inv)}
                              title="Edit"
                              className="w-8 h-8 bg-primary-50 hover:bg-primary-100 text-primary-700 rounded-lg flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            {invPaid === 0 && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(inv)}
                                title="Delete"
                                className="w-8 h-8 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg flex items-center justify-center cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {isPrincipalOrAdmin && invPaid > 0 && (
                              <button
                                type="button"
                                onClick={() => { setRefundModal(inv); setRefundForm({ amount: invPaid, reason: '' }); }}
                                className="h-8 px-2.5 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <RotateCcw className="w-3 h-3" /> Refund
                              </button>
                            )}
                            {invBal > 0 && (
                              <button
                                type="button"
                                onClick={() => { setPayModal(inv); setPayForm({ amount: invBal, method: 'Cash', referenceNo: '', notes: '' }); }}
                                className="h-8 px-3 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-bold cursor-pointer transition-colors"
                              >
                                Collect
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Challans Pagination Bar (10 / 20 / 30 / All) */}
          {sortedInvoices.length > 0 && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between bg-white border border-slate-200 rounded-2xl px-3.5 py-2.5 shadow-sm no-print">
              <div className="flex items-center justify-between sm:justify-start gap-2.5">
                <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                  {pageSize === 'all'
                    ? `Showing all ${sortedInvoices.length}`
                    : `${(safeInvPage - 1) * pageSize + 1}–${Math.min(safeInvPage * pageSize, sortedInvoices.length)} of ${sortedInvoices.length}`}
                </span>
                <div className="inline-flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg">
                  {[10, 20, 30, 'all'].map((opt) => {
                    const active = pageSize === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setPageSize(opt)}
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                          active
                            ? 'bg-white text-primary-700 shadow-sm'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {opt === 'all' ? 'All' : opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {pageSize !== 'all' && totalInvPages > 1 && (
                <div className="flex items-center justify-between sm:justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={safeInvPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev
                  </button>
                  <span className="text-[11px] font-semibold text-slate-600 tabular-nums px-2">
                    {safeInvPage} / {totalInvPages}
                  </span>
                  <button
                    type="button"
                    disabled={safeInvPage >= totalInvPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalInvPages, p + 1))}
                    className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════
          TAB: PAYMENTS
      ══════════════════════════════════════════ */}
      {tab === 'payments' && (
        <div className="space-y-2.5">
          {/* Compact Expandable Filter Drawer */}
          {showPayFilters && (
            <CollapsibleFilterPanel
              searchVal={paySearch}
              onSearch={setPaySearch}
              searchPlaceholder="Search receipt #, student, admission no..."
              activeCount={activePayFilterCount}
              onClearAll={() => { setPaySearch(''); setPayTypeFilter(''); setFilters((f) => ({ ...f, month: '' })); }}
            >
              <CompactSelect
                value={filters.month}
                onChange={(val) => {
                  if (val) setBulkMonth(val);
                  setFilters((f) => ({ ...f, month: val }));
                }}
              >
                <option value="">All Months</option>
                {paymentMonths.map((m) => (
                  <option key={m} value={m}>{formatMonthLabel(m)}</option>
                ))}
              </CompactSelect>
              <CompactSelect value={payTypeFilter} onChange={setPayTypeFilter}>
                <option value="">All Types</option>
                <option value="Payment">Payments Only</option>
                <option value="Refund">Refunds Only</option>
              </CompactSelect>
            </CollapsibleFilterPanel>
          )}

          {/* Compact cashflow strip */}
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-white border border-slate-200 rounded-xl px-3 py-2.5 shadow-sm">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Collected</p>
              <p className="text-xs sm:text-sm font-bold text-primary-700 tabular-nums mt-0.5 truncate">{formatPKR(paymentStats.collected)}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-3 py-2.5 shadow-sm">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Refunded</p>
              <p className="text-xs sm:text-sm font-bold text-rose-600 tabular-nums mt-0.5 truncate">{formatPKR(paymentStats.refunded)}</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl px-3 py-2.5 shadow-sm">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Net</p>
              <p className="text-xs sm:text-sm font-bold text-slate-900 tabular-nums mt-0.5 truncate">{formatPKR(paymentStats.net)}</p>
            </div>
          </div>

          {/* Mobile & Tablet List */}
          <div className="lg:hidden bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden divide-y divide-slate-100">
            {visiblePayments.length === 0 ? (
              <div className="py-12 flex flex-col items-center gap-1.5">
                <RotateCcw className="w-8 h-8 text-slate-200" />
                <p className="text-sm font-semibold text-slate-500 mt-1">No payments found</p>
              </div>
            ) : visiblePayments.map((p) => {
              const isRefund = Number(p.amount) < 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setReceipt(p)}
                  className="w-full px-3.5 py-3 hover:bg-slate-50 active:bg-slate-100/80 transition-colors text-left cursor-pointer flex items-center gap-3"
                >
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                    isRefund ? 'bg-rose-50 text-rose-600' : 'bg-primary-50 text-primary-600'
                  }`}>
                    {isRefund ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownLeft className="w-4 h-4" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900 truncate">{p.studentName}</p>
                      <p className={`text-sm font-bold tabular-nums shrink-0 ${isRefund ? 'text-rose-600' : 'text-primary-700'}`}>
                        {`${isRefund ? '-' : '+'}${formatPKR(Math.abs(p.amount))}`}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-[11px] text-slate-400 truncate">
                        {`${p.method} · ${p.receiptNo}`}
                      </p>
                      <span className="text-[11px] text-slate-400 shrink-0">{formatPKDate(p.paymentDate)}</span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                </button>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500 whitespace-nowrap">
                    <th className="py-3.5 px-4">Receipt</th>
                    <th className="py-3.5 px-4">Student</th>
                    <th className="py-3.5 px-4">Type</th>
                    <th className="py-3.5 px-4 text-right">Amount</th>
                    <th className="py-3.5 px-4">Method</th>
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visiblePayments.length === 0 ? (
                    <tr><td colSpan={7} className="py-12 text-center text-slate-400">No payments found.</td></tr>
                  ) : visiblePayments.map((p) => {
                    const isRefund = Number(p.amount) < 0;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition-colors cursor-pointer" onClick={() => setReceipt(p)}>
                        <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-600">{p.receiptNo}</td>
                        <td className="py-3.5 px-4">
                          <span className="font-semibold text-slate-900">{p.studentName}</span>{' '}
                          <span className="text-xs text-slate-400 font-mono">({p.admissionNo})</span>
                        </td>
                        <td className="py-3.5 px-4"><Badge label={isRefund ? 'Refund' : 'Paid'} /></td>
                        <td className={`py-3.5 px-4 text-right font-bold tabular-nums ${isRefund ? 'text-rose-600' : 'text-primary-700'}`}>
                          {`${isRefund ? '-' : '+'}${formatPKR(Math.abs(p.amount))}`}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-500">
                          {p.method}{p.referenceNo ? ` (${p.referenceNo})` : ''}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">{formatPKDate(p.paymentDate)}</td>
                        <td className="py-3.5 px-4 text-right">
                          <span className="h-8 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors">
                            <Printer className="w-3.5 h-3.5" /> Receipt
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payments Pagination Bar (10 / 20 / 30 / All) */}
          {filteredPayments.length > 0 && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between bg-white border border-slate-200 rounded-2xl px-3.5 py-2.5 shadow-sm no-print">
              <div className="flex items-center justify-between sm:justify-start gap-2.5">
                <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                  {payPageSize === 'all'
                    ? `Showing all ${filteredPayments.length}`
                    : `${(safePayPage - 1) * payPageSize + 1}–${Math.min(safePayPage * payPageSize, filteredPayments.length)} of ${filteredPayments.length}`}
                </span>
                <div className="inline-flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg">
                  {[10, 20, 30, 'all'].map((opt) => {
                    const active = payPageSize === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setPayPageSize(opt)}
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                          active
                            ? 'bg-white text-primary-700 shadow-sm'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {opt === 'all' ? 'All' : opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {payPageSize !== 'all' && totalPayPages > 1 && (
                <div className="flex items-center justify-between sm:justify-end gap-1.5">
                  <button
                    type="button"
                    disabled={safePayPage <= 1}
                    onClick={() => setPayPage((p) => Math.max(1, p - 1))}
                    className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev
                  </button>
                  <span className="text-[11px] font-semibold text-slate-600 tabular-nums px-2">
                    {safePayPage} / {totalPayPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePayPage >= totalPayPages}
                    onClick={() => setPayPage((p) => Math.min(totalPayPages, p + 1))}
                    className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════
          TAB: STRUCTURES (Accordion List in Academics Order)
      ══════════════════════════════════════════ */}
      {tab === 'structures' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden divide-y divide-slate-100">
          {sortedStructures.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm">No fee structures found.</div>
          ) : sortedStructures.map((fs) => {
            const isOpen = expandedFsId === fs.id;
            return (
              <div key={fs.id}>
                <button
                  type="button"
                  onClick={() => setExpandedFsId((prev) => (prev === fs.id ? null : fs.id))}
                  aria-expanded={isOpen}
                  className={`w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                    isOpen ? 'bg-primary-50/40' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isOpen ? 'bg-primary-600 text-white' : 'bg-primary-50 text-primary-600'
                    }`}>
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{fs.className}</p>
                      <p className="text-[11px] text-slate-400">Monthly Tuition Structure</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-bold text-primary-700 tabular-nums">
                      {formatPKR(fs.tuitionFee)}
                    </span>
                    <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180 text-primary-600' : ''}`} />
                  </div>
                </button>

                {isOpen && (
                  <div className="px-4 pb-4 pt-2 bg-slate-50/70 border-t border-slate-100 space-y-2.5">
                    <div className="flex items-center justify-between bg-primary-50 border border-primary-100 rounded-xl px-3.5 py-2.5">
                      <span className="text-xs font-semibold text-primary-800">Monthly Tuition</span>
                      <span className="text-sm font-black text-primary-700 tabular-nums">{formatPKR(fs.tuitionFee)}</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        ['Admission', fs.admissionFee],
                        ['Exam', fs.examFee],
                        ['Lab / IT', fs.labFee],
                        ['Sports', fs.sportsFee],
                      ].map(([label, val]) => (
                        <div key={label} className="bg-white border border-slate-200/80 rounded-xl px-3 py-2 flex items-center justify-between gap-1">
                          <span className="text-[11px] text-slate-500">{label}</span>
                          <span className="text-xs font-bold text-slate-800 tabular-nums">{formatPKR(val)}</span>
                        </div>
                      ))}
                    </div>
                    {isPrincipalOrAdmin && (
                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          onClick={() => setEditFs({ ...fs })}
                          className="h-8 px-3.5 bg-white hover:bg-slate-50 text-primary-700 border border-primary-200 rounded-xl text-xs font-semibold cursor-pointer transition-colors inline-flex items-center gap-1.5 shadow-sm"
                        >
                          <Edit2 className="w-3 h-3" /> Edit Fee Structure
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ══════════════════════════════════════════
          MODALS
      ══════════════════════════════════════════ */}

      {/* Challan Details Sheet (opened by clicking any challan row/card) */}
      <Modal open={Boolean(selectedInv)} onClose={() => setSelectedInv(null)} title={`Challan — ${selectedInv?.invoiceNo || ''}`} maxWidth="max-w-md">
        {selectedInv && (() => {
          const { initials, color } = getAvatar(selectedInv.studentName);
          const invTotal = Number(selectedInv.totalAmount || 0);
          const invPaid = Number(selectedInv.paidAmount || 0);
          const invBal = Number(selectedInv.balance || 0);
          const invPct = invTotal > 0 ? Math.min(100, Math.round((invPaid / invTotal) * 100)) : 0;

          return (
            <div className="space-y-4 text-sm">
              {/* Student header */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${color}`}>
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 truncate">{selectedInv.studentName}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {selectedInv.className}{selectedInv.section ? ` (${selectedInv.section})` : ''} · {selectedInv.admissionNo || selectedInv.invoiceNo}
                    </p>
                  </div>
                </div>
                <Badge label={selectedInv.status} />
              </div>

              {/* Meta row */}
              <div className="flex items-center gap-3 text-xs text-slate-500 bg-slate-50 border border-slate-100 rounded-xl px-3.5 py-2.5">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  <strong className="text-slate-700">{formatMonthLabel(selectedInv.month)}</strong>
                </span>
                <span className="text-slate-300">|</span>
                <span>Due: <strong className="text-slate-700">{formatPKDate(selectedInv.dueDate)}</strong></span>
              </div>

              {/* Totals strip */}
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-slate-50 border border-slate-100 rounded-xl py-2.5 px-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Total</p>
                    <p className="text-xs sm:text-sm font-bold text-slate-900 tabular-nums mt-0.5">{formatPKR(invTotal)}</p>
                  </div>
                  <div className="bg-primary-50/60 border border-primary-100 rounded-xl py-2.5 px-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-primary-700/80">Paid</p>
                    <p className="text-xs sm:text-sm font-bold text-primary-700 tabular-nums mt-0.5">{formatPKR(invPaid)}</p>
                  </div>
                  <div className={`rounded-xl py-2.5 px-2 border ${invBal > 0 ? 'bg-rose-50/70 border-rose-100' : 'bg-slate-50 border-slate-100'}`}>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Balance</p>
                    <p className={`text-xs sm:text-sm font-bold tabular-nums mt-0.5 ${invBal > 0 ? 'text-rose-600' : 'text-slate-500'}`}>{formatPKR(invBal)}</p>
                  </div>
                </div>
                <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${invPct >= 100 ? 'bg-primary-600' : invPct > 0 ? 'bg-amber-400' : 'bg-rose-300'}`}
                    style={{ width: `${invPct}%` }}
                  />
                </div>
              </div>

              {/* Itemized breakdown */}
              <div className="border border-slate-200 rounded-xl p-3 space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">Breakdown</p>
                {(selectedInv.items || []).map((it, idx) => (
                  <div key={idx} className="flex justify-between text-xs text-slate-700">
                    <span>{it.title}</span>
                    <span className="font-semibold tabular-nums">{formatPKR(it.amount)}</span>
                  </div>
                ))}
                {Number(selectedInv.discount) > 0 && (
                  <div className="flex justify-between text-xs text-emerald-700">
                    <span>Discount</span>
                    <span className="font-semibold tabular-nums">-{formatPKR(selectedInv.discount)}</span>
                  </div>
                )}
                {Number(selectedInv.arrears) > 0 && (
                  <div className="flex justify-between text-xs text-amber-700">
                    <span>Arrears</span>
                    <span className="font-semibold tabular-nums">+{formatPKR(selectedInv.arrears)}</span>
                  </div>
                )}
              </div>

              {/* Action buttons */}
              <div className="space-y-2 pt-1">
                {invBal > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedInv;
                      setSelectedInv(null);
                      setPayModal(target);
                      setPayForm({ amount: invBal, method: 'Cash', referenceNo: '', notes: '' });
                    }}
                    className="w-full h-10 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold text-sm cursor-pointer transition-colors shadow-sm"
                  >
                    Collect Payment ({formatPKR(invBal)})
                  </button>
                )}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedInv;
                      setSelectedInv(null);
                      setChallanView(target);
                    }}
                    className="h-9 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditChallan(selectedInv)}
                    className="h-9 bg-primary-50 hover:bg-primary-100 text-primary-700 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> Edit
                  </button>
                  {invPaid === 0 ? (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(selectedInv)}
                      className="h-9 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  ) : isPrincipalOrAdmin ? (
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedInv;
                        setSelectedInv(null);
                        setRefundModal(target);
                        setRefundForm({ amount: invPaid, reason: '' });
                      }}
                      className="h-9 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Refund
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSelectedInv(null)}
                      className="h-9 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      Close
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Create Challan */}
      <Modal open={singleModal} onClose={() => setSingleModal(false)} title="Create Fee Challan" maxWidth="max-w-4xl">
        <form onSubmit={handleCreateSingleChallan} className="text-sm">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-2xl border border-slate-200">
                <div>
                  <label className={lbl}>Class *</label>
                  <select
                    required
                    value={challanClassId}
                    onChange={(e) => {
                      const id = e.target.value;
                      const cls = classes.find((c) => c.id === id);
                      setChallanClassId(id);
                      setChallanSection(cls?.sections?.[0] || '');
                      setSingleForm((f) => ({ ...f, studentId: '' }));
                    }}
                    className={inp}
                  >
                    <option value="">Choose...</option>
                    {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className={lbl}>Section</label>
                  <select
                    value={challanSection}
                    onChange={(e) => {
                      setChallanSection(e.target.value);
                      setSingleForm((f) => ({ ...f, studentId: '' }));
                    }}
                    className={inp}
                  >
                    <option value="">All</option>
                    {(challanClassObj?.sections || ['A']).map((s) => <option key={s} value={s}>Sec {s}</option>)}
                  </select>
                </div>
                <div className="col-span-2">
                  <SearchInput value={challanSearch} onChange={setChallanSearch} placeholder="Search student name, roll no, phone..." />
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase mb-2">
                  {challanClassObj?.name || 'Students'} {challanSection ? `— Sec ${challanSection}` : ''} ({matchingChallanStudents.length})
                </p>
                <div className="max-h-56 overflow-y-auto rounded-2xl border border-slate-200 divide-y bg-white">
                  {matchingChallanStudents.length === 0 ? (
                    <div className="p-5 text-center text-slate-400 text-sm">No students found.</div>
                  ) : matchingChallanStudents.map((s) => {
                    const sel = singleForm.studentId === s.id;
                    const { initials, color } = getAvatar(s.name);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => selectStudentForChallan(s)}
                        className={`w-full text-left px-3.5 py-3 flex items-center gap-3 transition-colors cursor-pointer ${
                          sel ? 'bg-primary-50 border-l-4 border-primary-600' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${color}`}>
                          {initials}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5 truncate">
                            {sel && <CheckCircle2 className="w-3.5 h-3.5 text-primary-600 shrink-0" />}
                            <span className="truncate">{s.name}</span>
                            <span className="font-mono text-xs text-slate-400 shrink-0">({s.admissionNo})</span>
                          </p>
                          <p className="text-xs text-slate-400 truncate">Father: {s.fatherName}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              {selectedChallanStudent ? (
                <div className="bg-primary-50 border border-primary-200 rounded-2xl p-3.5">
                  <p className="font-bold text-primary-900 inline-flex items-center gap-1.5 text-sm">
                    <UserCheck className="w-4 h-4 text-primary-700" />
                    {selectedChallanStudent.name} ({selectedChallanStudent.admissionNo})
                  </p>
                  <p className="text-xs text-slate-600 mt-1">
                    Father: <strong>{selectedChallanStudent.fatherName}</strong> · {selectedChallanStudent.phone}
                  </p>
                </div>
              ) : (
                <div className="bg-slate-50 border border-slate-200 border-dashed rounded-2xl p-3.5 text-xs sm:text-sm text-slate-500">
                  Select a student from the list to auto-fill their fee details.
                </div>
              )}
              <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
                <div><label className={lbl}>Month</label><input type="month" required value={singleForm.month} onChange={(e) => setSingleForm({ ...singleForm, month: e.target.value })} className={inp} /></div>
                <div><label className={lbl}>Fee Title</label><input type="text" required value={singleForm.title} onChange={(e) => setSingleForm({ ...singleForm, title: e.target.value })} className={inp} /></div>
              </div>
              <div className="grid grid-cols-1 xs:grid-cols-3 gap-2.5">
                <div><label className={lbl}>Amount (Rs.)</label><input type="number" required min={1} value={singleForm.amount} onChange={(e) => setSingleForm({ ...singleForm, amount: e.target.value })} className={inp} /></div>
                <div><label className={lbl}>Discount</label><input type="number" min={0} value={singleForm.discount} onChange={(e) => setSingleForm({ ...singleForm, discount: e.target.value })} className={inp} /></div>
                <div><label className={lbl}>Arrears</label><input type="number" min={0} value={singleForm.arrears} onChange={(e) => setSingleForm({ ...singleForm, arrears: e.target.value })} className={inp} /></div>
              </div>
              <div className="mt-auto flex flex-col xs:flex-row xs:items-center justify-between gap-3 pt-3.5 border-t border-slate-200">
                <p className="text-sm text-slate-600">
                  Net: <strong className="text-lg text-primary-700 tabular-nums">{formatPKR(Math.max(0, Number(singleForm.amount || 0) - Number(singleForm.discount || 0) + Number(singleForm.arrears || 0)))}</strong>
                </p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setSingleModal(false)} className="flex-1 xs:flex-none h-10 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium text-sm cursor-pointer">Cancel</button>
                  <button type="submit" disabled={creatingInv || !selectedChallanStudent} className="flex-1 xs:flex-none h-10 px-5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold text-sm disabled:opacity-50 cursor-pointer transition-colors">
                    {creatingInv ? 'Generating...' : 'Generate'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>
      </Modal>

      {/* Print Challan */}
      <Modal open={Boolean(challanView)} onClose={() => setChallanView(null)} title="Fee Challan" maxWidth="max-w-lg" printable>
        {challanView && (
          <div className="space-y-4 text-sm">
            <div className="print-sheet border border-slate-200 p-5 rounded-2xl space-y-4 bg-white">
              <div className="text-center border-b border-slate-100 pb-4">
                <h4 className="font-black text-base text-slate-900">{school?.schoolName || 'My School'}</h4>
                <p className="text-xs text-slate-500 mt-0.5">{school?.address} · {school?.phone}</p>
                <span className="mt-2 inline-block px-3 py-1 bg-slate-900 text-white rounded-lg text-xs font-bold">FEE CHALLAN — {challanView.month}</span>
              </div>
              <div className="grid grid-cols-1 xs:grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl">
                <div><span className="text-slate-500">Challan No: </span><strong className="font-mono">{challanView.invoiceNo}</strong></div>
                <div><span className="text-slate-500">Due: </span><strong>{formatPKDate(challanView.dueDate)}</strong></div>
                <div><span className="text-slate-500">Student: </span><strong>{challanView.studentName}</strong></div>
                <div><span className="text-slate-500">Adm No: </span><strong className="font-mono">{challanView.admissionNo}</strong></div>
                <div><span className="text-slate-500">Class: </span><strong>{challanView.className}{challanView.section ? ` - ${challanView.section}` : ''}</strong></div>
                <div><span className="text-slate-500">Phone: </span><strong className="font-mono">{challanView.phone || '-'}</strong></div>
              </div>
              <div className="border-t border-slate-100 pt-3 space-y-1.5">
                {(challanView.items || []).map((it, i) => (
                  <div key={i} className="flex justify-between text-sm"><span>{it.title}</span><span className="font-semibold tabular-nums">{formatPKR(it.amount)}</span></div>
                ))}
                {challanView.discount > 0 && <div className="flex justify-between text-slate-600 text-sm"><span>Discount</span><span className="tabular-nums">-{formatPKR(challanView.discount)}</span></div>}
                {challanView.arrears > 0 && <div className="flex justify-between text-slate-600 text-sm"><span>Arrears</span><span className="tabular-nums">+{formatPKR(challanView.arrears)}</span></div>}
                <div className="flex justify-between font-black text-base border-t border-slate-200 pt-2.5 mt-2"><span>Total</span><span className="tabular-nums">{formatPKR(challanView.totalAmount)}</span></div>
                <div className="flex justify-between text-xs text-slate-500"><span>Paid: {formatPKR(challanView.paidAmount)}</span><span>Balance: <strong>{formatPKR(challanView.balance)}</strong></span></div>
              </div>
            </div>
            <div className="flex justify-end gap-2 no-print">
              <button type="button" onClick={() => setChallanView(null)} className="h-10 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium cursor-pointer">Close</button>
              <button type="button" onClick={() => window.print()} className="h-10 px-5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors">
                <Printer className="w-4 h-4" /> Print
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Collect Payment */}
      <Modal open={Boolean(payModal)} onClose={() => setPayModal(null)} title={`Collect Fee — ${payModal?.invoiceNo}`} maxWidth="max-w-md">
        {payModal && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await collectPayment({
                  invoiceId: payModal.id,
                  amount: Number(payForm.amount),
                  method: payForm.method,
                  referenceNo: payForm.referenceNo,
                  notes: payForm.notes,
                }).unwrap();
                dispatch(pushToast({ message: `Receipt ${res.data.payment.receiptNo} issued.` }));
                setPayModal(null);
                setReceipt({ ...res.data.payment, studentName: payModal.studentName, admissionNo: payModal.admissionNo, invoiceNo: payModal.invoiceNo });
              } catch (err) {
                dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed.' }));
              }
            }}
            className="space-y-3.5 text-sm"
          >
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex justify-between items-center gap-2">
              <span className="truncate font-semibold text-slate-900">{payModal.studentName}</span>
              <span className="text-primary-700 font-bold tabular-nums shrink-0">{formatPKR(payModal.balance)}</span>
            </div>
            <div><label className={lbl}>Amount (Rs.)</label><input type="number" required min={1} max={payModal.balance} value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className={inp} /></div>
            <div><label className={lbl}>Method</label><select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })} className={inp}>{PAY_METHODS.map((m) => <option key={m}>{m}</option>)}</select></div>
            <div><label className={lbl}>Reference No (optional)</label><input type="text" placeholder="Transaction reference" value={payForm.referenceNo} onChange={(e) => setPayForm({ ...payForm, referenceNo: e.target.value })} className={inp} /></div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setPayModal(null)} className="h-10 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium cursor-pointer">Cancel</button>
              <button type="submit" disabled={collectingPay} className="h-10 px-5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold cursor-pointer disabled:opacity-50 transition-colors">
                {collectingPay ? 'Processing...' : 'Confirm Payment'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Refund */}
      <Modal open={Boolean(refundModal)} onClose={() => setRefundModal(null)} title="Record Refund" maxWidth="max-w-md">
        {refundModal && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await recordRefund({ invoiceId: refundModal.id, amount: Number(refundForm.amount), reason: refundForm.reason }).unwrap();
                dispatch(pushToast({ message: 'Refund recorded.' }));
                setRefundModal(null);
              } catch (err) {
                dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed.' }));
              }
            }}
            className="space-y-3.5 text-sm"
          >
            <div><label className={lbl}>Amount (Rs.)</label><input type="number" required min={1} max={refundModal.paidAmount} value={refundForm.amount} onChange={(e) => setRefundForm({ ...refundForm, amount: e.target.value })} className={inp} /></div>
            <div><label className={lbl}>Reason</label><input type="text" required placeholder="Reason for refund" value={refundForm.reason} onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })} className={inp} /></div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setRefundModal(null)} className="h-10 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium cursor-pointer">Cancel</button>
              <button type="submit" disabled={recordingRefund} className="h-10 px-5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold cursor-pointer disabled:opacity-50 transition-colors">
                {recordingRefund ? 'Saving...' : 'Record Refund'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Confirm Delete */}
      <Modal open={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title="Delete Challan" maxWidth="max-w-sm">
        {deleteTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-slate-600">
              Delete unpaid challan <strong className="font-mono text-slate-900">{deleteTarget.invoiceNo}</strong> for{' '}
              <strong className="text-slate-900">{deleteTarget.studentName}</strong> ({formatPKR(deleteTarget.totalAmount)})?
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="h-10 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium cursor-pointer">Cancel</button>
              <button type="button" disabled={deletingInv} onClick={handleConfirmDelete} className="h-10 px-5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold cursor-pointer disabled:opacity-50 transition-colors">
                {deletingInv ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Receipt */}
      <Modal open={Boolean(receipt)} onClose={() => setReceipt(null)} title="Fee Receipt" maxWidth="max-w-md" printable>
        {receipt && (
          <div className="space-y-4 text-sm">
            <div className="print-sheet border border-slate-200 p-5 rounded-2xl space-y-3 bg-white">
              <div className="text-center border-b border-slate-100 pb-3">
                <h4 className="font-black text-sm text-slate-900">{school?.schoolName || 'My School'}</h4>
                <p className="text-xs text-slate-500 mt-0.5">{school?.address} · {school?.phone}</p>
              </div>
              <div className="flex justify-between text-xs text-slate-600">
                <span>Receipt: <strong className="font-mono text-slate-900">{receipt.receiptNo}</strong></span>
                <span>{formatPKDate(receipt.paymentDate)}</span>
              </div>
              <p className="text-sm">Student: <strong>{receipt.studentName}</strong> ({receipt.admissionNo})</p>
              <p className="text-sm">Method: <strong>{receipt.method}</strong>{receipt.referenceNo ? ` (${receipt.referenceNo})` : ''}</p>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex justify-between items-center">
                <span className="font-semibold text-slate-700">{receipt.amount < 0 ? 'Amount Refunded' : 'Amount Received'}</span>
                <span className="text-lg font-black tabular-nums text-slate-900">{formatPKR(Math.abs(receipt.amount))}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2 no-print">
              <button type="button" onClick={() => setReceipt(null)} className="h-10 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium cursor-pointer">Close</button>
              <button type="button" onClick={() => window.print()} className="h-10 px-5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors">
                <Printer className="w-4 h-4" /> Print Receipt
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Fee Structure */}
      <Modal open={Boolean(editFs)} onClose={() => setEditFs(null)} title={`Edit — ${editFs?.className || ''}`} maxWidth="max-w-md">
        {editFs && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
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
              } catch (err) {
                dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed.' }));
              }
            }}
            className="space-y-4 text-sm"
          >
            <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
              {[['Tuition Fee', 'tuitionFee'], ['Admission Fee', 'admissionFee'], ['Exam Fee', 'examFee'], ['Lab / Computer Fee', 'labFee']].map(([label, key]) => (
                <div key={key}><label className={lbl}>{label} (Rs.)</label><input type="number" min={0} required value={editFs[key]} onChange={(e) => setEditFs({ ...editFs, [key]: e.target.value })} className={inp} /></div>
              ))}
              <div className="xs:col-span-2"><label className={lbl}>Sports / Activity Fee (Rs.)</label><input type="number" min={0} required value={editFs.sportsFee} onChange={(e) => setEditFs({ ...editFs, sportsFee: e.target.value })} className={inp} /></div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setEditFs(null)} className="h-10 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium cursor-pointer">Cancel</button>
              <button type="submit" disabled={updatingFs} className="h-10 px-5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold cursor-pointer disabled:opacity-50 transition-colors">
                {updatingFs ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Challan */}
      <Modal open={Boolean(editInv)} onClose={() => setEditInv(null)} title={`Edit Challan — ${editInv?.invoiceNo || ''}`} maxWidth="max-w-lg">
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
                dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed.' }));
              }
            }}
            className="space-y-4 text-sm"
          >
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex justify-between items-center gap-2">
              <div className="min-w-0">
                <p className="font-bold text-slate-900 truncate">{editInv.studentName}</p>
                <p className="text-xs text-slate-500 mt-0.5 truncate">{editInv.className}{editInv.section ? ` - Sec ${editInv.section}` : ''} · {editInv.admissionNo}</p>
              </div>
              <Badge label={editInv.status} />
            </div>
            <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
              <div><label className={lbl}>Month</label><input type="month" required value={editInv.month} onChange={(e) => setEditInv({ ...editInv, month: e.target.value })} className={inp} /></div>
              <div><label className={lbl}>Due Date</label><input type="date" required value={editInv.dueDate} onChange={(e) => setEditInv({ ...editInv, dueDate: e.target.value })} className={inp} /></div>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className={lbl}>Fee Items</label>
                <button type="button" onClick={() => setEditInv({ ...editInv, items: [...editInv.items, { title: 'Extra Fee', amount: 0 }] })} className="text-xs font-semibold text-primary-700 hover:underline cursor-pointer">+ Add</button>
              </div>
              {editInv.items.map((it, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input type="text" required value={it.title} onChange={(e) => { const n = [...editInv.items]; n[idx] = { ...n[idx], title: e.target.value }; setEditInv({ ...editInv, items: n }); }} className={`col-span-7 ${inp}`} />
                  <input type="number" min={0} required value={it.amount} onChange={(e) => { const n = [...editInv.items]; n[idx] = { ...n[idx], amount: Number(e.target.value) || 0 }; setEditInv({ ...editInv, items: n }); }} className={`col-span-4 ${inp}`} />
                  {editInv.items.length > 1 && (
                    <button type="button" onClick={() => setEditInv({ ...editInv, items: editInv.items.filter((_, i) => i !== idx) })} className="col-span-1 text-rose-500 hover:text-rose-700 font-bold text-center cursor-pointer" aria-label="Remove item">
                      <X className="w-4 h-4 mx-auto" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 xs:grid-cols-2 gap-3">
              <div><label className={lbl}>Discount (Rs.)</label><input type="number" min={0} value={editInv.discount} onChange={(e) => setEditInv({ ...editInv, discount: Number(e.target.value) || 0 })} className={inp} /></div>
              <div><label className={lbl}>Arrears (Rs.)</label><input type="number" min={0} value={editInv.arrears} onChange={(e) => setEditInv({ ...editInv, arrears: Number(e.target.value) || 0 })} className={inp} /></div>
            </div>
            <div className="flex flex-col xs:flex-row xs:items-center justify-between gap-3 pt-3 border-t border-slate-200">
              <p className="text-sm text-slate-600">
                New Total: <strong className="text-primary-700 tabular-nums text-base">{formatPKR(Math.max(0, editInv.items.reduce((s, i) => s + (Number(i.amount) || 0), 0) - Number(editInv.discount || 0) + Number(editInv.arrears || 0)))}</strong>
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditInv(null)} className="flex-1 xs:flex-none h-10 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium cursor-pointer">Cancel</button>
                <button type="submit" disabled={updatingInv} className="flex-1 xs:flex-none h-10 px-5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold cursor-pointer disabled:opacity-50 transition-colors">
                  {updatingInv ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
