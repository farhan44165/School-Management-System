import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Check, Plus, X } from 'lucide-react';
import {
  useGetFinanceSummaryQuery, useGetExpensesQuery, useGetIncomesQuery,
  useCreateExpenseMutation, useApproveExpenseMutation, useRejectExpenseMutation, useCreateIncomeMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { formatPKDate, formatPKR, karachiToday, PAY_METHODS } from '../../utils/pkHelpers.js';

export default function FinanceScreen() {
  const dispatch = useDispatch();
  const { isPrincipalOrAdmin } = useAuth();
  const [tab, setTab] = useState('expenses');
  const [expModal, setExpModal] = useState(false);
  const [incModal, setIncModal] = useState(false);
  const [expForm, setExpForm] = useState({ title: '', category: 'Stationery & Printing', amount: '', method: 'Cash', date: karachiToday(), vendor: '' });
  const [incForm, setIncForm] = useState({ title: '', amount: '', method: 'Cash', date: karachiToday() });

  const { data: sumRes } = useGetFinanceSummaryQuery();
  const { data: expRes } = useGetExpensesQuery();
  const { data: incRes } = useGetIncomesQuery();
  const [createExpense] = useCreateExpenseMutation();
  const [approveExpense] = useApproveExpenseMutation();
  const [rejectExpense] = useRejectExpenseMutation();
  const [createIncome] = useCreateIncomeMutation();

  const summary = sumRes?.data;
  const categories = summary?.expenseCategories || ['Stationery & Printing', 'Electricity & Gas (IESCO/SNGPL)', 'Miscellaneous'];

  return (
    <div>
      <PageHeader
        title="Finance Management"
        subtitle="Income, expense approval workflow, budgets & cash/bank summaries"
        actions={
          <>
            <button onClick={() => setExpModal(true)} className="px-3.5 py-2 bg-rose-600 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1"><Plus className="w-4 h-4" /> Expense</button>
            <button onClick={() => setIncModal(true)} className="px-3.5 py-2 bg-primary-600 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1"><Plus className="w-4 h-4" /> Income</button>
          </>
        }
      />

      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6 text-xs">
          <div className="bg-white border rounded-xl p-4"><div className="text-slate-500">Total Income</div><div className="text-xl font-bold text-emerald-700 mt-1">{formatPKR(summary.totalIncome)}</div></div>
          <div className="bg-white border rounded-xl p-4"><div className="text-slate-500">Approved Outflow</div><div className="text-xl font-bold text-rose-600 mt-1">{formatPKR(summary.totalOutflow)}</div></div>
          <div className="bg-white border rounded-xl p-4"><div className="text-slate-500">Net Balance</div><div className="text-xl font-bold text-slate-900 mt-1">{formatPKR(summary.netBalance)}</div></div>
          <div className="bg-white border rounded-xl p-4"><div className="text-slate-500">Cash / Bank</div><div className="font-bold mt-1">Cash: {formatPKR(summary.cashBalance)}</div><div className="font-bold text-sky-700">Bank: {formatPKR(summary.bankBalance)}</div></div>
        </div>
      )}

      <div className="flex gap-2 mb-4">
        <button onClick={() => setTab('expenses')} className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${tab === 'expenses' ? 'bg-primary-600 text-white' : 'bg-white border'}`}>Expenses</button>
        <button onClick={() => setTab('incomes')} className={`px-3.5 py-2 rounded-lg text-xs font-semibold ${tab === 'incomes' ? 'bg-primary-600 text-white' : 'bg-white border'}`}>Incomes</button>
      </div>

      {tab === 'expenses' ? (
        <div className="bg-white border rounded-xl shadow-sm overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead><tr className="bg-slate-50 border-b text-[11px] text-slate-500 uppercase"><th className="py-3 px-4">Date</th><th className="py-3 px-4">Title</th><th className="py-3 px-4">Category</th><th className="py-3 px-4">Amount</th><th className="py-3 px-4">Status</th>{isPrincipalOrAdmin && <th className="py-3 px-4 text-right">Approval</th>}</tr></thead>
            <tbody className="divide-y">
              {(expRes?.data || []).map((e) => (
                <tr key={e.id}>
                  <td className="py-3 px-4">{formatPKDate(e.date)}</td>
                  <td className="py-3 px-4 font-semibold">{e.title}</td>
                  <td className="py-3 px-4">{e.category}</td>
                  <td className="py-3 px-4 font-bold">{formatPKR(e.amount)}</td>
                  <td className="py-3 px-4"><Badge label={e.status} /></td>
                  {isPrincipalOrAdmin && (
                    <td className="py-3 px-4 text-right space-x-1">
                      {e.status === 'Pending' && (
                        <>
                          <button onClick={async () => { try { await approveExpense(e.id).unwrap(); dispatch(pushToast({ message: 'Approved.' })); } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Approval failed.' })); } }} className="p-1.5 bg-emerald-50 text-emerald-700 rounded"><Check className="w-4 h-4" /></button>
                          <button onClick={async () => { try { await rejectExpense({ id: e.id }).unwrap(); dispatch(pushToast({ message: 'Rejected.' })); } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Rejection failed.' })); } }} className="p-1.5 bg-red-50 text-red-700 rounded"><X className="w-4 h-4" /></button>
                        </>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white border rounded-xl shadow-sm overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead><tr className="bg-slate-50 border-b text-[11px] text-slate-500 uppercase"><th className="py-3 px-4">Date</th><th className="py-3 px-4">Title</th><th className="py-3 px-4">Method</th><th className="py-3 px-4">Amount</th></tr></thead>
            <tbody className="divide-y">
              {(incRes?.data || []).map((i) => (
                <tr key={i.id}><td className="py-3 px-4">{formatPKDate(i.date)}</td><td className="py-3 px-4 font-semibold">{i.title}</td><td className="py-3 px-4">{i.method}</td><td className="py-3 px-4 font-bold text-emerald-700">{formatPKR(i.amount)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={expModal} onClose={() => setExpModal(false)} title="Submit Expense" maxWidth="max-w-md">
        <form onSubmit={async (e) => { e.preventDefault(); try { await createExpense({ ...expForm, amount: Number(expForm.amount) }).unwrap(); dispatch(pushToast({ message: 'Expense submitted.' })); setExpModal(false); } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to submit expense.' })); } }} className="space-y-3 text-xs">
          <input type="text" required placeholder="Title" value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
          <select value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })} className="w-full px-3 py-2 border rounded-lg">{categories.map((c) => <option key={c} value={c}>{c}</option>)}</select>
          <input type="number" required min={1} placeholder="Amount (Rs.)" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
          <select value={expForm.method} onChange={(e) => setExpForm({ ...expForm, method: e.target.value })} className="w-full px-3 py-2 border rounded-lg">{PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}</select>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setExpModal(false)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button><button type="submit" className="px-4 py-2 bg-rose-600 text-white rounded-lg font-semibold">Submit</button></div>
        </form>
      </Modal>

      <Modal open={incModal} onClose={() => setIncModal(false)} title="Record Income" maxWidth="max-w-md">
        <form onSubmit={async (e) => { e.preventDefault(); try { await createIncome({ ...incForm, amount: Number(incForm.amount) }).unwrap(); dispatch(pushToast({ message: 'Income recorded.' })); setIncModal(false); } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to record income.' })); } }} className="space-y-3 text-xs">
          <input type="text" required placeholder="Title" value={incForm.title} onChange={(e) => setIncForm({ ...incForm, title: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
          <input type="number" required min={1} placeholder="Amount (Rs.)" value={incForm.amount} onChange={(e) => setIncForm({ ...incForm, amount: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setIncModal(false)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button><button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">Save</button></div>
        </form>
      </Modal>
    </div>
  );
}
