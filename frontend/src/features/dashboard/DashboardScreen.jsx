import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, Briefcase, CalendarCheck, Receipt, AlertTriangle, Wallet,
  CalendarDays, ArrowUpRight, CheckCircle2, TrendingUp,
  BookOpen, GraduationCap, Activity, DollarSign,
  UserCheck, FileText, ChevronRight, Settings2, Eye, EyeOff, X,
} from 'lucide-react';
import { useGetDashboardQuery, useGetSettingsQuery } from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { DashboardSkeleton } from '../../components/ui/Skeleton.jsx';
import QuickAccessGrid from '../../components/ui/QuickAccessGrid.jsx';
import { formatPKDateFriendly, formatPKR } from '../../utils/pkHelpers.js';
import TeacherDashboardView from './TeacherDashboardView.jsx';

// ── Widget registry (key → label) ────────────────────────────────────────────
const WIDGETS = {
  kpis:          'KPI Cards',
  alerts:        'Alerts & Dues',
  feeDonut:      'Fee Challan Status',
  staffDonut:    'Staff Attendance',
  classStrength: 'Class Strength',
  feeMethod:     'Collection by Method',
  events:        'Upcoming Events',
  activity:      'Recent Activity',
};

function loadHidden() {
  try { return JSON.parse(localStorage.getItem('sms_dash_hidden') || '[]'); }
  catch { return []; }
}
function saveHidden(arr) {
  localStorage.setItem('sms_dash_hidden', JSON.stringify(arr));
}

