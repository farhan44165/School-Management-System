import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {
  ArrowUpRight, BarChart3, CheckSquare, Clock, FileSpreadsheet, Megaphone, MessageSquare,
  Paperclip, PenSquare, Send, Sparkles, Square, Trash2, Users, X,
} from 'lucide-react';
import {
  useBulkDeleteMessagesMutation,
  useClearMessagesMutation,
  useDeleteMessageMutation,
  useGetDashboardQuery,
  useGetMessagesQuery,
  useSendMessageMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import SearchInput from '../../components/ui/SearchInput.jsx';
import { CardsSkeleton } from '../../components/ui/Skeleton.jsx';
import { formatPKR, ROLE_NAMES } from '../../utils/pkHelpers.js';

const CHANNELS = [
  { id: 'all', label: 'All Messages', shortLabel: 'All', desc: 'Complete school feed', icon: MessageSquare },
  { id: 'announcements', label: 'Announcements', shortLabel: 'Notices', desc: 'Official notices', icon: Megaphone },
  { id: 'general', label: 'Staff Room', shortLabel: 'Staff', desc: 'Daily coordination', icon: Users },
  { id: 'reports', label: 'Shared Reports', shortLabel: 'Reports', desc: 'Live KPI snapshots', icon: BarChart3 },
];

const CHANNEL_BADGE = {
  announcements: 'bg-amber-50 text-amber-800 border-amber-200',
  reports: 'bg-primary-50 text-primary-700 border-primary-200',
  general: 'bg-sky-50 text-sky-700 border-sky-200',
};

const ROLE_AVATAR_STYLE = {
  [ROLE_NAMES.ADMIN]: 'bg-primary-600 text-white border-primary-700',
  [ROLE_NAMES.PRINCIPAL]: 'bg-slate-800 text-white border-slate-900',
  [ROLE_NAMES.STAFF]: 'bg-sky-100 text-sky-800 border-sky-200',
  [ROLE_NAMES.TEACHER]: 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

export default function CommunicationScreen() {
  const dispatch = useDispatch();
  const { user, isPrincipalOrAdmin, isTeacher } = useAuth();
  const [channel, setChannel] = useState('all');
  const [composeChannel, setComposeChannel] = useState(() => (isPrincipalOrAdmin ? 'announcements' : 'general'));
  const [search, setSearch] = useState('');
  const [text, setText] = useState('');
  const [selectedReport, setSelectedReport] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);

  const { data: msgRes, isLoading } = useGetMessagesQuery({ channel, search });
  const { data: dashRes } = useGetDashboardQuery();
  const [sendMessage, { isLoading: sending }] = useSendMessageMutation();
  const [deleteMessage] = useDeleteMessageMutation();
  const [bulkDeleteMessages, { isLoading: bulkDeleting }] = useBulkDeleteMessagesMutation();
  const [clearMessages, { isLoading: clearingAll }] = useClearMessagesMutation();
  const [deletingId, setDeletingId] = useState(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [hiddenIds, setHiddenIds] = useState(() => new Set());

  const messages = (msgRes?.data || []).filter((m) => !hiddenIds.has(m.id));
  const deletableMessages = messages.filter(
    (m) => m.senderId === user?.id || user?.role === ROLE_NAMES.ADMIN || user?.role === ROLE_NAMES.PRINCIPAL
  );
  const allDeletableSelected = deletableMessages.length > 0 && deletableMessages.every((m) => selectedIds.has(m.id));
  const kpis = dashRes?.data?.kpis || {};

  const REPORT_TEMPLATES = useMemo(() => {
    const all = [
      {
        id: 'fees',
        title: 'Fee Collection & Dues Summary',
        route: '/reports',
        summary: `Collected (Month): ${formatPKR(kpis.feeCollectedMonth || 0)} · All-Time: ${formatPKR(kpis.feeCollectedTotal || 0)} · Outstanding Dues: ${formatPKR(kpis.outstandingFees || 0)}`,
      },
      {
        id: 'attendance',
        title: "Today's Staff Attendance Report",
        route: '/attendance',
        summary: `Attendance Rate: ${kpis.staffAttendancePct || 0}% · Present Today: ${kpis.todayStaffPresent || 0}/${kpis.todayStaffMarked || 0} marked`,
      },
      {
        id: 'students',
        title: 'Active Student Strength Summary',
        route: '/students',
        summary: `Active Students: ${kpis.activeStudents || 0} · Total Registered: ${kpis.totalStudents || 0} · Archived: ${kpis.archivedStudents || 0}`,
      },
      {
        id: 'finance',
        title: 'Monthly Expenses & Approvals Report',
        route: '/finance',
        summary: `Approved Monthly Expenses: ${formatPKR(kpis.monthlyExpenses || 0)} · Pending Expenses: ${kpis.pendingExpensesCount || 0} · Pending Leaves: ${kpis.pendingLeavesCount || 0}`,
      },
      {
        id: 'results',
        title: 'Examinations & Report Cards',
        route: '/results',
        summary: 'View latest exam schedules, marksheets, and printable student report cards.',
      },
    ];
    return isTeacher ? all.filter((t) => ['students', 'results'].includes(t.id)) : all;
  }, [kpis, isTeacher]);

  const attachedPreview = REPORT_TEMPLATES.find((r) => r.id === selectedReport) || null;
  const activeChannelObj = CHANNELS.find((c) => c.id === channel) || CHANNELS[0];

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim() && !attachedPreview) {
      dispatch(pushToast({ type: 'error', message: 'Please write a message or attach a live report first.' }));
      return;
    }
    const targetChannel = attachedPreview && composeChannel === 'general' ? 'reports' : composeChannel;
    try {
      await sendMessage({
        channel: targetChannel,
        text: text.trim(),
        attachment: attachedPreview
          ? { title: attachedPreview.title, summary: attachedPreview.summary, route: attachedPreview.route }
          : null,
      }).unwrap();
      setText('');
      setSelectedReport('');
      setSheetOpen(false);
      if (channel !== 'all' && channel !== targetChannel) {
        setChannel(targetChannel);
      }
      const chLabel = targetChannel === 'announcements' ? 'Announcements' : targetChannel === 'reports' ? 'Shared Reports' : 'Staff Room';
      dispatch(pushToast({ message: `Posted to ${chLabel}.` }));
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to send message.' }));
    }
  };

  const handleDeleteMessage = async (id) => {
    if (deletingId === id) return;
    setDeletingId(id);
    setHiddenIds((prev) => new Set(prev).add(id));
    try {
      await deleteMessage(id).unwrap();
      dispatch(pushToast({ message: 'Message deleted.' }));
    } catch (err) {
      setHiddenIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not delete message.' }));
    } finally {
      setDeletingId(null);
    }
  };

  const toggleSelectMessage = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    if (allDeletableSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(deletableMessages.map((m) => m.id)));
    }
  };

  const handleExitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  const handleBulkDelete = async () => {
    const ids = [...selectedIds];
    if (ids.length === 0 || bulkDeleting) return;
    setHiddenIds((prev) => new Set([...prev, ...ids]));
    handleExitSelectMode();
    try {
      const res = await bulkDeleteMessages(ids).unwrap();
      dispatch(pushToast({ message: res?.message || `Deleted ${ids.length} message(s).` }));
    } catch (err) {
      setHiddenIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not delete selected messages.' }));
    }
  };

  const handleClearAll = async () => {
    if (messages.length === 0 || clearingAll) return;
    const scopeLabel = channel === 'all' ? 'ALL messages across all channels' : `all messages in ${activeChannelObj.label}`;
    if (!window.confirm(`Are you sure you want to delete ${scopeLabel}?`)) return;
    const idsToHide = messages.map((m) => m.id);
    setHiddenIds((prev) => new Set([...prev, ...idsToHide]));
    handleExitSelectMode();
    try {
      const res = await clearMessages(channel).unwrap();
      dispatch(pushToast({ message: res?.message || 'Messages cleared.' }));
    } catch (err) {
      setHiddenIds((prev) => {
        const next = new Set(prev);
        idsToHide.forEach((id) => next.delete(id));
        return next;
      });
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not clear messages.' }));
    }
  };

  const composeChannels = [
    ...(isPrincipalOrAdmin
      ? [{ id: 'announcements', label: 'Announcements', icon: Megaphone, activeClass: 'bg-amber-500 text-white shadow-sm', placeholder: 'Write an official announcement or notice for all staff...', cta: 'Post Announcement', headerTint: 'bg-amber-50/60', btnClass: 'bg-amber-600 hover:bg-amber-700' }]
      : []),
    { id: 'general', label: 'Staff Room', icon: Users, activeClass: 'bg-white text-sky-700 ring-1 ring-sky-200 shadow-sm', placeholder: 'Write a staff room update or coordination message...', cta: 'Post to Staff Room', headerTint: 'bg-slate-50/80', btnClass: 'bg-primary-600 hover:bg-primary-700' },
    { id: 'reports', label: 'Shared Reports', icon: BarChart3, activeClass: 'bg-primary-600 text-white shadow-sm', placeholder: 'Add a note to accompany your shared report...', cta: 'Share Report', headerTint: 'bg-primary-50/50', btnClass: 'bg-primary-600 hover:bg-primary-700' },
  ];

  const handleSelectSidebarChannel = (id) => {
    setChannel(id);
    if (id === 'all') {
      setComposeChannel(isPrincipalOrAdmin ? 'announcements' : 'general');
    } else if (composeChannels.some((c) => c.id === id)) {
      setComposeChannel(id);
    }
  };

  const handleSelectComposeChannel = (id) => {
    setComposeChannel(id);
    setChannel(id);
  };

  const activeCompose = composeChannels.find((c) => c.id === composeChannel) || composeChannels[0];

  return (
    <div className="space-y-3 sm:space-y-5 pb-20 lg:pb-0">
      <PageHeader
        title="Communication"
        subtitle="Internal messaging, official notices & live report sharing"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-5 items-start">
        {/* ── Left Sidebar: Search, Channels, Quick Reports ───────────────── */}
        <aside className="lg:col-span-4 xl:col-span-3 space-y-2.5 lg:space-y-4 lg:sticky lg:top-20 min-w-0">
          {/* Mobile: slim search input without heavy outer card */}
          <div className="lg:bg-white lg:border lg:border-slate-200 lg:rounded-2xl lg:p-3.5 lg:shadow-sm">
            <SearchInput
              placeholder="Search messages..."
              value={search}
              onChange={setSearch}
            />
          </div>

          {/* Mobile: sleek single-row segmented control */}
          <div className="grid grid-cols-4 lg:hidden gap-1 p-1 bg-slate-200/60 rounded-xl">
            {CHANNELS.map((c) => {
              const Icon = c.icon;
              const active = channel === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelectSidebarChannel(c.id)}
                  className={`flex items-center justify-center gap-1 h-9 px-1.5 rounded-lg text-[11px] font-semibold transition-all active:scale-[0.98] cursor-pointer ${
                    active
                      ? 'bg-white text-primary-700 shadow-sm ring-1 ring-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-primary-600' : 'text-slate-500'}`} />
                  <span className="truncate">{c.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Desktop: full vertical Channels card */}
          <div className="hidden lg:block bg-white border border-slate-200 rounded-2xl p-3 shadow-sm space-y-1">
            <div className="px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Channels
            </div>
            {CHANNELS.map((c) => {
              const Icon = c.icon;
              const active = channel === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleSelectSidebarChannel(c.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-primary-600 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate">{c.label}</div>
                    <div className={`text-[10px] truncate ${active ? 'text-primary-100' : 'text-slate-400'}`}>
                      {c.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Desktop only: Quick Share Live Report (mobile uses composer dropdown) */}
          <div className="hidden lg:block bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm space-y-2">
            <div className="flex items-center gap-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <Sparkles className="w-3.5 h-3.5 text-primary-600" />
              <span>Quick Share Live Report</span>
            </div>
            <div className="space-y-1.5">
              {REPORT_TEMPLATES.map((r) => {
                const isPicked = selectedReport === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setSelectedReport(isPicked ? '' : r.id);
                      if (!isPicked && composeChannel === 'general') setComposeChannel('reports');
                    }}
                    className={`w-full text-left px-3 py-2 rounded-xl border text-xs transition-all flex items-center justify-between gap-2 ${
                      isPicked
                        ? 'bg-primary-50 border-primary-300 text-primary-800 font-semibold'
                        : 'bg-slate-50/70 border-slate-200/80 text-slate-700 hover:bg-white hover:border-primary-200'
                    }`}
                  >
                    <span className="truncate">{r.title}</span>
                    <FileSpreadsheet className={`w-3.5 h-3.5 shrink-0 ${isPicked ? 'text-primary-600' : 'text-slate-400'}`} />
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* ── Right Workspace: Composer & Message Feed ────────────────────── */}
        <section className="lg:col-span-8 xl:col-span-9 space-y-3 sm:space-y-4 min-w-0">
          {/* Desktop inline composer (mobile uses WhatsApp-style bottom bar) */}
          <form onSubmit={handleSend} className="hidden lg:block bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden text-xs">
            <div className={`px-4 py-3 ${activeCompose.headerTint} border-b border-slate-100 flex items-center justify-between gap-2 transition-colors`}>
              <div className="flex items-center gap-2 min-w-0">
                <div className={`w-8 h-8 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${
                  ROLE_AVATAR_STYLE[user?.role] || 'bg-primary-600 text-white border-primary-700'
                }`}>
                  {(user?.name || 'U').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 text-xs truncate leading-tight">{user?.name || 'User'}</div>
                  <div className="text-[10px] text-slate-500 truncate leading-tight">{user?.role} · {activeCompose.label}</div>
                </div>
              </div>

              <div role="tablist" aria-label="Post destination" className="flex items-center gap-1 p-1 bg-slate-100/90 rounded-xl border border-slate-200/80">
                {composeChannels.map((opt) => {
                  const Icon = opt.icon;
                  const active = composeChannel === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSelectComposeChannel(opt.id)}
                      className={`justify-center whitespace-nowrap px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                        active ? opt.activeClass : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-4 space-y-3">
              <textarea
                rows={3}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={activeCompose.placeholder}
                className="w-full min-h-[84px] px-3.5 py-2.5 bg-slate-50/70 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 transition-all resize-none"
              />

              {attachedPreview && (
                <div className="bg-primary-50/70 border border-primary-200 rounded-xl p-3 flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2 min-w-0">
                    <div className="p-2 rounded-lg bg-white border border-primary-200 text-primary-700 shrink-0">
                      <FileSpreadsheet className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 text-xs">{attachedPreview.title}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5 break-words">{attachedPreview.summary}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedReport('')}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white transition-colors shrink-0"
                    title="Remove attachment"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2 pt-0.5">
                <div className="flex items-center gap-1.5 flex-1 min-w-0">
                  <Paperclip className={`w-4 h-4 shrink-0 ${composeChannel === 'reports' && !selectedReport ? 'text-primary-600' : 'text-slate-400'}`} />
                  <select
                    value={selectedReport}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedReport(val);
                      if (val && composeChannel === 'general') setComposeChannel('reports');
                    }}
                    className={`w-full sm:max-w-xs px-3 py-1.5 border rounded-lg bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-200 cursor-pointer transition-colors ${
                      composeChannel === 'reports' && !selectedReport ? 'border-primary-400 ring-2 ring-primary-100' : 'border-slate-200'
                    }`}
                  >
                    <option value="">Attach report...</option>
                    {REPORT_TEMPLATES.map((r) => (
                      <option key={r.id} value={r.id}>{r.title}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={sending || (!text.trim() && !attachedPreview)}
                  className={`shrink-0 justify-center px-4 py-2 ${activeCompose.btnClass} text-white font-semibold rounded-xl inline-flex items-center gap-1.5 disabled:opacity-50 shadow-sm transition-colors active:scale-[0.98] cursor-pointer disabled:cursor-not-allowed`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sending ? 'Sending...' : activeCompose.cta}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Feed Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-800">{activeChannelObj.label}</span>
              <span className="px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-700 font-semibold text-[11px]">
                {messages.length}
              </span>
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-50 text-primary-700 border border-primary-200 text-[10.5px] font-semibold hover:bg-primary-100"
                >
                  &ldquo;{search}&rdquo; <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {deletableMessages.length > 0 && (
              <div className="flex items-center gap-1.5">
                {selectMode ? (
                  <>
                    <button
                      type="button"
                      onClick={handleToggleSelectAll}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-[11px] cursor-pointer"
                    >
                      {allDeletableSelected ? 'Unselect' : 'Select All'}
                    </button>
                    <button
                      type="button"
                      disabled={selectedIds.size === 0 || bulkDeleting}
                      onClick={handleBulkDelete}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[11px] inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete{selectedIds.size > 0 ? ` (${selectedIds.size})` : ''}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExitSelectMode}
                      className="px-2 py-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 font-semibold text-[11px] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectMode(true)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckSquare className="w-3 h-3 text-slate-500" />
                      <span>Select</span>
                    </button>
                    {isPrincipalOrAdmin && (
                      <button
                        type="button"
                        disabled={clearingAll}
                        onClick={handleClearAll}
                        className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 font-semibold text-[11px] inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Clear All</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Messages Feed */}
          {isLoading ? (
            <CardsSkeleton count={4} />
          ) : messages.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-xs">
              <MessageSquare className="w-10 h-10 text-slate-200 mx-auto mb-3" />
              <p className="text-slate-500 font-medium">No messages in {activeChannelObj.label}.</p>
              <p className="text-slate-400 text-[11px] mt-1">Post an update or attach a live school report above.</p>
            </div>
          ) : (
            <div className="space-y-2.5 sm:space-y-3">
              {messages.map((m) => {
                const canDel = m.senderId === user?.id || user?.role === ROLE_NAMES.ADMIN || user?.role === ROLE_NAMES.PRINCIPAL;
                const isSelected = selectedIds.has(m.id);
                const initial = (m.senderName || 'U').charAt(0).toUpperCase();
                const isAnnouncement = m.channel === 'announcements';
                const avatarCls = ROLE_AVATAR_STYLE[m.senderRole] || 'bg-primary-50 text-primary-700 border-primary-200';
                const chCls = CHANNEL_BADGE[m.channel] || 'bg-slate-100 text-slate-700 border-slate-200';
                return (
                  <article
                    key={m.id}
                    onClick={selectMode && canDel ? () => toggleSelectMessage(m.id) : undefined}
                    className={`bg-white border rounded-2xl p-3 sm:p-4 shadow-sm text-xs space-y-2.5 sm:space-y-3 transition-all hover:shadow ${
                      selectMode && canDel ? 'cursor-pointer select-none' : ''
                    } ${
                      isSelected
                        ? 'border-primary-400 ring-2 ring-primary-100 bg-primary-50/20'
                        : isAnnouncement
                        ? 'border-amber-200 border-l-4 border-l-amber-500'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        {selectMode && canDel && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleSelectMessage(m.id);
                            }}
                            aria-label={isSelected ? 'Deselect message' : 'Select message'}
                            className="mt-1.5 shrink-0 text-primary-600 cursor-pointer"
                          >
                            {isSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 text-slate-300" />}
                          </button>
                        )}
                        <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full border font-bold text-[11px] sm:text-xs flex items-center justify-center shrink-0 mt-0.5 ${avatarCls}`}>
                          {initial}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-slate-900 truncate max-w-[140px] sm:max-w-none">{m.senderName}</span>
                            <span className={`px-1.5 py-0.5 rounded-full border text-[9.5px] sm:text-[10px] font-semibold capitalize inline-flex items-center gap-1 ${chCls}`}>
                              {isAnnouncement && <Megaphone className="w-2.5 h-2.5" />}
                              {m.channel}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap text-[10.5px] sm:text-[11px] text-slate-400 mt-0.5">
                            <span className="font-medium text-slate-500">{m.senderRole}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" /> {m.timestamp}
                            </span>
                          </div>
                        </div>
                      </div>
                      {canDel && !selectMode && (
                        <button
                          type="button"
                          disabled={deletingId === m.id}
                          onClick={() => handleDeleteMessage(m.id)}
                          title="Delete message"
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {m.text && (
                      <p className="text-[12.5px] sm:text-xs text-slate-700 leading-relaxed whitespace-pre-wrap break-words pl-0 sm:pl-11">
                        {m.text}
                      </p>
                    )}

                    {m.attachment && (
                      <div className="ml-0 sm:ml-11 bg-gradient-to-r from-primary-50/70 to-slate-50 border border-primary-200 rounded-xl p-2.5 sm:p-3.5 flex items-center justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="p-2 rounded-lg bg-white border border-primary-200 text-primary-700 shadow-sm shrink-0">
                            <FileSpreadsheet className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 text-xs truncate sm:whitespace-normal">{m.attachment.title}</div>
                            <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-2 sm:line-clamp-none break-words">{m.attachment.summary}</div>
                          </div>
                        </div>
                        <Link
                          to={m.attachment.route || '/reports'}
                          className="shrink-0 justify-center px-3 py-1.5 sm:px-3.5 sm:py-2 bg-white hover:bg-primary-600 hover:text-white border border-primary-200 text-primary-700 font-semibold rounded-xl inline-flex items-center gap-1 transition-colors shadow-sm text-[11px] sm:text-xs"
                        >
                          <span>Open</span> <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Mobile: Floating "Send Message" pill button (portaled to body so transforms can't trap fixed positioning) */}
      {!sheetOpen && typeof document !== 'undefined' && createPortal(
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="lg:hidden fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-30 h-11 px-4 rounded-full bg-primary-600 hover:bg-primary-700 active:scale-95 text-white shadow-lg shadow-primary-900/25 inline-flex items-center gap-2 text-xs font-semibold transition-all cursor-pointer no-print"
        >
          <PenSquare className="w-4 h-4 shrink-0" />
          <span>Send Message</span>
        </button>,
        document.body
      )}

      {/* Mobile: Slide-up Bottom Sheet composer */}
      {sheetOpen && typeof document !== 'undefined' && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label="New message"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSheetOpen(false);
          }}
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-slate-900/45 backdrop-blur-[2px] no-print"
        >
          <div className="w-full bg-white rounded-t-3xl shadow-2xl border-t border-slate-200 px-4 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-3.5 max-h-[88vh] overflow-y-auto animate-fade-in">
            {/* Sheet grab handle */}
            <div className="w-10 h-1 bg-slate-300 rounded-full mx-auto" />

            {/* Sheet header */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className={`w-8 h-8 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${
                  ROLE_AVATAR_STYLE[user?.role] || 'bg-primary-600 text-white border-primary-700'
                }`}>
                  {(user?.name || 'U').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 leading-tight">New Message</div>
                  <div className="text-[11px] text-slate-500 truncate">Posting to {activeCompose.label}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Close composer"
                className="p-2 rounded-full bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSend} className="space-y-3 text-xs">
              {/* Destination picker */}
              <div className={`grid ${composeChannels.length === 2 ? 'grid-cols-2' : 'grid-cols-3'} gap-1 p-1 bg-slate-100 rounded-xl`}>
                {composeChannels.map((opt) => {
                  const Icon = opt.icon;
                  const active = composeChannel === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setComposeChannel(opt.id)}
                      className={`h-9 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        active ? opt.activeClass : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{opt.id === 'announcements' ? 'Notices' : opt.id === 'general' ? 'Staff' : 'Reports'}</span>
                    </button>
                  );
                })}
              </div>

              {/* Message input */}
              <textarea
                autoFocus
                rows={4}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={activeCompose.placeholder}
                className="w-full px-3.5 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-[13px] text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 resize-none"
              />

              {/* Quick attach report */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                  <Paperclip className="w-3 h-3" />
                  <span>Attach Report (Optional)</span>
                </div>
                <select
                  value={selectedReport}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedReport(val);
                    if (val && composeChannel === 'general') setComposeChannel('reports');
                  }}
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-xl bg-white text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-200 cursor-pointer"
                >
                  <option value="">None</option>
                  {REPORT_TEMPLATES.map((r) => (
                    <option key={r.id} value={r.id}>{r.title}</option>
                  ))}
                </select>
                {attachedPreview && (
                  <div className="bg-primary-50/70 border border-primary-200 rounded-xl p-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileSpreadsheet className="w-4 h-4 text-primary-600 shrink-0" />
                      <span className="font-semibold text-primary-900 truncate">{attachedPreview.title}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedReport('')}
                      className="p-0.5 text-primary-600 hover:text-primary-900 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Send CTA */}
              <button
                type="submit"
                disabled={sending || (!text.trim() && !attachedPreview)}
                className={`w-full py-3 ${activeCompose.btnClass} text-white text-[13px] font-semibold rounded-2xl inline-flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 active:scale-[0.99] transition-all cursor-pointer disabled:cursor-not-allowed`}
              >
                <Send className="w-4 h-4" />
                <span>{sending ? 'Sending...' : activeCompose.cta}</span>
              </button>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
