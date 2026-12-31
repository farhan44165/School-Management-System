import { useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  ArrowDownLeft, ArrowUpRight, Check, CheckSquare, Edit, Landmark, Plus, Trash2, Wallet, X,
} from 'lucide-react';
import {
  useGetFinanceSummaryQuery, useGetExpensesQuery, useGetIncomesQuery,
  useCreateExpenseMutation, useUpdateExpenseMutation, useDeleteExpenseMutation, useBulkDeleteExpensesMutation,
  useApproveExpenseMutation, useRejectExpenseMutation,
  useCreateIncomeMutation, useUpdateIncomeMutation, useDeleteIncomeMutation, useBulkDeleteIncomesMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { formatPKDate, formatPKR, karachiToday, PAY_METHODS } from '../../utils/pkHelpers.js';

// Fix #4: common income categories for the dropdown
const INCOME_CATEGORIES = [
  'Other Income',
  'Donations',
  'Grants',
  'Uniform Sales',
  'Book Sales',
  'Canteen',
  'Transport',
  'Miscellaneous',
];

export default function FinanceScreen() {
  const dispatch = useDispatch();
  const { isPrincipalOrAdmin } = useAuth();
  const [tab, setTab] = useState('expenses');

  // Bulk select state
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  // Modals
  const [expModal, setExpModal] = useState(false);
  const [incModal, setIncModal] = useState(false);
  const [editingExpId, setEditingExpId] = useState(null);
  const [editingIncId, setEditingIncId] = useState(null);
  const [detailItem, setDetailItem] = useState(null); // { type: 'expense' | 'income', data }
  const [deleteTarget, setDeleteTarget] = useState(null); // { mode: 'single' | 'bulk' | 'all', type, id?, title?, count? }
  const [summaryModal, setSummaryModal] = useState(null); // 'income' | 'outflow' | 'net' | 'cashbank'

  const [expForm, setExpForm] = useState({ title: '', category: 'Stationery & Printing', amount: '', method: 'Cash', date: karachiToday(), vendor: '', notes: '' });
  const [incForm, setIncForm] = useState({ title: '', category: 'Other Income', amount: '', method: 'Cash', date: karachiToday(), notes: '' });

  const { data: sumRes } = useGetFinanceSummaryQuery();
  const { data: expRes } = useGetExpensesQuery();
  const { data: incRes } = useGetIncomesQuery();

  const [createExpense, { isLoading: creatingExp }] = useCreateExpenseMutation();
  const [updateExpense, { isLoading: updatingExp }] = useUpdateExpenseMutation();
  const [deleteExpense, { isLoading: deletingExp }] = useDeleteExpenseMutation();
  const [bulkDeleteExpenses, { isLoading: bulkDeletingExp }] = useBulkDeleteExpensesMutation();
  const [approveExpense] = useApproveExpenseMutation();
  const [rejectExpense] = useRejectExpenseMutation();
  const [createIncome, { isLoading: creatingInc }] = useCreateIncomeMutation();
  const [updateIncome, { isLoading: updatingInc }] = useUpdateIncomeMutation();
  const [deleteIncome, { isLoading: deletingInc }] = useDeleteIncomeMutation();
  const [bulkDeleteIncomes, { isLoading: bulkDeletingInc }] = useBulkDeleteIncomesMutation();

  const summary = sumRes?.data;
  const expenses = expRes?.data || [];
  const incomes = incRes?.data || [];
  const activeList = tab === 'expenses' ? expenses : incomes;
  const pendingCount = expenses.filter((e) => e.status === 'Pending').length;
  const categories = summary?.expenseCategories || ['Stationery & Printing', 'Electricity & Gas (IESCO/SNGPL)', 'Miscellaneous'];
  const savingExp = creatingExp || updatingExp;
  const savingInc = creatingInc || updatingInc;
  const deleting = deletingExp || deletingInc || bulkDeletingExp || bulkDeletingInc;
  const allSelected = activeList.length > 0 && selectedIds.length === activeList.length;

  const switchTab = (nextTab) => {
    setTab(nextTab);
    setSelectedIds([]);
    setSelectMode(false);
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (allSelected) setSelectedIds([]);
    else setSelectedIds(activeList.map((item) => item.id));
  };

  const openNewExpense = () => {
    setEditingExpId(null);
    setExpForm({ title: '', category: categories[0] || 'Stationery & Printing', amount: '', method: 'Cash', date: karachiToday(), vendor: '', notes: '' });
    setExpModal(true);
  };

  const openEditExpense = (e) => {
    setDetailItem(null);
    setEditingExpId(e.id);
    setExpForm({
      title: e.title || '',
      category: e.category || categories[0] || 'Miscellaneous',
      amount: e.amount ?? '',
      method: e.method || 'Cash',
      date: e.date || karachiToday(),
      vendor: e.vendor || '',
      notes: e.notes || '',
    });
    setExpModal(true);
  };

  const openNewIncome = () => {
    setEditingIncId(null);
    setIncForm({ title: '', category: 'Other Income', amount: '', method: 'Cash', date: karachiToday(), notes: '' });
    setIncModal(true);
  };

  const openEditIncome = (i) => {
    setDetailItem(null);
    setEditingIncId(i.id);
    setIncForm({
      title: i.title || '',
      category: i.category || 'Other Income',
      amount: i.amount ?? '',
      method: i.method || 'Cash',
      date: i.date || karachiToday(),
      notes: i.notes || '',
    });
    setIncModal(true);
  };

  const handleApprove = async (id) => {
    try {
      await approveExpense(id).unwrap();
      dispatch(pushToast({ message: 'Expense approved.' }));
      setDetailItem((prev) => (prev?.type === 'expense' && prev.data.id === id ? { ...prev, data: { ...prev.data, status: 'Approved' } } : prev));
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Approval failed.' }));
    }
  };

  const handleReject = async (id) => {
    try {
      await rejectExpense({ id }).unwrap();
      dispatch(pushToast({ message: 'Expense rejected.' }));
      setDetailItem((prev) => (prev?.type === 'expense' && prev.data.id === id ? { ...prev, data: { ...prev.data, status: 'Rejected' } } : prev));
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Rejection failed.' }));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const isExp = deleteTarget.type === 'expense';
      if (deleteTarget.mode === 'single') {
        if (isExp) {
          await deleteExpense(deleteTarget.id).unwrap();
          dispatch(pushToast({ message: 'Expense deleted.' }));
        } else {
          await deleteIncome(deleteTarget.id).unwrap();
          dispatch(pushToast({ message: 'Income deleted.' }));
        }
        setSelectedIds((prev) => prev.filter((x) => x !== deleteTarget.id));
      } else if (deleteTarget.mode === 'bulk') {
        const res = isExp
          ? await bulkDeleteExpenses({ ids: selectedIds }).unwrap()
          : await bulkDeleteIncomes({ ids: selectedIds }).unwrap();
        dispatch(pushToast({ message: res.message }));
        setSelectedIds([]);
        setSelectMode(false);
      } else if (deleteTarget.mode === 'all') {
        const res = isExp
          ? await bulkDeleteExpenses({ all: true }).unwrap()
          : await bulkDeleteIncomes({ all: true }).unwrap();
        dispatch(pushToast({ message: res.message }));
        setSelectedIds([]);
        setSelectMode(false);
      }
      setDeleteTarget(null);
      setDetailItem(null);
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Delete failed.' }));
    }
  };

  const canEditExpense = (e) => isPrincipalOrAdmin || e.status === 'Pending';

  return (
    <div className="space-y-3.5 sm:space-y-5">

      {/* Fix #6: single unified header — mobile gets smaller text/buttons, desktop gets PageHeader */}
      <div className="sm:hidden flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">Finance</h2>
          <p className="text-[11px] text-slate-500 leading-tight">School balance, income &amp; expenses</p>
        </div>
        <div className="inline-flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={openNewExpense}
            className="h-8 px-2.5 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 shadow-sm cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Expense
          </button>
          <button
            type="button"
            onClick={openNewIncome}
            className="h-8 px-2.5 bg-primary-600 hover:bg-primary-700 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 shadow-sm cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Income
          </button>
        </div>
      </div>
      <div className="hidden sm:block">
        <PageHeader
          title="Finance Management"
          subtitle="School balance, income, expenses & cash/bank summaries"
          actions={
            <>
              <button
                type="button"
                onClick={openNewExpense}
                className="px-3.5 py-2 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 text-xs font-semibold rounded-lg inline-flex items-center gap-1 shadow-sm cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" /> Expense
              </button>
              <button
                type="button"
                onClick={openNewIncome}
                className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1 shadow-sm cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" /> Income
              </button>
            </>
          }
        />
      </div>

      {/* Hero Balance Card */}
      {summary && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0F766E] via-[#11999D] to-[#0B6B6E] text-white p-4 sm:p-5 lg:p-6 shadow-md">
          <div className="pointer-events-none absolute -top-12 -right-12 w-44 h-44 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-12 w-48 h-48 rounded-full bg-teal-300/10 blur-2xl" />

          <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 lg:gap-6">
            {/* Net Balance */}
            <button
              type="button"
              onClick={() => setSummaryModal('net')}
              className="text-left flex items-start justify-between lg:justify-start gap-3 lg:gap-4 lg:min-w-[260px] cursor-pointer active:opacity-90 transition-opacity group"
            >
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/15 backdrop-blur-sm border border-white/20 flex items-center justify-center shrink-0 order-2 lg:order-1">
                <Wallet className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0 order-1 lg:order-2">
                <div className="text-[11px] font-medium text-white/75 tracking-wide uppercase">Net Balance</div>
                <div className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums mt-0.5 truncate">
                  {formatPKR(summary.netBalance)}
                </div>
                <div className="text-[10px] sm:text-[11px] text-white/70 mt-1 hidden sm:block group-hover:text-white transition-colors">
                  Click for full balance summary
                </div>
              </div>
            </button>

            {/* KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 sm:gap-3 lg:flex-1 lg:max-w-2xl">
              <button
                type="button"
                onClick={() => setSummaryModal('income')}
                className="text-left rounded-xl bg-white/12 hover:bg-white/20 active:bg-white/25 backdrop-blur-sm border border-white/15 p-2.5 sm:p-3.5 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-medium text-white/80">
                  <span className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-emerald-400/25 flex items-center justify-center shrink-0">
                    <ArrowDownLeft className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-emerald-200" />
                  </span>
                  <span className="truncate">Income</span>
                </div>
                <div className="text-[13px] sm:text-base font-bold text-white mt-1.5 tabular-nums truncate">
                  {formatPKR(summary.totalIncome)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSummaryModal('outflow')}
                className="text-left rounded-xl bg-white/12 hover:bg-white/20 active:bg-white/25 backdrop-blur-sm border border-white/15 p-2.5 sm:p-3.5 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-medium text-white/80">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <span className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-rose-400/25 flex items-center justify-center shrink-0">
                      <ArrowUpRight className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-rose-200" />
                    </span>
                    <span className="truncate">Outflow</span>
                  </span>
                  {pendingCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-400/30 text-amber-100 text-[9px] font-bold leading-none shrink-0">
                      {pendingCount}
                    </span>
                  )}
                </div>
                <div className="text-[13px] sm:text-base font-bold text-white mt-1.5 tabular-nums truncate">
                  {formatPKR(summary.totalOutflow)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSummaryModal('cashbank')}
                className="col-span-2 lg:col-span-1 text-left rounded-xl bg-white/12 hover:bg-white/20 active:bg-white/25 backdrop-blur-sm border border-white/15 p-2.5 sm:p-3.5 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-medium text-white/80 mb-1">
                  <span className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-sky-400/25 flex items-center justify-center shrink-0">
                    <Landmark className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-sky-200" />
                  </span>
                  <span>Cash / Bank</span>
                </div>
                <div className="flex items-center justify-between gap-2 lg:flex-col lg:items-stretch lg:gap-0.5 text-[11px] tabular-nums">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-white/70">Cash</span>
                    <span className="font-bold text-white truncate">{formatPKR(summary.cashBalance)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-white/70">Bank</span>
                    <span className="font-bold text-white truncate">{formatPKR(summary.bankBalance)}</span>
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tabs + Toolbar — single row, tabs fill left, actions sit right */}
      <div className="flex items-center justify-between gap-2">
        {/* Tabs: grid-cols-2 on mobile so they fill the available left space naturally */}
        <div className="grid grid-cols-2 sm:inline-flex gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 flex-1 sm:flex-none">
          <button
            type="button"
            onClick={() => switchTab('expenses')}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
              tab === 'expenses'
                ? 'bg-white text-primary-700 shadow-sm ring-1 ring-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Expenses</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono leading-none ${
              tab === 'expenses' ? 'bg-primary-50 text-primary-700' : 'bg-slate-200/70 text-slate-500'
            }`}>
              {expenses.length}
            </span>
            {pendingCount > 0 && (
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" title={`${pendingCount} pending`} />
            )}
          </button>

          <button
            type="button"
            onClick={() => switchTab('incomes')}
            className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
              tab === 'incomes'
                ? 'bg-white text-primary-700 shadow-sm ring-1 ring-slate-200/80'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Incomes</span>
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono leading-none ${
              tab === 'incomes' ? 'bg-primary-50 text-primary-700' : 'bg-slate-200/70 text-slate-500'
            }`}>
              {incomes.length}
            </span>
          </button>
        </div>

        {/* Admin/Principal Select & Clear Actions — always on the right of the same row */}
        {isPrincipalOrAdmin && activeList.length > 0 && (
          <>
            {!selectMode ? (
              <div className="inline-flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectMode(true)}
                  className="min-w-[68px] px-2.5 py-1.5 bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 shadow-sm cursor-pointer transition-colors"
                >
                  <CheckSquare className="w-3.5 h-3.5" /> Select
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget({
                    mode: 'all',
                    type: tab === 'expenses' ? 'expense' : 'income',
                    count: activeList.length,
                  })}
                  className="min-w-[76px] px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 shadow-sm cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear All
                </button>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1 shrink-0 bg-slate-100/90 border border-slate-200/80 px-2 py-1 rounded-xl">
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-white rounded-lg cursor-pointer transition-colors whitespace-nowrap"
                >
                  {allSelected ? 'Unselect All' : `All (${activeList.length})`}
                </button>
                <button
                  type="button"
                  disabled={!selectedIds.length}
                  onClick={() => setDeleteTarget({
                    mode: 'bulk',
                    type: tab === 'expenses' ? 'expense' : 'income',
                    count: selectedIds.length,
                  })}
                  className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3 h-3" /> ({selectedIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => { setSelectMode(false); setSelectedIds([]); }}
                  className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-white rounded-lg cursor-pointer transition-colors"
                >
                  Done
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Expenses View ── */}
      {tab === 'expenses' ? (
        <>
          {/* Mobile cards */}
          <div className="sm:hidden bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden divide-y divide-slate-100 text-xs">
            {expenses.length === 0 ? (
              /* Fix #5: empty state with CTA */
              <div className="py-10 flex flex-col items-center gap-3 text-slate-400">
                <p>No expenses recorded yet.</p>
                <button
                  type="button"
                  onClick={openNewExpense}
                  className="h-8 px-3 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Expense
                </button>
              </div>
            ) : (
              expenses.map((e) => {
                const checked = selectedIds.includes(e.id);
                return (
                  <div
                    key={e.id}
                    onClick={() => (selectMode ? toggleSelect(e.id) : setDetailItem({ type: 'expense', data: e }))}
                    /* Fix #7: active:bg-slate-100 instead of slate-50 for clearer tap feedback */
                    className={`p-3 space-y-2 cursor-pointer transition-colors ${checked ? 'bg-primary-50/45' : 'active:bg-slate-100'}`}
                  >
                    <div className="flex items-start gap-2.5">
                      {selectMode ? (
                        /* Fix #2: mt-2.5 on checkbox to align with title text, same as expense card */
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {}}
                          className="w-4 h-4 accent-primary-600 rounded shrink-0 mt-2.5 pointer-events-none"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center shrink-0 mt-0.5">
                          <ArrowUpRight className="w-4 h-4" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-slate-900 text-[13px] leading-snug truncate">{e.title}</div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">{e.category}</div>
                      </div>
                      <div className="shrink-0 flex flex-col items-end gap-1">
                        <div className="font-bold text-slate-900 text-[13px] tabular-nums whitespace-nowrap">
                          {formatPKR(e.amount)}
                        </div>
                        <Badge label={e.status} />
                      </div>
                    </div>

                    {/* Fix #1: use dynamic indent — pl-6 in select mode (checkbox width), pl-11 otherwise (icon width) */}
                    <div
                      className={`flex items-center justify-between gap-2 ${selectMode ? 'pl-6' : 'pl-11'}`}
                      onClick={(ev) => ev.stopPropagation()}
                    >
                      <span className="text-[10px] text-slate-400 font-mono truncate">
                        {formatPKDate(e.date)}{e.method ? ` · ${e.method}` : ''}
                      </span>
                      {!selectMode && (
                        <div className="inline-flex items-center gap-0.5 shrink-0">
                          {canEditExpense(e) && (
                            <button
                              type="button"
                              onClick={() => openEditExpense(e)}
                              title="Edit"
                              className="w-7 h-7 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 inline-flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isPrincipalOrAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ mode: 'single', type: 'expense', id: e.id, title: e.title })}
                              title="Delete"
                              className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    {/* Fix #3: Approve/Reject removed from list cards — available in detail modal only */}
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop table */}
          <div className="hidden sm:block bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden text-xs">
            <div className="overflow-x-auto thin-scroll">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 font-semibold uppercase whitespace-nowrap">
                    {selectMode && (
                      <th className="py-3 px-4 w-10">
                        <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} className="w-4 h-4 accent-primary-600 rounded cursor-pointer" />
                      </th>
                    )}
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Title</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenses.length === 0 ? (
                    <tr>
                      <td colSpan={selectMode ? 8 : 7} className="py-8 text-center text-slate-400">
                        No expenses recorded yet.
                      </td>
                    </tr>
                  ) : (
                    expenses.map((e) => {
                      const checked = selectedIds.includes(e.id);
                      return (
                        <tr
                          key={e.id}
                          onClick={() => (selectMode ? toggleSelect(e.id) : setDetailItem({ type: 'expense', data: e }))}
                          className={`transition-colors cursor-pointer ${checked ? 'bg-primary-50/40' : 'hover:bg-slate-50/70'}`}
                        >
                          {selectMode && (
                            <td className="py-3 px-4">
                              <input type="checkbox" checked={checked} onChange={() => {}} className="w-4 h-4 accent-primary-600 rounded pointer-events-none" />
                            </td>
                          )}
                          <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">{formatPKDate(e.date)}</td>
                          <td className="py-3 px-4 font-semibold text-slate-900">{e.title}</td>
                          <td className="py-3 px-4 text-slate-600">{e.category}</td>
                          <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{e.method || 'Cash'}</td>
                          <td className="py-3 px-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">{formatPKR(e.amount)}</td>
                          <td className="py-3 px-4 whitespace-nowrap"><Badge label={e.status} /></td>
                          <td className="py-3 px-4 text-right whitespace-nowrap" onClick={(ev) => ev.stopPropagation()}>
                            <div className="inline-flex items-center gap-0.5">
                              {isPrincipalOrAdmin && e.status === 'Pending' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleApprove(e.id)}
                                    title="Approve"
                                    className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg cursor-pointer transition-colors"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleReject(e.id)}
                                    title="Reject"
                                    className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg cursor-pointer transition-colors mr-1"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                              {canEditExpense(e) && (
                                <button
                                  type="button"
                                  onClick={() => openEditExpense(e)}
                                  title="Edit"
                                  className="w-7 h-7 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 inline-flex items-center justify-center cursor-pointer transition-colors"
                                >
                                  <Edit className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {isPrincipalOrAdmin && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget({ mode: 'single', type: 'expense', id: e.id, title: e.title })}
                                  title="Delete"
                                  className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center cursor-pointer transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* ── Incomes View ── */
        <>
          {/* Mobile cards */}
          <div className="sm:hidden bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden divide-y divide-slate-100 text-xs">
            {incomes.length === 0 ? (
              /* Fix #5: empty state with CTA */
              <div className="py-10 flex flex-col items-center gap-3 text-slate-400">
                <p>No incomes recorded yet.</p>
                <button
                  type="button"
                  onClick={openNewIncome}
                  className="h-8 px-3 bg-primary-600 hover:bg-primary-700 text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" /> Record Income
                </button>
              </div>
            ) : (
              incomes.map((i) => {
                const checked = selectedIds.includes(i.id);
                return (
                  <div
                    key={i.id}
                    onClick={() => (selectMode ? toggleSelect(i.id) : setDetailItem({ type: 'income', data: i }))}
                    /* Fix #7: active:bg-slate-100 */
                    className={`p-3 space-y-2 cursor-pointer transition-colors ${checked ? 'bg-primary-50/45' : 'active:bg-slate-100'}`}
                  >
                    <div className="flex items-start gap-2.5">
                      {selectMode ? (
                        /* Fix #2: items-start + mt-2.5 to match expense card checkbox alignment */
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {}}
                          className="w-4 h-4 accent-primary-600 rounded shrink-0 mt-2.5 pointer-events-none"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                          <ArrowDownLeft className="w-4 h-4" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-slate-900 text-[13px] leading-snug truncate">{i.title}</div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">{i.category || 'Other Income'}</div>
                      </div>
                      <div className="shrink-0 font-bold text-emerald-700 text-[13px] tabular-nums whitespace-nowrap">
                        +{formatPKR(i.amount)}
                      </div>
                    </div>

                    {/* Fix #1: dynamic indent */}
                    <div
                      className={`flex items-center justify-between gap-2 ${selectMode ? 'pl-6' : 'pl-11'}`}
                      onClick={(ev) => ev.stopPropagation()}
                    >
                      <span className="text-[10px] text-slate-400 font-mono truncate">
                        {formatPKDate(i.date)}{i.method ? ` · ${i.method}` : ''}
                      </span>
                      {!selectMode && (
                        <div className="inline-flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditIncome(i)}
                            title="Edit"
                            className="w-7 h-7 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 inline-flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          {isPrincipalOrAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ mode: 'single', type: 'income', id: i.id, title: i.title })}
                              title="Delete"
                              className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop table */}
          <div className="hidden sm:block bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden text-xs">
            <div className="overflow-x-auto thin-scroll">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 font-semibold uppercase whitespace-nowrap">
                    {selectMode && (
                      <th className="py-3 px-4 w-10">
                        <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} className="w-4 h-4 accent-primary-600 rounded cursor-pointer" />
                      </th>
                    )}
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Title</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {incomes.length === 0 ? (
                    <tr>
                      <td colSpan={selectMode ? 7 : 6} className="py-8 text-center text-slate-400">
                        No incomes recorded yet.
                      </td>
                    </tr>
                  ) : (
                    incomes.map((i) => {
                      const checked = selectedIds.includes(i.id);
                      return (
                        <tr
                          key={i.id}
                          onClick={() => (selectMode ? toggleSelect(i.id) : setDetailItem({ type: 'income', data: i }))}
                          className={`transition-colors cursor-pointer ${checked ? 'bg-primary-50/40' : 'hover:bg-slate-50/70'}`}
                        >
                          {selectMode && (
                            <td className="py-3 px-4">
                              <input type="checkbox" checked={checked} onChange={() => {}} className="w-4 h-4 accent-primary-600 rounded pointer-events-none" />
                            </td>
                          )}
                          <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">{formatPKDate(i.date)}</td>
                          <td className="py-3 px-4 font-semibold text-slate-900">{i.title}</td>
                          <td className="py-3 px-4 text-slate-600">{i.category || 'Other Income'}</td>
                          <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{i.method || 'Cash'}</td>
                          <td className="py-3 px-4 text-right font-bold text-emerald-700 tabular-nums whitespace-nowrap">+{formatPKR(i.amount)}</td>
                          <td className="py-3 px-4 text-right whitespace-nowrap" onClick={(ev) => ev.stopPropagation()}>
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => openEditIncome(i)}
                                title="Edit"
                                className="w-7 h-7 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 inline-flex items-center justify-center cursor-pointer transition-colors"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              {isPrincipalOrAdmin && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget({ mode: 'single', type: 'income', id: i.id, title: i.title })}
                                  title="Delete"
                                  className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center cursor-pointer transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ── KPI Breakdown Modals ── */}
      {/* Fix #9: maxWidth changed to max-w-sm w-[calc(100%-2rem)] so there's always 1rem margin on each side */}
      <Modal
        open={Boolean(summaryModal)}
        onClose={() => setSummaryModal(null)}
        title={
          summaryModal === 'income' ? 'Income Breakdown'
            : summaryModal === 'outflow' ? 'Outflow Breakdown'
              : summaryModal === 'net' ? 'Net Balance Summary'
                : 'Cash & Bank Summary'
        }
        maxWidth="max-w-sm w-[calc(100%-2rem)]"
      >
        {summary && summaryModal === 'income' && (
          <div className="space-y-3 text-xs">
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200/80 text-center">
              <div className="text-[11px] font-semibold text-emerald-700">Total Income</div>
              <div className="text-2xl font-bold text-emerald-800 mt-0.5 tabular-nums">{formatPKR(summary.totalIncome)}</div>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-3.5 py-2.5 flex justify-between"><span className="text-slate-600">Fee Collections</span><span className="font-bold text-slate-900 tabular-nums">{formatPKR(summary.feeCollections)}</span></div>
              <div className="px-3.5 py-2.5 flex justify-between"><span className="text-slate-600">Other Income ({incomes.length})</span><span className="font-bold text-slate-900 tabular-nums">{formatPKR(summary.otherIncome)}</span></div>
            </div>
            <button
              type="button"
              onClick={() => { switchTab('incomes'); setSummaryModal(null); }}
              className="w-full py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-xl cursor-pointer transition-colors"
            >
              View Incomes List
            </button>
          </div>
        )}

        {summary && summaryModal === 'outflow' && (
          <div className="space-y-3 text-xs">
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200/80 text-center">
              <div className="text-[11px] font-semibold text-rose-700">Total Approved Outflow</div>
              <div className="text-2xl font-bold text-rose-800 mt-0.5 tabular-nums">{formatPKR(summary.totalOutflow)}</div>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-3.5 py-2.5 flex justify-between"><span className="text-slate-600">Approved Expenses</span><span className="font-bold text-slate-900 tabular-nums">{formatPKR(summary.approvedExpenses)}</span></div>
              <div className="px-3.5 py-2.5 flex justify-between"><span className="text-slate-600">Paid Payroll</span><span className="font-bold text-slate-900 tabular-nums">{formatPKR(summary.payrollTotal)}</span></div>
              <div className="px-3.5 py-2.5 flex justify-between bg-amber-50/50"><span className="text-amber-700 font-medium">Pending Expenses ({pendingCount})</span><span className="font-bold text-amber-800 tabular-nums">{formatPKR(summary.pendingExpenses)}</span></div>
            </div>
            <button
              type="button"
              onClick={() => { switchTab('expenses'); setSummaryModal(null); }}
              className="w-full py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-xl cursor-pointer transition-colors"
            >
              View Expenses List
            </button>
          </div>
        )}

        {summary && summaryModal === 'net' && (
          <div className="space-y-3 text-xs">
            <div className={`p-3.5 rounded-xl border text-center ${summary.netBalance < 0 ? 'bg-rose-50 border-rose-200/80' : 'bg-primary-50 border-primary-200/80'}`}>
              <div className={`text-[11px] font-semibold ${summary.netBalance < 0 ? 'text-rose-700' : 'text-primary-700'}`}>Net Balance</div>
              <div className={`text-2xl font-bold mt-0.5 tabular-nums ${summary.netBalance < 0 ? 'text-rose-800' : 'text-primary-800'}`}>
                {formatPKR(summary.netBalance)}
              </div>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-3.5 py-2.5 flex justify-between"><span className="text-slate-600">Total Income</span><span className="font-bold text-emerald-700 tabular-nums">+{formatPKR(summary.totalIncome)}</span></div>
              <div className="px-3.5 py-2.5 flex justify-between"><span className="text-slate-600">Approved Outflow</span><span className="font-bold text-rose-600 tabular-nums">−{formatPKR(summary.totalOutflow)}</span></div>
              <div className="px-3.5 py-2.5 flex justify-between bg-slate-50"><span className="text-slate-600">Cash Balance</span><span className="font-bold text-slate-900 tabular-nums">{formatPKR(summary.cashBalance)}</span></div>
              <div className="px-3.5 py-2.5 flex justify-between bg-slate-50"><span className="text-slate-600">Bank Balance</span><span className="font-bold text-sky-700 tabular-nums">{formatPKR(summary.bankBalance)}</span></div>
            </div>
          </div>
        )}

        {summary && summaryModal === 'cashbank' && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] font-semibold text-slate-500">Cash</div>
                <div className={`text-base font-bold mt-1 tabular-nums ${summary.cashBalance < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                  {formatPKR(summary.cashBalance)}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200">
                <div className="text-[11px] font-semibold text-sky-700">Bank / Digital</div>
                <div className={`text-base font-bold mt-1 tabular-nums ${summary.bankBalance < 0 ? 'text-rose-600' : 'text-sky-800'}`}>
                  {formatPKR(summary.bankBalance)}
                </div>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Includes fee payments, recorded incomes, approved expenses, and paid payroll grouped by Cash vs Bank/JazzCash/Easypaisa/Cheque.
            </p>
          </div>
        )}
      </Modal>

      {/* ── Record Detail Modal ── */}
      <Modal
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={detailItem?.type === 'expense' ? 'Expense Details' : 'Income Details'}
        maxWidth="max-w-md w-[calc(100%-2rem)]"
      >
        {detailItem && (() => {
          const isExp = detailItem.type === 'expense';
          const item = detailItem.data;
          return (
            <div className="space-y-3.5 text-xs">
              <div className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${isExp ? 'bg-rose-50/70 border-rose-200/80' : 'bg-emerald-50/70 border-emerald-200/80'}`}>
                <div className="min-w-0">
                  <div className={`text-[11px] font-semibold ${isExp ? 'text-rose-700' : 'text-emerald-700'}`}>
                    {isExp ? 'Expense Amount' : 'Income Amount'}
                  </div>
                  <div className={`text-2xl font-bold mt-0.5 tabular-nums ${isExp ? 'text-rose-800' : 'text-emerald-800'}`}>
                    {isExp ? '' : '+'}{formatPKR(item.amount)}
                  </div>
                </div>
                {isExp && <Badge label={item.status} />}
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-3.5 py-2.5 flex justify-between gap-3">
                  <span className="text-slate-500 shrink-0">Title</span>
                  <span className="font-semibold text-slate-900 text-right">{item.title}</span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between gap-3">
                  <span className="text-slate-500 shrink-0">Category</span>
                  <span className="font-medium text-slate-800 text-right">{item.category || (isExp ? 'Miscellaneous' : 'Other Income')}</span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between gap-3">
                  <span className="text-slate-500 shrink-0">Date</span>
                  <span className="font-mono text-slate-800">{formatPKDate(item.date)}</span>
                </div>
                <div className="px-3.5 py-2.5 flex justify-between gap-3">
                  <span className="text-slate-500 shrink-0">Method</span>
                  <span className="font-medium text-slate-800">{item.method || 'Cash'}</span>
                </div>
                {isExp && item.vendor && (
                  <div className="px-3.5 py-2.5 flex justify-between gap-3">
                    <span className="text-slate-500 shrink-0">Vendor</span>
                    <span className="font-medium text-slate-800 text-right">{item.vendor}</span>
                  </div>
                )}
                {item.notes && (
                  <div className="px-3.5 py-2.5 space-y-1">
                    <span className="text-slate-500 block">Notes</span>
                    <p className="text-slate-700 leading-relaxed">{item.notes}</p>
                  </div>
                )}
              </div>

              {/* Fix #3: Approve/Reject stay in detail modal — this is the right place for them */}
              {isExp && isPrincipalOrAdmin && item.status === 'Pending' && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleApprove(item.id)}
                    className="h-9 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  >
                    <Check className="w-4 h-4" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReject(item.id)}
                    className="h-9 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold rounded-xl inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
                  >
                    <X className="w-4 h-4" /> Reject
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                {isPrincipalOrAdmin ? (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ mode: 'single', type: detailItem.type, id: item.id, title: item.title })}
                    className="px-3.5 py-2 text-rose-600 hover:bg-rose-50 border border-rose-200 font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                ) : <span />}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailItem(null)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium cursor-pointer"
                  >
                    Close
                  </button>
                  {(!isExp || canEditExpense(item)) && (
                    <button
                      type="button"
                      onClick={() => (isExp ? openEditExpense(item) : openEditIncome(item))}
                      className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
                    >
                      <Edit className="w-3.5 h-3.5" /> Edit
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* ── Delete Confirmation Modal ── */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={
          deleteTarget?.mode === 'all'
            ? `Clear All ${deleteTarget.type === 'expense' ? 'Expenses' : 'Incomes'}`
            : deleteTarget?.mode === 'bulk'
              ? `Delete Selected (${deleteTarget.count})`
              : `Delete ${deleteTarget?.type === 'expense' ? 'Expense' : 'Income'}`
        }
        maxWidth="max-w-sm w-[calc(100%-2rem)]"
      >
        {deleteTarget && (
          <div className="space-y-4 text-xs">
            <p className="text-slate-600 leading-relaxed">
              {deleteTarget.mode === 'all' ? (
                <>Are you sure you want to permanently clear all <strong className="text-slate-900">{deleteTarget.count}</strong> {deleteTarget.type} record(s)? Your finance totals will recalculate immediately.</>
              ) : deleteTarget.mode === 'bulk' ? (
                <>Are you sure you want to permanently delete the <strong className="text-slate-900">{deleteTarget.count}</strong> selected {deleteTarget.type} record(s)?</>
              ) : (
                <>Are you sure you want to permanently delete <strong className="text-slate-900">&ldquo;{deleteTarget.title}&rdquo;</strong>? This will update your finance totals immediately.</>
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold shadow-sm disabled:opacity-60 cursor-pointer"
              >
                {deleting ? 'Deleting…' : deleteTarget.mode === 'all' ? 'Clear All' : 'Delete'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Add / Edit Expense Modal ── */}
      <Modal
        open={expModal}
        onClose={() => setExpModal(false)}
        title={editingExpId ? 'Edit Expense' : 'Submit Expense'}
        maxWidth="max-w-md w-[calc(100%-2rem)]"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const payload = { ...expForm, amount: Number(expForm.amount) };
              if (editingExpId) {
                await updateExpense({ id: editingExpId, ...payload }).unwrap();
                dispatch(pushToast({ message: 'Expense updated.' }));
              } else {
                await createExpense(payload).unwrap();
                dispatch(pushToast({ message: 'Expense submitted.' }));
              }
              setExpModal(false);
              setEditingExpId(null);
            } catch (err) {
              dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to save expense.' }));
            }
          }}
          className="space-y-3.5 text-xs"
        >
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Title</label>
            <input type="text" required placeholder="e.g. Electricity Bill" value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category</label>
            <select value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-400">
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Amount (Rs.)</label>
              <input type="number" required min={1} placeholder="0" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Date</label>
              <input type="date" required value={expForm.date} onChange={(e) => setExpForm({ ...expForm, date: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Payment Method</label>
              <select value={expForm.method} onChange={(e) => setExpForm({ ...expForm, method: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-400">
                {PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Vendor (optional)</label>
              <input type="text" placeholder="e.g. IESCO" value={expForm.vendor} onChange={(e) => setExpForm({ ...expForm, vendor: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400" />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Notes (optional)</label>
            <textarea rows={2} placeholder="Any extra details..." value={expForm.notes} onChange={(e) => setExpForm({ ...expForm, notes: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400 resize-none" />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setExpModal(false)} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium cursor-pointer">Cancel</button>
            <button type="submit" disabled={savingExp} className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold shadow-sm disabled:opacity-60 cursor-pointer">
              {savingExp ? 'Saving…' : editingExpId ? 'Save Changes' : 'Submit'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Add / Edit Income Modal ── */}
      <Modal
        open={incModal}
        onClose={() => setIncModal(false)}
        title={editingIncId ? 'Edit Income' : 'Record Income'}
        maxWidth="max-w-md w-[calc(100%-2rem)]"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const payload = { ...incForm, amount: Number(incForm.amount) };
              if (editingIncId) {
                await updateIncome({ id: editingIncId, ...payload }).unwrap();
                dispatch(pushToast({ message: 'Income updated.' }));
              } else {
                await createIncome(payload).unwrap();
                dispatch(pushToast({ message: 'Income recorded.' }));
              }
              setIncModal(false);
              setEditingIncId(null);
            } catch (err) {
              dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to save income.' }));
            }
          }}
          className="space-y-3.5 text-xs"
        >
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Title</label>
            <input type="text" required placeholder="e.g. Uniform Sales" value={incForm.title} onChange={(e) => setIncForm({ ...incForm, title: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Amount (Rs.)</label>
              <input type="number" required min={1} placeholder="0" value={incForm.amount} onChange={(e) => setIncForm({ ...incForm, amount: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Date</label>
              <input type="date" required value={incForm.date} onChange={(e) => setIncForm({ ...incForm, date: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Payment Method</label>
              <select value={incForm.method} onChange={(e) => setIncForm({ ...incForm, method: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-400">
                {PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            {/* Fix #4: income category is now a <select> like expense category */}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category</label>
              <select value={incForm.category} onChange={(e) => setIncForm({ ...incForm, category: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-400">
                {INCOME_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Notes (optional)</label>
            <textarea rows={2} placeholder="Any extra details..." value={incForm.notes} onChange={(e) => setIncForm({ ...incForm, notes: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400 resize-none" />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setIncModal(false)} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium cursor-pointer">Cancel</button>
            <button type="submit" disabled={savingInc} className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-semibold shadow-sm disabled:opacity-60 cursor-pointer">
              {savingInc ? 'Saving…' : editingIncId ? 'Save Changes' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
