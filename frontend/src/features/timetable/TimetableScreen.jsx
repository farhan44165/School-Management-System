import { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronRight,
  Clock,
  GraduationCap,
  MapPin,
  Plus,
  Printer,
  Settings2,
  Trash2,
  Users,
} from 'lucide-react';
import {
  useGetTimetableQuery,
  useCreateTimetableSlotMutation,
  useDeleteTimetableSlotMutation,
  useSaveTimetableConfigMutation,
  useGetClassesQuery,
  useGetSubjectsQuery,
  useGetStaffQuery,
  useGetSettingsQuery,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import Modal from '../../components/ui/Modal.jsx';
import SearchInput from '../../components/ui/SearchInput.jsx';
import { CardsSkeleton, TableSkeleton } from '../../components/ui/Skeleton.jsx';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EMPTY = [];

function getTodayDayName() {
  const wd = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Karachi', weekday: 'long' }).format(new Date());
  return DAYS.includes(wd) ? wd : 'Monday';
}

const TIMELINE_ACCENTS = [
  'bg-sky-50 text-sky-600',
  'bg-emerald-50 text-emerald-600',
  'bg-indigo-50 text-indigo-600',
  'bg-amber-50 text-amber-600',
  'bg-rose-50 text-rose-600',
  'bg-teal-50 text-teal-600',
];

export default function TimetableScreen() {
  const dispatch = useDispatch();
  const { user, isPrincipalOrAdmin, isOfficeStaff, isTeacher } = useAuth();
  const canManageTimetable = isPrincipalOrAdmin || isOfficeStaff;

  const [viewMode, setViewMode] = useState(isTeacher ? 'teacher' : 'class');
  const [layoutMode, setLayoutMode] = useState('daily'); // 'daily' | 'weekly'
  const [gridOrientation, setGridOrientation] = useState('periods-rows'); // 'periods-rows' | 'days-rows'
  const toggleGridOrientation = () =>
    setGridOrientation((prev) => (prev === 'periods-rows' ? 'days-rows' : 'periods-rows'));
  const [selectedDay, setSelectedDay] = useState(getTodayDayName);
  const [selectedClassSection, setSelectedClassSection] = useState(null); // { classId, section } | null
  const [selectedTeacherId, setSelectedTeacherId] = useState(''); // string | ''
  const [listSearch, setListSearch] = useState('');
  const [modal, setModal] = useState(false);
  const [slotError, setSlotError] = useState('');
  const [conflictDetails, setConflictDetails] = useState([]);
  const [configModal, setConfigModal] = useState(false);
  const [configDraft, setConfigDraft] = useState([]);
  const [form, setForm] = useState({
    classId: 'cls_9',
    section: 'A',
    day: 'Monday',
    startTime: '08:00',
    endTime: '08:45',
    subjectId: 'sub_math',
    teacherId: 'stf_2',
    room: 'Room 101',
  });

  const { data: ttRes, isLoading } = useGetTimetableQuery();
  const { data: clsRes, isLoading: loadingClasses } = useGetClassesQuery();
  const { data: subRes } = useGetSubjectsQuery();
  const { data: stfRes, isLoading: loadingTeachers } = useGetStaffQuery({ isTeacher: 'true' });
  const { data: setRes } = useGetSettingsQuery();
  const [createSlot] = useCreateTimetableSlotMutation();
  const [deleteSlot] = useDeleteTimetableSlotMutation();
  const [saveConfig, { isLoading: savingConfig }] = useSaveTimetableConfigMutation();

  const allSlots = ttRes?.data || EMPTY;
  const classes = clsRes?.data || EMPTY;
  const subjects = subRes?.data || EMPTY;
  const teachers = stfRes?.data || EMPTY;
  const school = setRes?.data?.settings;
  const slotsConfig = ttRes?.slotsConfig || EMPTY;
  const formClassObj = classes.find((c) => c.id === form.classId);

  const usedSubjectIdsToday = useMemo(() => {
    const used = new Set();
    for (const s of allSlots) {
      if (s.classId === form.classId && s.section === form.section && s.day === form.day) {
        used.add(s.subjectId);
      }
    }
    return used;
  }, [allSlots, form.classId, form.section, form.day]);

  const pickAvailableSubject = (classId, section, day, preferredId = '') => {
    const used = new Set(
      allSlots
        .filter((s) => s.classId === classId && s.section === section && s.day === day)
        .map((s) => s.subjectId)
    );
    if (preferredId && subjects.some((s) => s.id === preferredId) && !used.has(preferredId)) {
      return preferredId;
    }
    const free = subjects.find((s) => !used.has(s.id));
    return free?.id || preferredId || subjects[0]?.id || '';
  };

  const handleDeleteSlot = async (slotId) => {
    try {
      await deleteSlot(slotId).unwrap();
      dispatch(pushToast({ message: 'Period removed from timetable.' }));
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not delete period.' }));
    }
  };

  const classMap = useMemo(() => Object.fromEntries(classes.map((c) => [c.id, c.name])), [classes]);
  const subjectMap = useMemo(() => Object.fromEntries(subjects.map((s) => [s.id, s.name])), [subjects]);

  // Build Class & Section master rows
  const allClassSectionRows = useMemo(() => {
    const rows = [];
    for (const cls of classes) {
      const secs = Array.isArray(cls.sections) && cls.sections.length ? cls.sections : ['A'];
      for (const sec of secs) {
        const periodCount = allSlots.filter((s) => s.classId === cls.id && s.section === sec).length;
        const classTeacherName = cls.sectionTeacherNames?.[sec] || '';
        rows.push({
          key: `${cls.id}_${sec}`,
          classId: cls.id,
          className: cls.name,
          section: sec,
          classTeacherName,
          periodCount,
        });
      }
    }
    return rows;
  }, [classes, allSlots]);

  const classSectionRows = useMemo(() => {
    const q = listSearch.toLowerCase().trim();
    if (!q) return allClassSectionRows;
    return allClassSectionRows.filter((r) =>
      r.className.toLowerCase().includes(q) ||
      `section ${r.section}`.toLowerCase().includes(q) ||
      r.section.toLowerCase().includes(q) ||
      r.classTeacherName.toLowerCase().includes(q)
    );
  }, [allClassSectionRows, listSearch]);

  // Build Teacher master rows with assigned subjects/classes & scheduled period count
  const teacherRows = useMemo(() => {
    const rows = teachers.map((t) => {
      const assignedSubjectNames = new Set();
      const assignedClassLabels = new Set();

      for (const sid of t.assignedSubjects || []) {
        if (subjectMap[sid]) assignedSubjectNames.add(subjectMap[sid]);
      }
      for (const cid of t.assignedClasses || []) {
        if (classMap[cid]) assignedClassLabels.add(classMap[cid]);
      }
      for (const cls of classes) {
        for (const [sec, tid] of Object.entries(cls.sectionTeachers || {})) {
          if (tid === t.id) assignedClassLabels.add(`${cls.name} (${sec})`);
        }
        for (const a of cls.subjectAssignments || []) {
          if (a.teacherId === t.id) {
            if (a.subjectName || subjectMap[a.subjectId]) assignedSubjectNames.add(a.subjectName || subjectMap[a.subjectId]);
            assignedClassLabels.add(a.section ? `${cls.name} (${a.section})` : cls.name);
          }
        }
      }

      const periodCount = allSlots.filter((s) => s.teacherId === t.id).length;
      return {
        ...t,
        assignedSubjectsLabel: Array.from(assignedSubjectNames).join(', '),
        assignedClassesLabel: Array.from(assignedClassLabels).join(', '),
        periodCount,
      };
    });

    const q = listSearch.toLowerCase().trim();
    if (!q) return rows;
    return rows.filter((t) =>
      (t.name || '').toLowerCase().includes(q) ||
      (t.employeeCode || '').toLowerCase().includes(q) ||
      t.assignedSubjectsLabel.toLowerCase().includes(q) ||
      t.assignedClassesLabel.toLowerCase().includes(q)
    );
  }, [teachers, classes, subjectMap, classMap, allSlots, listSearch]);

  const teachingSlotsPerDay = useMemo(
    () => slotsConfig.filter((c) => !c.isBreak).length,
    [slotsConfig]
  );

  const isDetailOpen = viewMode === 'class' ? Boolean(selectedClassSection) : Boolean(selectedTeacherId);

  // Active grid slots for the opened Class & Section or Teacher
  const slots = useMemo(() => {
    if (viewMode === 'class' && selectedClassSection) {
      return allSlots
        .filter((s) => s.classId === selectedClassSection.classId && s.section === selectedClassSection.section)
        .sort((a, b) => (a.startTime > b.startTime ? 1 : -1));
    }
    if (viewMode === 'teacher' && selectedTeacherId) {
      return allSlots
        .filter((s) => s.teacherId === selectedTeacherId)
        .sort((a, b) => (a.startTime > b.startTime ? 1 : -1));
    }
    return EMPTY;
  }, [allSlots, viewMode, selectedClassSection, selectedTeacherId]);

  const selectedClassObj = selectedClassSection ? classes.find((c) => c.id === selectedClassSection.classId) : null;
  const selectedTeacherObj = selectedTeacherId ? teachers.find((t) => t.id === selectedTeacherId) : null;

  const daySlots = useMemo(
    () => slots.filter((s) => s.day === selectedDay).sort((a, b) => (a.startTime > b.startTime ? 1 : -1)),
    [slots, selectedDay]
  );
  const uniqueSubjectCount = useMemo(
    () => new Set(slots.map((s) => s.subjectId || s.subjectName)).size,
    [slots]
  );
  const dayCounts = useMemo(() => {
    const counts = Object.fromEntries(DAYS.map((d) => [d, 0]));
    for (const s of slots) {
      if (counts[s.day] !== undefined) counts[s.day] += 1;
    }
    return counts;
  }, [slots]);
  const maxDayPeriods = Math.max(1, ...Object.values(dayCounts));

  const targetTitle = viewMode === 'class'
    ? `${selectedClassObj?.name || 'Class'}${selectedClassSection?.section ? ` · Sec ${selectedClassSection.section}` : ''}`
    : `${selectedTeacherObj?.name || user?.name || 'Teacher'}`;

  const switchTab = (mode) => {
    setViewMode(mode);
    setSelectedClassSection(null);
    setSelectedTeacherId('');
    setListSearch('');
  };

  const openAddModal = (day = 'Monday', cfg = null) => {
    const cid = viewMode === 'class' && selectedClassSection
      ? selectedClassSection.classId
      : (classes[0]?.id || form.classId);
    const sec = viewMode === 'class' && selectedClassSection
      ? selectedClassSection.section
      : (classes.find((c) => c.id === cid)?.sections?.[0] || 'A');
    const tid = viewMode === 'teacher' && selectedTeacherId
      ? selectedTeacherId
      : (teachers[0]?.id || form.teacherId);
    const subId = pickAvailableSubject(cid, sec, day, form.subjectId);
    const clsObj = classes.find((c) => c.id === cid);
    const defaultRoom = `Room ${clsObj?.name?.replace(/\D+/g, '') || '1'}${sec}`;
    setSlotError('');
    setConflictDetails([]);
    setForm((p) => ({
      ...p,
      classId: cid,
      section: sec,
      subjectId: subId,
      teacherId: tid,
      day,
      startTime: cfg?.startTime || p.startTime,
      endTime: cfg?.endTime || p.endTime,
      room: defaultRoom,
    }));
    setModal(true);
  };

  const renderSlotCell = (day, cfg) => {
    if (cfg.isBreak) {
      return (
        <div className="h-9 rounded-lg bg-amber-50/80 border border-amber-200/70 flex items-center justify-center text-[10px] font-bold uppercase tracking-wider text-amber-700">
          Break
        </div>
      );
    }
    const matches = slots.filter((s) => s.day === day && s.startTime < cfg.endTime && cfg.startTime < s.endTime);
    if (matches.length === 0) {
      return (
        <div className="h-10 rounded-lg flex items-center justify-center text-[11px] text-slate-300 group hover:bg-slate-50/80 transition-colors relative">
          <span className={canManageTimetable ? 'group-hover:hidden' : ''}>{viewMode === 'teacher' ? 'Free' : '—'}</span>
          {canManageTimetable && (
            <button
              type="button"
              onClick={() => openAddModal(day, cfg)}
              className="hidden group-hover:inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-primary-50 text-primary-700 hover:bg-primary-100 text-[10px] font-semibold no-print"
            >
              + Add
            </button>
          )}
        </div>
      );
    }
    return (
      <div className="space-y-1">
        {matches.map((s) => (
          <div key={s.id} className="px-2 py-1.5 rounded-lg bg-primary-50/60 border border-primary-200/60 border-l-2 border-l-primary-600 relative group">
            <div className="text-[11px] font-bold text-slate-900 truncate leading-tight">{s.subjectName}</div>
            <div className="text-[10px] text-slate-600 truncate mt-0.5">
              <span className="font-semibold text-primary-800">
                {viewMode === 'class' ? s.teacherName : `${s.className}-${s.section}`}
              </span>
              {s.room ? <span className="text-slate-400"> · {s.room}</span> : null}
            </div>
            {canManageTimetable && (
              <button
                type="button"
                onClick={() => handleDeleteSlot(s.id)}
                className="absolute top-1 right-1 p-0.5 text-rose-500 opacity-0 group-hover:opacity-100 hover:bg-rose-50 rounded no-print cursor-pointer"
                title="Delete slot"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Compact Header — Title + Tabs + Actions */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2.5 no-print">
        <div className="flex items-center justify-between gap-2.5 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            {isDetailOpen && (
              <button
                type="button"
                onClick={() => {
                  if (viewMode === 'class') setSelectedClassSection(null);
                  else setSelectedTeacherId('');
                }}
                aria-label="Back to list"
                className="w-9 h-9 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 inline-flex items-center justify-center shrink-0 shadow-xs transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight truncate">
                {isDetailOpen ? targetTitle : 'Timetable'}
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block truncate">
                {isDetailOpen
                  ? `${viewMode === 'class' ? 'Class & Section' : 'Faculty'} weekly schedule (Mon–Sat)`
                  : 'Monday–Saturday schedules by Class & Section or Teacher'}
              </p>
            </div>
          </div>

          {/* Compact actions (below xl) */}
          <div className="flex xl:hidden items-center gap-1.5 shrink-0">
            {isDetailOpen && (
              <button
                type="button"
                onClick={() => window.print()}
                title="Print Timetable"
                aria-label="Print Timetable"
                className="h-9 px-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Print</span>
              </button>
            )}
            {canManageTimetable && (
              <>
                <button
                  type="button"
                  onClick={() => { setConfigDraft(slotsConfig.map((s) => ({ ...s }))); setConfigModal(true); }}
                  title="Time Slots"
                  aria-label="Time Slots"
                  className="h-9 px-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Slots</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAddModal(selectedDay)}
                  className="h-9 px-3 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1 shadow-xs whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Mode Tabs */}
          {!isDetailOpen ? (
            <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 w-full sm:w-auto shadow-xs">
              <button
                type="button"
                onClick={() => switchTab('class')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  viewMode === 'class' ? 'bg-primary-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5 shrink-0" /> By Class
              </button>
              <button
                type="button"
                onClick={() => switchTab('teacher')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  viewMode === 'teacher' ? 'bg-primary-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" /> By Teacher
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 w-full sm:w-auto shadow-xs">
              <button
                type="button"
                onClick={() => setLayoutMode('daily')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  layoutMode === 'daily' ? 'bg-primary-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Daily Timeline
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('weekly')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  layoutMode === 'weekly' ? 'bg-primary-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Weekly Grid
              </button>
            </div>
          )}

          {/* Wide desktop actions (xl+) */}
          <div className="hidden xl:flex items-center gap-1.5 shrink-0">
            {isDetailOpen && (
              <button
                type="button"
                onClick={() => window.print()}
                className="h-9 px-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" /> Print Timetable
              </button>
            )}
            {canManageTimetable && (
              <>
                <button
                  type="button"
                  onClick={() => { setConfigDraft(slotsConfig.map((s) => ({ ...s }))); setConfigModal(true); }}
                  className="h-9 px-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Settings2 className="w-3.5 h-3.5" /> Time Slots
                </button>
                <button
                  type="button"
                  onClick={() => openAddModal(selectedDay)}
                  className="h-9 px-3.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Period
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Master List OR Detail View */}
      {!isDetailOpen ? (
        <>
          {/* Balanced Teal Hero KPI Card (Master View) */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a6560] via-[#0d8a8e] to-[#0a7a7e] text-white shadow-lg no-print">
            <div className="pointer-events-none absolute -top-16 -right-16 w-52 h-52 rounded-full bg-white/10 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-20 -left-16 w-56 h-56 rounded-full bg-teal-200/10 blur-3xl" />

            <div className="relative px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest uppercase text-white/65 truncate">
                  {viewMode === 'class' ? 'Class & Section Schedules' : 'Faculty Schedules'} · Mon–Sat
                </p>
                <div className="flex items-baseline gap-2.5 mt-1.5">
                  <span className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums leading-none">
                    {allSlots.length}
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-white/85 whitespace-nowrap">
                    scheduled period{allSlots.length !== 1 ? 's' : ''}
                  </span>
                </div>
              </div>
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/15 border border-white/20 text-[10px] sm:text-[11px] font-semibold text-white/95 whitespace-nowrap shrink-0">
                {teachingSlotsPerDay} slots/day
              </span>
            </div>

            <div className="relative mx-4 sm:mx-6 border-t border-white/10" />

            <div className="relative grid grid-cols-4 divide-x divide-white/10">
              <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-white/65 truncate">Sections</div>
                <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{allClassSectionRows.length}</div>
              </div>
              <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-200 truncate">Teachers</div>
                <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{teachers.length}</div>
              </div>
              <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-sky-200 truncate">Subjects</div>
                <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{subjects.length}</div>
              </div>
              <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-200 truncate">Periods</div>
                <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{allSlots.length}</div>
              </div>
            </div>
          </div>

          {/* Clean Search Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-2.5 sm:p-3 shadow-xs no-print">
            <SearchInput
              value={listSearch}
              onChange={setListSearch}
              placeholder={
                viewMode === 'class'
                  ? 'Search class, section, or class teacher...'
                  : 'Search teacher, code, or subject...'
              }
            />
          </div>

          {isLoading || loadingClasses || loadingTeachers ? (
            <TableSkeleton rows={8} cols={4} />
          ) : viewMode === 'class' ? (
            /* ── Class & Section Master List ────────────────────────────────── */
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              {/* Mobile Rows */}
              <div className="md:hidden">
                <div className="px-3.5 py-2 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
                  <span>Class &amp; Section</span>
                  <span>Periods</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {classSectionRows.length === 0 ? (
                    <div className="px-4 py-10 text-center text-slate-400 text-xs">
                      No classes or sections match your search.
                    </div>
                  ) : (
                    classSectionRows.map((row) => {
                      const shortCode = `${row.className.replace(/^Class\s+/i, '').slice(0, 2)}${row.section}`.toUpperCase();
                      return (
                        <button
                          key={row.key}
                          type="button"
                          onClick={() => setSelectedClassSection({ classId: row.classId, section: row.section })}
                          className="w-full px-3.5 py-3 flex items-center gap-3 text-left hover:bg-slate-50 active:bg-slate-100/70 transition-colors"
                        >
                          <div className="w-9 h-9 rounded-xl bg-primary-50 border border-primary-100 text-primary-700 font-bold text-[11px] flex items-center justify-center shrink-0">
                            {shortCode}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-[13.5px] font-semibold text-slate-900 truncate leading-tight">
                              {row.className} · Sec {row.section}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5 leading-tight">
                              {row.classTeacherName || 'No class teacher assigned'}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {row.periodCount > 0 ? (
                              <span className="px-2 py-0.5 rounded-full bg-primary-50 text-primary-700 border border-primary-200 font-semibold text-[10.5px] whitespace-nowrap">
                                {row.periodCount}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-400 font-medium text-[10.5px] whitespace-nowrap">
                                0
                              </span>
                            )}
                            <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">
                      <th className="py-2.5 px-4">Class</th>
                      <th className="py-2.5 px-4">Section</th>
                      <th className="py-2.5 px-4">Class Teacher</th>
                      <th className="py-2.5 px-4 text-center">Scheduled Periods</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {classSectionRows.map((row) => (
                      <tr
                        key={row.key}
                        onClick={() => setSelectedClassSection({ classId: row.classId, section: row.section })}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                      >
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-semibold text-slate-900 group-hover:text-primary-700 group-hover:underline">
                            {row.className}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold text-[11px]">
                            Section {row.section}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                          {row.classTeacherName || <span className="text-slate-400">Unassigned</span>}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          {row.periodCount > 0 ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-primary-50 text-primary-700 border border-primary-200 font-semibold text-[11px]">
                              {row.periodCount} Period{row.periodCount !== 1 ? 's' : ''}
                            </span>
                          ) : (
                            <span className="text-slate-400">0 Periods</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 text-primary-700 font-semibold group-hover:underline">
                            View Timetable <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        </td>
                      </tr>
                    ))}
                    {classSectionRows.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">
                          No classes or sections match your search.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* ── Teacher Master List ────────────────────────────────────────── */
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              {/* Mobile Rows */}
              <div className="md:hidden">
                <div className="px-3.5 py-2 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
                  <span>Teacher</span>
                  <span>Periods</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {teacherRows.length === 0 ? (
                    <div className="px-4 py-10 text-center text-slate-400 text-xs">
                      No teachers match your search.
                    </div>
                  ) : (
                    teacherRows.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTeacherId(t.id)}
                        className="w-full px-3.5 py-3 flex items-center gap-3 text-left hover:bg-slate-50 active:bg-slate-100/70 transition-colors"
                      >
                        <div className="w-9 h-9 rounded-full bg-primary-50 border border-primary-200 text-primary-700 font-bold text-[11px] flex items-center justify-center overflow-hidden shrink-0">
                          {t.photoUrl ? (
                            <img src={t.photoUrl} alt={t.name} className="w-full h-full object-cover" />
                          ) : (
                            (t.name || 'T').charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[13.5px] font-semibold text-slate-900 truncate leading-tight">
                            {t.name}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5 leading-tight">
                            {t.employeeCode ? `${t.employeeCode} · ` : ''}
                            {t.assignedSubjectsLabel || t.designation || 'Faculty'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {t.periodCount > 0 ? (
                            <span className="px-2 py-0.5 rounded-full bg-primary-50 text-primary-700 border border-primary-200 font-semibold text-[10.5px] whitespace-nowrap">
                              {t.periodCount}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-400 font-medium text-[10.5px] whitespace-nowrap">
                              0
                            </span>
                          )}
                          <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">
                      <th className="py-2.5 px-4">Teacher Name</th>
                      <th className="py-2.5 px-4">Code</th>
                      <th className="py-2.5 px-4">Assigned Subjects / Classes</th>
                      <th className="py-2.5 px-4 text-center">Scheduled Periods</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {teacherRows.map((t) => (
                      <tr
                        key={t.id}
                        onClick={() => setSelectedTeacherId(t.id)}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                      >
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-primary-50 border border-primary-200 text-primary-700 font-bold text-[11px] flex items-center justify-center overflow-hidden shrink-0">
                              {t.photoUrl ? (
                                <img src={t.photoUrl} alt={t.name} className="w-full h-full object-cover" />
                              ) : (
                                (t.name || 'T').charAt(0).toUpperCase()
                              )}
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900 group-hover:text-primary-700 group-hover:underline">{t.name}</div>
                              {t.designation && <div className="text-[11px] text-slate-400">{t.designation}</div>}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-primary-700 whitespace-nowrap">
                          {t.employeeCode || '—'}
                        </td>
                        <td className="py-3 px-4 text-slate-600 max-w-md">
                          {t.assignedSubjectsLabel || t.assignedClassesLabel ? (
                            <div className="space-y-0.5">
                              {t.assignedSubjectsLabel && (
                                <div className="font-medium text-slate-800 truncate">{t.assignedSubjectsLabel}</div>
                              )}
                              {t.assignedClassesLabel && (
                                <div className="text-[11px] text-slate-500 truncate">{t.assignedClassesLabel}</div>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400">No subjects/classes assigned</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          {t.periodCount > 0 ? (
                            <span className="px-2.5 py-0.5 rounded-full bg-primary-50 text-primary-700 border border-primary-200 font-semibold text-[11px]">
                              {t.periodCount} Period{t.periodCount !== 1 ? 's' : ''}
                            </span>
                          ) : (
                            <span className="text-slate-400">0 Periods</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 text-primary-700 font-semibold group-hover:underline">
                            View Schedule <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        </td>
                      </tr>
                    ))}
                    {teacherRows.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">
                          No teachers match your search.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : isLoading ? (
        <CardsSkeleton count={6} />
      ) : (
        <div className="space-y-3">
          {layoutMode === 'daily' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 no-print">
              {/* Left: Teal Summary Hero + Day Tabs + Period Cards */}
              <div className="lg:col-span-8 space-y-3">
                <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a6560] via-[#0d8a8e] to-[#0a7a7e] text-white shadow-lg">
                  <div className="pointer-events-none absolute -top-16 -right-16 w-52 h-52 rounded-full bg-white/10 blur-3xl" />
                  <div className="pointer-events-none absolute -bottom-20 -left-16 w-56 h-56 rounded-full bg-teal-200/10 blur-3xl" />

                  <div className="relative px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest uppercase text-white/65 truncate">
                        {targetTitle} · {selectedDay}
                      </p>
                      <div className="flex items-baseline gap-2.5 mt-1.5">
                        <span className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums leading-none">
                          {daySlots.length}
                        </span>
                        <span className="text-xs sm:text-sm font-semibold text-white/85 whitespace-nowrap">
                          period{daySlots.length !== 1 ? 's' : ''} today
                        </span>
                      </div>
                    </div>
                    {canManageTimetable && (
                      <button
                        type="button"
                        onClick={() => openAddModal(selectedDay)}
                        className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" /> {selectedDay.slice(0, 3)}
                      </button>
                    )}
                  </div>

                  <div className="relative mx-4 sm:mx-6 border-t border-white/10" />

                  <div className="relative grid grid-cols-3 divide-x divide-white/10">
                    <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-white/65 truncate">Today</div>
                      <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{daySlots.length}</div>
                    </div>
                    <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-200 truncate">Subjects</div>
                      <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{uniqueSubjectCount}</div>
                    </div>
                    <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
                      <div className="text-[10px] font-semibold uppercase tracking-wide text-sky-200 truncate">Week Total</div>
                      <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{slots.length}</div>
                    </div>
                  </div>
                </div>

                {/* Day selector pills — compact 3-col on mobile, 6-col on desktop */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2">
                  {DAYS.map((day) => {
                    const active = selectedDay === day;
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => setSelectedDay(day)}
                        className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all flex items-center justify-center gap-1 ${
                          active
                            ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span>{day.slice(0, 3).toUpperCase()}</span>
                        <span className={`text-[9.5px] px-1.5 py-0.5 rounded-full tabular-nums ${active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>
                          {dayCounts[day]}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Timeline list */}
                <div className="space-y-2">
                  {daySlots.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-400 shadow-xs">
                      No periods scheduled for {selectedDay}.
                    </div>
                  ) : (
                    daySlots.map((s, idx) => (
                      <div
                        key={s.id}
                        className="bg-white border border-slate-200 rounded-2xl p-3 flex items-center justify-between gap-2.5 shadow-xs hover:border-primary-300 transition-all group"
                      >
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                          <div className="w-14 sm:w-16 shrink-0 text-right pr-2.5 border-r border-slate-100">
                            <div className="text-[11.5px] font-bold font-mono text-slate-800 leading-tight">{s.startTime}</div>
                            <div className="text-[10px] font-mono text-slate-400 leading-tight mt-0.5">{s.endTime}</div>
                          </div>
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${TIMELINE_ACCENTS[idx % TIMELINE_ACCENTS.length]}`}>
                            <BookOpen className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[13.5px] font-bold text-slate-900 truncate leading-tight">{s.subjectName}</div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-x-2 gap-y-0.5 flex-wrap mt-0.5">
                              <span className="font-semibold text-primary-700 truncate">
                                {viewMode === 'class' ? s.teacherName : `${s.className} · Sec ${s.section}`}
                              </span>
                              {s.room && (
                                <span className="inline-flex items-center gap-0.5 text-slate-400 whitespace-nowrap">
                                  <MapPin className="w-3 h-3 shrink-0" /> {s.room}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 font-mono text-[10.5px] font-bold">
                            P{idx + 1}
                          </span>
                          {canManageTimetable && (
                            <button
                              type="button"
                              onClick={() => handleDeleteSlot(s.id)}
                              title="Delete slot"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Right: Week Overview card */}
              <div className="lg:col-span-4">
                <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Week Overview</h3>
                      <p className="text-[11px] text-slate-400">Periods per school day</p>
                    </div>
                    <Calendar className="w-4 h-4 text-primary-600" />
                  </div>
                  <div className="space-y-2">
                    {DAYS.map((day) => {
                      const count = dayCounts[day] || 0;
                      const pct = Math.round((count / maxDayPeriods) * 100);
                      const isSel = selectedDay === day;
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => setSelectedDay(day)}
                          className={`w-full text-left p-2 rounded-xl transition-colors ${isSel ? 'bg-primary-50' : 'hover:bg-slate-50'}`}
                        >
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className={`font-semibold ${isSel ? 'text-primary-700' : 'text-slate-700'}`}>{day}</span>
                            <span className="font-mono font-bold text-slate-600">{count}</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${isSel ? 'bg-primary-600' : 'bg-primary-400/80'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-medium">Total this week</span>
                    <span className="font-bold text-slate-900 font-mono">{slots.length} periods</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── Detail Weekly Timetable Grid (shown in grid mode & always when printing) ── */}
          <div className={`print-sheet bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden text-xs ${layoutMode === 'daily' ? 'hidden print:block' : ''}`}>
            <div className="p-3.5 border-b border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{school?.schoolName || 'My School'} — Weekly Timetable ({targetTitle})</h3>
                <p className="text-[11px] text-slate-500">
                  Monday to Saturday · {viewMode === 'teacher' ? 'Faculty Schedule' : 'Class & Section Schedule'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleGridOrientation}
                  className="no-print px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-primary-300 hover:bg-primary-50 text-slate-700 hover:text-primary-700 text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors"
                  title={gridOrientation === 'periods-rows' ? 'Switch Days to Rows & Periods to Columns' : 'Switch Periods to Rows & Days to Columns'}
                >
                  <ArrowLeftRight className="w-3 h-3 text-primary-600" />
                  <span className="hidden sm:inline">{gridOrientation === 'periods-rows' ? 'Switch to Days Rows' : 'Switch to Periods Rows'}</span>
                  <span className="sm:hidden">Flip Grid</span>
                </button>
                <span className="text-[11px] font-semibold text-primary-700 bg-primary-50 px-2.5 py-1 rounded-full">{slots.length} Period(s)</span>
              </div>
            </div>

            <div className="overflow-x-auto thin-scroll">
              {gridOrientation === 'periods-rows' ? (
                <table className="w-full border-separate border-spacing-0 min-w-[780px]">
                  <thead>
                    <tr className="bg-slate-50 text-[10px] uppercase text-slate-500 tracking-wide">
                      <th className="py-2.5 px-3 text-left w-28 border-b border-r border-slate-200 sticky left-0 z-10 bg-slate-50 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                        Time Slot
                      </th>
                      {DAYS.map((day) => (
                        <th key={day} className="py-2.5 px-3 text-center border-b border-r border-slate-200 last:border-r-0">{day}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {slotsConfig.map((cfg, rIdx) => {
                      if (cfg.isBreak) {
                        return (
                          <tr key={rIdx} className="bg-amber-50/60">
                            <td className="py-2 px-3 font-mono font-semibold text-amber-800 border-b border-r border-slate-200 sticky left-0 z-10 bg-amber-50 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                              <div>{cfg.label || 'Break'}</div>
                              <div className="text-[10px] font-normal">{cfg.startTime} - {cfg.endTime}</div>
                            </td>
                            <td colSpan={6} className="py-2 px-3 text-center text-[11px] font-bold uppercase tracking-widest text-amber-700 border-b border-slate-200">
                              Recess / Break ({cfg.startTime} – {cfg.endTime})
                            </td>
                          </tr>
                        );
                      }
                      return (
                        <tr key={rIdx} className="hover:bg-slate-50/40">
                          <td className="py-2 px-3 border-b border-r border-slate-200 align-middle bg-slate-50 sticky left-0 z-10 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                            <div className="font-bold text-slate-800">{cfg.label}</div>
                            <div className="font-mono text-[10.5px] text-slate-500">{cfg.startTime} - {cfg.endTime}</div>
                          </td>
                          {DAYS.map((day) => (
                            <td key={day} className="p-1 border-b border-r border-slate-100 last:border-r-0 align-middle min-w-[115px]">
                              {renderSlotCell(day, cfg)}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="w-full border-separate border-spacing-0 min-w-[780px]">
                  <thead>
                    <tr className="bg-slate-50 text-[10px] uppercase text-slate-500 tracking-wide">
                      <th className="py-2.5 px-2.5 text-left w-24 border-b border-r border-slate-200 whitespace-nowrap sticky left-0 z-10 bg-slate-50 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                        Day
                      </th>
                      {slotsConfig.map((cfg, cIdx) => (
                        <th
                          key={cIdx}
                          className={`py-2 px-1.5 text-center border-b border-r border-slate-200 last:border-r-0 whitespace-nowrap ${
                            cfg.isBreak ? 'bg-amber-50/80 text-amber-800 w-[68px]' : ''
                          }`}
                        >
                          <div className="text-[10px]">{cfg.label || (cfg.isBreak ? 'Break' : `Period ${cIdx + 1}`)}</div>
                          <div className={`font-mono text-[9px] font-normal ${cfg.isBreak ? 'text-amber-700' : 'text-slate-400'}`}>
                            {cfg.startTime}–{cfg.endTime}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {DAYS.map((day, dayIdx) => (
                      <tr key={day} className="hover:bg-slate-50/40">
                        <td className="py-2 px-2.5 border-b border-r border-slate-200 font-bold text-slate-800 bg-slate-50 align-middle whitespace-nowrap sticky left-0 z-10 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">
                          {day}
                        </td>
                        {slotsConfig.map((cfg, cIdx) => {
                          if (cfg.isBreak) {
                            if (dayIdx > 0) return null;
                            return (
                              <td
                                key={cIdx}
                                rowSpan={DAYS.length}
                                className="p-1.5 border-b border-r border-slate-200 last:border-r-0 align-middle text-center bg-amber-50/60 text-amber-700 font-bold uppercase tracking-wider text-[10px] w-[68px]"
                              >
                                <div>Break</div>
                                <div className="font-mono text-[9px] font-normal mt-1 tracking-normal whitespace-nowrap">
                                  {cfg.startTime}
                                </div>
                                <div className="font-mono text-[9px] font-normal tracking-normal whitespace-nowrap">
                                  {cfg.endTime}
                                </div>
                              </td>
                            );
                          }
                          return (
                            <td key={cIdx} className="p-1 border-b border-r border-slate-100 last:border-r-0 align-middle min-w-[96px]">
                              {renderSlotCell(day, cfg)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Period Slot Modal */}
      <Modal open={modal} onClose={() => { setModal(false); setSlotError(''); setConflictDetails([]); }} title="Add Timetable Period Slot" maxWidth="max-w-md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSlotError('');
            setConflictDetails([]);
            if (usedSubjectIdsToday.has(form.subjectId)) {
              const subName = subjectMap[form.subjectId] || 'This subject';
              const msg = `"${subName}" is already scheduled for this class & section on ${form.day}. Please choose a different subject.`;
              setSlotError(msg);
              setConflictDetails([msg]);
              dispatch(pushToast({ type: 'error', message: msg }));
              return;
            }
            try {
              await createSlot(form).unwrap();
              dispatch(pushToast({ message: 'Period added to timetable.' }));
              setModal(false);
            } catch (err) {
              const msg = err?.data?.message || 'Schedule conflict detected.';
              setSlotError(msg);
              const conflicts = Array.isArray(err?.data?.conflicts) && err.data.conflicts.length
                ? err.data.conflicts
                : msg.split('. ').filter((s) => s.trim().length > 0);
              setConflictDetails(conflicts);
              dispatch(pushToast({ type: 'error', message: msg }));
            }
          }}
          className="space-y-3 text-xs"
        >
          {slotError && (
            <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl space-y-2">
              <div className="flex items-center gap-2 font-bold text-rose-900 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Scheduling Conflict</span>
              </div>
              {conflictDetails.length > 0 ? (
                <ul className="list-disc list-inside space-y-1 text-rose-800 text-[11px]">
                  {conflictDetails.map((detail, idx) => (
                    <li key={idx}>{detail}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-rose-800 text-[11px]">{slotError}</p>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Class</label>
              <select
                value={form.classId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  const nextCls = classes.find((c) => c.id === nextId);
                  const nextSec = nextCls?.sections?.[0] || 'A';
                  setSlotError('');
                  setConflictDetails([]);
                  setForm({
                    ...form,
                    classId: nextId,
                    section: nextSec,
                    subjectId: pickAvailableSubject(nextId, nextSec, form.day, form.subjectId),
                  });
                }}
                className="w-full px-2.5 py-2 border border-slate-200 rounded-xl bg-white"
              >
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Section</label>
              <select
                value={form.section}
                onChange={(e) => {
                  const nextSec = e.target.value;
                  setSlotError('');
                  setConflictDetails([]);
                  setForm({
                    ...form,
                    section: nextSec,
                    subjectId: pickAvailableSubject(form.classId, nextSec, form.day, form.subjectId),
                  });
                }}
                className="w-full px-2.5 py-2 border border-slate-200 rounded-xl bg-white"
              >
                {(formClassObj?.sections || ['A']).map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Day</label>
              <select
                value={form.day}
                onChange={(e) => {
                  const nextDay = e.target.value;
                  setSlotError('');
                  setConflictDetails([]);
                  setForm({
                    ...form,
                    day: nextDay,
                    subjectId: pickAvailableSubject(form.classId, form.section, nextDay, form.subjectId),
                  });
                }}
                className="w-full px-2.5 py-2 border border-slate-200 rounded-xl bg-white"
              >
                {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Room No</label>
              <input type="text" required placeholder="e.g. Room 9A" value={form.room} onChange={(e) => { setSlotError(''); setForm({ ...form, room: e.target.value }); }} className="w-full px-2.5 py-2 border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Start Time</label>
              <input type="time" required value={form.startTime} onChange={(e) => { setSlotError(''); setForm({ ...form, startTime: e.target.value }); }} className="w-full px-2.5 py-2 border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-500 uppercase tracking-wide mb-1">End Time</label>
              <input type="time" required value={form.endTime} onChange={(e) => { setSlotError(''); setForm({ ...form, endTime: e.target.value }); }} className="w-full px-2.5 py-2 border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Subject</label>
              <select value={form.subjectId} onChange={(e) => { setSlotError(''); setConflictDetails([]); setForm({ ...form, subjectId: e.target.value }); }} className="w-full px-2.5 py-2 border border-slate-200 rounded-xl bg-white">
                {subjects.map((s) => {
                  const alreadyUsed = usedSubjectIdsToday.has(s.id);
                  return (
                    <option key={s.id} value={s.id} disabled={alreadyUsed}>
                      {s.name}{alreadyUsed ? ` (Used ${form.day.slice(0, 3)})` : ''}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Teacher</label>
              <select value={form.teacherId} onChange={(e) => { setSlotError(''); setForm({ ...form, teacherId: e.target.value }); }} className="w-full px-2.5 py-2 border border-slate-200 rounded-xl bg-white">
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => { setModal(false); setSlotError(''); setConflictDetails([]); }} className="px-4 py-2 bg-slate-100 rounded-xl font-semibold cursor-pointer">Cancel</button>
            <button type="submit" disabled={usedSubjectIdsToday.has(form.subjectId)} className="px-4 py-2 bg-primary-600 text-white rounded-xl font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">Save Slot</button>
          </div>
        </form>
      </Modal>

      {/* Configure Time Slots Modal */}
      <Modal open={configModal} onClose={() => setConfigModal(false)} title="Configure Weekly Time Slots" maxWidth="max-w-lg">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await saveConfig({ slots: configDraft }).unwrap();
              dispatch(pushToast({ message: 'Weekly time slots updated.' }));
              setConfigModal(false);
            } catch (err) {
              dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to save slots.' }));
            }
          }}
          className="space-y-3 text-xs"
        >
          <div className="space-y-2 sm:max-h-64 sm:overflow-y-auto">
            {configDraft.map((row, idx) => (
              <div key={idx} className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                <input type="text" value={row.label} onChange={(e) => setConfigDraft((p) => p.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))} className="col-span-2 sm:col-span-4 px-2 py-1.5 border border-slate-200 rounded-lg bg-white" placeholder="Label" />
                <input type="time" value={row.startTime} onChange={(e) => setConfigDraft((p) => p.map((x, i) => (i === idx ? { ...x, startTime: e.target.value } : x)))} className="col-span-1 sm:col-span-3 px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                <input type="time" value={row.endTime} onChange={(e) => setConfigDraft((p) => p.map((x, i) => (i === idx ? { ...x, endTime: e.target.value } : x)))} className="col-span-1 sm:col-span-3 px-2 py-1.5 border border-slate-200 rounded-lg bg-white" />
                <label className="col-span-1 flex items-center sm:justify-center gap-1 text-[11px] sm:text-[10px]" title="Break?">
                  <input type="checkbox" checked={row.isBreak} onChange={(e) => setConfigDraft((p) => p.map((x, i) => (i === idx ? { ...x, isBreak: e.target.checked } : x)))} className="accent-amber-500" />
                  <span className="sm:hidden text-slate-600">Break</span>
                </label>
                <button type="button" onClick={() => setConfigDraft((p) => p.filter((_, i) => i !== idx))} aria-label="Remove time slot" className="col-span-1 text-right sm:text-center text-rose-600 font-bold cursor-pointer">×</button>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setConfigDraft((p) => [...p, { label: `Period ${p.length + 1}`, startTime: '13:00', endTime: '13:45', isBreak: false }])}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-xl font-semibold"
            >
              + Add Row
            </button>
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfigModal(false)} className="px-4 py-2 bg-slate-100 rounded-xl font-semibold">Cancel</button>
              <button type="submit" disabled={savingConfig} className="px-4 py-2 bg-primary-600 text-white rounded-xl font-semibold">Save Structure</button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
