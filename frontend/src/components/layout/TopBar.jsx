import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  Bell, CalendarDays, Check, CheckCheck, ChevronDown, Download, KeyRound, LogOut, Menu, RefreshCw,
  Search, Wifi, WifiOff, X,
} from 'lucide-react';
import { setOnlineStatus, setPendingCount, setSyncing } from '../../app/offlineSlice.js';
import { syncOfflineQueue } from '../../services/offlineSync.js';
import { smsApi, useGetStudentsQuery } from '../../services/smsApi.js';
import { pushToast } from '../ui/toastSlice.js';
import { formatPKDateFriendly, karachiToday, matchesSearch, ROLE_NAMES } from '../../utils/pkHelpers.js';

const DISMISSED_KEY = 'pk_sms_dismissed_notifs';
const READ_KEY = 'pk_sms_read_notifs';

function getModuleRoute(moduleName = '', role = '') {
  const m = String(moduleName).toLowerCase();
  if (m.includes('studentattendance') || m.includes('student attendance')) return '/student-attendance';
  if (m.includes('student') || m.includes('admission')) return '/students';
  if (m.includes('academic') || m.includes('class') || m.includes('subject')) return '/academics';
  if (m.includes('attendance')) return '/attendance';
  if (m.includes('fee')) return role === ROLE_NAMES.TEACHER ? '/' : '/fees';
  if (m.includes('finance') || m.includes('expense') || m.includes('income')) return role === ROLE_NAMES.TEACHER ? '/' : '/finance';
  if (m.includes('staff') || m.includes('salary') || m.includes('leave')) return '/staff';
  if (m.includes('exam') || m.includes('result')) return '/examinations';
  if (m.includes('timetable')) return '/timetable';
  if (m.includes('event') || m.includes('holiday')) return '/events';
  if (m.includes('complaint')) return '/complaints';
  if (m.includes('communication') || m.includes('message')) return '/communication';
  if (m.includes('document')) return role === ROLE_NAMES.TEACHER ? '/' : '/documents';
  if (m.includes('setting') || m.includes('user') || m.includes('backup')) return role === ROLE_NAMES.TEACHER ? '/' : '/settings';
  return role === ROLE_NAMES.TEACHER ? '/' : '/records';
}

const EMPTY = [];

