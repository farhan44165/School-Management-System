import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {ArrowUpRight, BarChart3, FileSpreadsheet, Megaphone, MessageSquare, Paperclip, Search, Send, Trash2, Users, X } from 'lucide-react';
import {
  useDeleteMessageMutation,
  useGetDashboardQuery,
  useGetMessagesQuery,
  useSendMessageMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import { formatPKR, ROLE_NAMES } from '../../utils/pkHelpers.js';

const CHANNELS = [
  { id: 'all', label: 'All Messages', icon: MessageSquare },
  { id: 'announcements', label: 'Principal Announcements', icon: Megaphone },
  { id: 'general', label: 'Staff Room & General', icon: Users },
  { id: 'reports', label: 'Shared Reports', icon: BarChart3 },
];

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

  const messages = msgRes?.data || [];
  const kpis = dashRes?.data?.kpis || {};

  const ALL_REPORT_TEMPLATES = [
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
  const REPORT_TEMPLATES = isTeacher
    ? ALL_REPORT_TEMPLATES.filter((t) => ['students', 'results'].includes(t.id))
    : ALL_REPORT_TEMPLATES;

  const handleSend = async (e) => {
    e.preventDefault();
    const reportObj = REPORT_TEMPLATES.find((r) => r.id === selectedReport) || null;
    if (!text.trim() && !reportObj) return;
    try {
      await sendMessage({
        channel: reportObj && composeChannel === 'general' ? 'reports' : composeChannel,
        text,
        attachment: reportObj ? { title: reportObj.title, summary: reportObj.summary, route: reportObj.route } : null,
      }).unwrap();
      setText('');
      setSelectedReport('');
      dispatch(pushToast({ message: 'Message sent.' }));
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to send message.' }));
    }
  };

  return (
    <div>
      <PageHeader
        title="Staff & Principal Communication"
        subtitle="Internal messaging, announcements, and one-click live report sharing between Admin, Principal, and Office Staff"
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        {/* Left Channels & Search */}
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm space-y-1">
            <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">Channels</div>
            {CHANNELS.map((c) => {
              const Icon = c.icon;
              const active = channel === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => setChannel(c.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    active ? 'bg-primary-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{c.label}</span>
                </button>
              );
            })}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
            <div className="relative text-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search messages or reports..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border rounded-lg"
              />
            {search && (<button type="button" onClick={() => setSearch('')} title="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"><X className="w-3.5 h-3.5" /></button>)}
            </div>
          </div>
        </div>

        {/* Right Compose + Feed */}
        <div className="lg:col-span-3 space-y-4">
          {/* Compose Box */}
          <form onSubmit={handleSend} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-800">Post Message or Share Live Report</span>
              <select
                value={composeChannel}
                onChange={(e) => setComposeChannel(e.target.value)}
                className="px-2.5 py-1.5 border rounded-lg bg-slate-50 font-semibold text-slate-700"
              >
                <option value="general">Staff Room</option>
                {isPrincipalOrAdmin && <option value="announcements">Principal Announcement</option>}
                <option value="reports">Shared Reports</option>
              </select>
            </div>

            <textarea
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Write a message, instruction, or note for Principal / Office Staff..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-primary-600"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                <Paperclip className="w-4 h-4 text-slate-400 shrink-0" />
                <select
                  value={selectedReport}
                  onChange={(e) => setSelectedReport(e.target.value)}
                  className="w-full max-w-xs px-2.5 py-1.5 border rounded-lg bg-white text-slate-700"
                >
                  <option value="">Attach Live Report (Optional)...</option>
                  {REPORT_TEMPLATES.map((r) => (
                    <option key={r.id} value={r.id}>{r.title}</option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={sending || (!text.trim() && !selectedReport)}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors"
              >
                <Send className="w-3.5 h-3.5" /> {sending ? 'Sending...' : 'Send'}
              </button>
            </div>
          </form>

          {/* Messages Feed */}
          <div className="space-y-3">
            {isLoading && <div className="p-8 text-center text-xs text-slate-400 bg-white border rounded-xl">Loading messages...</div>}
            {!isLoading && messages.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-400 bg-white border rounded-xl">
                No messages yet in this channel. Start the conversation above!
              </div>
            )}
            {messages.map((m) => {
              const canDel = m.senderId === user?.id || user?.role === ROLE_NAMES.ADMIN || user?.role === ROLE_NAMES.PRINCIPAL;
              const initial = (m.senderName || 'U').charAt(0).toUpperCase();
              return (
                <div key={m.id} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm text-xs space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-primary-50 text-primary-700 border border-primary-200 font-bold flex items-center justify-center shrink-0">
                        {initial}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-slate-900">{m.senderName}</span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold">
                            {m.senderRole}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-primary-50 text-primary-700 text-[10px] font-semibold capitalize">
                            {m.channel}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400">{m.timestamp}</div>
                      </div>
                    </div>
                    {canDel && (
                      <button
                        onClick={() => deleteMessage(m.id)}
                        title="Delete message"
                        className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {m.text && <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">{m.text}</p>}

                  {m.attachment && (
                    <div className="bg-primary-50/60 border border-primary-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <div className="p-2 rounded-lg bg-white border border-primary-200 text-primary-700 shrink-0">
                          <FileSpreadsheet className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-bold text-slate-900">{m.attachment.title}</div>
                          <div className="text-[11px] text-slate-600 mt-0.5">{m.attachment.summary}</div>
                        </div>
                      </div>
                      <Link
                        to={m.attachment.route || '/reports'}
                        className="px-3 py-1.5 bg-white hover:bg-primary-600 hover:text-white border border-primary-200 text-primary-700 font-semibold rounded-lg inline-flex items-center gap-1 transition-colors shrink-0"
                      >
                        Open Report <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
