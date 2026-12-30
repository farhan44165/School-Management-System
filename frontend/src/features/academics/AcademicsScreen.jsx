import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {
  ArrowLeft, ArrowRight, BookOpen, CalendarRange, ChevronDown, ChevronRight, Clock, Edit,
  Folder, GraduationCap, MoreVertical, Plus, Search, UserCheck, UserPlus, Users, Wallet,
} from 'lucide-react';
import {
  useGetSessionsQuery, useCreateSessionMutation, useUpdateSessionMutation,
  useGetClassesQuery, useCreateClassMutation, useEditClassMutation, useDeleteClassMutation, useAddSectionToClassMutation,
  useGetSubjectsQuery, useCreateSubjectMutation, useUpdateSubjectMutation, useUpdateClassAssignmentsMutation, useGetStaffQuery,
  useGetStudentsQuery,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { CardsSkeleton } from '../../components/ui/Skeleton.jsx';
import { formatPKDate, formatPKR } from '../../utils/pkHelpers.js';

const CARD_THEMES = [
  { bar: 'bg-[#11999D]', iconBg: 'bg-[#11999D]', blob: 'bg-[#11999D]/10', pill: 'bg-[#11999D]/15 text-[#0d7c80]', secIcon: 'text-[#11999D]' },
  { bar: 'bg-indigo-500', iconBg: 'bg-indigo-500', blob: 'bg-indigo-500/10', pill: 'bg-indigo-50 text-indigo-700', secIcon: 'text-indigo-500' },
  { bar: 'bg-violet-500', iconBg: 'bg-violet-500', blob: 'bg-violet-500/10', pill: 'bg-violet-50 text-violet-700', secIcon: 'text-violet-500' },
  { bar: 'bg-emerald-500', iconBg: 'bg-emerald-500', blob: 'bg-emerald-500/10', pill: 'bg-emerald-50 text-emerald-700', secIcon: 'text-emerald-500' },
  { bar: 'bg-amber-500', iconBg: 'bg-amber-500', blob: 'bg-amber-500/10', pill: 'bg-amber-50 text-amber-800', secIcon: 'text-amber-500' },
  { bar: 'bg-rose-500', iconBg: 'bg-rose-500', blob: 'bg-rose-500/10', pill: 'bg-rose-50 text-rose-700', secIcon: 'text-rose-500' },
  { bar: 'bg-pink-500', iconBg: 'bg-pink-500', blob: 'bg-pink-500/10', pill: 'bg-pink-50 text-pink-700', secIcon: 'text-pink-500' },
  { bar: 'bg-cyan-500', iconBg: 'bg-cyan-500', blob: 'bg-cyan-500/10', pill: 'bg-cyan-50 text-cyan-700', secIcon: 'text-cyan-500' },
];

const EMPTY = []; // stable reference so effects/memos don't re-run every render

export default function AcademicsScreen() {
  const dispatch = useDispatch();
  const { user, isPrincipalOrAdmin, isTeacher } = useAuth();
  const [tab, setTab] = useState('classes');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [inchargeFilter, setInchargeFilter] = useState('all');

  // Class drill-down state
  const [openClassId, setOpenClassId] = useState(null);
  const [openSection, setOpenSection] = useState('ALL');
  const [addSecModal, setAddSecModal] = useState(false);
  const [newSectionName, setNewSectionName] = useState('');

  // Modals
  const [clsModal, setClsModal] = useState(false);
  const [clsForm, setClsForm] = useState({ name: '', monthlyFee: 6000, sections: 'A, B' });
  const [editClsModal, setEditClsModal] = useState(false);
  const [editClsForm, setEditClsForm] = useState({ id: '', name: '', monthlyFee: 6000 });
  const [deleteClsId, setDeleteClsId] = useState(null);
  const [subModal, setSubModal] = useState(false);
  const [subForm, setSubForm] = useState({ name: '', code: '', type: 'Compulsory' });
  const [sessModal, setSessModal] = useState(false);
  const [sessForm, setSessForm] = useState({ name: '2027-2028', startDate: '2027-04-01', endDate: '2028-03-31', setActive: false });

  const { data: sessRes } = useGetSessionsQuery();
  const { data: clsRes, isLoading: loadingClasses } = useGetClassesQuery();
  const { data: subRes } = useGetSubjectsQuery();
  const { data: stfRes } = useGetStaffQuery({ isTeacher: 'true', status: 'Active' });
  const [updateAssignments, { isLoading: savingAssign }] = useUpdateClassAssignmentsMutation();
  const [assignModal, setAssignModal] = useState(false);
  const [assignSection, setAssignSection] = useState('A');
  const [assignForm, setAssignForm] = useState({ sectionTeachers: {}, subjectAssignments: [] });
  const [teacherSearch, setTeacherSearch] = useState('');
  const teachers = stfRes?.data || [];

  const { data: classStudentsRes } = useGetStudentsQuery(
    { classId: openClassId || '', section: openSection === 'ALL' ? '' : openSection, status: 'Active', sortBy: 'rollNo', sortDir: 'asc', limit: 200 },
    { skip: !openClassId }
  );

  const [createSession] = useCreateSessionMutation();
  const [updateSession, { isLoading: savingSession }] = useUpdateSessionMutation();
  const [editSess, setEditSess] = useState(null);
  const [createClass] = useCreateClassMutation();
  const [editClass] = useEditClassMutation();
  const [deleteClass, { isLoading: deletingClass }] = useDeleteClassMutation();
  const [addSectionToClass] = useAddSectionToClassMutation();
  const [createSubject] = useCreateSubjectMutation();
  const [updateSubject] = useUpdateSubjectMutation();
  const [editSub, setEditSub] = useState(null);
  const [cardMenuId, setCardMenuId] = useState(null);

  const allClasses = clsRes?.data || [];
  const classes = allClasses;
  const sessions = sessRes?.data || EMPTY;
  const openedClass = allClasses.find((c) => c.id === openClassId) || null;
  const openedStudents = classStudentsRes?.data || [];

  const handleOpenClass = (cls) => {
    setOpenClassId(cls.id);
    setOpenSection('ALL');
  };

  const handleAddSection = async (e) => {
    e.preventDefault();
    if (!openedClass || !newSectionName.trim()) return;
    try {
      const res = await addSectionToClass({ classId: openedClass.id, section: newSectionName.trim() }).unwrap();
      dispatch(pushToast({ message: `Section ${newSectionName.trim().toUpperCase()} added to ${openedClass.name}.` }));
      setOpenSection(newSectionName.trim().toUpperCase());
      setNewSectionName('');
      setAddSecModal(false);
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not add section.' }));
    }
  };

  return (
    <div>
      {/* Compact mobile header */}
      <div className="flex items-center justify-between gap-2 mb-3 no-print sm:hidden">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-slate-900 truncate">Academic Management</h2>
          <p className="text-[11px] text-slate-500 leading-tight">{classes.length} classes · {sessions.length} sessions</p>
        </div>
        {isPrincipalOrAdmin && tab === 'classes' && !openedClass && (
          <button
            type="button"
            onClick={() => setClsModal(true)}
            className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Class
          </button>
        )}
      </div>

      {/* Full header on sm+ */}
      <div className="hidden sm:block">
        <PageHeader title="Academic Management" subtitle="Click any class to open its sections, view students, manage sessions & subjects" />
      </div>

      {/* Mobile collapsible section switcher (saves vertical space) */}
      <div className="sm:hidden mb-3">
        {(() => {
          const mobileTabs = [
            { id: 'classes', label: 'Classes', fullLabel: 'Classes & Sections', icon: Folder },
            { id: 'incharges', label: 'Incharges', fullLabel: 'Class Incharges', icon: UserCheck },
            { id: 'sessions', label: 'Sessions', fullLabel: 'Academic Sessions', icon: CalendarRange },
            { id: 'subjects', label: 'Subjects', fullLabel: 'Subjects', icon: BookOpen },
            { id: 'recent', label: 'Recent', fullLabel: 'Recent Activity', icon: Clock },
          ];
          const current = mobileTabs.find((t) => t.id === tab) || mobileTabs[0];
          const CurrentIcon = current.icon;
          return (
            <>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 bg-white border border-slate-200 rounded-xl shadow-sm text-xs font-semibold text-slate-800 cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-primary-600 text-white flex items-center justify-center shrink-0">
                    <CurrentIcon className="w-3.5 h-3.5" />
                  </span>
                  <span className="truncate">{current.fullLabel}</span>
                </span>
                <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${mobileMenuOpen ? 'rotate-180 text-primary-600' : ''}`} />
              </button>

              {mobileMenuOpen && (
                <div className="grid grid-cols-3 gap-1.5 mt-2 p-2 bg-white border border-slate-200 rounded-xl shadow-sm">
                  {mobileTabs.map((t) => {
                    const Icon = t.icon;
                    const active = tab === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => { setTab(t.id); setMobileMenuOpen(false); }}
                        className={`px-2 py-2 rounded-lg text-[11px] font-semibold transition-all inline-flex flex-col items-center justify-center gap-1 border cursor-pointer ${
                          active
                            ? 'bg-primary-600 text-white border-primary-600 shadow-sm'
                            : 'bg-slate-50 text-slate-600 border-slate-200/80 hover:bg-slate-100'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span className="truncate">{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          );
        })()}
      </div>

      {/* Desktop pill tab bar (≥ sm) */}
      <div className="hidden sm:inline-flex flex-wrap gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 mb-5">
        {[
          { id: 'classes', label: 'Classes & Sections' },
          { id: 'incharges', label: 'Class Incharges' },
          { id: 'sessions', label: 'Academic Sessions' },
          { id: 'subjects', label: 'Subjects' },
          { id: 'recent', label: 'Recent', icon: Clock },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`whitespace-nowrap shrink-0 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer ${tab === t.id ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
            >
              {Icon && <Icon className="w-3.5 h-3.5" />}
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'recent' && (
        <div className="space-y-6">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Recently Added Classes</h3>
            {loadingClasses ? <CardsSkeleton count={4} /> : (
              <>
                {/* Mobile compact rows (< sm) — matches Classes tab */}
                <div className="sm:hidden space-y-2.5">
                  {[...classes].slice(-4).reverse().map((c, idx) => {
                    const theme = CARD_THEMES[idx % CARD_THEMES.length];
                    const count = c.studentCount ?? 0;
                    const secs = c.sections || ['A'];
                    return (
                      <div
                        key={c.id}
                        onClick={() => { handleOpenClass(c); setTab('classes'); }}
                        className="relative bg-white border border-slate-200/90 rounded-2xl shadow-sm overflow-hidden flex items-center gap-3 p-3 pl-4 active:scale-[0.99] transition-transform cursor-pointer"
                      >
                        <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${theme.bar}`} />
                        <div className={`w-10 h-10 rounded-xl ${theme.iconBg} text-white flex items-center justify-center shrink-0 shadow-sm`}>
                          <Folder className="w-5 h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-sm font-bold text-slate-900 truncate">{c.name}</h3>
                            <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${theme.pill}`}>
                              {count} {count === 1 ? 'Student' : 'Students'}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {secs.map((sec) => (
                              <span key={sec} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-50 border border-slate-200/80 text-slate-600 font-semibold text-[10px]">
                                <Users className={`w-2.5 h-2.5 ${theme.secIcon}`} />
                                {sec}: {c.sectionCounts?.[sec] ?? 0}
                              </span>
                            ))}
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 ml-auto">
                              <Wallet className="w-2.5 h-2.5 text-slate-400" />
                              {formatPKR(c.monthlyFee || 0)}/mo
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </div>
                    );
                  })}
                  {classes.length === 0 && (
                    <div className="py-10 text-center text-slate-400 text-xs">No classes added yet.</div>
                  )}
                </div>

                {/* Desktop rich cards (≥ sm) */}
                <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {[...classes].slice(-4).reverse().map((c, idx) => {
                    const theme = CARD_THEMES[idx % CARD_THEMES.length];
                    const count = c.studentCount ?? 0;
                    return (
                      <div
                        key={c.id}
                        onClick={() => { handleOpenClass(c); setTab('classes'); }}
                        className="relative bg-white border border-slate-200/90 hover:border-slate-300 hover:shadow-lg rounded-2xl shadow-sm overflow-hidden transition-all duration-200 flex flex-col justify-between group cursor-pointer"
                      >
                        <div className={`h-1.5 w-full ${theme.bar}`} />
                        <div className={`absolute top-1.5 right-0 w-24 h-24 rounded-bl-full ${theme.blob} pointer-events-none`} />
                        <div className="p-4 relative z-10 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className={`w-10 h-10 rounded-xl ${theme.iconBg} text-white flex items-center justify-center shadow-sm`}>
                              <Folder className="w-5 h-5" />
                            </div>
                            <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${theme.pill}`}>
                              {count} {count === 1 ? 'Student' : 'Students'}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-slate-900">{c.name}</h3>
                          <div className="flex flex-wrap gap-1.5">
                            {(c.sections || ['A']).map((sec) => (
                              <span key={sec} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-700 font-semibold text-[11px]">
                                <Users className={`w-3 h-3 ${theme.secIcon}`} /> Sec {sec}: {c.sectionCounts?.[sec] ?? 0}
                              </span>
                            ))}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-1">
                            <Wallet className="w-3 h-3" /> Tuition: {formatPKR(c.monthlyFee || 0)}/mo
                          </div>
                        </div>
                        <div className={`px-4 py-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-semibold ${theme.secIcon}`}>
                          <span>Open Class</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </div>
                      </div>
                    );
                  })}
                  {classes.length === 0 && (
                    <div className="col-span-4 py-10 text-center text-slate-400 text-xs">No classes added yet.</div>
                  )}
                </div>
              </>
            )}
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Recent Academic Sessions</h3>
            <div className="bg-white border border-slate-200 rounded-2xl sm:rounded-xl shadow-sm overflow-hidden">
              {/* Mobile clean divided rows (< sm) */}
              <div className="sm:hidden divide-y divide-slate-100">
                {sessions.slice(-3).reverse().map((s) => {
                  const isActive = s.status === 'Active';
                  return (
                    <div key={s.id} className="p-3 flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center border ${
                        isActive ? 'bg-primary-50 border-primary-200 text-primary-700' : 'bg-slate-50 border-slate-200 text-slate-500'
                      }`}>
                        <CalendarRange className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-slate-900 text-[13px] whitespace-nowrap">{s.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono whitespace-nowrap mt-0.5">
                          {formatPKDate(s.startDate)} → {formatPKDate(s.endDate)}
                        </div>
                      </div>
                      <div className="shrink-0">
                        <Badge label={s.status} />
                      </div>
                    </div>
                  );
                })}
                {sessions.length === 0 && (
                  <div className="py-6 text-center text-slate-400 text-xs">No sessions yet.</div>
                )}
              </div>

              {/* Desktop table (≥ sm) */}
              <div className="hidden sm:block overflow-x-auto thin-scroll">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase whitespace-nowrap">
                      <th className="py-3 px-4 text-left">Session</th>
                      <th className="py-3 px-4 text-left">Start</th>
                      <th className="py-3 px-4 text-left">End</th>
                      <th className="py-3 px-4 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sessions.slice(-3).reverse().map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/60 whitespace-nowrap">
                        <td className="py-3 px-4 font-semibold text-slate-800">{s.name}</td>
                        <td className="py-3 px-4 text-slate-600">{formatPKDate(s.startDate)}</td>
                        <td className="py-3 px-4 text-slate-600">{formatPKDate(s.endDate)}</td>
                        <td className="py-3 px-4"><Badge label={s.status} /></td>
                      </tr>
                    ))}
                    {sessions.length === 0 && (
                      <tr><td colSpan={4} className="py-6 text-center text-slate-400">No sessions yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'classes' && !openedClass && (loadingClasses ? <CardsSkeleton count={8} /> : (
        <div className="space-y-3 sm:space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] sm:text-xs text-slate-500">Tap any class card to open its sections and view/add students.</p>
            {isPrincipalOrAdmin && (
              <button
                onClick={() => setClsModal(true)}
                className="hidden sm:inline-flex whitespace-nowrap shrink-0 px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Class
              </button>
            )}
          </div>
          {/* ── Mobile compact colorful class rows (< sm) ─────────────────── */}
          <div className="sm:hidden space-y-2.5">
            {classes.map((c, idx) => {
              const theme = CARD_THEMES[idx % CARD_THEMES.length];
              const count = c.studentCount ?? 0;
              const secs = c.sections || ['A'];
              return (
                <div
                  key={c.id}
                  onClick={() => handleOpenClass(c)}
                  className="relative bg-white border border-slate-200/90 rounded-2xl shadow-sm overflow-hidden flex items-center gap-3 p-3 pl-4 active:scale-[0.99] transition-transform cursor-pointer"
                >
                  {/* Colored left accent stripe */}
                  <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${theme.bar}`} />

                  {/* Colored Folder Icon */}
                  <div className={`w-10 h-10 rounded-xl ${theme.iconBg} text-white flex items-center justify-center shrink-0 shadow-sm`}>
                    <Folder className="w-5 h-5" />
                  </div>

                  {/* Center Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 truncate">{c.name}</h3>
                      <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${theme.pill}`}>
                        {count} {count === 1 ? 'Student' : 'Students'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      {secs.map((sec) => (
                        <span key={sec} className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-50 border border-slate-200/80 text-slate-600 font-semibold text-[10px]">
                          <Users className={`w-2.5 h-2.5 ${theme.secIcon}`} />
                          {sec}: {c.sectionCounts?.[sec] ?? 0}
                        </span>
                      ))}
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 ml-auto">
                        <Wallet className="w-2.5 h-2.5 text-slate-400" />
                        {formatPKR(c.monthlyFee)}/mo
                      </span>
                    </div>
                  </div>

                  {/* Tap arrow */}
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </div>
              );
            })}
          </div>

          {/* ── Desktop rich class cards (≥ sm) ───────────────────────────── */}
          <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {classes.map((c, idx) => {
              const theme = CARD_THEMES[idx % CARD_THEMES.length];
              const count = c.studentCount ?? 0;
              return (
                <div
                  key={c.id}
                  className="relative bg-white border border-slate-200/90 hover:border-slate-300 hover:shadow-lg rounded-2xl shadow-sm overflow-hidden transition-all duration-200 flex flex-col justify-between group"
                >
                  {/* Top Color Bar */}
                  <div className={`h-1.5 w-full ${theme.bar}`} />

                  {/* Decorative Top-Right Soft Tint */}
                  <div className={`absolute top-1.5 right-0 w-24 h-24 rounded-bl-full ${theme.blob} pointer-events-none`} />

                  <div className="p-4 relative z-10 space-y-3">
                    {/* Top Row: Colored Icon + Student Count Pill */}
                    <div className="flex items-center justify-between gap-2">
                      <div className={`w-10 h-10 rounded-xl ${theme.iconBg} text-white flex items-center justify-center shadow-sm`}>
                        <Folder className="w-5 h-5" />
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${theme.pill}`}>
                        {count} {count === 1 ? 'Student' : 'Students'}
                      </span>
                    </div>

                    {/* Class Name */}
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{c.name}</h3>
                    </div>

                    {/* Section Pills */}
                    <div className="flex flex-wrap gap-1.5">
                      {(c.sections || ['A']).map((sec) => (
                        <span key={sec} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200/80 text-slate-700 font-semibold text-[11px]">
                          <Users className={`w-3 h-3 ${theme.secIcon}`} />
                          <span>Sec {sec}: {c.sectionCounts?.[sec] ?? 0}</span>
                        </span>
                      ))}
                    </div>

                    {/* Class Incharge(s) */}
                    <div className="space-y-0.5 text-[11px] bg-slate-50/80 border border-slate-100 rounded-lg px-2.5 py-1.5">
                      {(c.sections || ['A']).map((sec) => {
                        const inchargeName = c.sectionTeacherNames?.[sec];
                        return (
                          <div key={sec} className="truncate flex items-center justify-between gap-2">
                            <span className="text-slate-500">Sec {sec} Incharge</span>
                            <span className={inchargeName ? 'font-semibold text-primary-700 truncate' : 'text-slate-400 italic'}>
                              {inchargeName || 'Unassigned'}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Tuition Row */}
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 pt-1">
                      <Wallet className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Tuition: <strong className="text-slate-900">{formatPKR(c.monthlyFee)}/mo</strong></span>
                    </div>

                    {/* Action Row: Open Class Button + Quick Menu */}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenClass(c)}
                        className="flex-1 py-2 px-3 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                      >
                        <span>Open Class</span>
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </button>

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setCardMenuId(cardMenuId === c.id ? null : c.id)}
                          onBlur={() => setTimeout(() => setCardMenuId((cur) => (cur === c.id ? null : cur)), 180)}
                          className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                          title="Quick Actions"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                        {cardMenuId === c.id && (
                          <div className="absolute right-0 bottom-full mb-1 w-44 bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-30 text-xs animate-dropdown">
                            <button
                              type="button"
                              onMouseDown={() => { setCardMenuId(null); handleOpenClass(c); }}
                              className="w-full text-left px-3 py-2 hover:bg-slate-50 font-medium text-slate-700"
                            >
                              Open Class
                            </button>
                            {!isTeacher && (
                              <Link
                                to={`/admissions?classId=${c.id}&section=${c.sections?.[0] || 'A'}`}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => setCardMenuId(null)}
                                className="block w-full text-left px-3 py-2 hover:bg-slate-50 font-medium text-slate-700"
                              >
                                + Add Student
                              </Link>
                            )}
                            {isPrincipalOrAdmin && (
                              <button
                                type="button"
                                onMouseDown={() => { setCardMenuId(null); handleOpenClass(c); setAddSecModal(true); }}
                                className="w-full text-left px-3 py-2 hover:bg-slate-50 font-medium text-primary-700"
                              >
                                + Add Section
                              </button>
                            )}
                            {isPrincipalOrAdmin && (
                              <>
                                <div className="my-1 border-t border-slate-100" />
                                <button
                                  type="button"
                                  onMouseDown={() => { setCardMenuId(null); setEditClsForm({ id: c.id, name: c.name, monthlyFee: c.monthlyFee }); setEditClsModal(true); }}
                                  className="w-full text-left px-3 py-2 hover:bg-slate-50 font-medium text-slate-700"
                                >
                                  ✏️ Edit Class
                                </button>
                                <button
                                  type="button"
                                  onMouseDown={() => { setCardMenuId(null); setDeleteClsId(c.id); }}
                                  className="w-full text-left px-3 py-2 hover:bg-rose-50 font-medium text-rose-600"
                                >
                                  🗑️ Delete Class
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {tab === 'classes' && openedClass && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <button onClick={() => setOpenClassId(null)} className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1">
                  <ArrowLeft className="w-3.5 h-3.5" /> All Classes
                </button>
                <div>
                  <h3 className="text-base font-bold text-slate-900">{openedClass.name} — Sections & Students</h3>
                  <p className="text-xs text-slate-500">
                    Monthly Tuition: <strong className="text-slate-700">{formatPKR(openedClass.monthlyFee)}</strong> · Total Active Students: <strong className="text-primary-700">{openedClass.studentCount}</strong>
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {(openedClass.sections || ['A']).map((sec) => {
                      const inchargeName = openedClass.sectionTeacherNames?.[sec];
                      return (
                        <span key={sec} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary-50 border border-primary-100 text-[11px] text-primary-800">
                          <span className="font-semibold">Sec {sec} Class Teacher:</span>
                          <span>{inchargeName || 'Unassigned'}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {!isTeacher && (
                  <button
                    type="button"
                    onClick={() => {
                      setAssignSection(openSection === 'ALL' ? (openedClass.sections?.[0] || 'A') : openSection);
                      setAssignForm({
                        sectionTeachers: { ...(openedClass.sectionTeachers || {}) },
                        subjectAssignments: (openedClass.subjectAssignments || []).map((a) => ({
                          subjectId: a.subjectId,
                          teacherId: a.teacherId,
                          section: a.section || '',
                        })),
                      });
                      setAssignModal(true);
                    }}
                    className="px-3 py-2 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1"
                  >
                    <Users className="w-3.5 h-3.5" /> Assign Teachers
                  </button>
                )}
                {isPrincipalOrAdmin && (
                  <button onClick={() => setAddSecModal(true)} className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1">
                    <Plus className="w-3.5 h-3.5" /> Add Section
                  </button>
                )}
                {!isTeacher && (
                  <Link
                    to={`/admissions?classId=${openedClass.id}&section=${openSection === 'ALL' ? (openedClass.sections?.[0] || 'A') : openSection}`}
                    className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                  >
                    <UserPlus className="w-3.5 h-3.5" /> Add Student {openSection !== 'ALL' ? `to Sec ${openSection}` : ''}
                  </Link>
                )}
              </div>
            </div>

            {/* Separate Section Cards / Tabs */}
            <div className="mt-4">
              <div className="text-[11px] font-semibold text-slate-500 uppercase mb-2">Select Section</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setOpenSection('ALL')}
                  className={`px-4 py-2.5 rounded-xl border text-xs font-semibold transition-all flex items-center gap-2 ${
                    openSection === 'ALL' ? 'bg-primary-600 text-white border-primary-600 shadow-sm' : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-primary-400'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>All Students</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] ${openSection === 'ALL' ? 'bg-white/20 text-white' : 'bg-white text-slate-600 border'}`}>
                    {openedClass.studentCount}
                  </span>
                </button>
                {(openedClass.sections || ['A']).map((sec) => {
                  const count = openedClass.sectionCounts?.[sec] ?? 0;
                  const active = openSection === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setOpenSection(sec)}
                      className={`px-4 py-2.5 rounded-xl border text-xs font-semibold transition-all flex items-center gap-2 ${
                        active ? 'bg-primary-600 text-white border-primary-600 shadow-sm' : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-primary-400'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Section {sec}</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-white text-slate-600 border'}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto lg:overflow-x-visible text-xs">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-slate-50 border-b text-slate-500 text-[10.5px] uppercase whitespace-nowrap">
                  {!isTeacher && <th className="py-2.5 px-3">Adm No</th>}
                  <th className="py-2.5 px-3">Roll No</th>
                  <th className="py-2.5 px-3">Student Name</th>
                  <th className="py-2.5 px-3">Section</th>
                  <th className="py-2.5 px-3">Father Name</th>
                  <th className="py-2.5 px-3">Phone</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {openedStudents.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    {!isTeacher && <td className="py-2.5 px-3 font-mono font-semibold text-primary-700 text-[11px] whitespace-nowrap">{s.admissionNo}</td>}
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                      <span className="inline-flex items-center justify-center min-w-[26px] h-6 px-1.5 rounded-md bg-slate-100 border border-slate-200 text-[11px]">
                        {s.rollNo ?? '—'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{s.name}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap"><span className="px-2 py-0.5 rounded bg-slate-100 font-semibold text-[11px]">Sec {s.section}</span></td>
                    <td className="py-2.5 px-3 text-slate-600">{s.fatherName}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 text-[11px] whitespace-nowrap">{s.phone}</td>
                    <td className="py-2.5 px-3 whitespace-nowrap"><Badge label={s.status} /></td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        <Link to={`/students?studentId=${s.id}&action=view`} className="text-slate-600 hover:text-primary-700 hover:underline font-semibold">
                          View
                        </Link>
                        {!isTeacher && (
                          <Link to={`/students?studentId=${s.id}&action=edit`} className="px-2.5 py-1 rounded-lg bg-primary-50 hover:bg-primary-100 text-primary-700 font-semibold">
                            Edit Student
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {openedStudents.length === 0 && (
                  <tr>
                    <td colSpan={isTeacher ? 7 : 8} className="py-10 text-center text-slate-400">
                      No active students in {openedClass.name} {openSection !== 'ALL' ? `Section ${openSection}` : ''}. Click &ldquo;Add Student&rdquo; above to enroll one.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'incharges' && (() => {
        const formatTeacherLabel = (name) => {
          if (!name) return '';
          // Hide stale raw staff IDs (e.g. "stf_2") when the staff record no longer exists
          if (/^stf_[a-z0-9_]+$/i.test(String(name).trim())) return '';
          return name;
        };

        const rows = classes.flatMap((c, clsIdx) =>
          (c.sections || ['A']).map((sec) => {
            const rawIncharge = c.sectionTeacherNames?.[sec];
            const inchargeName = formatTeacherLabel(rawIncharge);
            const exactSecSubjects = (c.subjectAssignments || []).filter((a) => a.section === sec);
            const rawSubjects = exactSecSubjects.length > 0 ? exactSecSubjects : (c.subjectAssignments || []).filter((a) => !a.section);
            const sharedSecSubjects = rawSubjects
              .map((a) => ({ ...a, teacherName: formatTeacherLabel(a.teacherName) }))
              .filter((a) => a.subjectName);
            return { c, clsIdx, sec, inchargeName, sharedSecSubjects, count: c.sectionCounts?.[sec] ?? 0 };
          })
        );
        const assignedCount = rows.filter((r) => Boolean(r.inchargeName)).length;
        const unassignedCount = rows.length - assignedCount;
        const pct = rows.length ? Math.round((assignedCount / rows.length) * 100) : 0;

        const filteredRows = rows.filter((r) => {
          if (inchargeFilter === 'assigned') return Boolean(r.inchargeName);
          if (inchargeFilter === 'unassigned') return !r.inchargeName;
          return true;
        });

        // Group filtered rows by class for a clean, scannable mobile card view
        const groupedClasses = [];
        const groupMap = new Map();
        for (const r of filteredRows) {
          if (!groupMap.has(r.c.id)) {
            const group = { cls: r.c, theme: CARD_THEMES[r.clsIdx % CARD_THEMES.length], sections: [], totalStudents: 0 };
            groupMap.set(r.c.id, group);
            groupedClasses.push(group);
          }
          const g = groupMap.get(r.c.id);
          g.sections.push(r);
          g.totalStudents += r.count;
        }

        const openAssignModal = (c, sec) => {
          setOpenClassId(c.id);
          setAssignSection(sec);
          setAssignForm({
            sectionTeachers: { ...(c.sectionTeachers || {}) },
            subjectAssignments: (c.subjectAssignments || []).map((a) => ({
              subjectId: a.subjectId,
              teacherId: a.teacherId,
              section: a.section || '',
            })),
          });
          setAssignModal(true);
        };

        return (
          <div className="space-y-3 sm:space-y-4 text-xs">
            {/* Summary + Progress + Segmented Filter */}
            <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 shadow-sm space-y-2.5 sm:space-y-3">
              {/* Mobile compact status line (< sm) */}
              <div className="sm:hidden space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                    <span className={`w-1.5 h-1.5 rounded-full ${unassignedCount === 0 && rows.length > 0 ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                    {unassignedCount === 0 && rows.length > 0
                      ? 'All sections assigned'
                      : `${assignedCount} of ${rows.length} assigned`}
                  </span>
                  <span className="font-mono font-bold text-slate-900">{pct}%</span>
                </div>
                <div className="h-1.5 w-full bg-slate-200/70 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${pct === 100 ? 'bg-emerald-500' : 'bg-primary-500'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              {/* Desktop header row (≥ sm) */}
              <div className="hidden sm:flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900">Class Incharge Directory</h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    One teacher can be assigned as Class Incharge of at most one Class &amp; Section.
                  </p>
                </div>
                <div className="shrink-0 w-44 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-600">{assignedCount}/{rows.length} assigned</span>
                    <span className="font-mono font-bold text-slate-900">{pct}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-200/70 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${pct === 100 ? 'bg-emerald-500' : 'bg-primary-500'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Segmented filter bar (full-width balanced on mobile, inline on desktop) */}
              <div className="grid grid-cols-3 sm:inline-flex gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/70">
                {[
                  { id: 'all', label: 'All', count: rows.length },
                  { id: 'unassigned', label: 'Unassigned', count: unassignedCount },
                  { id: 'assigned', label: 'Assigned', count: assignedCount },
                ].map((f) => {
                  const active = inchargeFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setInchargeFilter(f.id)}
                      className={`px-2 sm:px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                        active
                          ? 'bg-white text-primary-700 shadow-sm ring-1 ring-slate-200/80'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span>{f.label}</span>
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono leading-none ${
                        active ? 'bg-primary-50 text-primary-700' : 'bg-slate-200/70 text-slate-500'
                      }`}>
                        {f.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mobile grouped class cards (< sm) — compact, scannable, zero horizontal scroll */}
            <div className="sm:hidden space-y-2.5">
              {groupedClasses.map(({ cls, theme, sections, totalStudents }) => (
                <div key={cls.id} className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                  {/* Class Card Header */}
                  <div className="px-3.5 py-2.5 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-7 h-7 rounded-lg ${theme.iconBg} text-white flex items-center justify-center shrink-0 shadow-sm`}>
                        <GraduationCap className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 text-[13px] leading-tight truncate">{cls.name}</div>
                        <div className="text-[10px] text-slate-500 font-medium">
                          {sections.length} {sections.length === 1 ? 'section' : 'sections'} · {totalStudents} students
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Section Rows */}
                  <div className="divide-y divide-slate-100">
                    {sections.map(({ sec, inchargeName, sharedSecSubjects, count }) => (
                      <div key={sec} className="px-3.5 py-2.5 flex items-center gap-2.5">
                        <div className={`w-8 h-8 rounded-full border shrink-0 flex items-center justify-center font-bold text-xs ${
                          inchargeName
                            ? 'bg-primary-50 border-primary-200 text-primary-700'
                            : 'bg-slate-100 border-slate-200 text-slate-600'
                        }`}>
                          {sec}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {inchargeName ? (
                              <span className="font-semibold text-slate-900 text-[12px] truncate">{inchargeName}</span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-full">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                                Needs Incharge
                              </span>
                            )}
                            <span className="text-[10px] text-slate-400 font-mono shrink-0">· {count}</span>
                          </div>

                          {sharedSecSubjects.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {sharedSecSubjects.map((a, i) => (
                                <span
                                  key={i}
                                  className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium"
                                >
                                  {a.subjectName}
                                  {a.teacherName ? <span className="text-slate-400 ml-1">· {a.teacherName}</span> : null}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {!isTeacher && (
                          <button
                            type="button"
                            onClick={() => openAssignModal(cls, sec)}
                            className={`shrink-0 whitespace-nowrap p-2 rounded-lg transition-colors cursor-pointer ${
                              inchargeName
                                ? 'text-primary-700 hover:bg-primary-50'
                                : 'px-2.5 py-1.5 bg-primary-600 hover:bg-primary-700 text-white font-semibold text-[11px] shadow-sm'
                            }`}
                            title={inchargeName ? 'Edit Incharge & Subjects' : 'Assign Incharge'}
                          >
                            {inchargeName ? <Edit className="w-4 h-4" /> : 'Assign'}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {groupedClasses.length === 0 && (
                <div className="py-10 text-center text-slate-400 bg-white border border-slate-200 rounded-2xl">
                  No sections match this filter.
                </div>
              )}
            </div>

            {/* Desktop table (≥ sm) */}
            <div className="hidden sm:block bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto thin-scroll">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 font-semibold uppercase whitespace-nowrap">
                      <th className="py-3 px-4">Class</th>
                      <th className="py-3 px-4">Section</th>
                      <th className="py-3 px-4">Class Incharge Teacher</th>
                      <th className="py-3 px-4">Students</th>
                      <th className="py-3 px-4">Assigned Subjects</th>
                      {!isTeacher && <th className="py-3 px-4 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRows.map(({ c, sec, inchargeName, sharedSecSubjects, count }) => (
                      <tr key={`${c.id}_${sec}`} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 px-4 font-bold text-slate-900 whitespace-nowrap">{c.name}</td>
                        <td className="py-2.5 px-4 font-semibold whitespace-nowrap">Section {sec}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          {inchargeName ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-primary-50 text-primary-800 border border-primary-200 font-semibold">
                              {inchargeName}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-full">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              Needs Incharge
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono whitespace-nowrap">{count}</td>
                        <td className="py-2.5 px-4 text-slate-600">
                          {sharedSecSubjects.length ? (
                            <div className="flex flex-wrap gap-1">
                              {sharedSecSubjects.map((a, i) => (
                                <span key={i} className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px]">
                                  <strong>{a.subjectName}</strong>{a.teacherName ? `: ${a.teacherName}` : ''}
                                </span>
                              ))}
                            </div>
                          ) : '—'}
                        </td>
                        {!isTeacher && (
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openAssignModal(c, sec)}
                              className={`px-3 py-1 rounded-lg font-semibold text-[11px] whitespace-nowrap cursor-pointer border transition-colors ${
                                inchargeName
                                  ? 'bg-primary-50 hover:bg-primary-100 text-primary-700 border-primary-200'
                                  : 'bg-primary-600 hover:bg-primary-700 text-white border-primary-600 shadow-sm'
                              }`}
                            >
                              {inchargeName ? 'Edit' : 'Assign'}
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                    {filteredRows.length === 0 && (
                      <tr><td colSpan={6} className="py-8 text-center text-slate-400">No sections match this filter.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {tab === 'promotion' && isPrincipalOrAdmin && (() => {
        const srcSessObj = sessions.find((s) => s.id === sourceSession) || null;
        const validTargetSessions = sessions
          .filter((s) => {
            if (!srcSessObj?.startDate || !s.startDate) return true;
            return s.startDate >= srcSessObj.startDate;
          })
          .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
        const hasFutureSession = validTargetSessions.some((s) => s.id !== sourceSession);

        const handleSourceSessionChange = (newSrcId) => {
          setSourceSession(newSrcId);
          setSelectedIds([]);
          const newSrc = sessions.find((s) => s.id === newSrcId);
          const curTgt = sessions.find((s) => s.id === targetSession);
          if (newSrc?.startDate && (!curTgt?.startDate || curTgt.startDate < newSrc.startDate)) {
            const nextFuture = sessions
              .filter((s) => s.id !== newSrcId && s.startDate && s.startDate > newSrc.startDate)
              .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''))[0];
            setTargetSession(nextFuture?.id || newSrcId);
          }
        };

        const handlePromoteSubmit = async () => {
          if (!selectedIds.length) return dispatch(pushToast({ type: 'error', message: 'Select students first.' }));
          try {
            const res = await promoteStudents({
              studentIds: selectedIds,
              sourceSessionId: sourceSession,
              sourceClassId: selectedClass,
              sourceSection: selectedSection,
              targetSessionId: targetSession,
              targetClassId: targetClass,
              targetSection,
              isAlumni: targetClass === 'ALUMNI',
            }).unwrap();
            dispatch(pushToast({ message: res.message }));
            setSelectedIds([]);
          } catch (err) {
            dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Promotion failed.' }));
          }
        };

        const toggleStudent = (id) => {
          setSelectedIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
        };

        const passingCount = promoStudentsList.filter((s) => s.recommendedPromote).length;
        const canPromote = selectedIds.length > 0;
        const resultPillClass = (status) =>
          status === 'Pass'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
            : status === 'Fail'
              ? 'bg-rose-50 text-rose-700 border-rose-200/80'
              : 'bg-slate-100 text-slate-600 border-slate-200/80';

        return (
          <div className="space-y-3 sm:space-y-4 text-xs">
            {/* Desktop heading */}
            <div className="hidden sm:flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Student Promotion &amp; Session Transition</h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Promote passing students to the next class/session or graduate them as Alumni. Previous session records are automatically archived.
                </p>
              </div>
              {promoLatestExam && (
                <span className="shrink-0 whitespace-nowrap px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70 font-semibold text-[11px]">
                  Exam: {promoLatestExam.title}
                </span>
              )}
            </div>

            {/* Mobile exam reference pill */}
            {promoLatestExam && (
              <div className="sm:hidden flex items-center justify-between px-3 py-2 rounded-xl bg-indigo-50/80 border border-indigo-200/70 text-[11px] text-indigo-800">
                <span className="font-medium">Exam Reference</span>
                <span className="font-bold truncate ml-2">{promoLatestExam.title}</span>
              </div>
            )}

            {/* Main Transition Builder Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 shadow-sm space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-stretch gap-2 lg:gap-3">
                {/* FROM */}
                <div className="flex-1 bg-slate-50 border border-slate-200/90 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                      From · Current
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[10px] font-semibold text-slate-600 font-mono">
                      {promoStudentsList.length} students
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">Session</label>
                      <select
                        value={sourceSession}
                        onChange={(e) => handleSourceSessionChange(e.target.value)}
                        className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-primary-400"
                      >
                        {sessions.map((se) => <option key={se.id} value={se.id}>{se.name}{se.status === 'Active' ? ' (Active)' : ''}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">Class</label>
                      <select
                        value={selectedClass}
                        onChange={(e) => { setSelectedClass(e.target.value); setSelectedSection(''); setSelectedIds([]); }}
                        className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-primary-400"
                      >
                        {allClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">Section</label>
                      <select
                        value={selectedSection}
                        onChange={(e) => { setSelectedSection(e.target.value); setSelectedIds([]); }}
                        className="w-full h-9 px-2.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-primary-400"
                      >
                        <option value="">All</option>
                        {(promoSourceClass?.sections || ['A']).map((sec) => <option key={sec} value={sec}>Sec {sec}</option>)}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Arrow connector */}
                <div className="flex items-center justify-center shrink-0 -my-3 lg:my-0 lg:-mx-1.5 z-10">
                  <div className="w-8 h-8 rounded-full bg-white border-2 border-primary-200 text-primary-600 flex items-center justify-center shadow-sm">
                    <ArrowRight className="w-4 h-4 rotate-90 lg:rotate-0" />
                  </div>
                </div>

                {/* TO */}
                <div className="flex-1 bg-primary-50/45 border border-primary-200/80 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-primary-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-primary-500" />
                      To · Promote
                    </span>
                    {targetClass === 'ALUMNI' ? (
                      <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">Graduating</span>
                    ) : !hasFutureSession ? (
                      <button
                        type="button"
                        onClick={() => setSessModal(true)}
                        className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-primary-700 bg-white hover:bg-primary-50 border border-primary-200 px-2 py-0.5 rounded-full cursor-pointer transition-colors"
                      >
                        <Plus className="w-3 h-3" /> New Session
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div className="col-span-2 sm:col-span-1">
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">Session</label>
                      <select
                        value={targetSession}
                        onChange={(e) => setTargetSession(e.target.value)}
                        className="w-full h-9 px-2.5 bg-white border border-primary-200/90 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-primary-400"
                      >
                        {validTargetSessions.map((se) => (
                          <option key={se.id} value={se.id}>
                            {se.name}{se.id === sourceSession ? ' (Same)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">Class</label>
                      <select
                        value={targetClass}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setTargetClass(nextId);
                          const nextCls = allClasses.find((c) => c.id === nextId);
                          if (nextCls) setTargetSection(nextCls.sections?.[0] || 'A');
                        }}
                        className="w-full h-9 px-2.5 bg-white border border-primary-200/90 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-primary-400"
                      >
                        {allClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        <option value="ALUMNI">Alumni / Passed Out</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-500 mb-1">Section</label>
                      <select
                        value={targetSection}
                        disabled={targetClass === 'ALUMNI'}
                        onChange={(e) => setTargetSection(e.target.value)}
                        className="w-full h-9 px-2.5 bg-white border border-primary-200/90 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary-400 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200"
                      >
                        {(promoTargetClass?.sections || ['A']).map((sec) => <option key={sec} value={sec}>Sec {sec}</option>)}
                      </select>
                    </div>
                  </div>
                  {!hasFutureSession && targetClass !== 'ALUMNI' && (
                    <p className="text-[10px] text-slate-500 leading-snug">
                      Past sessions are hidden so students can&apos;t move backward. Promoting within <strong className="text-slate-700">{srcSessObj?.name}</strong>, or tap <strong className="text-primary-700">+ New Session</strong> to create next year.
                    </p>
                  )}
                </div>
              </div>

              {/* Action Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div className="grid grid-cols-3 sm:inline-flex gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => setSelectedIds(promoStudentsList.filter((s) => s.recommendedPromote).map((s) => s.id))}
                    className="px-2 sm:px-3 py-1.5 bg-white hover:bg-emerald-50 text-emerald-700 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap text-[11px] shadow-sm ring-1 ring-emerald-200/70"
                  >
                    Passing ({passingCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(promoStudentsList.map((s) => s.id))}
                    className="px-2 sm:px-3 py-1.5 text-slate-700 hover:bg-white rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap text-[11px]"
                  >
                    All ({promoStudentsList.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    disabled={!canPromote}
                    className="px-2 sm:px-3 py-1.5 text-slate-500 hover:bg-white hover:text-slate-800 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap text-[11px] disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Clear
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!canPromote}
                  onClick={handlePromoteSubmit}
                  className={`w-full sm:w-auto px-4 py-2.5 sm:py-2 font-semibold rounded-xl transition-all whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
                    canPromote
                      ? 'bg-primary-600 hover:bg-primary-700 text-white shadow-sm cursor-pointer'
                      : 'bg-slate-200/80 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <GraduationCap className="w-4 h-4" />
                  {targetClass === 'ALUMNI'
                    ? `Graduate as Alumni (${selectedIds.length})`
                    : `Promote & Archive (${selectedIds.length})`}
                </button>
              </div>
            </div>

            {/* Student List Header */}
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Students ({promoStudentsList.length})
              </span>
              <span className={`text-[11px] font-semibold ${canPromote ? 'text-primary-700' : 'text-slate-400'}`}>
                {canPromote ? `${selectedIds.length} selected` : 'Tap rows to select'}
              </span>
            </div>

            {/* Mobile zero-scroll tappable student list (< sm) */}
            <div className="sm:hidden bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden divide-y divide-slate-100">
              {promoStudentsList.map((s) => {
                const checked = selectedIds.includes(s.id);
                return (
                  <div
                    key={s.id}
                    onClick={() => toggleStudent(s.id)}
                    className={`p-3 flex items-center gap-3 cursor-pointer transition-colors ${checked ? 'bg-primary-50/45' : 'active:bg-slate-50'}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {}}
                      className="w-4 h-4 accent-primary-600 rounded shrink-0 pointer-events-none"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-slate-900 text-[13px] truncate">{s.name}</div>
                      <div className="text-[10px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                        <span className="font-mono truncate">{s.admissionNo}</span>
                        <span className="text-slate-300">•</span>
                        <span className="font-semibold text-slate-600 shrink-0">Sec {s.section}</span>
                      </div>
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-1">
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold whitespace-nowrap ${resultPillClass(s.resultStatus)}`}>
                        {s.resultStatus}{s.percentage !== null && s.percentage !== undefined ? ` ${s.percentage}%` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          try {
                            await transferStudent({ studentId: s.id }).unwrap();
                            dispatch(pushToast({ message: `${s.name} transferred.` }));
                          } catch {}
                        }}
                        className="text-[10px] font-medium text-slate-500 hover:text-purple-700 hover:underline cursor-pointer"
                      >
                        Transfer
                      </button>
                    </div>
                  </div>
                );
              })}
              {promoStudentsList.length === 0 && (
                <div className="py-10 text-center text-slate-400">No students in this class/section.</div>
              )}
            </div>

            {/* Desktop table (≥ sm) */}
            <div className="hidden sm:block bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto thin-scroll">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] font-semibold uppercase whitespace-nowrap">
                      <th className="py-3 px-4 w-10">Sel</th>
                      <th className="py-3 px-4">Adm No</th>
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4">Section</th>
                      <th className="py-3 px-4">Latest Result</th>
                      <th className="py-3 px-4 text-right">Transfer</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {promoStudentsList.map((s) => {
                      const checked = selectedIds.includes(s.id);
                      return (
                        <tr
                          key={s.id}
                          onClick={() => toggleStudent(s.id)}
                          className={`cursor-pointer transition-colors whitespace-nowrap ${checked ? 'bg-primary-50/35' : 'hover:bg-slate-50/70'}`}
                        >
                          <td className="py-2.5 px-4">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {}}
                              className="w-4 h-4 accent-primary-600 rounded pointer-events-none"
                            />
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-600">{s.admissionNo}</td>
                          <td className="py-2.5 px-4 font-semibold text-slate-900">{s.name}</td>
                          <td className="py-2.5 px-4">Section {s.section}</td>
                          <td className="py-2.5 px-4">
                            <span className={`px-2 py-0.5 rounded-full border text-[11px] font-semibold ${resultPillClass(s.resultStatus)}`}>
                              {s.resultStatus}{s.percentage !== null && s.percentage !== undefined ? ` (${s.percentage}%)` : ''}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={async (e) => {
                                e.stopPropagation();
                                try {
                                  await transferStudent({ studentId: s.id }).unwrap();
                                  dispatch(pushToast({ message: `${s.name} transferred.` }));
                                } catch {}
                              }}
                              className="text-slate-600 hover:text-purple-700 font-semibold hover:underline cursor-pointer"
                            >
                              Mark Transferred
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {promoStudentsList.length === 0 && (
                      <tr><td colSpan={6} className="py-8 text-center text-slate-400">No students in this class/section.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {tab === 'sessions' && (() => {
        const list = sessRes?.data || [];

        return (
          <div className="space-y-3 sm:space-y-4 text-xs">
            {/* Header row */}
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Academic Sessions <span className="text-slate-400 font-semibold">({list.length})</span>
              </h3>
              {isPrincipalOrAdmin && (
                <button
                  onClick={() => setSessModal(true)}
                  className="shrink-0 whitespace-nowrap px-3 sm:px-3.5 py-1.5 sm:py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg inline-flex items-center gap-1 shadow-sm cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> New Session
                </button>
              )}
            </div>

            {/* Mobile clean cards (< sm) */}
            <div className="sm:hidden bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden divide-y divide-slate-100">
              {list.map((s) => {
                const isActive = s.status === 'Active';
                return (
                  <div key={s.id} className={`relative p-3.5 pl-4 flex items-center gap-3 ${isActive ? 'bg-primary-50/25' : ''}`}>
                    <div className={`absolute left-0 top-0 bottom-0 w-1 ${isActive ? 'bg-primary-500' : 'bg-slate-200'}`} />
                    <div className={`w-10 h-10 rounded-xl border shrink-0 flex items-center justify-center ${
                      isActive
                        ? 'bg-primary-600 border-primary-600 text-white shadow-sm'
                        : 'bg-slate-100 border-slate-200 text-slate-500'
                    }`}>
                      <CalendarRange className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-bold text-slate-900 text-[13px] whitespace-nowrap">{s.name}</span>
                        <Badge label={s.status} />
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono whitespace-nowrap mt-0.5">
                        {formatPKDate(s.startDate)} → {formatPKDate(s.endDate)}
                      </div>
                    </div>
                    {isPrincipalOrAdmin && (
                      <button
                        type="button"
                        onClick={() => setEditSess({ ...s })}
                        title="Edit Session"
                        className="shrink-0 p-2 rounded-lg text-primary-700 hover:bg-primary-50 transition-colors cursor-pointer"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
              {list.length === 0 && (
                <div className="py-10 text-center text-slate-400">No academic sessions yet.</div>
              )}
            </div>

            {/* Desktop table (≥ sm) */}
            <div className="hidden sm:block bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto thin-scroll">
                <table className="w-full text-left">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] font-semibold uppercase whitespace-nowrap">
                      <th className="py-3 px-4">Session</th>
                      <th className="py-3 px-4">Start Date</th>
                      <th className="py-3 px-4">End Date</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {list.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70 transition-colors whitespace-nowrap">
                        <td className="py-3 px-4 font-bold text-slate-900">{s.name}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">{formatPKDate(s.startDate)}</td>
                        <td className="py-3 px-4 font-mono text-slate-600">{formatPKDate(s.endDate)}</td>
                        <td className="py-3 px-4"><Badge label={s.status} /></td>
                        <td className="py-3 px-4 text-right">
                          {isPrincipalOrAdmin ? (
                            <button
                              type="button"
                              onClick={() => setEditSess({ ...s })}
                              title="Edit Session"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-primary-700 hover:bg-primary-50 border border-transparent hover:border-primary-200 font-semibold text-[11px] transition-colors cursor-pointer"
                            >
                              <Edit className="w-3.5 h-3.5" /> Edit
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {list.length === 0 && (
                      <tr><td colSpan={5} className="py-8 text-center text-slate-400">No academic sessions yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {tab === 'subjects' && (() => {
        const subjects = subRes?.data || [];
        const getSubjectTheme = (type) => {
          const t = String(type || '').toLowerCase();
          if (t.includes('science')) {
            return {
              bar: 'bg-sky-500',
              chip: 'bg-sky-50 text-sky-700 border-sky-200',
              pill: 'bg-sky-50 text-sky-700 border-sky-200/80',
            };
          }
          if (t.includes('elective') || t.includes('optional')) {
            return {
              bar: 'bg-amber-500',
              chip: 'bg-amber-50 text-amber-700 border-amber-200',
              pill: 'bg-amber-50 text-amber-700 border-amber-200/80',
            };
          }
          if (t.includes('compulsory')) {
            return {
              bar: 'bg-primary-500',
              chip: 'bg-primary-50 text-primary-700 border-primary-200',
              pill: 'bg-primary-50 text-primary-700 border-primary-200/80',
            };
          }
          return {
            bar: 'bg-violet-500',
            chip: 'bg-violet-50 text-violet-700 border-violet-200',
            pill: 'bg-violet-50 text-violet-700 border-violet-200/80',
          };
        };

        return (
          <div className="space-y-3 sm:space-y-4 text-xs">
            {/* Header row */}
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Curriculum Subjects <span className="text-slate-400 font-semibold">({subjects.length})</span>
                </h3>
              </div>
              {isPrincipalOrAdmin && (
                <button
                  onClick={() => setSubModal(true)}
                  className="shrink-0 whitespace-nowrap px-3 sm:px-3.5 py-1.5 sm:py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg inline-flex items-center gap-1 shadow-sm cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Add Subject
                </button>
              )}
            </div>

            {/* Mobile clean divided list (< sm) */}
            <div className="sm:hidden bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden divide-y divide-slate-100">
              {subjects.map((sub) => {
                const st = getSubjectTheme(sub.type);
                return (
                  <div key={sub.id} className="p-3 flex items-center gap-3">
                    <div className={`w-11 h-10 rounded-xl border shrink-0 flex items-center justify-center font-mono font-bold text-[11px] ${st.chip}`}>
                      {sub.code || 'SUB'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-slate-900 text-[13px] truncate">{sub.name}</div>
                      <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${st.pill}`}>
                        {sub.type || 'Compulsory'}
                      </span>
                    </div>
                    {isPrincipalOrAdmin && (
                      <button
                        type="button"
                        onClick={() => setEditSub({ ...sub })}
                        title="Edit Subject"
                        className="shrink-0 p-2 rounded-lg text-primary-700 hover:bg-primary-50 transition-colors cursor-pointer"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
              {subjects.length === 0 && (
                <div className="py-10 text-center text-slate-400">No subjects added yet.</div>
              )}
            </div>

            {/* Desktop rich grid (≥ sm) */}
            <div className="hidden sm:grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {subjects.map((sub) => {
                const st = getSubjectTheme(sub.type);
                return (
                  <div
                    key={sub.id}
                    className="relative bg-white border border-slate-200 hover:border-slate-300 hover:shadow-md rounded-xl p-3.5 pl-4 flex items-center gap-3 overflow-hidden transition-all"
                  >
                    <div className={`absolute left-0 top-0 bottom-0 w-1 ${st.bar}`} />
                    <div className={`w-11 h-10 rounded-lg border shrink-0 flex items-center justify-center font-mono font-bold text-[11px] ${st.chip}`}>
                      {sub.code || 'SUB'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-slate-900 text-[13px] truncate">{sub.name}</div>
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${st.pill}`}>
                        {sub.type || 'Compulsory'}
                      </span>
                    </div>
                    {isPrincipalOrAdmin && (
                      <button
                        type="button"
                        onClick={() => setEditSub({ ...sub })}
                        className="shrink-0 p-2 rounded-lg text-primary-700 hover:bg-primary-50 transition-colors cursor-pointer"
                        title="Edit Subject"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
              {subjects.length === 0 && (
                <div className="col-span-3 py-10 text-center text-slate-400 bg-white border border-slate-200 rounded-xl">No subjects added yet.</div>
              )}
            </div>
          </div>
        );
      })()}


      <Modal open={assignModal} onClose={() => setAssignModal(false)} title={`Assign Teachers — ${openedClass?.name || ''} (Section ${assignSection})`} maxWidth="max-w-xl">
        {openedClass && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await updateAssignments({ classId: openedClass.id, ...assignForm }).unwrap();
                dispatch(pushToast({ message: `Saved Section ${assignSection} assignments for ${openedClass.name}.` }));
                setAssignModal(false);
              } catch (err) {
                dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to save assignments.' }));
              }
            }}
            className="space-y-4 text-xs"
          >
            {(openedClass.sections || ['A']).length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-slate-100">
                <span className="text-[11px] font-semibold text-slate-500 mr-1">Section:</span>
                {(openedClass.sections || ['A']).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setAssignSection(sec)}
                    className={`px-3 py-1 rounded-lg font-semibold transition-colors ${assignSection === sec ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                  >
                    Section {sec}
                  </button>
                ))}
              </div>
            )}

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={teacherSearch}
                onChange={(e) => setTeacherSearch(e.target.value)}
                placeholder="Search teacher by name or EMP code (for large faculty lists)..."
                className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-bold uppercase text-slate-500">1. Section {assignSection} Class Incharge (Marks Daily Attendance)</span>
                <span className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full font-medium">
                  1 Teacher = Max 1 Incharge
                </span>
              </div>
              <div className="p-3 bg-slate-50 border rounded-lg">
                <select
                  value={assignForm.sectionTeachers?.[assignSection] || ''}
                  onChange={(e) => setAssignForm((p) => ({
                    ...p,
                    sectionTeachers: { ...(p.sectionTeachers || {}), [assignSection]: e.target.value },
                  }))}
                  className="w-full px-3 py-2 border rounded-lg bg-white font-semibold"
                >
                  <option value="">-- Unassigned --</option>
                  {teachers
                    .filter((t) => {
                      if (!teacherSearch.trim()) return true;
                      if (t.id === assignForm.sectionTeachers?.[assignSection]) return true;
                      const q = teacherSearch.toLowerCase().trim();
                      return (t.name || '').toLowerCase().includes(q) || (t.employeeCode || '').toLowerCase().includes(q);
                    })
                    .map((t) => {
                    let assignedElsewhere = '';
                    for (const c of classes) {
                      if (c.id === openedClass.id) continue;
                      for (const [oSec, oTid] of Object.entries(c.sectionTeachers || {})) {
                        if (oTid === t.id) assignedElsewhere = `${c.name} - Sec ${oSec}`;
                      }
                    }
                    if (!assignedElsewhere) {
                      for (const [oSec, oTid] of Object.entries(assignForm.sectionTeachers || {})) {
                        if (oSec !== assignSection && oTid === t.id) assignedElsewhere = `${openedClass.name} - Sec ${oSec}`;
                      }
                    }
                    return (
                      <option key={t.id} value={t.id} disabled={Boolean(assignedElsewhere)}>
                        {t.name} ({t.employeeCode}){assignedElsewhere ? ` — Incharge: ${assignedElsewhere}` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase text-slate-500">2. Section {assignSection} Subject Teachers</span>
                <button
                  type="button"
                  onClick={() => {
                    const firstSubId = subRes?.data?.[0]?.id || '';
                    const matching = teachers.filter((t) => Array.isArray(t.assignedSubjects) && t.assignedSubjects.includes(firstSubId));
                    const defaultTid = matching[0]?.id || teachers[0]?.id || '';
                    setAssignForm((p) => ({
                      ...p,
                      subjectAssignments: [...(p.subjectAssignments || []), { subjectId: firstSubId, teacherId: defaultTid, section: assignSection }],
                    }));
                  }}
                  className="px-2.5 py-1 bg-primary-50 text-primary-700 border border-primary-200 rounded font-semibold hover:bg-primary-100"
                >
                  + Add Subject for Sec {assignSection}
                </button>
              </div>
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {(assignForm.subjectAssignments || []).map((row, idx) => ({ row, idx })).filter(({ row }) => !row.section || row.section === assignSection).length === 0 && (
                  <div className="text-slate-400 text-center py-3 border rounded-lg">No subject teachers assigned to Section {assignSection} yet.</div>
                )}
                {(assignForm.subjectAssignments || []).map((row, idx) => {
                  if (row.section && row.section !== assignSection) return null;
                  const subjectTeachers = teachers.filter(
                    (t) => Array.isArray(t.assignedSubjects) && t.assignedSubjects.includes(row.subjectId)
                  );
                  const baseTeachers = subjectTeachers.length > 0 ? subjectTeachers : teachers;
                  const filteredRowTeachers = baseTeachers.filter((t) => {
                    if (!teacherSearch.trim()) return true;
                    if (t.id === row.teacherId) return true;
                    const q = teacherSearch.toLowerCase().trim();
                    return (t.name || '').toLowerCase().includes(q) || (t.employeeCode || '').toLowerCase().includes(q);
                  });
                  // Keep existing assigned teacher selectable if already saved before subject tagging changed
                  const rowOptions = (row.teacherId && !filteredRowTeachers.some((t) => t.id === row.teacherId))
                    ? [...filteredRowTeachers, ...teachers.filter((t) => t.id === row.teacherId)]
                    : filteredRowTeachers;
                  return (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center p-2 bg-slate-50 border rounded-lg">
                      <select
                        value={row.subjectId}
                        onChange={(e) => {
                          const nextSubId = e.target.value;
                          const matchedForNext = teachers.filter((t) => Array.isArray(t.assignedSubjects) && t.assignedSubjects.includes(nextSubId));
                          setAssignForm((p) => {
                            const list = [...p.subjectAssignments];
                            const curTid = list[idx]?.teacherId;
                            const keepsCur = matchedForNext.length === 0 || matchedForNext.some((t) => t.id === curTid);
                            list[idx] = {
                              ...list[idx],
                              subjectId: nextSubId,
                              teacherId: keepsCur ? curTid : (matchedForNext[0]?.id || ''),
                            };
                            return { ...p, subjectAssignments: list };
                          });
                        }}
                        className="col-span-5 px-2 py-1.5 border rounded bg-white"
                      >
                        {(subRes?.data || []).map((sub) => <option key={sub.id} value={sub.id}>{sub.name}</option>)}
                      </select>
                      <select
                        value={row.teacherId}
                        onChange={(e) => setAssignForm((p) => {
                          const list = [...p.subjectAssignments];
                          list[idx] = { ...list[idx], teacherId: e.target.value };
                          return { ...p, subjectAssignments: list };
                        })}
                        className="col-span-6 px-2 py-1.5 border rounded bg-white"
                      >
                        <option value="">
                          {subjectTeachers.length > 0 ? `-- Select ${subRes?.data?.find((s) => s.id === row.subjectId)?.name || 'Subject'} Teacher --` : '-- Teacher (all shown) --'}
                        </option>
                        {rowOptions.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.employeeCode})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setAssignForm((p) => ({
                          ...p,
                          subjectAssignments: p.subjectAssignments.filter((_, i) => i !== idx),
                        }))}
                        className="col-span-1 text-rose-600 hover:bg-rose-50 py-1 rounded font-bold text-center"
                        title="Remove"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button type="button" onClick={() => setAssignModal(false)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" disabled={savingAssign} className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-semibold">
                {savingAssign ? 'Saving...' : `Save Section ${assignSection}`}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={clsModal} onClose={() => setClsModal(false)} title="Add Class" maxWidth="max-w-md">
        <form onSubmit={async (e) => { e.preventDefault(); try { await createClass({ name: clsForm.name, monthlyFee: Number(clsForm.monthlyFee), sections: clsForm.sections.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean) }).unwrap(); dispatch(pushToast({ message: 'Class created.' })); setClsModal(false); } catch {} }} className="space-y-5 text-sm">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-600">Class Name <span className="text-rose-500">*</span></label>
            <input type="text" required placeholder="e.g. Class 6" value={clsForm.name} onChange={(e) => setClsForm({ ...clsForm, name: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent" />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-600">Sections <span className="text-rose-500">*</span></label>
            <input type="text" required placeholder="A, B, C" value={clsForm.sections} onChange={(e) => setClsForm({ ...clsForm, sections: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent" />
            <p className="text-[11px] text-slate-400">Separate multiple sections with commas — e.g. A, B, C</p>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-600">Monthly Tuition Fee (Rs.) <span className="text-rose-500">*</span></label>
            <input type="number" required min="0" placeholder="e.g. 8000" value={clsForm.monthlyFee} onChange={(e) => setClsForm({ ...clsForm, monthlyFee: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent" />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setClsModal(false)} className="px-4 py-2 text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors">Cancel</button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold bg-primary-600 hover:bg-primary-700 text-white rounded-xl shadow-sm transition-colors">Create Class</button>
          </div>
        </form>
      </Modal>

      {/* ── Edit Class Modal ── */}
      <Modal open={editClsModal} onClose={() => setEditClsModal(false)} title="Edit Class" maxWidth="max-w-md">
        <form onSubmit={async (e) => {
          e.preventDefault();
          try {
            await editClass({ id: editClsForm.id, name: editClsForm.name, monthlyFee: Number(editClsForm.monthlyFee) }).unwrap();
            dispatch(pushToast({ message: `${editClsForm.name} updated.` }));
            setEditClsModal(false);
          } catch (err) {
            dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not update class.' }));
          }
        }} className="space-y-5 text-sm">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-600">Class Name <span className="text-rose-500">*</span></label>
            <input type="text" required placeholder="e.g. Class 6" value={editClsForm.name} onChange={(e) => setEditClsForm({ ...editClsForm, name: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent" />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-slate-600">Monthly Tuition Fee (Rs.) <span className="text-rose-500">*</span></label>
            <input type="number" required min="0" value={editClsForm.monthlyFee} onChange={(e) => setEditClsForm({ ...editClsForm, monthlyFee: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent" />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setEditClsModal(false)} className="px-4 py-2 text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors">Cancel</button>
            <button type="submit" className="px-5 py-2 text-sm font-semibold bg-primary-600 hover:bg-primary-700 text-white rounded-xl shadow-sm transition-colors">Save Changes</button>
          </div>
        </form>
      </Modal>

      {/* ── Delete Class Confirm ── */}
      <Modal open={!!deleteClsId} onClose={() => setDeleteClsId(null)} title="Delete Class" maxWidth="max-w-sm">
        <div className="space-y-5 text-sm">
          <div className="flex gap-3 p-4 bg-rose-50 border border-rose-200 rounded-xl">
            <span className="text-rose-500 text-xl">⚠️</span>
            <p className="text-rose-700 text-xs leading-relaxed">
              This will permanently delete the class and its fee structure. Classes with active students <strong>cannot</strong> be deleted — move or archive them first.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteClsId(null)} className="px-4 py-2 text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors">Cancel</button>
            <button
              type="button"
              disabled={deletingClass}
              onClick={async () => {
                try {
                  await deleteClass(deleteClsId).unwrap();
                  dispatch(pushToast({ message: 'Class deleted.' }));
                  setDeleteClsId(null);
                } catch (err) {
                  dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not delete class.' }));
                }
              }}
              className="px-5 py-2 text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-xl shadow-sm transition-colors disabled:opacity-60"
            >
              {deletingClass ? 'Deleting…' : 'Delete Class'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={subModal} onClose={() => setSubModal(false)} title="Add Subject" maxWidth="max-w-md">
        <form onSubmit={async (e) => { e.preventDefault(); try { await createSubject(subForm).unwrap(); dispatch(pushToast({ message: 'Subject created.' })); setSubModal(false); } catch {} }} className="space-y-3 text-xs">
          <input type="text" required placeholder="Subject Name" value={subForm.name} onChange={(e) => setSubForm({ ...subForm, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
          <input type="text" required placeholder="Code" value={subForm.code} onChange={(e) => setSubForm({ ...subForm, code: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setSubModal(false)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button><button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">Save</button></div>
        </form>
      </Modal>

      <Modal open={Boolean(editSub)} onClose={() => setEditSub(null)} title="Edit Subject" maxWidth="max-w-md">
        {editSub && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await updateSubject(editSub).unwrap();
                dispatch(pushToast({ message: 'Subject updated.' }));
                setEditSub(null);
              } catch {}
            }}
            className="space-y-3 text-xs"
          >
            <input type="text" required placeholder="Subject Name" value={editSub.name} onChange={(e) => setEditSub({ ...editSub, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            <input type="text" required placeholder="Code" value={editSub.code} onChange={(e) => setEditSub({ ...editSub, code: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            <select value={editSub.type || 'Compulsory'} onChange={(e) => setEditSub({ ...editSub, type: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
              <option value="Compulsory">Compulsory</option>
              <option value="Science">Science</option>
              <option value="Elective">Elective</option>
            </select>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setEditSub(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button><button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">Save Changes</button></div>
          </form>
        )}
      </Modal>

      <Modal open={sessModal} onClose={() => setSessModal(false)} title="New Academic Session" maxWidth="max-w-md">
        <form onSubmit={async (e) => { e.preventDefault(); try { await createSession(sessForm).unwrap(); dispatch(pushToast({ message: 'Session created.' })); setSessModal(false); } catch (err) { dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to create session.' })); } }} className="space-y-3 text-xs">
          <input type="text" required placeholder="2027-2028" value={sessForm.name} onChange={(e) => setSessForm({ ...sessForm, name: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
          <div className="grid grid-cols-2 gap-2">
            <input type="date" value={sessForm.startDate} onChange={(e) => setSessForm({ ...sessForm, startDate: e.target.value })} className="px-3 py-2 border rounded-lg" />
            <input type="date" value={sessForm.endDate} onChange={(e) => setSessForm({ ...sessForm, endDate: e.target.value })} className="px-3 py-2 border rounded-lg" />
          </div>
          <div className="flex justify-end gap-2"><button type="button" onClick={() => setSessModal(false)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button><button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">Create</button></div>
        </form>
      </Modal>

      <Modal open={Boolean(editSess)} onClose={() => setEditSess(null)} title="Edit Academic Session" maxWidth="max-w-md">
        {editSess && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await updateSession({
                  id: editSess.id,
                  name: editSess.name,
                  startDate: editSess.startDate,
                  endDate: editSess.endDate,
                  status: editSess.status,
                }).unwrap();
                dispatch(pushToast({ message: `${editSess.name} updated (${editSess.status}).` }));
                setEditSess(null);
              } catch (err) {
                dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not update session.' }));
              }
            }}
            className="space-y-3.5 text-xs"
          >
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Session Name</label>
              <input
                type="text"
                required
                placeholder="e.g. 2026-2027"
                value={editSess.name}
                onChange={(e) => setEditSess({ ...editSess, name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Start Date</label>
                <input
                  type="date"
                  required
                  value={editSess.startDate}
                  onChange={(e) => setEditSess({ ...editSess, startDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">End Date</label>
                <input
                  type="date"
                  required
                  value={editSess.endDate}
                  onChange={(e) => setEditSess({ ...editSess, endDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Status</label>
              <div className="grid grid-cols-2 gap-2">
                {['Active', 'Completed'].map((st) => {
                  const selected = editSess.status === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setEditSess({ ...editSess, status: st })}
                      className={`py-2 px-3 rounded-lg border font-semibold transition-colors cursor-pointer ${
                        selected
                          ? st === 'Active'
                            ? 'bg-primary-600 border-primary-600 text-white shadow-sm'
                            : 'bg-slate-700 border-slate-700 text-white shadow-sm'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
              {editSess.status === 'Active' && (
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Setting this session to Active will automatically mark any other active session as Completed.
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setEditSess(null)} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium">Cancel</button>
              <button type="submit" disabled={savingSession} className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-semibold shadow-sm disabled:opacity-60">
                {savingSession ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