export default function TopBar({ user, school, onMenuClick, recentActivities = [], onPasswordClick, onLogout }) {
  const dispatch   = useDispatch();
  const navigate   = useNavigate();
  const { isOnline, pendingCount, isSyncing } = useSelector((s) => s.offline);
  const token      = useSelector((s) => s.auth.token);

  const [notifOpen,   setNotifOpen]   = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [quickQuery,  setQuickQuery]  = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [dismissedIds, setDismissedIds] = useState(() => {
    try { return JSON.parse(localStorage.getItem(DISMISSED_KEY) || '[]'); }
    catch { return []; }
  });
  const [readIds, setReadIds] = useState(() => {
    try { return JSON.parse(localStorage.getItem(READ_KEY) || '[]'); }
    catch { return []; }
  });

  const notifRef   = useRef(null);
  const profileRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current   && !notifRef.current.contains(e.target))   setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const handler = (e) => { e.preventDefault(); setInstallPrompt(e); };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const visibleNotifications = useMemo(
    () => recentActivities.filter((a) => !dismissedIds.includes(a.id)),
    [recentActivities, dismissedIds],
  );

  const unreadNotifications = useMemo(
    () => visibleNotifications.filter((a) => !readIds.includes(a.id)),
    [visibleNotifications, readIds],
  );

  const markOneAsRead = (id) => {
    setReadIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id].slice(-200);
      localStorage.setItem(READ_KEY, JSON.stringify(next));
      return next;
    });
  };

  const markAllAsRead = () => {
    const ids = visibleNotifications.map((a) => a.id);
    setReadIds((prev) => {
      const next = Array.from(new Set([...prev, ...ids])).slice(-200);
      localStorage.setItem(READ_KEY, JSON.stringify(next));
      return next;
    });
  };

  const dismissOne = (id) => {
    setDismissedIds((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id].slice(-100);
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
      return next;
    });
  };

  const clearAllNotifs = () => {
    const ids = recentActivities.map((a) => a.id);
    setDismissedIds((prev) => {
      const next = Array.from(new Set([...prev, ...ids])).slice(-100);
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
      return next;
    });
  };

  const { data: stdRes } = useGetStudentsQuery(
    { limit: 500 },
    { skip: !searchFocused && quickQuery.length < 2 },
  );
  const allStudents = stdRes?.data || EMPTY;

  const matchedStudents = useMemo(() => {
    if (!quickQuery.trim()) return [];
    return allStudents
      .filter((s) => matchesSearch(quickQuery, s.name, s.fatherName, String(s.rollNo || ''), user?.role === ROLE_NAMES.TEACHER ? '' : s.admissionNo, s.phone))
      .slice(0, 6);
  }, [allStudents, quickQuery, user?.role]);

  const handleInstall = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') setInstallPrompt(null);
  };

  const handleRefresh = async () => {
    dispatch(setSyncing(true));
    try {
      const r = await fetch('/api/health', { cache: 'no-store' });
      if (!r.ok) throw new Error();
      const health = await r.json();
      const servicesConnected = health.success === true &&
        health.services?.database === true &&
        health.services?.storage === true;
      dispatch(setOnlineStatus(servicesConnected));
      if (!servicesConnected) {
        dispatch(pushToast({ type: 'error', message: 'Database or file storage is unavailable.' }));
        return;
      }

      if (pendingCount > 0) {
        const { syncedCount, remainingCount, failedCount, failedItems } = await syncOfflineQueue(token);
        dispatch(setPendingCount(remainingCount));
        if (syncedCount > 0) dispatch(pushToast({ message: `Synced ${syncedCount} offline record(s).` }));
        if (failedCount > 0) {
          const firstErr = failedItems[0]?.error ? ` ${failedItems[0].error}` : '';
          dispatch(pushToast({ type: 'error', message: `${failedCount} offline record(s) could not be synced.${firstErr}` }));
        }
      }
      dispatch(smsApi.util.invalidateTags([
        'Dashboard','Students','Academics','Attendance','StudentAttendance',
        'Fees','Finance','Staff','Exams','Timetable','Events','Users','Settings',
        'Records','Communication','Complaints',
      ]));
      dispatch(pushToast({ message: 'Data refreshed.' }));
    } catch {
      dispatch(setOnlineStatus(false));
      dispatch(pushToast({ type: 'error', message: 'Server unreachable. Working offline.' }));
    } finally {
      setTimeout(() => dispatch(setSyncing(false)), 350);
    }
  };

  const initial = (user?.name || 'A').trim().charAt(0).toUpperCase();

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-2.5 sm:px-5 flex items-center justify-between gap-2 sm:gap-3 sticky top-0 z-20 no-print">

      {/* Left — hamburger + search */}
      <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-800 transition-colors shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Search */}
        <div className="relative w-full max-w-xs sm:max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={quickQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            onChange={(e) => setQuickQuery(e.target.value)}
            aria-label="Search student name or ID"
            placeholder="Search student name, ID..."
            className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-primary-400 focus:ring-2 focus:ring-primary-100 transition-all"
          />
          {quickQuery && (
            <button
              type="button"
              onClick={() => setQuickQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-slate-500 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Search dropdown */}
          {searchFocused && quickQuery.trim() && (
            <div className="fixed inset-x-2 top-[68px] sm:absolute sm:inset-x-auto sm:left-0 sm:right-0 sm:top-auto sm:mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden z-50 animate-dropdown max-h-[60vh] overflow-y-auto">
              {matchedStudents.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onMouseDown={() => {
                    setQuickQuery('');
                    navigate(`/students?search=${encodeURIComponent(s.admissionNo || s.name)}`);
                  }}
                  className="w-full text-left px-4 py-2.5 hover:bg-primary-50 flex items-center justify-between border-b border-slate-100 last:border-0 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-full bg-primary-100 text-primary-700 font-bold text-[11px] flex items-center justify-center shrink-0 overflow-hidden border border-primary-200">
                      {s.photoUrl
                        ? <img src={s.photoUrl} alt={s.name} className="w-full h-full object-cover" />
                        : (s.name || 'S').charAt(0).toUpperCase()
                      }
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">{s.name}</div>
                      <div className="text-[11px] text-slate-400">{s.className} · Sec {s.section}</div>
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-primary-700 font-semibold ml-2 shrink-0 text-right">
                    {user?.role === ROLE_NAMES.TEACHER
                      ? `Roll #${s.rollNo ?? '—'}`
                      : `${s.admissionNo} · #${s.rollNo ?? '—'}`}
                  </span>
                </button>
              ))}
              {matchedStudents.length === 0 && (
                <div className="px-4 py-4 text-xs text-slate-400 text-center">No student found.</div>
              )}
            </div>
          )}
        </div>

        {/* Date — hidden on small screens */}
        <div className="hidden lg:flex items-center gap-2 shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <CalendarDays className="w-4 h-4 text-primary-600" />
          <span className="text-xs font-semibold text-slate-700">{formatPKDateFriendly(karachiToday())}</span>
        </div>
      </div>

      {/* Right — actions */}
      <div className="flex items-center gap-1.5 shrink-0">

        {/* Online badge */}
        <div
          role="status"
          aria-label={isOnline ? 'Online' : 'Offline'}
          title={isOnline ? 'Online' : 'Offline'}
          className={`hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
          isOnline
            ? 'bg-emerald-50 text-emerald-600 border-emerald-200'
            : 'bg-rose-50 text-rose-600 border-rose-200'
        }`}
        >
          {isOnline
            ? <Wifi className="w-4 h-4" />
            : <WifiOff className="w-4 h-4" />
          }
        </div>

        {/* Refresh */}
        <button
          onClick={handleRefresh}
          disabled={isSyncing}
          title={pendingCount > 0 ? `Sync ${pendingCount} pending changes` : 'Refresh all data'}
          aria-label={pendingCount > 0 ? `Sync ${pendingCount} pending changes` : 'Refresh all data'}
          className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors disabled:opacity-50 ${
            pendingCount > 0
              ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
          }`}
        >
          <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
        </button>

        {/* Install app */}
        {installPrompt && (
          <button
            onClick={handleInstall}
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-primary-600 hover:bg-primary-700 text-white border border-primary-700 transition-colors"
          >
            <Download className="w-3 h-3" /> Install
          </button>
        )}

        {/* Notification bell */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => { setNotifOpen((v) => !v); setProfileOpen(false); }}
            aria-label={unreadNotifications.length > 0 ? `Notifications (${unreadNotifications.length} unread)` : 'Notifications'}
            aria-expanded={notifOpen}
            className={`relative p-2 rounded-xl transition-colors ${
              notifOpen ? 'bg-primary-50 text-primary-600' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-800'
            }`}
          >
            <Bell className="w-4.5 h-4.5 w-[18px] h-[18px]" />
            {unreadNotifications.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white">
                {unreadNotifications.length > 9 ? '9+' : unreadNotifications.length}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="fixed inset-x-2 top-[68px] max-h-[calc(100dvh-5rem)] flex flex-col sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 sm:max-h-[calc(100vh-6rem)] bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden z-50 animate-dropdown">
              <div className="flex items-center justify-between gap-1 px-2 py-2 border-b border-slate-100 sm:gap-2 sm:px-4 sm:py-3">
                <div className="flex min-w-0 items-center gap-1">
                  <div className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-slate-800">
                    <Bell className="w-4 h-4 text-primary-600 shrink-0" />
                    <span className="whitespace-nowrap">Notifications</span>
                    {unreadNotifications.length > 0 && (
                      <span className="whitespace-nowrap px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-600 text-[10px] font-semibold">
                        {unreadNotifications.length} unread
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-0">
                  {visibleNotifications.length > 0 && (
                    <>
                      {unreadNotifications.length > 0 && (
                        <button 
                          onClick={markAllAsRead}
                          title="Mark all as read"
                          className="whitespace-nowrap px-1.5 py-1 rounded-lg text-[10px] font-semibold text-primary-600 hover:bg-primary-50 transition-colors sm:px-2 sm:text-[11px]">
                          Mark all read
                        </button>
                      )}
                      <button 
                        onClick={clearAllNotifs}
                        title="Clear all notifications"
                        className="whitespace-nowrap px-1.5 py-1 rounded-lg text-[10px] font-semibold text-rose-500 hover:bg-rose-50 transition-colors sm:px-2 sm:text-[11px]">
                        Clear all
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    aria-label="Close notifications"
                    className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors inline-flex"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="min-h-0 max-h-[65vh] overflow-y-auto divide-y divide-slate-50 sm:max-h-72">
                {visibleNotifications.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">All caught up!</div>
                ) : (
                  visibleNotifications.slice(0, 8).map((a) => {
                    const isRead = readIds.includes(a.id);
                    return (
                      <div key={a.id}
                        onClick={() => { markOneAsRead(a.id); setNotifOpen(false); navigate(getModuleRoute(a.module, user?.role)); }}
                        className={`group flex items-start gap-3 px-4 py-3 hover:bg-slate-50 cursor-pointer transition-colors ${
                          !isRead ? 'bg-primary-50/30' : ''
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 mt-0.5 sm:w-7 sm:h-7 sm:text-[11px] ${
                          !isRead 
                            ? 'bg-primary-100 border-primary-200 text-primary-700' 
                            : 'bg-slate-100 border-slate-200 text-slate-500'
                        }`}>
                          {(a.userName || 'S').charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className={`text-sm leading-snug sm:text-xs ${!isRead ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'}`}>
                            {a.details}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs leading-tight text-slate-400 sm:mt-0.5 sm:text-[11px]">
                            <span className={!isRead ? 'text-primary-600 font-semibold' : 'text-primary-600'}>{a.module}</span> 
                            <span className="text-slate-300">·</span> 
                            {a.userName}
                            {!isRead && (
                              <>
                                <span className="text-slate-300">·</span>
                                <span className="inline-flex items-center gap-0.5 text-primary-600 font-semibold">
                                  <span className="w-1.5 h-1.5 rounded-full bg-primary-500"></span>
                                  New
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-col gap-1 shrink-0">
                          {!isRead && (
                            <button 
                              type="button"
                              onClick={(e) => { e.stopPropagation(); markOneAsRead(a.id); }}
                              title="Mark as read"
                              className="p-1 rounded-full text-primary-500 hover:text-primary-700 hover:bg-primary-100 transition-colors">
                              <CheckCheck className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button 
                            type="button"
                            onClick={(e) => { e.stopPropagation(); dismissOne(a.id); }}
                            title="Dismiss"
                            className="p-1 rounded-full text-slate-300 hover:text-rose-500 hover:bg-rose-50 transition-colors">
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {user?.role !== ROLE_NAMES.TEACHER && (
                <div className="px-4 py-3 border-t border-slate-100 flex justify-end sm:py-2.5">
                  <button onClick={() => { setNotifOpen(false); navigate('/records'); }}
                    className="text-sm text-primary-600 font-semibold hover:underline sm:text-xs">
                    View full history →
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Profile */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => { setProfileOpen((v) => !v); setNotifOpen(false); }}
            aria-label="Account menu"
            aria-expanded={profileOpen}
            className={`flex items-center gap-2 px-2 py-1.5 rounded-xl transition-all ${
              profileOpen ? 'bg-slate-100' : 'hover:bg-slate-50'
            }`}
          >
            <div className="w-8 h-8 rounded-xl bg-primary-600 text-white font-bold text-sm flex items-center justify-center shadow-sm">
              {initial}
            </div>
            <div className="hidden sm:block text-left">
              <div className="text-xs font-bold text-slate-800 leading-tight">{user?.name || 'Admin'}</div>
              <div className="text-[10px] text-slate-500 uppercase tracking-wide font-medium leading-tight">{user?.role}</div>
            </div>
            <ChevronDown className={`w-3.5 h-3.5 text-slate-500 hidden sm:block transition-transform ${profileOpen ? 'rotate-180' : ''}`} />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-52 max-w-[calc(100vw-1.5rem)] bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden z-50 animate-dropdown">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-primary-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
                    {initial}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">{user?.name}</div>
                    <div className="text-[11px] text-slate-500 truncate">{user?.email}</div>
                  </div>
                </div>
              </div>
              <div className="py-1">
                <button onClick={() => { setProfileOpen(false); onPasswordClick(); }}
                  className="w-full text-left px-4 py-2.5 text-xs hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 transition-colors">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400" /> Change Password
                </button>
                <button onClick={() => { setProfileOpen(false); onLogout(); }}
                  className="w-full text-left px-4 py-2.5 text-xs hover:bg-rose-50 flex items-center gap-2.5 text-rose-600 font-medium transition-colors">
                  <LogOut className="w-3.5 h-3.5" /> Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
