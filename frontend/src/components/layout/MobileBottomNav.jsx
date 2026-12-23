import { NavLink } from 'react-router-dom';
import { ClipboardList, Home, Menu, Receipt, UserCheck, Users } from 'lucide-react';
import { ROLE_NAMES } from '../../utils/pkHelpers.js';

export default function MobileBottomNav({ user, onMoreClick }) {
  const isTeacher = user?.role === ROLE_NAMES.TEACHER;

  const items = isTeacher
    ? [
        { to: '/', label: 'Home', icon: Home, end: true },
        { to: '/students', label: 'Students', icon: Users },
        { to: '/student-attendance', label: 'Attend', icon: UserCheck },
        { to: '/results', label: 'Results', icon: ClipboardList },
      ]
    : [
        { to: '/', label: 'Home', icon: Home, end: true },
        { to: '/students', label: 'Students', icon: Users },
        { to: '/student-attendance', label: 'Attend', icon: UserCheck },
        { to: '/fees', label: 'Fees', icon: Receipt },
      ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur-md border-t border-slate-200 px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] no-print"
    >
      <div className="grid grid-cols-5 items-center">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold transition-colors ${
                  isActive
                    ? 'text-primary-700 bg-primary-50/80'
                    : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              <Icon className="w-5 h-5" />
              <span className="truncate max-w-full">{item.label}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          onClick={onMoreClick}
          className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl text-[10px] font-semibold text-slate-500 hover:text-slate-800 transition-colors"
        >
          <Menu className="w-5 h-5" />
          <span>More</span>
        </button>
      </div>
    </nav>
  );
}