// ── Donut Chart ───────────────────────────────────────────────────────────────
function DonutChart({ segments, centerValue, centerLabel, size = 110 }) {
  const radius = 44;
  const stroke = 11;
  const circ = 2 * Math.PI * radius;
  const total = segments.reduce((s, x) => s + x.value, 0);
  let offset = 0;
  return (
    <div className="flex flex-col min-[380px]:flex-row items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 110 110" width={size} height={size} className="-rotate-90">
          <circle cx="55" cy="55" r={radius} fill="none" stroke="#f1f5f9" strokeWidth={stroke} />
          {total > 0 && segments.map((seg) => {
            const dash = (seg.value / total) * circ;
            const el = (
              <circle key={seg.label} cx="55" cy="55" r={radius} fill="none"
                stroke={seg.color} strokeWidth={stroke} strokeLinecap="round"
                strokeDasharray={`${Math.max(0, dash - 2)} ${circ}`}
                strokeDashoffset={-offset}
                style={{ transition: 'stroke-dasharray 0.6s ease' }}
              />
            );
            offset += dash;
            return el;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-sm font-bold text-slate-900 leading-none">{centerValue}</span>
          <span className="text-[10px] text-slate-400 mt-0.5">{centerLabel}</span>
        </div>
      </div>
      <div className="flex-1 space-y-2 text-xs min-w-0">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          return (
            <div key={seg.label}>
              <div className="flex items-center justify-between mb-0.5">
                <span className="flex items-center gap-1.5 text-slate-600 truncate">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
                  {seg.label}
                </span>
                <span className="font-semibold text-slate-800 ml-2 shrink-0">{seg.value}</span>
              </div>
              <div className="h-1 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: seg.color }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── KPI card ──────────────────────────────────────────────────────────────────
function KpiCard({ to, icon: Icon, iconBg, iconColor, label, value, sub }) {
  return (
    <Link to={to}
      className="group bg-white border border-slate-200 hover:border-primary-300 hover:shadow-md rounded-2xl p-3.5 sm:p-5 flex flex-col gap-2.5 sm:gap-3 transition-all duration-200 hover:-translate-y-0.5"
    >
      <div className="flex items-start justify-between">
        <div className={`p-2 sm:p-2.5 rounded-xl ${iconBg}`}><Icon className={`w-4 h-4 sm:w-5 sm:h-5 ${iconColor}`} /></div>
        <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-primary-500 transition-colors" />
      </div>
      <div>
        <div className="text-lg sm:text-2xl font-bold text-slate-900 tracking-tight break-words">{value}</div>
        <div className="text-[11px] sm:text-xs font-medium text-slate-500 mt-0.5">{label}</div>
      </div>
      {sub && <div className="text-[10px] sm:text-[11px] text-slate-400 border-t border-slate-100 pt-2 truncate">{sub}</div>}
    </Link>
  );
}

// ── Section header ────────────────────────────────────────────────────────────
function SectionHeader({ icon: Icon, title, action, actionTo }) {
  return (
    <div className="flex items-center justify-between mb-4">
      <div className="flex items-center gap-2">
        <Icon className="w-4 h-4 text-primary-600" />
        <h2 className="text-sm font-bold text-slate-800">{title}</h2>
      </div>
      {action && actionTo && (
        <Link to={actionTo} className="text-xs font-semibold text-primary-600 hover:underline flex items-center gap-0.5">
          {action} <ArrowUpRight className="w-3 h-3" />
        </Link>
      )}
    </div>
  );
}

// ── Widget wrapper — shows hide button in edit mode ───────────────────────────
function Widget({ id, editMode, onHide, className = '', children }) {
  return (
    <div className={`relative ${className}`}>
      {editMode && (
        <button
          type="button"
          onClick={() => onHide(id)}
          title="Hide this widget"
          className="absolute -top-2 -right-2 z-20 w-6 h-6 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center shadow-md transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      {children}
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────────────────────────
export default function DashboardScreen() {
  const { user, isTeacher } = useAuth();
  const { data: res, isLoading, error } = useGetDashboardQuery();
  const { data: setRes } = useGetSettingsQuery();
  const [editMode, setEditMode] = useState(false);
  const [hidden, setHidden] = useState(loadHidden);

  const isVisible = (key) => !hidden.includes(key);

  const hideWidget = (key) => {
    const next = [...hidden, key];
    setHidden(next);
    saveHidden(next);
  };

  const showWidget = (key) => {
    const next = hidden.filter((k) => k !== key);
    setHidden(next);
    saveHidden(next);
  };

  const showAll = () => { setHidden([]); saveHidden([]); };

  if (isLoading) return <DashboardSkeleton />;
  if (error || !res?.data) return (
    <div className="p-10 text-center text-sm text-rose-600 bg-rose-50 rounded-2xl border border-rose-200">
      Failed to load dashboard. Please refresh.
    </div>
  );

  const school = setRes?.data?.settings;
  if (isTeacher) return <TeacherDashboardView user={user} school={school} activeSessionName={res.data?.activeSessionName} />;

  const {
    kpis, staffAttendanceBreakdown = {}, feeStatusBreakdown = {},
    classDistribution = [], feeByMethod = [],
    recentActivities = [], upcomingEvents = [], today, activeSessionName,
  } = res.data;

  const feeSegments = [
    { label: 'Paid',    value: feeStatusBreakdown.Paid    || 0, color: '#0d9488' },
    { label: 'Partial', value: feeStatusBreakdown.Partial || 0, color: '#f59e0b' },
    { label: 'Unpaid',  value: feeStatusBreakdown.Unpaid  || 0, color: '#f43f5e' },
  ];
  const totalInvoices = feeSegments.reduce((s, x) => s + x.value, 0);

  const staffAttSegments = [
    { label: 'Present',  value: staffAttendanceBreakdown.Present  || 0, color: '#0d9488' },
    { label: 'Late',     value: staffAttendanceBreakdown.Late     || 0, color: '#f59e0b' },
    { label: 'Absent',   value: staffAttendanceBreakdown.Absent   || 0, color: '#f43f5e' },
    { label: 'Leave',    value: staffAttendanceBreakdown.Leave    || 0, color: '#6366f1' },
    { label: 'Unmarked', value: staffAttendanceBreakdown.Unmarked || 0, color: '#cbd5e1' },
  ];

  const maxClass = Math.max(1, ...classDistribution.map((c) => c.count));
  const totalFeeMethod = Math.max(1, feeByMethod.reduce((s, m) => s + m.amount, 0));
  const paidPct = totalInvoices > 0 ? Math.round(((feeStatusBreakdown.Paid || 0) / totalInvoices) * 100) : 0;

  const summaryStrip = [
    { label: 'Active Students',       value: kpis.activeStudents,              to: '/students'  },
    { label: 'Staff Members',          value: kpis.totalStaff,                  to: '/staff'     },
    { label: 'Fee Collected (Month)',  value: formatPKR(kpis.feeCollectedMonth), to: '/fees'      },
    { label: 'Outstanding Fees',       value: formatPKR(kpis.outstandingFees),   to: '/fees'      },
  ];

  const methodColors = ['#0d9488', '#6366f1', '#f59e0b', '#f43f5e', '#06b6d4'];

  const quickTiles = [
    { to: '/students',           label: 'Students',           sub: 'Directory & student profiles',  icon: Users,        badgeBg: 'bg-[#0b4f52]',   tint: '#11999D' },
    { to: '/student-attendance', label: 'Student Attendance', sub: 'Daily register & absent alerts', icon: UserCheck,    badgeBg: 'bg-primary-600', tint: '#11999D' },
    { to: '/fees',               label: 'Fee & Challans',     sub: 'Vouchers, dues & collection',    icon: Receipt,      badgeBg: 'bg-amber-600',   tint: '#d97706' },
    { to: '/examinations',       label: 'Date Sheet',         sub: 'Exam schedules & rooms',         icon: CalendarDays, badgeBg: 'bg-rose-700',    tint: '#be123c' },
    { to: '/results',            label: 'Results & DMC',      sub: 'Marks entry & report cards',     icon: BookOpen,     badgeBg: 'bg-indigo-700',  tint: '#4338ca' },
    { to: '/timetable',          label: 'Timetable',          sub: 'Daily & weekly class schedule',  icon: GraduationCap,badgeBg: 'bg-slate-800',   tint: '#334155' },
  ];

  return (
    <div className="space-y-6">

      {/* ── Hero Banner ───────────────────────────────────────────────────── */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#0b4f52] via-[#0d6e72] to-[#083c3f] rounded-2xl text-white shadow-lg">
        {/* decorative blobs */}
        <div className="absolute top-0 right-0 w-72 h-72 rounded-full bg-white/[0.04] -translate-y-1/3 translate-x-1/3 pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-56 h-56 rounded-full bg-black/10 translate-y-1/3 -translate-x-1/4 pointer-events-none" />

        {/* ── Row 1: meta + quick actions ── */}
        <div className="relative px-4 sm:px-6 pt-4 sm:pt-5 pb-3 sm:pb-4 flex items-center justify-between gap-2 sm:flex-wrap border-b border-white/10">
          {/* Session & date pill */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 bg-white/10 rounded-xl px-3 py-1.5 text-[11px] sm:text-xs font-semibold min-w-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="whitespace-nowrap">Session: {activeSessionName}</span>
            <span className="text-white/30">|</span>
            <span className="whitespace-nowrap">{formatPKDateFriendly(today)}</span>
          </div>

          {/* Mobile: compact icon-only Customize button */}
          <button
            type="button"
            onClick={() => setEditMode((v) => !v)}
            title={editMode ? 'Done customizing' : 'Customize dashboard'}
            aria-label={editMode ? 'Done customizing' : 'Customize dashboard'}
            className={`sm:hidden h-8 px-2.5 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 border transition-all shrink-0 ${
              editMode
                ? 'bg-white text-[#0b4f52] border-transparent shadow-sm'
                : 'bg-white/10 hover:bg-white/20 text-white border-white/10'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5 shrink-0" />
            {editMode && <span>Done</span>}
          </button>

          {/* Tablet / Desktop: full quick action buttons */}
          <div className="hidden sm:flex items-center gap-2 flex-wrap">
            <Link to="/admissions" className="h-8 px-3.5 bg-white text-[#0b4f52] text-xs font-bold rounded-lg hover:bg-white/90 inline-flex items-center gap-1.5 shadow-sm transition-all whitespace-nowrap shrink-0">
              <GraduationCap className="w-3.5 h-3.5 shrink-0" /> New Admission
            </Link>
            <Link to="/fees" className="h-8 px-3.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 border border-white/10 transition-all whitespace-nowrap shrink-0">
              <Receipt className="w-3.5 h-3.5 shrink-0" /> Fee Challans
            </Link>
            <Link to="/attendance" className="h-8 px-3.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 border border-white/10 transition-all whitespace-nowrap shrink-0">
              <UserCheck className="w-3.5 h-3.5 shrink-0" /> Attendance
            </Link>
            <Link to="/results" className="h-8 px-3.5 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 border border-white/10 transition-all whitespace-nowrap shrink-0">
              <FileText className="w-3.5 h-3.5 shrink-0" /> Report Cards
            </Link>
            <button
              type="button"
              onClick={() => setEditMode((v) => !v)}
              className={`h-8 px-3.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 border transition-all whitespace-nowrap shrink-0 ${
                editMode
                  ? 'bg-white text-[#0b4f52] border-transparent shadow-sm'
                  : 'bg-white/10 hover:bg-white/20 text-white border-white/10'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5 shrink-0" />
              {editMode ? 'Done' : `Customize${hidden.length ? ` (${hidden.length})` : ''}`}
            </button>
          </div>
        </div>

        {/* ── Row 2: school name + welcome ── */}
        <div className="relative px-4 sm:px-6 py-4 sm:py-5">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold leading-tight tracking-tight break-words">
            {school?.schoolName || 'My School'}
          </h1>
          <p className="text-xs sm:text-sm text-white/85 mt-1 flex items-center gap-2 flex-wrap">
            Welcome back,
            <span className="text-white font-semibold">{user?.name}</span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-white/15 text-[11px] font-medium text-white border border-white/15">
              {user?.role}
            </span>
          </p>
        </div>

        {/* ── Row 3: summary strip — all clickable ── */}
        <div className="relative grid grid-cols-2 sm:grid-cols-4 border-t border-white/10">
          {summaryStrip.map((s, i) => (
            <Link
              key={s.label}
              to={s.to}
              className={`group px-4 py-3 sm:px-6 sm:py-4 hover:bg-white/5 transition-all flex flex-col gap-0.5
                ${i % 2 === 0 ? 'border-r border-white/10' : ''}
                ${i < summaryStrip.length - 1 ? 'sm:border-r sm:border-white/10' : 'sm:border-r-0'}
                ${i >= 2 ? 'border-t border-white/10 sm:border-t-0' : ''}
              `}
            >
              <div className="text-base sm:text-xl font-bold tracking-tight tabular-nums truncate">{s.value}</div>
              <div className="text-[11px] text-white/80 flex items-center justify-between gap-1">
                <span className="truncate">{s.label}</span>
                <ChevronRight className="w-3.5 h-3.5 text-white/70 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* ── Quick Access Grid ────────────────────────────────────────────── */}
      <QuickAccessGrid items={quickTiles} />

      {/* ── Customize panel ───────────────────────────────────────────────── */}
      {editMode && (
        <div className="bg-white border border-primary-200 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-primary-600" /> Customize Dashboard
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Click the <span className="font-semibold text-rose-500">× button</span> on any card to hide it, or toggle sections below.</p>
            </div>
            <div className="flex items-center gap-2">
              {hidden.length > 0 && (
                <button
                  type="button"
                  onClick={showAll}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                >
                  Show All
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditMode(false)}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-primary-600 hover:bg-primary-700 text-white transition-colors"
              >
                Done
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {Object.entries(WIDGETS).map(([key, label]) => {
              const visible = isVisible(key);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => visible ? hideWidget(key) : showWidget(key)}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all ${
                    visible
                      ? 'bg-primary-50 border-primary-200 text-primary-800'
                      : 'bg-slate-50 border-slate-200 text-slate-400'
                  }`}
                >
                  <span className="truncate">{label}</span>
                  {visible
                    ? <Eye className="w-3.5 h-3.5 shrink-0 text-primary-500" />
                    : <EyeOff className="w-3.5 h-3.5 shrink-0 text-slate-300" />
                  }
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── KPI Cards ─────────────────────────────────────────────────────── */}
      {isVisible('kpis') && (
        <Widget id="kpis" editMode={editMode} onHide={hideWidget}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <KpiCard to="/students" icon={Users} iconBg="bg-teal-50" iconColor="text-teal-600"
              label="Active Students" value={kpis.activeStudents}
              sub={`${kpis.totalStudents} total · ${kpis.archivedStudents || 0} archived`} />
            <KpiCard to="/staff" icon={Briefcase} iconBg="bg-indigo-50" iconColor="text-indigo-600"
              label="Teaching & Support Staff" value={kpis.totalStaff}
              sub={`${kpis.totalTeachers} teaching faculty`} />
            <KpiCard to="/attendance" icon={CalendarCheck} iconBg="bg-amber-50" iconColor="text-amber-600"
              label="Staff Present Today" value={`${kpis.staffAttendancePct}%`}
              sub={`${kpis.todayStaffPresent} of ${kpis.todayStaffMarked} marked`} />
            <KpiCard to="/fees" icon={DollarSign} iconBg="bg-primary-50" iconColor="text-primary-600"
              label="Fee Collected This Month" value={formatPKR(kpis.feeCollectedMonth)}
              sub={`All-time: ${formatPKR(kpis.feeCollectedTotal)}`} />
          </div>
        </Widget>
      )}

      {/* ── Alert strip ───────────────────────────────────────────────────── */}
      {isVisible('alerts') && (
        <Widget id="alerts" editMode={editMode} onHide={hideWidget}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Link to="/fees" className="flex items-center gap-4 p-4 bg-amber-50 border border-amber-200 rounded-2xl hover:bg-amber-100/60 transition-all group">
              <div className="p-2.5 rounded-xl bg-amber-100 shrink-0"><AlertTriangle className="w-5 h-5 text-amber-600" /></div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-amber-700">Outstanding Fees</div>
                <div className="text-lg font-bold text-amber-900 leading-tight">{formatPKR(kpis.outstandingFees)}</div>
              </div>
              <ChevronRight className="w-4 h-4 text-amber-400 ml-auto group-hover:translate-x-0.5 transition-transform" />
            </Link>
            <Link to="/finance" className="flex items-center gap-4 p-4 bg-rose-50 border border-rose-200 rounded-2xl hover:bg-rose-100/60 transition-all group">
              <div className="p-2.5 rounded-xl bg-rose-100 shrink-0"><Wallet className="w-5 h-5 text-rose-600" /></div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-rose-700">Monthly Expenses</div>
                <div className="text-lg font-bold text-rose-900 leading-tight">{formatPKR(kpis.monthlyExpenses)}</div>
              </div>
              <ChevronRight className="w-4 h-4 text-rose-400 ml-auto group-hover:translate-x-0.5 transition-transform" />
            </Link>
            <Link to="/finance" className="flex items-center gap-4 p-4 bg-white border border-slate-200 rounded-2xl hover:bg-slate-50 transition-all group">
              <div className="p-2.5 rounded-xl bg-slate-100 shrink-0"><CheckCircle2 className="w-5 h-5 text-primary-600" /></div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-600">Pending Approvals</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">
                  {kpis.pendingExpensesCount} Expense{kpis.pendingExpensesCount !== 1 ? 's' : ''} · {kpis.pendingLeavesCount} Leave{kpis.pendingLeavesCount !== 1 ? 's' : ''}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-300 ml-auto group-hover:translate-x-0.5 transition-transform" />
            </Link>
          </div>
        </Widget>
      )}

      {/* ── Fee Donut + Staff Donut + Class Strength + Fee Methods + Events + Activity ── */}
      {(isVisible('feeDonut') || isVisible('staffDonut') || isVisible('classStrength') || isVisible('feeMethod') || isVisible('events') || isVisible('activity')) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">

          {isVisible('feeDonut') && (
            <Widget id="feeDonut" editMode={editMode} onHide={hideWidget}>
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm flex flex-col h-full">
                <SectionHeader icon={Receipt} title="Fee Challan Status" action="View All" actionTo="/fees" />
                <div className="flex-1 flex flex-col justify-between gap-4">
                  <DonutChart segments={feeSegments} centerValue={totalInvoices} centerLabel="Challans" size={110} />
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs text-center">
                    <span className="text-slate-500">Collection Rate</span>
                    <div className="text-xl font-bold text-teal-600 mt-0.5">{paidPct}%</div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full bg-teal-500 rounded-full" style={{ width: `${paidPct}%` }} />
                    </div>
                  </div>
                </div>
              </div>
            </Widget>
          )}

          {isVisible('staffDonut') && (
            <Widget id="staffDonut" editMode={editMode} onHide={hideWidget}>
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm h-full">
                <SectionHeader icon={CalendarCheck} title="Today's Staff Attendance" action="Mark" actionTo="/attendance" />
                <DonutChart segments={staffAttSegments} centerValue={`${kpis.staffAttendancePct}%`} centerLabel="Present" size={110} />
              </div>
            </Widget>
          )}

          {isVisible('classStrength') && (
            <Widget id="classStrength" editMode={editMode} onHide={hideWidget}>
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm h-full">
                <SectionHeader icon={BookOpen} title="Class-wise Student Strength" action="Manage Classes" actionTo="/academics" />
                {classDistribution.length === 0 ? (
                  <div className="text-xs text-slate-400 py-6 text-center">No class data.</div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
                    {classDistribution.map((c) => (
                      <div key={c.classId}>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-medium text-slate-700 truncate">{c.className}</span>
                          <span className="font-bold text-slate-900 ml-2 shrink-0">{c.count}</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div className="h-full rounded-full bg-teal-500"
                            style={{ width: `${Math.max(4, Math.round((c.count / maxClass) * 100))}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Widget>
          )}

          {isVisible('feeMethod') && (
            <Widget id="feeMethod" editMode={editMode} onHide={hideWidget}>
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm h-full">
                <SectionHeader icon={DollarSign} title="Collection by Method" action="Finance" actionTo="/finance" />
                {feeByMethod.length === 0 ? (
                  <div className="text-xs text-slate-400 py-6 text-center">No payment data yet.</div>
                ) : (
                  <div className="space-y-4">
                    {feeByMethod.map((m, i) => {
                      const pct = Math.round((m.amount / totalFeeMethod) * 100);
                      return (
                        <div key={m.method}>
                          <div className="flex justify-between text-xs mb-1.5">
                            <span className="font-medium text-slate-700 flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: methodColors[i % methodColors.length] }} />
                              {m.method}
                            </span>
                            <span className="font-semibold text-slate-800">{pct}%</span>
                          </div>
                          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full rounded-full" style={{ width: `${Math.max(4, pct)}%`, backgroundColor: methodColors[i % methodColors.length] }} />
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 text-right">{formatPKR(m.amount)}</div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </Widget>
          )}

          {isVisible('events') && (
            <Widget id="events" editMode={editMode} onHide={hideWidget}>
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm h-full">
                <SectionHeader icon={CalendarDays} title="Upcoming Events" action="View All" actionTo="/events" />
                {upcomingEvents.length === 0 ? (
                  <div className="text-xs text-slate-400 py-6 text-center">No upcoming events.</div>
                ) : (
                  <div className="space-y-2">
                    {upcomingEvents.map((e) => (
                      <div key={e.id} className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100 hover:bg-slate-100/60 transition-colors">
                        <div className="shrink-0 w-10 text-center bg-primary-50 border border-primary-100 rounded-lg p-1.5">
                          <div className="text-[10px] text-primary-500 font-semibold uppercase leading-none">
                            {new Date(e.date).toLocaleString('en-US', { month: 'short', timeZone: 'Asia/Karachi' })}
                          </div>
                          <div className="text-sm font-bold text-primary-700 leading-tight">
                            {new Date(e.date).toLocaleString('en-US', { day: 'numeric', timeZone: 'Asia/Karachi' })}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-800 truncate">{e.title}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1">
                            <span className="px-1.5 py-0.5 rounded bg-white border text-[10px] font-medium text-slate-500">{e.type}</span>
                            {e.location && <span className="truncate">· {e.location}</span>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Widget>
          )}

          {isVisible('activity') && (
            <Widget id="activity" editMode={editMode} onHide={hideWidget}>
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm h-full">
                <SectionHeader icon={Activity} title="Recent Activity" action="Full Log" actionTo="/records" />
                {recentActivities.length === 0 ? (
                  <div className="text-xs text-slate-400 py-6 text-center">No recent activity.</div>
                ) : (
                  <div className="space-y-0.5">
                    {recentActivities.slice(0, 7).map((a) => (
                      <div key={a.id} className="flex items-start gap-3 py-2.5 border-b border-slate-50 last:border-0">
                        <div className="w-7 h-7 rounded-full bg-primary-50 border border-primary-100 text-primary-700 font-bold text-[10px] flex items-center justify-center shrink-0">
                          {(a.userName || 'S').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs text-slate-700 leading-snug line-clamp-2">{a.details}</div>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <span className="text-[10px] text-slate-400">{a.userName}</span>
                            <span className="text-[10px] text-slate-300">·</span>
                            <span className="text-[10px] text-primary-500 font-medium">{a.module}</span>
                          </div>
                        </div>
                        <div className="text-[10px] text-slate-300 shrink-0 whitespace-nowrap">
                          {String(a.timestamp || '').slice(11, 16)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Widget>
          )}

        </div>
      )}

      {/* ── All hidden message ─────────────────────────────────────────────── */}
      {hidden.length === Object.keys(WIDGETS).length && (
        <div className="text-center py-16 text-sm text-slate-400 bg-white border border-dashed border-slate-200 rounded-2xl">
          <EyeOff className="w-8 h-8 mx-auto mb-3 text-slate-300" />
          All widgets are hidden.
          <button type="button" onClick={showAll} className="ml-2 text-primary-600 font-semibold hover:underline">Show all</button>
        </div>
      )}

    </div>
  );
}
