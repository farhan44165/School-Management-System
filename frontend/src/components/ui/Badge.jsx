const STYLES = {
  Active: 'bg-primary-50 text-primary-700 border-primary-200',
  Paid: 'bg-primary-50 text-primary-700 border-primary-200',
  Delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'On Hold': 'bg-rose-50 text-rose-700 border-rose-200',
  Approved: 'bg-primary-50 text-primary-700 border-primary-200',
  Present: 'bg-primary-50 text-primary-700 border-primary-200',
  Pass: 'bg-primary-50 text-primary-700 border-primary-200',
  Published: 'bg-primary-50 text-primary-700 border-primary-200',
  Completed: 'bg-sky-50 text-sky-700 border-sky-200',
  Partial: 'bg-amber-50 text-amber-700 border-amber-200',
  Pending: 'bg-amber-50 text-amber-700 border-amber-200',
  Late: 'bg-amber-50 text-amber-700 border-amber-200',
  Leave: 'bg-sky-50 text-sky-700 border-sky-200',
  Draft: 'bg-slate-100 text-slate-700 border-slate-200',
  Inactive: 'bg-rose-50 text-rose-700 border-rose-200',
  Transferred: 'bg-purple-50 text-purple-700 border-purple-200',
  Unpaid: 'bg-rose-50 text-rose-700 border-rose-200',
  Absent: 'bg-rose-50 text-rose-700 border-rose-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  Fail: 'bg-rose-50 text-rose-700 border-rose-200',
  Refund: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function Badge({ label }) {
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${STYLES[label] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
      {label}
    </span>
  );
}
