import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { dismissToast } from './toastSlice.js';

export default function ToastHost() {
  const list = useSelector((s) => s.toast.list);
  const dispatch = useDispatch();

  useEffect(() => {
    if (!list.length) return;
    const timers = list.map((t) => setTimeout(() => dispatch(dismissToast(t.id)), 4000));
    return () => timers.forEach(clearTimeout);
  }, [list, dispatch]);

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none no-print">
      {list.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-lg shadow-lg border text-xs sm:text-sm font-medium max-h-36 overflow-y-auto break-words ${
            t.type === 'error' ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          {t.type === 'error' ? <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />}
          <span className="flex-1 min-w-0">{t.message}</span>
          <button onClick={() => dispatch(dismissToast(t.id))} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
        </div>
      ))}
    </div>
  );
}
