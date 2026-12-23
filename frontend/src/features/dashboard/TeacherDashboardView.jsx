import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {
  Award, BookOpen, CalendarCheck, CalendarDays, Clock, ClipboardList, LogIn, LogOut, MessageSquare, UserCheck, Users,
} from 'lucide-react';
import {
  useGetAttendanceQuery,
  useGetClassesQuery,
  useGetMessagesQuery,
  useGetSubjectsQuery,
  useGetTimetableQuery,
  useSelfCheckAttendanceMutation,
} from '../../services/smsApi.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import QuickAccessGrid from '../../components/ui/QuickAccessGrid.jsx';
import { formatPKDate, karachiToday } from '../../utils/pkHelpers.js';

function formatTime12h(hm) {
  if (!hm) return '—';
  const match = String(hm).match(/\b(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*(am|pm))?\b/i);
  if (!match) return '—';
  let h = Number(match[1]);
  const mStr = match[2];
  const meridiem = match[3] ? match[3].toLowerCase() : '';
  if (meridiem === 'pm' && h < 12) h += 12;
  if (meridiem === 'am' && h === 12) h = 0;
  if (h < 0 || h > 23) return '—';
  const suffix = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${suffix}`;
}

export default function TeacherDashboardView({ user, school, activeSessionName }) {
  const dispatch = useDispatch();
  const today = karachiToday();

  const { data: attRes, refetch: refetchAtt } = useGetAttendanceQuery({ date: today });
  const { data: clsRes } = useGetClassesQuery();
  const { data: subRes } = useGetSubjectsQuery();
  const { data: ttRes } = useGetTimetableQuery();
  const { data: msgRes } = useGetMessagesQuery({ channel: 'announcements' });
  const [selfCheck, { isLoading: checking }] = useSelfCheckAttendanceMutation();

  const todayRec = (attRes?.data || [])[0] || null;
  const allClasses = clsRes?.data || [];
  const allSubjects = subRes?.data || [];
  const myClasses = user?.assignedClasses?.length
    ? allClasses.filter((c) => user.assignedClasses.includes(c.id))
    : allClasses;
  const mySubjects = user?.assignedSubjects?.length
    ? allSubjects.filter((s) => user.assignedSubjects.includes(s.id))
    : allSubjects;

  const weekday = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Karachi', weekday: 'long' }).format(new Date());
  const myPeriods = (ttRes?.data || []).filter(
    (t) =>
      (t.teacherId === user?.staffId || (t.teacherName || '').toLowerCase() === (user?.name || '').toLowerCase()) &&
      (!t.day || t.day === weekday)
  );
  const announcements = (msgRes?.data || []).slice(0, 4);

  const quickTiles = [
    { to: '/students',           label: 'Classes & Students', sub: 'Assigned class directory',     icon: Users,        badgeBg: 'bg-slate-800',   tint: '#334155' },
    { to: '/student-attendance', label: 'Student Attendance', sub: 'Mark daily class register',    icon: UserCheck,    badgeBg: 'bg-primary-600', tint: '#11999D' },
    { to: '/results',            label: 'Results & Marks',    sub: 'Enter marks & view DMCs',      icon: ClipboardList,badgeBg: 'bg-rose-700',    tint: '#be123c' },
    { to: '/examinations',       label: 'Date Sheet',         sub: 'Examination schedule',         icon: Award,        badgeBg: 'bg-[#0b4f52]',   tint: '#11999D' },
    { to: '/timetable',          label: 'Timetable',          sub: 'Daily teaching schedule',      icon: Clock,        badgeBg: 'bg-indigo-700',  tint: '#4338ca' },
    { to: '/events',             label: 'Events & Holidays',  sub: 'School calendar & notices',    icon: CalendarDays, badgeBg: 'bg-amber-600',   tint: '#d97706' },
  ];

  const handleCheck = async (action) => {
    try {
      const res = await selfCheck({ action }).unwrap();
      dispatch(pushToast({
        message: action === 'checkin'
          ? `Checked in at ${res.data?.inTime ? formatTime12h(res.data.inTime) : 'now'} PKT (${res.data?.status}).`
          : `Checked out at ${res.data?.outTime ? formatTime12h(res.data.outTime) : 'now'} PKT.`,
      }));
      refetchAtt();
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not record attendance.' }));
    }
  };

  return (
    <div className="space-y-5">
      {/* Hero Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-teal-900 rounded-2xl p-4 sm:p-6 text-white shadow-sm">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-4">
          <div className="min-w-0">
            <div className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-[10px] sm:text-[11px] font-semibold mb-2">
              <span>SESSION {activeSessionName || '2026-2027'}</span>
              <span>·</span>
              <span>{formatPKDate(today)} (PKT)</span>
            </div>
            <h1 className="text-lg sm:text-2xl font-bold leading-tight break-words">{school?.schoolName || 'My School'} — Teacher Portal</h1>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              Welcome back, <strong>{user?.name}</strong>. Manage your class attendance, marks, timetable, and daily check-in.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 w-full sm:w-auto">
            <Link to="/student-attendance" className="col-span-2 sm:col-span-1 justify-center px-3.5 py-2.5 sm:py-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 shrink-0" /> Student Attendance
            </Link>
            <Link to="/results" className="justify-center px-3.5 py-2.5 sm:py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5 shrink-0" /> Enter Marks
            </Link>
            <Link to="/staff" className="justify-center px-3.5 py-2.5 sm:py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 shrink-0" /> My Payslip
            </Link>
          </div>
        </div>
      </div>

      {/* Quick Access */}
      <QuickAccessGrid items={quickTiles} />

      {/* Self Attendance & Quick Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">My Daily Check-In / Out</span>
              <CalendarCheck className="w-4 h-4 text-primary-600" />
            </div>
            <div className="grid grid-cols-2 gap-3 my-3">
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-100">
                <div className="text-[11px] text-emerald-700">In Time (PKT)</div>
                <div className="text-lg font-bold font-mono text-emerald-900">{todayRec?.inTime ? formatTime12h(todayRec.inTime) : '—'}</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">Out Time (PKT)</div>
                <div className="text-lg font-bold font-mono text-slate-800">{todayRec?.outTime ? formatTime12h(todayRec.outTime) : '—'}</div>
              </div>
            </div>
            {todayRec && (
              <div className="text-xs text-slate-600 mb-3">
                Today&apos;s Status: <strong className="text-primary-700">{todayRec.status}</strong>
              </div>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              disabled={checking || Boolean(todayRec?.inTime)}
              onClick={() => handleCheck('checkin')}
              className="flex-1 py-2.5 sm:py-2 px-3 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" /> {todayRec?.inTime ? 'Checked In' : 'Check In Now'}
            </button>
            <button
              type="button"
              disabled={checking || !todayRec?.inTime || Boolean(todayRec?.outTime)}
              onClick={() => handleCheck('checkout')}
              className="flex-1 py-2.5 sm:py-2 px-3 bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> {todayRec?.outTime ? 'Checked Out' : 'Check Out'}
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Assigned Classes & Subjects</span>
            <BookOpen className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="space-y-3">
            <div>
              <div className="text-[11px] text-slate-500 mb-1.5">Classes ({myClasses.length})</div>
              <div className="flex flex-wrap gap-1.5">
                {myClasses.map((c) => (
                  <span key={c.id} className="px-2.5 py-1 bg-indigo-50 text-indigo-700 rounded-lg text-xs font-semibold">
                    {c.name} ({c.studentCount ?? 0})
                  </span>
                ))}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 mb-1.5">Subjects ({mySubjects.length})</div>
              <div className="flex flex-wrap gap-1.5">
                {mySubjects.map((s) => (
                  <span key={s.id} className="px-2.5 py-1 bg-teal-50 text-teal-700 rounded-lg text-xs font-semibold">
                    {s.name} ({s.code})
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-700 uppercase tracking-wider">Today&apos;s Periods ({weekday})</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          {myPeriods.length === 0 ? (
            <div className="text-xs text-slate-400 py-4 text-center">No scheduled periods found for today.</div>
          ) : (
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {myPeriods.map((p) => (
                <div key={p.id} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 text-xs">
                  <div>
                    <div className="font-semibold text-slate-800">{p.subjectName || p.subjectId}</div>
                    <div className="text-[11px] text-slate-500">{p.className || p.classId} · Sec {p.section}</div>
                  </div>
                  <span className="font-mono text-[11px] text-primary-700 font-semibold">{p.startTime} - {p.endTime}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent School Announcements */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <MessageSquare className="w-4 h-4 text-primary-600 shrink-0" />
            <h2 className="text-sm font-bold text-slate-900 truncate">Recent Announcements &amp; Alerts</h2>
          </div>
          <Link to="/communication" className="text-xs font-semibold text-primary-600 hover:underline shrink-0">Open Communication →</Link>
        </div>
        {announcements.length === 0 ? (
          <div className="text-xs text-slate-400">No announcements yet.</div>
        ) : (
          <div className="space-y-2">
            {announcements.map((m) => (
              <div key={m.id} className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                  <span className="font-semibold text-slate-700">{m.senderName} ({m.senderRole})</span>
                  <span>{m.timestamp}</span>
                </div>
                <p className="text-slate-700">{m.text}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
