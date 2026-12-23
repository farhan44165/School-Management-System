import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {
  ArrowUpRight, BarChart3, Clock, FileSpreadsheet, Megaphone, MessageSquare,
  Paperclip, Send, Sparkles, Trash2, Users, X,
} from 'lucide-react';
import {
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
  { id: 'all', label: 'All Messages', desc: 'Complete school feed', icon: MessageSquare },
  { id: 'announcements', label: 'Announcements', desc: 'Official notices', icon: Megaphone },
  { id: 'general', label: 'Staff Room', desc: 'Daily coordination', icon: Users },
  { id: 'reports', label: 'Shared Reports', desc: 'Live KPI snapshots', icon: BarChart3 },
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
  const [composeChannel, setComposeChannel] = useState('general');
  const [search, setSearch] = useState('');
  const [text, setText] = useState('');
  const [selectedReport, setSelectedReport] = useState('');

  const { data: msgRes, isLoading } = useGetMessagesQuery({ channel, search });
  const { data: dashRes } = useGetDashboardQuery();
  const [sendMessage, { isLoading: sending }] = useSendMessageMutation();
  const [deleteMessage] = useDeleteMessageMutation();
  const [deletingId, setDeletingId] = useState(null);

  const messages = msgRes?.data || [];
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
    try {
      await deleteMessage(id).unwrap();
      dispatch(pushToast({ message: 'Message deleted.' }));
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not delete message.' }));
    } finally {
      setDeletingId(null);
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
    if (id !== 'all' && composeChannels.some((c) => c.id === id)) {
      setComposeChannel(id);
    }
  };

  const handleSelectComposeChannel = (id) => {
    setComposeChannel(id);
    setChannel(id);
  };

  const activeCompose = composeChannels.find((c) => c.id === composeChannel) || composeChannels[0];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Staff & Principal Communication"
        subtitle="Internal messaging, official notices, and one-click live report sharing"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* ── Left Sidebar: Search, Channels, Quick Reports ───────────────── */}
        <aside className="lg:col-span-4 xl:col-span-3 space-y-4 lg:sticky lg:top-20">
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm">
            <SearchInput
              placeholder="Search messages..."
              value={search}
              onChange={setSearch}
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-sm space-y-1">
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

          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm space-y-2">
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
        <section className="lg:col-span-8 xl:col-span-9 space-y-4">
          {/* Modern Composer */}
          <form onSubmit={handleSend} className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden text-xs">
            <div className={`px-4 py-3 ${activeCompose.headerTint} border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5 transition-colors`}>
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${
                  ROLE_AVATAR_STYLE[user?.role] || 'bg-primary-600 text-white border-primary-700'
                }`}>
                  {(user?.name || 'U').charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="font-bold text-slate-900">{user?.name || 'User'}</div>
                  <div className="text-[10px] text-slate-500">{user?.role} · {activeCompose.label}</div>
                </div>
              </div>

              <div role="tablist" aria-label="Post destination" className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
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
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                        active ? opt.activeClass : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" /> {opt.label}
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
                className="w-full px-3.5 py-2.5 bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 transition-all resize-none"
              />

              {attachedPreview && (
                <div className="bg-primary-50/70 border border-primary-200 rounded-xl p-3 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="p-2 rounded-lg bg-white border border-primary-200 text-primary-700 shrink-0">
                      <FileSpreadsheet className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900">{attachedPreview.title}</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{attachedPreview.summary}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedReport('')}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white transition-colors"
                    title="Remove attachment"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2 flex-1 min-w-0 w-full sm:w-auto">
                  <Paperclip className={`w-4 h-4 shrink-0 ${composeChannel === 'reports' && !selectedReport ? 'text-primary-600' : 'text-slate-400'}`} />
                  <select
                    value={selectedReport}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedReport(val);
                      if (val && composeChannel === 'general') setComposeChannel('reports');
                    }}
                    className={`w-full max-w-xs px-3 py-1.5 border rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-200 cursor-pointer transition-colors ${
                      composeChannel === 'reports' && !selectedReport ? 'border-primary-400 ring-2 ring-primary-100' : 'border-slate-200'
                    }`}
                  >
                    <option value="">Attach Live Report (Optional)...</option>
                    {REPORT_TEMPLATES.map((r) => (
                      <option key={r.id} value={r.id}>{r.title}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={sending || (!text.trim() && !attachedPreview)}
                  className={`px-4 py-2 ${activeCompose.btnClass} text-white font-semibold rounded-xl inline-flex items-center gap-1.5 disabled:opacity-50 shadow-sm transition-colors cursor-pointer disabled:cursor-not-allowed`}
                >
                  <Send className="w-3.5 h-3.5" /> {sending ? 'Sending...' : activeCompose.cta}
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
            </div>
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary-50 text-primary-700 border border-primary-200 text-[11px] font-semibold hover:bg-primary-100"
              >
                Filter: &ldquo;{search}&rdquo; <X className="w-3 h-3" />
              </button>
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
            <div className="space-y-3">
              {messages.map((m) => {
                const canDel = m.senderId === user?.id || user?.role === ROLE_NAMES.ADMIN || user?.role === ROLE_NAMES.PRINCIPAL;
                const initial = (m.senderName || 'U').charAt(0).toUpperCase();
                const isAnnouncement = m.channel === 'announcements';
                const avatarCls = ROLE_AVATAR_STYLE[m.senderRole] || 'bg-primary-50 text-primary-700 border-primary-200';
                const chCls = CHANNEL_BADGE[m.channel] || 'bg-slate-100 text-slate-700 border-slate-200';
                return (
                  <article
                    key={m.id}
                    className={`bg-white border rounded-2xl p-4 shadow-sm text-xs space-y-3 transition-shadow hover:shadow ${
                      isAnnouncement ? 'border-amber-200 border-l-4 border-l-amber-500' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-9 h-9 rounded-full border font-bold text-xs flex items-center justify-center shrink-0 ${avatarCls}`}>
                          {initial}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-900">{m.senderName}</span>
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              {m.senderRole}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold capitalize inline-flex items-center gap-1 ${chCls}`}>
                              {isAnnouncement && <Megaphone className="w-2.5 h-2.5" />}
                              {m.channel}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 inline-flex items-center gap-1 mt-0.5">
                            <Clock className="w-3 h-3" /> {m.timestamp}
                          </div>
                        </div>
                      </div>
                      {canDel && (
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
                      <p className="text-slate-700 leading-relaxed whitespace-pre-wrap pl-12">
                        {m.text}
                      </p>
                    )}

                    {m.attachment && (
                      <div className="ml-0 sm:ml-12 bg-gradient-to-r from-primary-50/70 to-slate-50 border border-primary-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="p-2.5 rounded-xl bg-white border border-primary-200 text-primary-700 shadow-sm shrink-0">
                            <FileSpreadsheet className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900">{m.attachment.title}</div>
                            <div className="text-[11px] text-slate-600 mt-0.5">{m.attachment.summary}</div>
                          </div>
                        </div>
                        <Link
                          to={m.attachment.route || '/reports'}
                          className="px-3.5 py-2 bg-white hover:bg-primary-600 hover:text-white border border-primary-200 text-primary-700 font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors shrink-0 shadow-sm"
                        >
                          Open Report <ArrowUpRight className="w-3.5 h-3.5" />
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
    </div>
  );
}
