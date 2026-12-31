import { useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, Users, UserPlus, BookOpen, CalendarCheck, UserCheck, Receipt, Wallet,
  Briefcase, Award, ClipboardList, Clock, CalendarDays, FileText, BarChart3, Settings,
  GraduationCap, X, FolderArchive, MessageSquare, MessageSquareWarning, LogOut,
} from 'lucide-react';
import { ROLE_NAMES } from '../../utils/pkHelpers.js';

const { ADMIN, PRINCIPAL, STAFF, TEACHER } = ROLE_NAMES;

const GROUPS = [
  {
    label: 'Main',
    links: [
      { to: '/',        label: 'Dashboard',       icon: LayoutDashboard, roles: [ADMIN, PRINCIPAL, STAFF, TEACHER] },
      { to: '/students',label: 'Students',         icon: Users,           roles: [ADMIN, PRINCIPAL, STAFF, TEACHER] },
      { to: '/admissions',label:'New Admission',   icon: UserPlus,        roles: [ADMIN, PRINCIPAL, STAFF] },
      { to: '/academics',label: 'Academics',       icon: BookOpen,        roles: [ADMIN, PRINCIPAL, STAFF, TEACHER] },
    ],
  },
  {
    label: 'Attendance',
    links: [
      { to: '/student-attendance', label: 'Student Attendance', icon: UserCheck,     roles: [ADMIN, PRINCIPAL, STAFF, TEACHER] },
      { to: '/attendance',         label: 'Staff Attendance',   icon: CalendarCheck, roles: [ADMIN, PRINCIPAL, STAFF, TEACHER] },
    ],
  },
  {
    label: 'Finance',
    links: [
      { to: '/fees',    label: 'Fee Management', icon: Receipt, roles: [ADMIN, PRINCIPAL, STAFF] },
      { to: '/finance', label: 'Finance',        icon: Wallet,  roles: [ADMIN, PRINCIPAL, STAFF] },
    ],
  },
  {
    label: 'HR & Academics',
    links: [
      { to: '/staff',       label: 'Staff & Salaries',        icon: Briefcase,     roles: [ADMIN, PRINCIPAL, STAFF, TEACHER] },
      { to: '/examinations',label: 'Examinations',            icon: Award,         roles: [ADMIN, PRINCIPAL, STAFF, TEACHER] },
      { to: '/results',     label: 'Results & Report Cards',  icon: ClipboardList, roles: [ADMIN, PRINCIPAL, STAFF, TEACHER] },
      { to: '/timetable',   label: 'Timetable',               icon: Clock,         roles: [ADMIN, PRINCIPAL, STAFF, TEACHER] },
    ],
  },
  {
    label: 'Communication',
    links: [
      { to: '/events',       label: 'Events & Holidays',  icon: CalendarDays,       roles: [ADMIN, PRINCIPAL, STAFF, TEACHER] },
      { to: '/communication',label: 'Communication',      icon: MessageSquare,      roles: [ADMIN, PRINCIPAL, STAFF, TEACHER] },
      { to: '/complaints',   label: 'Complaints & Issues',icon: MessageSquareWarning,roles: [ADMIN, PRINCIPAL, STAFF, TEACHER] },
    ],
  },
  {
    label: 'Admin',
    links: [
      { to: '/documents', label: 'Documents',       icon: FileText,     roles: [ADMIN, PRINCIPAL, STAFF] },
      { to: '/reports',   label: 'Reports',         icon: BarChart3,    roles: [ADMIN, PRINCIPAL, STAFF, TEACHER] },
      { to: '/records',   label: 'Records & Archive',icon: FolderArchive,roles: [ADMIN, PRINCIPAL, STAFF] },
      { to: '/settings',  label: 'Settings & Admin',icon: Settings,     roles: [ADMIN, PRINCIPAL] },
    ],
  },
];

export default function Sidebar({ user, school, open, onClose, onLogout }) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <>
      {/* Mobile overlay */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/40 backdrop-blur-sm lg:hidden no-print"
          onClick={onClose}
        />
      )}

      <aside className={`
        fixed inset-y-0 left-0 z-40 w-64 max-w-[82vw] h-[100dvh] flex flex-col no-print
        bg-slate-900 border-r border-slate-800
        transition-transform duration-300 ease-in-out
        ${open ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'}
      `}>

        {/* Logo / School header */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 flex items-center justify-center shrink-0">
              <img
                src={school?.logoUrl || '/app-icon.png'}
                alt={school?.schoolName ? `${school.schoolName} logo` : 'School logo'}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate leading-tight">
                {school?.schoolName || 'My School'}
              </div>
              <div className="text-[11px] text-primary-400 truncate">
                {school?.city || 'Pakistan'}
              </div>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close navigation menu" className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Nav */}
        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto py-3 px-3 space-y-4 sidebar-scroll">
          {GROUPS.map((group) => {
            const visible = group.links.filter((l) => !user || l.roles.includes(user.role));
            if (!visible.length) return null;
            return (
              <div key={group.label}>
                <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400 px-2 mb-1.5">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {visible.map((item) => {
                    const Icon = item.icon;
                    const label = user?.role === TEACHER
                      ? (item.to === '/attendance' ? 'My Attendance' : item.to === '/staff' ? 'My Salary & Leave' : item.label)
                      : item.label;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={item.to === '/'}
                        onClick={onClose}
                        className={({ isActive }) => `
                          flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium transition-all duration-150
                          ${isActive
                            ? 'bg-primary-600 text-white shadow-md shadow-primary-900/30'
                            : 'text-slate-400 hover:text-white hover:bg-slate-800'
                          }
                        `}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="shrink-0 px-3 py-3 border-t border-slate-800">
          <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-800/60">
            <div className="w-8 h-8 rounded-full bg-primary-600/20 border border-primary-500/30 text-primary-400 font-bold text-sm flex items-center justify-center shrink-0">
              {(user?.name || 'A').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">{user?.name}</div>
              <div className="text-[11px] text-primary-400 truncate">{user?.role}</div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Logout"
              aria-label="Sign out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-rose-600/80 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
