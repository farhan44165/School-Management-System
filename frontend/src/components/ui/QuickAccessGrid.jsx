import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

export default function QuickAccessGrid({ title = 'Quick Access', items = [] }) {
  if (!items.length) return null;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="w-1 h-4 rounded-full bg-primary-600" />
        <h2 className="text-sm font-bold text-slate-800">{title}</h2>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to + item.label}
              to={item.to}
              className="group relative overflow-hidden bg-white border border-slate-200/90 hover:border-primary-300 rounded-2xl p-3 sm:p-4 shadow-xs hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between gap-3 sm:gap-4"
            >
              {/* Soft corner glow & decorative ring inspired by the modern card style */}
              <div
                className="absolute -right-8 -top-8 w-28 h-28 rounded-full opacity-15 blur-xl pointer-events-none transition-opacity group-hover:opacity-25"
                style={{ backgroundColor: item.tint }}
              />
              <div className="absolute -right-6 -bottom-6 w-20 h-20 rounded-full border border-slate-200/60 pointer-events-none" />

              <div className="relative flex items-start justify-between">
                <div className={`w-10 h-10 rounded-xl ${item.badgeBg} text-white flex items-center justify-center shadow-sm`}>
                  <Icon className="w-5 h-5" />
                </div>
                <span className="w-7 h-7 rounded-full bg-slate-50 border border-slate-200/80 text-slate-400 group-hover:bg-primary-50 group-hover:border-primary-200 group-hover:text-primary-600 flex items-center justify-center transition-colors">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>

              <div className="relative">
                <div className="text-sm font-bold text-slate-900 group-hover:text-primary-700 transition-colors">
                  {item.label}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 truncate">{item.sub}</div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
