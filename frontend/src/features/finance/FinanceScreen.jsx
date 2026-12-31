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

const INCOME_CATEGORIES = [
  'Other Income', 'Donations', 'Grants', 'Uniform Sales',
  'Book Sales', 'Canteen', 'Transport', 'Miscellaneous',
];

const inputCls = 'w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-primary-400 transition-colors placeholder:text-slate-400';
const labelCls = 'block text-xs font-semibold text-slate-600 mb-1.5';

export default function FinanceScreen() {
  const dispatch = useDispatch();
  const { isPrincipalOrAdmin } = useAuth();
  const [tab, setTab] = useState('expenses');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [expModal, setExpModal] = useState(false);
  const [incModal, setIncModal] = useState(false);
  const [editingExpId, setEditingExpId] = useState(null);
  const [editingIncId, setEditingIncId] = useState(null);
  const [detailItem, setDetailItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [summaryModal, setSummaryModal] = useState(null);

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

  const switchTab = (t) => { setTab(t); setSelectedIds([]); setSelectMode(false); };
  const toggleSelect = (id) => setSelectedIds((p) => p.includes(id) ? p.filter((x) => x !== id) : [...p, id]);
  const toggleSelectAll = () => allSelected ? setSelectedIds([]) : setSelectedIds(activeList.map((i) => i.id));

  const openNewExpense = () => {
    setEditingExpId(null);
    setExpForm({ title: '', category: categories[0] || 'Stationery & Printing', amount: '', method: 'Cash', date: karachiToday(), vendor: '', notes: '' });
    setExpModal(true);
  };
  const openEditExpense = (e) => {
    setDetailItem(null);
    setEditingExpId(e.id);
    setExpForm({ title: e.title || '', category: e.category || categories[0] || 'Miscellaneous', amount: e.amount ?? '', method: e.method || 'Cash', date: e.date || karachiToday(), vendor: e.vendor || '', notes: e.notes || '' });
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
    setIncForm({ title: i.title || '', category: i.category || 'Other Income', amount: i.amount ?? '', method: i.method || 'Cash', date: i.date || karachiToday(), notes: i.notes || '' });
    setIncModal(true);
  };

  const handleApprove = async (id) => {
    try {
      await approveExpense(id).unwrap();
      dispatch(pushToast({ message: 'Expense approved.' }));
      setDetailItem((prev) => prev?.type === 'expense' && prev.data.id === id ? { ...prev, data: { ...prev.data, status: 'Approved' } } : prev);
    } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Approval failed.' })); }
  };
  const handleReject = async (id) => {
    try {
      await rejectExpense({ id }).unwrap();
      dispatch(pushToast({ message: 'Expense rejected.' }));
      setDetailItem((prev) => prev?.type === 'expense' && prev.data.id === id ? { ...prev, data: { ...prev.data, status: 'Rejected' } } : prev);
    } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Rejection failed.' })); }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const isExp = deleteTarget.type === 'expense';
      if (deleteTarget.mode === 'single') {
        isExp ? await deleteExpense(deleteTarget.id).unwrap() : await deleteIncome(deleteTarget.id).unwrap();
        dispatch(pushToast({ message: isExp ? 'Expense deleted.' : 'Income deleted.' }));
        setSelectedIds((p) => p.filter((x) => x !== deleteTarget.id));
      } else if (deleteTarget.mode === 'bulk') {
        const res = isExp ? await bulkDeleteExpenses({ ids: selectedIds }).unwrap() : await bulkDeleteIncomes({ ids: selectedIds }).unwrap();
        dispatch(pushToast({ message: res.message }));
        setSelectedIds([]); setSelectMode(false);
      } else if (deleteTarget.mode === 'all') {
        const res = isExp ? await bulkDeleteExpenses({ all: true }).unwrap() : await bulkDeleteIncomes({ all: true }).unwrap();
        dispatch(pushToast({ message: res.message }));
        setSelectedIds([]); setSelectMode(false);
      }
      setDeleteTarget(null); setDetailItem(null);
    } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Delete failed.' })); }
  };

  const canEditExpense = (e) => isPrincipalOrAdmin || e.status === 'Pending';

  /* ─── shared form field helpers ─── */
  const ef = (k) => ({ value: expForm[k], onChange: (ev) => setExpForm({ ...expForm, [k]: ev.target.value }) });
  const inf = (k) => ({ value: incForm[k], onChange: (ev) => setIncForm({ ...incForm, [k]: ev.target.value }) });

  return (
    <div className="space-y-4 sm:space-y-5">

      {/* ── Header ── */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight truncate">Finance</h1>
          <p className="text-xs text-slate-500 mt-0.5 hidden sm:block">School balance, income &amp; expenses</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openNewExpense}
            className="h-9 px-3 sm:px-4 bg-white hover:bg-rose-50 active:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Expense</span>
          </button>
          <button
            type="button"
            onClick={openNewIncome}
            className="h-9 px-3 sm:px-4 bg-primary-600 hover:bg-primary-700 active:bg-primary-800 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Income</span>
          </button>
        </div>
      </div>

      {/* ── Hero Balance Card ── */}
      {summary && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a6560] via-[#0d8a8e] to-[#0a7a7e] text-white shadow-lg">
          <div className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full bg-white/8 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-16 w-64 h-64 rounded-full bg-teal-200/8 blur-3xl" />

          {/* Net Balance row */}
          <button
            type="button"
            onClick={() => setSummaryModal('net')}
            className="relative w-full text-left px-4 pt-4 pb-3 sm:px-5 sm:pt-5 cursor-pointer active:bg-white/5 transition-colors"
          >
            <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest uppercase text-white/60 mb-1">Net Balance</p>
            <p className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums leading-none">
              {formatPKR(summary.netBalance)}
            </p>
            <p className="text-[10px] text-white/50 mt-1.5">Tap to see full breakdown</p>
          </button>

          {/* Divider */}
          <div className="relative mx-4 sm:mx-5 border-t border-white/10" />

          {/* KPI row — 3 tiles on mobile, same 3 on desktop */}
          <div className="relative grid grid-cols-3 divide-x divide-white/10">
            {/* Income */}
            <button
              type="button"
              onClick={() => setSummaryModal('income')}
              className="text-left px-3 py-3 sm:px-4 sm:py-4 hover:bg-white/5 active:bg-white/10 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-1 mb-1.5">
                <span className="w-4 h-4 rounded-full bg-emerald-400/20 flex items-center justify-center shrink-0">
                  <ArrowDownLeft className="w-2.5 h-2.5 text-emerald-300" />
                </span>
                <span className="text-[9px] sm:text-[10px] font-semibold text-white/60 uppercase tracking-wide truncate">Income</span>
              </div>
              <p className="text-xs sm:text-sm font-bold tabular-nums text-white truncate">{formatPKR(summary.totalIncome)}</p>
            </button>

            {/* Outflow */}
            <button
              type="button"
              onClick={() => setSummaryModal('outflow')}
              className="text-left px-3 py-3 sm:px-4 sm:py-4 hover:bg-white/5 active:bg-white/10 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1 mb-1.5">
                <div className="flex items-center gap-1 min-w-0">
                  <span className="w-4 h-4 rounded-full bg-rose-400/20 flex items-center justify-center shrink-0">
                    <ArrowUpRight className="w-2.5 h-2.5 text-rose-300" />
                  </span>
                  <span className="text-[9px] sm:text-[10px] font-semibold text-white/60 uppercase tracking-wide truncate">Outflow</span>
                </div>
                {pendingCount > 0 && (
                  <span className="px-1 py-0.5 rounded-full bg-amber-400/25 text-amber-200 text-[8px] font-bold leading-none shrink-0">{pendingCount}</span>
                )}
              </div>
              <p className="text-xs sm:text-sm font-bold tabular-nums text-white truncate">{formatPKR(summary.totalOutflow)}</p>
            </button>

            {/* Cash / Bank */}
            <button
              type="button"
              onClick={() => setSummaryModal('cashbank')}
              className="text-left px-3 py-3 sm:px-4 sm:py-4 hover:bg-white/5 active:bg-white/10 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-1 mb-1.5">
                <span className="w-4 h-4 rounded-full bg-sky-400/20 flex items-center justify-center shrink-0">
                  <Landmark className="w-2.5 h-2.5 text-sky-300" />
                </span>
                <span className="text-[9px] sm:text-[10px] font-semibold text-white/60 uppercase tracking-wide">Cash/Bank</span>
              </div>
              <p className="text-[10px] sm:text-xs tabular-nums text-white/80 leading-snug">
                <span className="font-bold text-white">{formatPKR(summary.cashBalance)}</span>
                <span className="block text-white/50 text-[9px]">Bk {formatPKR(summary.bankBalance)}</span>
              </p>
            </button>
          </div>
        </div>
      )}

      {/* ── Tabs + Toolbar ── */}
      <div className={`flex gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3 ${selectMode ? 'flex-col' : 'flex-row items-center justify-between'}`}>
        {/* Tabs — left */}
        <div className={`flex gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 min-w-0 ${selectMode ? 'w-full sm:w-auto' : 'flex-1 sm:flex-none'}`}>
          {[
            { key: 'expenses', label: 'Expenses', count: expenses.length, dot: pendingCount > 0 },
            { key: 'incomes', label: 'Incomes', count: incomes.length, dot: false },
          ].map(({ key, label, count, dot }) => (
            <button
              key={key}
              type="button"
              onClick={() => switchTab(key)}
              className={`flex-1 sm:flex-none px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                tab === key
                  ? 'bg-white text-primary-700 shadow-sm ring-1 ring-black/5'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {label}
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none tabular-nums ${
                tab === key ? 'bg-primary-100 text-primary-700' : 'bg-slate-200 text-slate-500'
              }`}>{count}</span>
              {dot && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />}
            </button>
          ))}
        </div>

        {/* Actions — right side */}
        {isPrincipalOrAdmin && activeList.length > 0 && (
          !selectMode ? (
            <div className="flex items-center gap-1.5 shrink-0 sm:ml-auto">
              <button
                type="button"
                onClick={() => setSelectMode(true)}
                title="Select items"
                className="h-9 px-2.5 sm:px-3.5 bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors whitespace-nowrap"
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Select</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget({ mode: 'all', type: tab === 'expenses' ? 'expense' : 'income', count: activeList.length })}
                title="Clear all"
                className="h-9 px-2.5 sm:px-3.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Clear All</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between sm:justify-end gap-1.5 w-full sm:w-auto shrink-0 sm:ml-auto bg-white border border-slate-200 px-2 py-1.5 rounded-xl shadow-sm">
              <button
                type="button"
                onClick={toggleSelectAll}
                className="h-8 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors whitespace-nowrap"
              >
                {allSelected ? 'Deselect All' : 'Select All'}
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!selectedIds.length}
                  onClick={() => setDeleteTarget({ mode: 'bulk', type: tab === 'expenses' ? 'expense' : 'income', count: selectedIds.length })}
                  className="h-8 px-3 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete{selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setSelectMode(false); setSelectedIds([]); }}
                  className="h-8 px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer transition-colors whitespace-nowrap"
                >
                  Done
                </button>
              </div>
            </div>
          )
        )}
      </div>

      {/* ── List (shared for both tabs) ── */}
      {(() => {
        const isExp = tab === 'expenses';
        const list = isExp ? expenses : incomes;

        /* ── Mobile cards ── */
        const mobileList = (
          <div className="sm:hidden rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden divide-y divide-slate-100">
            {list.length === 0 ? (
              <div className="py-12 flex flex-col items-center gap-3">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${isExp ? 'bg-rose-50' : 'bg-emerald-50'}`}>
                  {isExp ? <ArrowUpRight className="w-6 h-6 text-rose-400" /> : <ArrowDownLeft className="w-6 h-6 text-emerald-400" />}
                </div>
                <p className="text-sm font-medium text-slate-500">{isExp ? 'No expenses yet' : 'No incomes yet'}</p>
                <button
                  type="button"
                  onClick={isExp ? openNewExpense : openNewIncome}
                  className={`h-9 px-4 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isExp ? 'bg-rose-600 hover:bg-rose-700 text-white' : 'bg-primary-600 hover:bg-primary-700 text-white'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" /> {isExp ? 'Add Expense' : 'Record Income'}
                </button>
              </div>
            ) : list.map((item) => {
              const checked = selectedIds.includes(item.id);
              const isExpItem = isExp;
              return (
                <div
                  key={item.id}
                  onClick={() => selectMode ? toggleSelect(item.id) : setDetailItem({ type: isExpItem ? 'expense' : 'income', data: item })}
                  className={`px-4 py-3.5 cursor-pointer transition-colors ${checked ? 'bg-primary-50/60' : 'active:bg-slate-50'}`}
                >
                  {/* Row 1: icon/checkbox + title + amount */}
                  <div className="flex items-center gap-3">
                    {selectMode ? (
                      <input type="checkbox" checked={checked} onChange={() => {}} className="w-4 h-4 accent-primary-600 rounded shrink-0 pointer-events-none" />
                    ) : (
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        isExpItem ? 'bg-rose-50 text-rose-500' : 'bg-emerald-50 text-emerald-600'
                      }`}>
                        {isExpItem ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownLeft className="w-4 h-4" />}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate leading-tight">{item.title}</p>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">{item.category || (isExpItem ? 'Miscellaneous' : 'Other Income')}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className={`text-sm font-bold tabular-nums ${isExpItem ? 'text-slate-900' : 'text-emerald-700'}`}>
                        {isExpItem ? '' : '+'}{formatPKR(item.amount)}
                      </p>
                      {isExpItem && <div className="mt-1"><Badge label={item.status} /></div>}
                    </div>
                  </div>

                  {/* Row 2: date/method + actions */}
                  <div
                    className={`flex items-center justify-between gap-2 mt-2 ${selectMode ? 'pl-7' : 'pl-12'}`}
                    onClick={(ev) => ev.stopPropagation()}
                  >
                    <span className="text-[10px] text-slate-400 font-mono truncate">
                      {formatPKDate(item.date)}{item.method ? ` · ${item.method}` : ''}
                    </span>
                    {!selectMode && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        {(!isExpItem || canEditExpense(item)) && (
                          <button
                            type="button"
                            onClick={() => isExpItem ? openEditExpense(item) : openEditIncome(item)}
                            className="w-7 h-7 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isPrincipalOrAdmin && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ mode: 'single', type: isExpItem ? 'expense' : 'income', id: item.id, title: item.title })}
                            className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        );

        /* ── Desktop table ── */
        const desktopTable = (
          <div className="hidden sm:block bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    {selectMode && (
                      <th className="py-3.5 px-4 w-10">
                        <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} className="w-4 h-4 accent-primary-600 rounded cursor-pointer" />
                      </th>
                    )}
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4">Title</th>
                    <th className="py-3.5 px-4">Category</th>
                    <th className="py-3.5 px-4">Method</th>
                    <th className="py-3.5 px-4 text-right">Amount</th>
                    {isExp && <th className="py-3.5 px-4">Status</th>}
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.length === 0 ? (
                    <tr>
                      <td colSpan={isExp ? (selectMode ? 8 : 7) : (selectMode ? 7 : 6)} className="py-10 text-center text-slate-400 text-sm">
                        {isExp ? 'No expenses recorded yet.' : 'No incomes recorded yet.'}
                      </td>
                    </tr>
                  ) : list.map((item) => {
                    const checked = selectedIds.includes(item.id);
                    return (
                      <tr
                        key={item.id}
                        onClick={() => selectMode ? toggleSelect(item.id) : setDetailItem({ type: isExp ? 'expense' : 'income', data: item })}
                        className={`transition-colors cursor-pointer ${checked ? 'bg-primary-50/40' : 'hover:bg-slate-50/60'}`}
                      >
                        {selectMode && (
                          <td className="py-3.5 px-4">
                            <input type="checkbox" checked={checked} onChange={() => {}} className="w-4 h-4 accent-primary-600 rounded pointer-events-none" />
                          </td>
                        )}
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">{formatPKDate(item.date)}</td>
                        <td className="py-3.5 px-4 font-semibold text-slate-900">{item.title}</td>
                        <td className="py-3.5 px-4 text-slate-500 text-xs">{item.category || (isExp ? 'Miscellaneous' : 'Other Income')}</td>
                        <td className="py-3.5 px-4 text-slate-500 text-xs whitespace-nowrap">{item.method || 'Cash'}</td>
                        <td className={`py-3.5 px-4 text-right font-bold tabular-nums whitespace-nowrap ${isExp ? 'text-slate-900' : 'text-emerald-700'}`}>
                          {isExp ? '' : '+'}{formatPKR(item.amount)}
                        </td>
                        {isExp && <td className="py-3.5 px-4 whitespace-nowrap"><Badge label={item.status} /></td>}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap" onClick={(ev) => ev.stopPropagation()}>
                          <div className="inline-flex items-center gap-0.5">
                            {isExp && isPrincipalOrAdmin && item.status === 'Pending' && (
                              <>
                                <button type="button" onClick={() => handleApprove(item.id)} title="Approve"
                                  className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg cursor-pointer transition-colors">
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button type="button" onClick={() => handleReject(item.id)} title="Reject"
                                  className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg cursor-pointer transition-colors mr-1">
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {(!isExp || canEditExpense(item)) && (
                              <button type="button" onClick={() => isExp ? openEditExpense(item) : openEditIncome(item)} title="Edit"
                                className="w-8 h-8 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 flex items-center justify-center cursor-pointer transition-colors">
                                <Edit className="w-4 h-4" />
                              </button>
                            )}
                            {isPrincipalOrAdmin && (
                              <button type="button" onClick={() => setDeleteTarget({ mode: 'single', type: isExp ? 'expense' : 'income', id: item.id, title: item.title })} title="Delete"
                                className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center cursor-pointer transition-colors">
                                <Trash2 className="w-4 h-4" />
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
        );

        return <>{mobileList}{desktopTable}</>;
      })()}

      {/* ── KPI Breakdown Modals ── */}
      <Modal
        open={Boolean(summaryModal)}
        onClose={() => setSummaryModal(null)}
        title={
          summaryModal === 'income' ? 'Income Breakdown'
            : summaryModal === 'outflow' ? 'Outflow Breakdown'
              : summaryModal === 'net' ? 'Net Balance Summary'
                : 'Cash & Bank Summary'
        }
        maxWidth="max-w-sm"
      >
        {summary && summaryModal === 'income' && (
          <div className="space-y-3 text-sm">
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200/80 text-center">
              <p className="text-xs font-semibold text-emerald-700 mb-1">Total Income</p>
              <p className="text-2xl font-black text-emerald-800 tabular-nums">{formatPKR(summary.totalIncome)}</p>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 flex justify-between text-sm"><span className="text-slate-600">Fee Collections</span><span className="font-bold text-slate-900 tabular-nums">{formatPKR(summary.feeCollections)}</span></div>
              <div className="px-4 py-3 flex justify-between text-sm"><span className="text-slate-600">Other Income ({incomes.length})</span><span className="font-bold text-slate-900 tabular-nums">{formatPKR(summary.otherIncome)}</span></div>
            </div>
            <button type="button" onClick={() => { switchTab('incomes'); setSummaryModal(null); }}
              className="w-full py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold rounded-xl cursor-pointer transition-colors">
              View Incomes List
            </button>
          </div>
        )}
        {summary && summaryModal === 'outflow' && (
          <div className="space-y-3 text-sm">
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200/80 text-center">
              <p className="text-xs font-semibold text-rose-700 mb-1">Total Approved Outflow</p>
              <p className="text-2xl font-black text-rose-800 tabular-nums">{formatPKR(summary.totalOutflow)}</p>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 flex justify-between"><span className="text-slate-600">Approved Expenses</span><span className="font-bold text-slate-900 tabular-nums">{formatPKR(summary.approvedExpenses)}</span></div>
              <div className="px-4 py-3 flex justify-between"><span className="text-slate-600">Paid Payroll</span><span className="font-bold text-slate-900 tabular-nums">{formatPKR(summary.payrollTotal)}</span></div>
              <div className="px-4 py-3 flex justify-between bg-amber-50/60"><span className="text-amber-700 font-medium">Pending ({pendingCount})</span><span className="font-bold text-amber-800 tabular-nums">{formatPKR(summary.pendingExpenses)}</span></div>
            </div>
            <button type="button" onClick={() => { switchTab('expenses'); setSummaryModal(null); }}
              className="w-full py-2.5 bg-primary-600 hover:bg-primary-700 text-white text-sm font-semibold rounded-xl cursor-pointer transition-colors">
              View Expenses List
            </button>
          </div>
        )}
        {summary && summaryModal === 'net' && (
          <div className="space-y-3 text-sm">
            <div className={`p-4 rounded-2xl border text-center ${summary.netBalance < 0 ? 'bg-rose-50 border-rose-200/80' : 'bg-primary-50 border-primary-200/80'}`}>
              <p className={`text-xs font-semibold mb-1 ${summary.netBalance < 0 ? 'text-rose-700' : 'text-primary-700'}`}>Net Balance</p>
              <p className={`text-2xl font-black tabular-nums ${summary.netBalance < 0 ? 'text-rose-800' : 'text-primary-800'}`}>{formatPKR(summary.netBalance)}</p>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 flex justify-between"><span className="text-slate-600">Total Income</span><span className="font-bold text-emerald-700 tabular-nums">+{formatPKR(summary.totalIncome)}</span></div>
              <div className="px-4 py-3 flex justify-between"><span className="text-slate-600">Approved Outflow</span><span className="font-bold text-rose-600 tabular-nums">−{formatPKR(summary.totalOutflow)}</span></div>
              <div className="px-4 py-3 flex justify-between bg-slate-50"><span className="text-slate-600">Cash Balance</span><span className="font-bold text-slate-900 tabular-nums">{formatPKR(summary.cashBalance)}</span></div>
              <div className="px-4 py-3 flex justify-between bg-slate-50"><span className="text-slate-600">Bank Balance</span><span className="font-bold text-sky-700 tabular-nums">{formatPKR(summary.bankBalance)}</span></div>
            </div>
          </div>
        )}
        {summary && summaryModal === 'cashbank' && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-center">
                <p className="text-xs font-semibold text-slate-500 mb-1">Cash</p>
                <p className={`text-lg font-black tabular-nums ${summary.cashBalance < 0 ? 'text-rose-600' : 'text-slate-900'}`}>{formatPKR(summary.cashBalance)}</p>
              </div>
              <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 text-center">
                <p className="text-xs font-semibold text-sky-700 mb-1">Bank / Digital</p>
                <p className={`text-lg font-black tabular-nums ${summary.bankBalance < 0 ? 'text-rose-600' : 'text-sky-800'}`}>{formatPKR(summary.bankBalance)}</p>
              </div>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Grouped by Cash vs Bank/JazzCash/Easypaisa/Cheque across fee payments, incomes, approved expenses and payroll.
            </p>
          </div>
        )}
      </Modal>

      {/* ── Detail Modal ── */}
      <Modal
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={detailItem?.type === 'expense' ? 'Expense Details' : 'Income Details'}
        maxWidth="max-w-md"
      >
        {detailItem && (() => {
          const isExp = detailItem.type === 'expense';
          const item = detailItem.data;
          return (
            <div className="space-y-4 text-sm">
              {/* Amount hero */}
              <div className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${isExp ? 'bg-rose-50 border-rose-200/80' : 'bg-emerald-50 border-emerald-200/80'}`}>
                <div>
                  <p className={`text-xs font-semibold mb-0.5 ${isExp ? 'text-rose-600' : 'text-emerald-600'}`}>{isExp ? 'Expense Amount' : 'Income Amount'}</p>
                  <p className={`text-2xl font-black tabular-nums ${isExp ? 'text-rose-800' : 'text-emerald-800'}`}>{isExp ? '' : '+'}{formatPKR(item.amount)}</p>
                </div>
                {isExp && <Badge label={item.status} />}
              </div>

              {/* Detail rows */}
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden text-sm">
                {[
                  ['Title', item.title],
                  ['Category', item.category || (isExp ? 'Miscellaneous' : 'Other Income')],
                  ['Date', <span className="font-mono">{formatPKDate(item.date)}</span>],
                  ['Method', item.method || 'Cash'],
                  ...(isExp && item.vendor ? [['Vendor', item.vendor]] : []),
                ].map(([label, val]) => (
                  <div key={label} className="px-4 py-2.5 flex justify-between gap-3">
                    <span className="text-slate-500 shrink-0">{label}</span>
                    <span className="font-medium text-slate-900 text-right">{val}</span>
                  </div>
                ))}
                {item.notes && (
                  <div className="px-4 py-3 space-y-1">
                    <p className="text-xs text-slate-500">Notes</p>
                    <p className="text-slate-700 leading-relaxed">{item.notes}</p>
                  </div>
                )}
              </div>

              {/* Approve / Reject */}
              {isExp && isPrincipalOrAdmin && item.status === 'Pending' && (
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => handleApprove(item.id)}
                    className="h-10 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                    <Check className="w-4 h-4" /> Approve
                  </button>
                  <button type="button" onClick={() => handleReject(item.id)}
                    className="h-10 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
                    <X className="w-4 h-4" /> Reject
                  </button>
                </div>
              )}

              {/* Footer actions */}
              <div className="flex items-center justify-between gap-2 pt-1">
                {isPrincipalOrAdmin ? (
                  <button type="button" onClick={() => setDeleteTarget({ mode: 'single', type: detailItem.type, id: item.id, title: item.title })}
                    className="h-9 px-3.5 text-rose-600 hover:bg-rose-50 border border-rose-200 font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors text-sm">
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                ) : <span />}
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setDetailItem(null)}
                    className="h-9 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium text-sm cursor-pointer">
                    Close
                  </button>
                  {(!isExp || canEditExpense(item)) && (
                    <button type="button" onClick={() => isExp ? openEditExpense(item) : openEditIncome(item)}
                      className="h-9 px-4 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition-colors text-sm">
                      <Edit className="w-3.5 h-3.5" /> Edit
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* ── Delete Confirm Modal ── */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={
          deleteTarget?.mode === 'all' ? `Clear All ${deleteTarget.type === 'expense' ? 'Expenses' : 'Incomes'}`
            : deleteTarget?.mode === 'bulk' ? `Delete Selected (${deleteTarget.count})`
              : `Delete ${deleteTarget?.type === 'expense' ? 'Expense' : 'Income'}`
        }
        maxWidth="max-w-sm"
      >
        {deleteTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-slate-600 leading-relaxed">
              {deleteTarget.mode === 'all'
                ? <>Permanently clear all <strong className="text-slate-900">{deleteTarget.count}</strong> {deleteTarget.type} record(s)? Finance totals will update immediately.</>
                : deleteTarget.mode === 'bulk'
                  ? <>Permanently delete <strong className="text-slate-900">{deleteTarget.count}</strong> selected {deleteTarget.type} record(s)?</>
                  : <>Permanently delete <strong className="text-slate-900">&ldquo;{deleteTarget.title}&rdquo;</strong>? Finance totals will update immediately.</>
              }
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)}
                className="h-9 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium cursor-pointer">
                Cancel
              </button>
              <button type="button" disabled={deleting} onClick={handleConfirmDelete}
                className="h-9 px-4 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold shadow-sm disabled:opacity-60 cursor-pointer">
                {deleting ? 'Deleting…' : deleteTarget.mode === 'all' ? 'Clear All' : 'Delete'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Add / Edit Expense Modal ── */}
      <Modal open={expModal} onClose={() => setExpModal(false)} title={editingExpId ? 'Edit Expense' : 'Submit Expense'} maxWidth="max-w-md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const payload = { ...expForm, amount: Number(expForm.amount) };
              editingExpId
                ? await updateExpense({ id: editingExpId, ...payload }).unwrap()
                : await createExpense(payload).unwrap();
              dispatch(pushToast({ message: editingExpId ? 'Expense updated.' : 'Expense submitted.' }));
              setExpModal(false); setEditingExpId(null);
            } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to save expense.' })); }
          }}
          className="space-y-4"
        >
          <div>
            <label className={labelCls}>Title</label>
            <input type="text" required placeholder="e.g. Electricity Bill" {...ef('title')} className={inputCls} />
          </div>
          <div>
            <label className={labelCls}>Category</label>
            <select {...ef('category')} className={inputCls}>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Amount (Rs.)</label>
              <input type="number" required min={1} placeholder="0" {...ef('amount')} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Date</label>
              <input type="date" required {...ef('date')} className={inputCls} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Payment Method</label>
              <select {...ef('method')} className={inputCls}>
                {PAY_METHODS.map((m) => <option key={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Vendor (optional)</label>
              <input type="text" placeholder="e.g. IESCO" {...ef('vendor')} className={inputCls} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Notes (optional)</label>
            <textarea rows={2} placeholder="Any extra details..." {...ef('notes')} className={`${inputCls} resize-none`} />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setExpModal(false)} className="h-10 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium cursor-pointer text-sm">Cancel</button>
            <button type="submit" disabled={savingExp} className="h-10 px-5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold shadow-sm disabled:opacity-60 cursor-pointer text-sm">
              {savingExp ? 'Saving…' : editingExpId ? 'Save Changes' : 'Submit'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Add / Edit Income Modal ── */}
      <Modal open={incModal} onClose={() => setIncModal(false)} title={editingIncId ? 'Edit Income' : 'Record Income'} maxWidth="max-w-md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const payload = { ...incForm, amount: Number(incForm.amount) };
              editingIncId
                ? await updateIncome({ id: editingIncId, ...payload }).unwrap()
                : await createIncome(payload).unwrap();
              dispatch(pushToast({ message: editingIncId ? 'Income updated.' : 'Income recorded.' }));
              setIncModal(false); setEditingIncId(null);
            } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to save income.' })); }
          }}
          className="space-y-4"
        >
          <div>
            <label className={labelCls}>Title</label>
            <input type="text" required placeholder="e.g. Uniform Sales" {...inf('title')} className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Amount (Rs.)</label>
              <input type="number" required min={1} placeholder="0" {...inf('amount')} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Date</label>
              <input type="date" required {...inf('date')} className={inputCls} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Payment Method</label>
              <select {...inf('method')} className={inputCls}>
                {PAY_METHODS.map((m) => <option key={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Category</label>
              <select {...inf('category')} className={inputCls}>
                {INCOME_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className={labelCls}>Notes (optional)</label>
            <textarea rows={2} placeholder="Any extra details..." {...inf('notes')} className={`${inputCls} resize-none`} />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setIncModal(false)} className="h-10 px-5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium cursor-pointer text-sm">Cancel</button>
            <button type="submit" disabled={savingInc} className="h-10 px-5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold shadow-sm disabled:opacity-60 cursor-pointer text-sm">
              {savingInc ? 'Saving…' : editingIncId ? 'Save Changes' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
