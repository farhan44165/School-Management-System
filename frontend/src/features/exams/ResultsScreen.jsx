import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  Edit,
  Eye,
  Lock,
  Printer,
  Save,
  SlidersHorizontal,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  useGetExamsQuery,
  useGetExamResultsQuery,
  useSaveExamMarksMutation,
  useUnlockExamMarksMutation,
  usePublishExamMutation,
  useGetSettingsQuery,
  useGetSessionsQuery,
  useGetClassesQuery,
  useGetResultCardsQuery,
  useSaveResultCardMutation,
  useDeleteResultCardMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import SearchInput from '../../components/ui/SearchInput.jsx';
import { TableSkeleton } from '../../components/ui/Skeleton.jsx';
import { formatPKDate } from '../../utils/pkHelpers.js';

const EMPTY = []; // stable reference so effects/memos don't re-run every render

export default function ResultsScreen() {
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isAdmin, isPrincipal, isPrincipalOrAdmin, isTeacher, isOfficeStaff } = useAuth();

  const [sessionFilter, setSessionFilter] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [classSearch, setClassSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [examId, setExamId] = useState(searchParams.get('examId') || '');
  const [sectionFilter, setSectionFilter] = useState('');
  const [search, setSearch] = useState('');
  const [marks, setMarks] = useState({});
  const [absentMap, setAbsentMap] = useState({});
  const [card, setCard] = useState(null);
  const [editingCard, setEditingCard] = useState(null);
  const [editMarks, setEditMarks] = useState({});
  const [editAbsent, setEditAbsent] = useState({});
  const [unlockModal, setUnlockModal] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [deleteCardTarget, setDeleteCardTarget] = useState(null);
  const [deleteCardPassword, setDeleteCardPassword] = useState('');
  const [expandedIds, setExpandedIds] = useState({});
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const { data: sessRes } = useGetSessionsQuery();
  const { data: clsRes, isLoading: loadingClasses } = useGetClassesQuery();
  const { data: exRes, isLoading: loadingExams } = useGetExamsQuery({ sessionId: sessionFilter });
  const sessions = sessRes?.data || EMPTY;
  const classes = clsRes?.data || EMPTY;
  const allExams = exRes?.data || EMPTY;
  const selectedClassObj = classes.find((c) => c.id === selectedClassId) || null;

  const activeSessionLabel = useMemo(() => {
    if (!sessionFilter) return 'All Sessions';
    const found = sessions.find((s) => s.id === sessionFilter);
    return found ? `Session ${found.name}` : 'Filtered Session';
  }, [sessionFilter, sessions]);

  const classExams = useMemo(
    () => (selectedClassId ? allExams.filter((e) => e.classId === selectedClassId) : EMPTY),
    [allExams, selectedClassId]
  );

  const paramExamId = searchParams.get('examId') || '';
  useEffect(() => {
    if (!paramExamId) return;
    const found = allExams.find((e) => e.id === paramExamId);
    if (found) {
      setSelectedClassId(found.classId);
      setExamId(found.id);
    }
  }, [paramExamId, allExams]);

  useEffect(() => {
    if (!selectedClassId) {
      if (examId && !paramExamId) setExamId('');
      return;
    }
    if (classExams.length > 0 && !classExams.some((e) => e.id === examId)) {
      setExamId(classExams[0].id);
    } else if (classExams.length === 0) {
      setExamId('');
    }
  }, [selectedClassId, classExams, examId, paramExamId]);

  const filteredClasses = useMemo(() => {
    const q = classSearch.toLowerCase().trim();
    if (!q) return classes;
    return classes.filter((c) =>
      (c.name || '').toLowerCase().includes(q) ||
      (c.sections || []).some((s) => s.toLowerCase().includes(q))
    );
  }, [classes, classSearch]);

  const examStatsByClass = useMemo(() => {
    const map = {};
    for (const ex of allExams) {
      if (!map[ex.classId]) map[ex.classId] = { total: 0, published: 0 };
      map[ex.classId].total += 1;
      if (ex.published) map[ex.classId].published += 1;
    }
    return map;
  }, [allExams]);

  const openClassResults = (cid) => {
    setSelectedClassId(cid);
    setSectionFilter('');
    setSearch('');
  };

  const handleBackToClasses = () => {
    setSelectedClassId('');
    setExamId('');
    setSectionFilter('');
    setSearch('');
    if (paramExamId) setSearchParams({}, { replace: true });
  };

  const { data: setRes } = useGetSettingsQuery();
  const { data: resData, isLoading: loadingResults } = useGetExamResultsQuery(examId, { skip: !examId });
  const [saveMarks, { isLoading: saving }] = useSaveExamMarksMutation();
  const [unlockMarks, { isLoading: unlocking }] = useUnlockExamMarksMutation();
  const [publishExam] = usePublishExamMutation();
  const { data: savedCardsRes } = useGetResultCardsQuery();
  const [saveResultCard, { isLoading: savingCardRecord }] = useSaveResultCardMutation();
  const [deleteResultCard, { isLoading: deletingCardRecord }] = useDeleteResultCardMutation();
  const savedResultCards = savedCardsRes?.data || EMPTY;
  const visibleSavedCards = useMemo(
    () => (selectedClassId ? savedResultCards.filter((sc) => sc.classId === selectedClassId) : savedResultCards),
    [savedResultCards, selectedClassId]
  );

  const overviewStats = useMemo(() => {
    const totalStudents = classes.reduce((sum, c) => sum + (c.studentCount ?? 0), 0);
    const published = allExams.filter((e) => e.published).length;
    return {
      classesCount: classes.length,
      totalStudents,
      published,
      savedCards: savedResultCards.length,
    };
  }, [classes, allExams, savedResultCards.length]);

  const persistCardToSystem = async (c) => {
    if (!c) return;
    await saveResultCard({
      examId: examId || c.examId || 'saved',
      examName: detail?.title || c.examName || 'Examination',
      studentId: c.studentId,
      studentName: c.studentName,
      admissionNo: c.admissionNo,
      fatherName: c.fatherName || '',
      classId: c.classId || detail?.classId || '',
      className: c.className || detail?.className || '',
      section: c.section || '',
      totalObtained: c.totalObtained,
      totalMax: c.totalMax,
      percentage: c.percentage,
      grade: c.grade,
      resultStatus: c.resultStatus || 'Pass',
      cardSnapshot: { ...c, examName: detail?.title || c.examName },
    }).unwrap();
  };

  const detail = resData?.data?.exam;
  const results = resData?.data?.results || EMPTY;
  const school = setRes?.data?.settings;

  useEffect(() => {
    const m = {};
    const ab = {};
    for (const r of results) {
      for (const s of r.subjectBreakdown) {
        m[`${r.studentId}_${s.subjectId}`] = s.uploaded ? s.obtainedMarks : '';
        ab[`${r.studentId}_${s.subjectId}`] = Boolean(s.isAbsent);
      }
    }
    setMarks(m);
    setAbsentMap(ab);
  }, [results]);

  const sections = useMemo(
    () => Array.from(new Set(results.map((r) => r.section).filter(Boolean))).sort(),
    [results]
  );

  const filteredResults = useMemo(() => {
    const q = search.toLowerCase().trim();
    return results.filter((r) => {
      if (sectionFilter && r.section !== sectionFilter) return false;
      if (q && !(r.studentName || '').toLowerCase().includes(q) && !String(r.rollNo || '').includes(q) && (isTeacher || !(r.admissionNo || '').toLowerCase().includes(q))) return false;
      return true;
    });
  }, [results, sectionFilter, search, isTeacher]);

  // For teachers, only display subjects assigned to them in the marks grid
  const visibleSubjects = useMemo(() => {
    if (!detail?.subjects) return [];
    if (!isTeacher) return detail.subjects;
    return detail.subjects.filter((sub) =>
      results.some((r) => {
        if (r.isClassInchargeForSection) return true;
        const sb = r.subjectBreakdown.find((x) => x.subjectId === sub.subjectId);
        return sb?.canTeacherEdit;
      })
    );
  }, [detail, isTeacher, results]);

  const canStaffOrAdmin = isPrincipalOrAdmin || isOfficeStaff;

  const isSubjectLocked = (sb) => {
    if (!sb || !sb.uploaded) return false;
    if (sb.lockExpired) return true;
    if (sb.lockExpiresAt && new Date(sb.lockExpiresAt).getTime() <= nowMs) return true;
    return false;
  };

  const hasAnyLockedMarks = useMemo(
    () => results.some((r) => r.subjectBreakdown.some((s) => isSubjectLocked(s))),
    [results, nowMs]
  );

  const canEditCell = (studentResult, subjectId) => {
    if (canStaffOrAdmin) return true;
    if (isTeacher) {
      if (detail?.published) return false;
      const sb = studentResult.subjectBreakdown.find((x) => x.subjectId === subjectId);
      if (!sb || !sb.canTeacherEdit) return false;
      if (isSubjectLocked(sb)) return false;
      return true;
    }
    return false;
  };

  const canSaveAnyMarks = useMemo(() => {
    if (canStaffOrAdmin) return true;
    if (isTeacher && !detail?.published) {
      return filteredResults.some((r) => visibleSubjects.some((s) => canEditCell(r, s.subjectId)));
    }
    return false;
  }, [canStaffOrAdmin, isTeacher, detail, filteredResults, visibleSubjects, nowMs]);

  const showConsolidatedCols = !isTeacher || filteredResults.some((r) => r.isClassInchargeForSection);
  const passCount = filteredResults.filter((r) => r.resultStatus === 'Pass').length;
  const passRate = filteredResults.length ? Math.round((passCount / filteredResults.length) * 100) : 0;
  const topScore = filteredResults.length ? Math.max(...filteredResults.map((r) => r.percentage)) : 0;

  const handleSaveGridMarks = async () => {
    if (!detail) return;
    const entries = [];
    for (const r of filteredResults) {
      for (const s of visibleSubjects) {
        if (!canEditCell(r, s.subjectId)) continue;
        const key = `${r.studentId}_${s.subjectId}`;
        const isAbs = Boolean(absentMap[key]);
        const raw = marks[key];
        if (!isAbs && (raw === '' || raw === undefined || raw === null)) continue;
        const num = isAbs ? 0 : Number(raw);
        if (Number.isNaN(num) || num < 0 || num > s.maxMarks) {
          dispatch(pushToast({
            type: 'error',
            message: `Invalid marks for ${r.studentName} in ${s.subjectName}. Must be 0 to ${s.maxMarks}.`,
          }));
          return;
        }
        entries.push({ studentId: r.studentId, subjectId: s.subjectId, obtainedMarks: num, isAbsent: isAbs });
      }
    }
    if (!entries.length) {
      dispatch(pushToast({ type: 'error', message: 'Enter at least one editable subject mark before saving.' }));
      return;
    }
    try {
      await saveMarks({ id: detail.id, entries }).unwrap();
      dispatch(pushToast({ message: 'Marks saved and grades recalculated.' }));
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not save marks.' }));
    }
  };

  const handleUnlockClick = async () => {
    if (!detail) return;
    if (isAdmin) {
      try {
        const res = await unlockMarks({ id: detail.id }).unwrap();
        dispatch(pushToast({ message: res?.message || 'Marks unlocked for 1 hour (60 minutes).' }));
      } catch (err) {
        dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to unlock marks.' }));
      }
    } else if (isPrincipal) {
      setUnlockPassword('');
      setUnlockModal(true);
    }
  };

  const handlePrincipalUnlockSubmit = async (e) => {
    e.preventDefault();
    if (!detail) return;
    try {
      const res = await unlockMarks({ id: detail.id, password: unlockPassword }).unwrap();
      dispatch(pushToast({ message: res?.message || 'Marks unlocked for 1 hour (60 minutes).' }));
      setUnlockModal(false);
      setUnlockPassword('');
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Incorrect Principal password.' }));
    }
  };

  const openEditResultCard = (studentResult) => {
    const map = {};
    const abs = {};
    for (const s of studentResult.subjectBreakdown) {
      map[s.subjectId] = s.uploaded ? s.obtainedMarks : 0;
      abs[s.subjectId] = Boolean(s.isAbsent);
    }
    setEditMarks(map);
    setEditAbsent(abs);
    setEditingCard(studentResult);
  };

  const handleSaveSingleCard = async (e) => {
    e.preventDefault();
    if (!editingCard || !detail) return;
    const entries = [];
    for (const s of editingCard.subjectBreakdown) {
      if (!canEditCell(editingCard, s.subjectId)) continue;
      const isAbs = Boolean(editAbsent[s.subjectId]);
      const val = isAbs ? 0 : Number(editMarks[s.subjectId] ?? 0);
      if (Number.isNaN(val) || val < 0 || val > s.maxMarks) {
        dispatch(pushToast({ type: 'error', message: `${s.subjectName} marks must be between 0 and ${s.maxMarks}.` }));
        return;
      }
      entries.push({ studentId: editingCard.studentId, subjectId: s.subjectId, obtainedMarks: val, isAbsent: isAbs });
    }
    try {
      await saveMarks({ id: detail.id, entries }).unwrap();
      dispatch(pushToast({ message: `Updated result card for ${editingCard.studentName}.` }));
      setEditingCard(null);
      setCard(null);
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to update marks.' }));
    }
  };

  const renderSubjectLockStatus = (subId) => {
    if (!isTeacher) return null;
    const sample = filteredResults
      .map((r) => r.subjectBreakdown.find((x) => x.subjectId === subId))
      .find((x) => x && x.uploaded);
    if (!sample) return <span className="text-[10px] font-medium text-slate-400 block mt-0.5">Not uploaded</span>;
    if (isSubjectLocked(sample)) {
      return (
        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded mt-0.5">
          <Lock className="w-2.5 h-2.5" /> Locked (&gt;1 hr)
        </span>
      );
    }
    let countdownText = `${sample.editableMinutesLeft ?? 60}m 00s`;
    if (sample.lockExpiresAt) {
      const secs = Math.max(0, Math.floor((new Date(sample.lockExpiresAt).getTime() - nowMs) / 1000));
      const m = Math.floor(secs / 60);
      const s = secs % 60;
      countdownText = `${m}m ${String(s).padStart(2, '0')}s`;
    }
    return (
      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded mt-0.5 tabular-nums">
        <Clock className="w-2.5 h-2.5" /> {countdownText} left
      </span>
    );
  };

  return (
    <div className="space-y-3">
      {/* Compact Header — Title + Contextual Actions */}
      <div className="flex items-center justify-between gap-2.5 no-print">
        <div className="flex items-center gap-2 min-w-0">
          {selectedClassId && (
            <button
              type="button"
              onClick={handleBackToClasses}
              aria-label="Back to classes"
              className="w-9 h-9 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 inline-flex items-center justify-center shrink-0 shadow-xs transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight truncate">
              {selectedClassObj ? selectedClassObj.name : isTeacher ? 'Subject Marks' : 'Results & DMCs'}
            </h1>
            <p className="text-[11px] text-slate-500 hidden sm:block truncate">
              {selectedClassObj
                ? isTeacher
                  ? 'Upload exam marks for your assigned subjects'
                  : 'Enter marks, publish results, and print report cards (DMCs)'
                : 'Select a class to enter exam marks, publish results, and print report cards'}
            </p>
          </div>
        </div>

        {selectedClassId && detail && (
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-3 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Print Result Sheet</span>
            <span className="sm:hidden">Print</span>
          </button>
        )}
      </div>

      {!selectedClassId ? (
        /* ── Master List: All Classes ─────────────────────────────────────── */
        <>
          {/* Balanced Teal Hero KPI Card */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a6560] via-[#0d8a8e] to-[#0a7a7e] text-white shadow-lg no-print">
            <div className="pointer-events-none absolute -top-16 -right-16 w-52 h-52 rounded-full bg-white/10 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-20 -left-16 w-56 h-56 rounded-full bg-teal-200/10 blur-3xl" />

            <div className="relative px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest uppercase text-white/65 truncate">
                  Results Overview · {activeSessionLabel}
                </p>
                <div className="flex items-baseline gap-2.5 mt-1.5">
                  <span className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums leading-none">
                    {overviewStats.published}
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-white/85 whitespace-nowrap">
                    published exam{overviewStats.published !== 1 ? 's' : ''}
                  </span>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 border border-white/20 text-[10px] sm:text-[11px] font-semibold text-white/95 whitespace-nowrap shrink-0">
                {overviewStats.savedCards} Saved DMC{overviewStats.savedCards !== 1 ? 's' : ''}
              </span>
            </div>

            <div className="relative mx-4 sm:mx-6 border-t border-white/10" />

            <div className="relative grid grid-cols-4 divide-x divide-white/10">
              <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-white/65 truncate">Classes</div>
                <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{overviewStats.classesCount}</div>
              </div>
              <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-sky-200 truncate">Students</div>
                <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{overviewStats.totalStudents}</div>
              </div>
              <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-200 truncate">Published</div>
                <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{overviewStats.published}</div>
              </div>
              <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-200 truncate">DMCs</div>
                <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{overviewStats.savedCards}</div>
              </div>
            </div>
          </div>

          {/* Clean Search + Collapsible Filters Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-2.5 sm:p-3 shadow-xs space-y-2.5 no-print">
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <SearchInput
                  value={classSearch}
                  onChange={setClassSearch}
                  placeholder="Search class name or section..."
                />
              </div>
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={showFilters}
                aria-label="Toggle filters"
                className={`h-[36px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                  showFilters || sessionFilter
                    ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filters</span>
              </button>
            </div>

            {showFilters && (
              <div className="pt-2.5 border-t border-slate-100">
                <div className="max-w-xs">
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Academic Session</label>
                  <select
                    aria-label="Academic Session"
                    value={sessionFilter}
                    onChange={(e) => setSessionFilter(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-medium bg-white"
                  >
                    <option value="">All Sessions</option>
                    {sessions.map((s) => (
                      <option key={s.id} value={s.id}>Session {s.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {loadingClasses || loadingExams ? (
            <TableSkeleton rows={8} cols={5} />
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
              {/* Mobile / Small Tablet — clean compact clickable rows, zero horizontal overflow */}
              <div className="md:hidden">
                <div className="px-3.5 py-2 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between text-[10px] font-semibold text-slate-400 uppercase tracking-wide">
                  <span>Class</span>
                  <span>Published</span>
                </div>
                <div className="divide-y divide-slate-100">
                  {filteredClasses.length === 0 ? (
                    <div className="px-4 py-10 text-center text-slate-400 text-xs">
                      No classes match your search.
                    </div>
                  ) : (
                    filteredClasses.map((cls) => {
                      const stats = examStatsByClass[cls.id] || { total: 0, published: 0 };
                      const badgeText = cls.name.replace(/^Class\s+/i, '').slice(0, 2).toUpperCase();
                      return (
                        <button
                          key={cls.id}
                          type="button"
                          onClick={() => openClassResults(cls.id)}
                          className="w-full px-3.5 py-3 flex items-center gap-3 text-left hover:bg-slate-50 active:bg-slate-100/70 transition-colors"
                        >
                          <div className="w-9 h-9 rounded-xl bg-primary-50 border border-primary-100 text-primary-700 font-bold text-[11px] flex items-center justify-center shrink-0">
                            {badgeText}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-[13.5px] font-semibold text-slate-900 truncate leading-tight">
                              {cls.name}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5 leading-tight">
                              {(cls.sections || ['A']).map((s) => `Sec ${s}`).join(' · ')} · {cls.studentCount ?? 0} students
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {stats.published > 0 ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[10.5px] whitespace-nowrap">
                                {stats.published} Pub
                              </span>
                            ) : stats.total > 0 ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold text-[10.5px] whitespace-nowrap">
                                {stats.total} Draft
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
                      <th className="py-2.5 px-4">Class Name</th>
                      <th className="py-2.5 px-4">Sections</th>
                      <th className="py-2.5 px-4 text-center">Total Students</th>
                      <th className="py-2.5 px-4 text-center">Published Exams</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredClasses.map((cls) => {
                      const stats = examStatsByClass[cls.id] || { total: 0, published: 0 };
                      return (
                        <tr
                          key={cls.id}
                          onClick={() => openClassResults(cls.id)}
                          className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                        >
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="font-semibold text-slate-900 group-hover:text-primary-700 group-hover:underline">
                              {cls.name}
                            </span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex flex-wrap gap-1.5">
                              {(cls.sections || ['A']).map((sec) => (
                                <span key={sec} className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium text-[11px]">
                                  Sec {sec}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center font-semibold text-slate-800 whitespace-nowrap">
                            {cls.studentCount ?? 0}
                          </td>
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            {stats.published > 0 ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold text-[11px]">
                                {stats.published} Published
                                {stats.total > stats.published && (
                                  <span className="text-slate-500 font-normal">/ {stats.total} Total</span>
                                )}
                              </span>
                            ) : stats.total > 0 ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold text-[11px]">
                                0 Published ({stats.total} Draft)
                              </span>
                            ) : (
                              <span className="text-slate-400">0 Published</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 text-primary-700 font-semibold group-hover:underline">
                              Open Results <ArrowRight className="w-3.5 h-3.5" />
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredClasses.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">
                          No classes match your search.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : (
        /* ── Class Detail View: Marks Entry & DMCs ────────────────────────── */
        <>
          {detail && (
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a6560] via-[#0d8a8e] to-[#0a7a7e] text-white shadow-lg no-print">
              <div className="pointer-events-none absolute -top-16 -right-16 w-52 h-52 rounded-full bg-white/10 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-20 -left-16 w-56 h-56 rounded-full bg-teal-200/10 blur-3xl" />

              <div className="relative px-4 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest uppercase text-white/65 truncate">
                    {detail.title} · {detail.className}
                  </p>
                  <div className="flex items-baseline gap-2.5 mt-1.5">
                    <span className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums leading-none">
                      {passRate}%
                    </span>
                    <span className="text-xs sm:text-sm font-semibold text-white/85 whitespace-nowrap">
                      class pass rate
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {hasAnyLockedMarks && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-400/25 border border-amber-300/40 text-[10px] font-bold text-amber-100 whitespace-nowrap">
                      <Lock className="w-3 h-3" /> 1h Lock
                    </span>
                  )}
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/15 border border-white/20 text-[10px] sm:text-[11px] font-semibold text-white/95 whitespace-nowrap">
                    {detail.published ? 'Published' : 'Draft'}
                  </span>
                </div>
              </div>

              <div className="relative mx-4 sm:mx-6 border-t border-white/10" />

              <div className="relative grid grid-cols-4 divide-x divide-white/10">
                <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-white/65 truncate">Students</div>
                  <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{filteredResults.length}</div>
                </div>
                <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-200 truncate">Passed</div>
                  <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{passCount}</div>
                </div>
                <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-200 truncate">Top Score</div>
                  <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{topScore}%</div>
                </div>
                <div className="px-3 py-3 sm:px-6 sm:py-3.5 flex flex-col justify-center min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-sky-200 truncate">Papers</div>
                  <div className="text-lg sm:text-xl font-bold tabular-nums leading-tight mt-0.5">{visibleSubjects.length}</div>
                </div>
              </div>
            </div>
          )}

          {/* Clean Search + Collapsible Filters Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-2.5 sm:p-3 shadow-xs space-y-2.5 no-print">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex-1 min-w-[160px]">
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder={isTeacher ? 'Search student or Roll No...' : 'Search student, roll, adm no...'}
                />
              </div>
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={showFilters}
                aria-label="Toggle filters"
                className={`h-[36px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                  showFilters || sectionFilter || sessionFilter
                    ? 'bg-primary-600 text-white border-primary-600 shadow-xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filters</span>
              </button>

              {detail && (
                <div className="hidden sm:flex items-center gap-1.5 shrink-0">
                  {isPrincipalOrAdmin && hasAnyLockedMarks && (
                    <button
                      type="button"
                      onClick={handleUnlockClick}
                      disabled={unlocking}
                      className="h-[36px] px-3 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-xl text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Unlock className="w-3.5 h-3.5" /> {unlocking ? 'Unlocking...' : 'Unlock (1h)'}
                    </button>
                  )}
                  {canSaveAnyMarks && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleSaveGridMarks}
                      className="h-[36px] px-3.5 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-xl text-xs inline-flex items-center gap-1.5 shadow-xs whitespace-nowrap"
                    >
                      <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Marks'}
                    </button>
                  )}
                  {isPrincipalOrAdmin && (
                    <button
                      type="button"
                      onClick={() => publishExam({ id: detail.id, published: !detail.published })}
                      className="h-[36px] px-3 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-xl text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <CheckCircle className="w-3.5 h-3.5" /> {detail.published ? 'Unpublish' : 'Publish'}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Mobile action buttons row */}
            {detail && (canSaveAnyMarks || isPrincipalOrAdmin) && (
              <div className="flex flex-wrap sm:hidden gap-2">
                {canSaveAnyMarks && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveGridMarks}
                    className="flex-1 h-9 px-3 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-xl text-xs inline-flex items-center justify-center gap-1.5 shadow-xs whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Marks'}
                  </button>
                )}
                {isPrincipalOrAdmin && (
                  <button
                    type="button"
                    onClick={() => publishExam({ id: detail.id, published: !detail.published })}
                    className="flex-1 h-9 px-3 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-xl text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <CheckCircle className="w-3.5 h-3.5" /> {detail.published ? 'Unpublish' : 'Publish'}
                  </button>
                )}
                {isPrincipalOrAdmin && hasAnyLockedMarks && (
                  <button
                    type="button"
                    onClick={handleUnlockClick}
                    disabled={unlocking}
                    className="w-full h-9 px-3 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-xl text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Unlock className="w-3.5 h-3.5" /> {unlocking ? 'Unlocking...' : 'Unlock Marks (1h)'}
                  </button>
                )}
              </div>
            )}

            {/* Expandable Filters panel */}
            {showFilters && (
              <div className="pt-2.5 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Session</label>
                  <select
                    value={sessionFilter}
                    onChange={(e) => setSessionFilter(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-medium bg-white"
                  >
                    <option value="">All Sessions</option>
                    {sessions.map((s) => <option key={s.id} value={s.id}>Session {s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Exam Term</label>
                  <select
                    value={examId}
                    onChange={(e) => { setExamId(e.target.value); setSectionFilter(''); }}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-semibold bg-white"
                  >
                    {classExams.length === 0 && <option value="">No Exam Terms</option>}
                    {classExams.map((e) => <option key={e.id} value={e.id}>{e.title} ({e.published ? 'Published' : 'Draft'})</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">Section</label>
                  <select
                    value={sectionFilter}
                    onChange={(e) => setSectionFilter(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-xl text-xs font-medium bg-white"
                  >
                    <option value="">All Sections</option>
                    {sections.map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
                  </select>
                </div>
              </div>
            )}

            {isTeacher && detail && (
              <div className="text-[11px] text-slate-500">
                Only your assigned subjects are shown. Marks lock automatically 1 hour after first submission.
              </div>
            )}
          </div>

          {loadingExams || loadingResults ? (
            <TableSkeleton rows={6} cols={6} />
          ) : detail ? (
            <>
              <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden text-xs no-print">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      {detail.title} · {detail.className}
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      <span className="font-mono whitespace-nowrap">{formatPKDate(detail.startDate)}</span>
                      {' – '}
                      <span className="font-mono whitespace-nowrap">{formatPKDate(detail.endDate)}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 md:hidden">
                    <button
                      type="button"
                      onClick={() => {
                        const allExpanded = filteredResults.length > 0 && filteredResults.every((r) => expandedIds[r.studentId]);
                        if (allExpanded) {
                          setExpandedIds({});
                        } else {
                          const next = {};
                          for (const r of filteredResults) next[r.studentId] = true;
                          setExpandedIds(next);
                        }
                      }}
                      className="h-7 px-2.5 rounded-lg bg-white border border-slate-200 text-[10.5px] font-semibold text-slate-600 hover:bg-slate-50 whitespace-nowrap"
                    >
                      {filteredResults.length > 0 && filteredResults.every((r) => expandedIds[r.studentId]) ? 'Collapse' : 'Expand All'}
                    </button>
                  </div>
                </div>

                {/* Mobile Expandable Student Marks Cards — Zero Horizontal Scroll */}
                <div className="md:hidden divide-y divide-slate-100">
                  {filteredResults.length === 0 ? (
                    <div className="py-10 px-4 text-center text-slate-400">No students match your filter.</div>
                  ) : (
                    filteredResults.map((r) => {
                      const isExpanded = Boolean(expandedIds[r.studentId]);
                      const hasUploaded = r.subjectBreakdown.some((x) => x.uploaded);
                      return (
                        <div key={r.studentId} className={isExpanded ? 'bg-slate-50/40' : 'bg-white'}>
                          <button
                            type="button"
                            onClick={() => setExpandedIds((prev) => ({ ...prev, [r.studentId]: !prev[r.studentId] }))}
                            className="w-full px-3.5 py-3 flex items-center gap-2.5 text-left active:bg-slate-50 transition-colors"
                          >
                            <span className="w-8 h-8 rounded-xl bg-primary-50 border border-primary-100 text-primary-700 font-bold text-[11px] flex items-center justify-center shrink-0 tabular-nums">
                              {r.position ? `#${r.position}` : '—'}
                            </span>
                            <div className="flex-1 min-w-0">
                              <div className="text-[13.5px] font-semibold text-slate-900 truncate leading-tight">
                                {r.studentName}
                              </div>
                              <div className="text-[10.5px] text-slate-400 font-mono truncate mt-0.5 leading-tight">
                                {isTeacher ? `Roll #${r.rollNo ?? '—'} · Sec ${r.section}` : `Roll #${r.rollNo ?? '—'} · Sec ${r.section} · ${r.admissionNo}`}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {hasUploaded ? (
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold tabular-nums whitespace-nowrap border ${
                                    r.resultStatus === 'Pass'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-rose-50 text-rose-700 border-rose-200'
                                  }`}
                                >
                                  {r.percentage}% · {r.grade}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-400 text-[10.5px] font-medium whitespace-nowrap">
                                  Pending
                                </span>
                              )}
                              <ChevronDown
                                className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                              />
                            </div>
                          </button>

                          {isExpanded && (
                            <div className="px-3.5 pb-3.5 pt-1 space-y-2.5">
                              {/* 2-col subject marks grid */}
                              <div className="grid grid-cols-2 gap-2">
                                {visibleSubjects.map((sub) => {
                                  const s = r.subjectBreakdown.find((x) => x.subjectId === sub.subjectId) || { subjectId: sub.subjectId, maxMarks: sub.maxMarks };
                                  const key = `${r.studentId}_${sub.subjectId}`;
                                  const editable = canEditCell(r, sub.subjectId);
                                  const isAbs = Boolean(absentMap[key]);
                                  return (
                                    <div key={sub.subjectId} className="bg-white border border-slate-200 rounded-xl p-2 space-y-1.5">
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="text-[11px] font-semibold text-slate-800 truncate" title={sub.subjectName}>
                                          {sub.subjectName}
                                        </span>
                                        <span className="text-[9.5px] font-mono text-slate-400 shrink-0">/{s.maxMarks}</span>
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          type="number"
                                          min={0}
                                          max={s.maxMarks}
                                          disabled={!editable || isAbs}
                                          placeholder={s.uploaded ? '' : '—'}
                                          value={isAbs ? 0 : (marks[key] ?? '')}
                                          onChange={(e) => setMarks({ ...marks, [key]: e.target.value })}
                                          className="flex-1 min-w-0 px-2 py-1 border border-slate-200 rounded-lg text-center text-xs font-bold tabular-nums disabled:bg-slate-100 disabled:text-slate-400"
                                        />
                                        {editable ? (
                                          <label className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 cursor-pointer shrink-0">
                                            <input
                                              type="checkbox"
                                              checked={isAbs}
                                              onChange={(e) => setAbsentMap({ ...absentMap, [key]: e.target.checked })}
                                              className="accent-sky-600"
                                            />
                                            Leave
                                          </label>
                                        ) : s.isAbsent ? (
                                          <span className="text-[10px] font-semibold text-sky-700 shrink-0">Leave</span>
                                        ) : null}
                                      </div>
                                      {renderSubjectLockStatus(sub.subjectId)}
                                    </div>
                                  );
                                })}
                              </div>

                              {/* Summary + Actions footer */}
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                                <div className="flex items-center gap-2 text-[11px]">
                                  <span className="font-bold text-slate-800 tabular-nums">
                                    Total: {r.totalObtained}/{r.totalMax}
                                  </span>
                                </div>
                                {showConsolidatedCols && (
                                  <div className="flex items-center gap-1.5">
                                    {canStaffOrAdmin && (
                                      <button
                                        type="button"
                                        onClick={() => openEditResultCard(r)}
                                        className="h-7 px-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                                      >
                                        <Edit className="w-3 h-3" /> Edit
                                      </button>
                                    )}
                                    {(!isTeacher || r.isClassInchargeForSection) && (
                                      <button
                                        type="button"
                                        onClick={() => setCard(r)}
                                        className="h-7 px-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                                      >
                                        <Award className="w-3 h-3" /> DMC
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Desktop Table — compact columns, zero overlap, no attendance column */}
                <div className="hidden md:block overflow-x-auto thin-scroll">
                  <table className="w-full text-left border-separate border-spacing-0">
                    <thead>
                      <tr className="bg-slate-50 text-[10px] text-slate-500 uppercase tracking-wide">
                        <th className="py-2.5 pl-3 pr-2 min-w-[180px] sticky left-0 z-20 bg-slate-50 border-b border-slate-200 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.06)]">
                          Student
                        </th>
                        {visibleSubjects.map((s) => (
                          <th key={s.subjectId} className="py-2 px-2 text-center leading-tight min-w-[78px] border-b border-slate-200 bg-slate-50">
                            <div className="mx-auto">{s.subjectName}</div>
                            <div className="text-[9px] font-mono text-slate-400 font-normal mt-0.5">/{s.maxMarks}</div>
                            {renderSubjectLockStatus(s.subjectId)}
                          </th>
                        ))}
                        <th className="py-2.5 px-2 text-center whitespace-nowrap border-b border-slate-200 bg-slate-50">Result</th>
                        {showConsolidatedCols && (
                          <th className="py-2.5 pl-2 pr-3 text-right whitespace-nowrap no-print sticky right-0 z-20 bg-slate-50 border-b border-slate-200 shadow-[-2px_0_6px_-2px_rgba(0,0,0,0.06)]">
                            Actions
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredResults.map((r) => (
                        <tr key={r.studentId} className="group bg-white hover:bg-slate-50 transition-colors">
                          <td className="py-2 pl-3 pr-2 sticky left-0 z-10 bg-white group-hover:bg-slate-50 border-b border-slate-100 shadow-[2px_0_6px_-2px_rgba(0,0,0,0.06)]">
                            <div className="flex items-center gap-2">
                              <span className="w-7 text-[11px] font-bold text-primary-700 tabular-nums shrink-0">
                                {r.position ? `#${r.position}` : <span className="text-slate-300 font-normal">—</span>}
                              </span>
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 truncate max-w-[145px]" title={r.studentName}>
                                  {r.studentName}
                                </div>
                                <div className="text-[10.5px] text-slate-400 font-mono whitespace-nowrap">
                                  {`Roll #${r.rollNo ?? '—'} · Sec ${r.section}`}
                                </div>
                              </div>
                            </div>
                          </td>
                          {visibleSubjects.map((sub) => {
                            const s = r.subjectBreakdown.find((x) => x.subjectId === sub.subjectId) || { subjectId: sub.subjectId, maxMarks: sub.maxMarks };
                            const key = `${r.studentId}_${sub.subjectId}`;
                            const editable = canEditCell(r, sub.subjectId);
                            const isAbs = Boolean(absentMap[key]);
                            return (
                              <td key={sub.subjectId} className="py-2 px-2 text-center border-b border-slate-100">
                                <div className="inline-flex flex-col items-center gap-0.5">
                                  <input
                                    type="number"
                                    min={0}
                                    max={s.maxMarks}
                                    disabled={!editable || isAbs}
                                    placeholder={s.uploaded ? '' : '—'}
                                    value={isAbs ? '' : (marks[key] ?? '')}
                                    onChange={(e) => setMarks({ ...marks, [key]: e.target.value })}
                                    className="w-12 px-1 py-1 border border-slate-200 rounded-lg text-center text-[11.5px] font-semibold tabular-nums disabled:bg-slate-100 disabled:text-slate-400"
                                  />
                                  {editable && (
                                    <label className="inline-flex items-center gap-0.5 text-[9.5px] text-slate-400 hover:text-sky-700 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={isAbs}
                                        onChange={(e) => setAbsentMap({ ...absentMap, [key]: e.target.checked })}
                                        className="w-3 h-3 accent-sky-600"
                                      />
                                      Leave
                                    </label>
                                  )}
                                  {!editable && s.isAbsent && <span className="text-[9.5px] font-semibold text-sky-700">Leave</span>}
                                </div>
                              </td>
                            );
                          })}
                          <td className="py-2 px-2 text-center whitespace-nowrap border-b border-slate-100">
                            {r.subjectBreakdown.some((s) => s.uploaded) ? (
                              <>
                                <div className="font-bold text-slate-900 text-[11.5px] tabular-nums leading-tight">
                                  {r.totalObtained}/{r.totalMax}
                                </div>
                                <div className="inline-flex items-center gap-1 mt-0.5">
                                  <span className="text-[10px] font-semibold text-slate-500 tabular-nums">{r.percentage}%</span>
                                  <span
                                    className={`px-1.5 py-0.2 rounded text-[9.5px] font-bold ${
                                      r.resultStatus === 'Pass'
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-rose-50 text-rose-700'
                                    }`}
                                  >
                                    {r.grade}
                                  </span>
                                </div>
                              </>
                            ) : (
                              <span className="text-[10.5px] font-medium text-slate-400">Pending</span>
                            )}
                          </td>
                          {showConsolidatedCols && (
                            <td className="py-2 pl-2 pr-3 text-right whitespace-nowrap no-print sticky right-0 z-10 bg-white group-hover:bg-slate-50 border-b border-slate-100 shadow-[-2px_0_6px_-2px_rgba(0,0,0,0.06)]">
                              <div className="inline-flex items-center justify-end gap-1">
                                {canStaffOrAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => openEditResultCard(r)}
                                    title="Edit Student Result Card"
                                    aria-label="Edit Marks"
                                    className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition-colors"
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {(!isTeacher || r.isClassInchargeForSection) && (
                                  <button
                                    type="button"
                                    onClick={() => setCard(r)}
                                    className="px-2 py-1 bg-primary-50 text-primary-700 hover:bg-primary-100 border border-primary-200 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                                  >
                                    <Award className="w-3 h-3" /> DMC
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                      {filteredResults.length === 0 && (
                        <tr><td colSpan={visibleSubjects.length + 3} className="py-8 text-center text-slate-400">No students match your filter.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Dedicated Print-Only Whole Class Result Sheet */}
              <div className={card ? 'hidden' : 'hidden print:block bg-white text-slate-900 p-4 text-xs'}>
                <div className="text-center border-b-2 border-slate-300 pb-3 mb-4">
                  {school?.logoUrl && (
                    <img src={school.logoUrl} alt={school.schoolName} className="w-12 h-12 rounded-xl object-cover mx-auto mb-1.5 border border-slate-200" />
                  )}
                  <h2 className="text-lg font-bold uppercase tracking-wide text-slate-900">{school?.schoolName || 'My School'}</h2>
                  {school?.address && <p className="text-[11px] text-slate-600">{school.address}{school?.phone ? ` · ${school.phone}` : ''}</p>}
                  <p className="text-sm font-bold text-slate-800 mt-1.5">
                    {detail.title} — {detail.className}{sectionFilter ? ` (Section ${sectionFilter})` : ''}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {formatPKDate(detail.startDate)} to {formatPKDate(detail.endDate)} · Class Result Sheet
                  </p>
                </div>

                <table className="w-full border-collapse border border-slate-400 text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 uppercase text-[11px]">
                      <th className="border border-slate-400 py-2 px-3 text-left">Roll No.</th>
                      <th className="border border-slate-400 py-2 px-3 text-left">Student Name</th>
                      <th className="border border-slate-400 py-2 px-3 text-left">Father Name</th>
                      <th className="border border-slate-400 py-2 px-3 text-center">Total / Final Marks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredResults.map((r) => (
                      <tr key={r.studentId}>
                        <td className="border border-slate-300 py-2 px-3 font-mono font-semibold">{r.admissionNo}</td>
                        <td className="border border-slate-300 py-2 px-3 font-semibold">{r.studentName}</td>
                        <td className="border border-slate-300 py-2 px-3">{r.fatherName || '—'}</td>
                        <td className="border border-slate-300 py-2 px-3 text-center font-bold">{r.totalObtained} / {r.totalMax}</td>
                      </tr>
                    ))}
                    {filteredResults.length === 0 && (
                      <tr>
                        <td colSpan={4} className="border border-slate-300 py-6 text-center text-slate-500">No students found.</td>
                      </tr>
                    )}
                  </tbody>
                </table>

                <div className="flex justify-between pt-10 text-[11px] text-slate-600">
                  <span className="border-t border-slate-400 pt-1 px-6">Class Teacher Signature</span>
                  <span className="border-t border-slate-400 pt-1 px-6">Principal Signature</span>
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-400 shadow-xs">
              No examination found for {selectedClassObj?.name || 'this class'} in the selected session.
            </div>
          )}
        </>
      )}

      {/* Saved Result Cards History */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden no-print">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
          <div className="min-w-0">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">Saved Result Cards History</h3>
            <p className="text-[11px] text-slate-500 truncate">
              Previously saved or printed DMCs
            </p>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-primary-50 text-primary-700 border border-primary-200 text-[11px] font-semibold shrink-0">
            {visibleSavedCards.length} Saved
          </span>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-slate-100 text-xs">
          {visibleSavedCards.length === 0 ? (
            <div className="py-8 px-4 text-center text-slate-400">
              No Result Cards saved yet. Open any student DMC and click &quot;Save Result Card&quot;.
            </div>
          ) : (
            visibleSavedCards.map((sc) => (
              <div
                key={sc.id}
                onClick={() => sc.cardSnapshot && setCard(sc.cardSnapshot)}
                className="p-3.5 space-y-2 active:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 text-[13px] truncate">{sc.studentName}</div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {sc.examName} · {sc.className}{sc.section ? ` Sec ${sc.section}` : ''}
                    </div>
                  </div>
                  <Badge label={sc.grade} tone={sc.resultStatus === 'Pass' ? 'emerald' : 'rose'} />
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-slate-700 tabular-nums">
                    {sc.totalObtained}/{sc.totalMax} ({sc.percentage}%)
                  </span>
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => sc.cardSnapshot && setCard(sc.cardSnapshot)}
                      title="View / Print Result Card"
                      className="p-1.5 text-primary-700 hover:bg-primary-50 rounded-lg"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    {canStaffOrAdmin && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (isAdmin) {
                            try {
                              const res = await deleteResultCard({ id: sc.id, password: '' }).unwrap();
                              dispatch(pushToast({ message: res.message || 'Result Card moved to archive.' }));
                            } catch (err) {
                              dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Delete failed.' }));
                            }
                          } else {
                            setDeleteCardTarget(sc);
                            setDeleteCardPassword('');
                          }
                        }}
                        title={isAdmin ? 'Delete (Admin Direct)' : 'Delete (Requires Principal Password)'}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto thin-scroll text-xs">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] text-slate-500 uppercase tracking-wide whitespace-nowrap">
                <th className="py-2.5 px-3">Saved At (PKT)</th>
                <th className="py-2.5 px-3">Exam</th>
                <th className="py-2.5 px-3">Student</th>
                <th className="py-2.5 px-3">Class &amp; Sec</th>
                <th className="py-2.5 px-3 text-center">Marks</th>
                <th className="py-2.5 px-3 text-center">Grade</th>
                <th className="py-2.5 px-3">Saved By</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleSavedCards.map((sc) => (
                <tr
                  key={sc.id}
                  onClick={() => sc.cardSnapshot && setCard(sc.cardSnapshot)}
                  className="hover:bg-primary-50/40 cursor-pointer transition-colors"
                >
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">{sc.savedAt}</td>
                  <td className="py-2.5 px-3 font-semibold text-primary-700 whitespace-nowrap">{sc.examName}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className="font-semibold text-slate-900">{sc.studentName}</span>{' '}
                    <span className="font-mono text-[11px] text-slate-400">({sc.admissionNo})</span>
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">{sc.className}{sc.section ? ` - Sec ${sc.section}` : ''}</td>
                  <td className="py-2.5 px-3 text-center font-semibold whitespace-nowrap">{sc.totalObtained}/{sc.totalMax} ({sc.percentage}%)</td>
                  <td className="py-2.5 px-3 text-center whitespace-nowrap"><Badge label={sc.grade} tone={sc.resultStatus === 'Pass' ? 'emerald' : 'rose'} /></td>
                  <td className="py-2.5 px-3 whitespace-nowrap">{sc.savedBy} <span className="text-[11px] text-slate-400">({sc.savedByRole})</span></td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => sc.cardSnapshot && setCard(sc.cardSnapshot)}
                        title="View / Print Result Card"
                        className="p-1.5 text-primary-700 hover:bg-primary-50 rounded-lg"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {canStaffOrAdmin && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (isAdmin) {
                              try {
                                const res = await deleteResultCard({ id: sc.id, password: '' }).unwrap();
                                dispatch(pushToast({ message: res.message || 'Result Card moved to archive.' }));
                              } catch (err) {
                                dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Delete failed.' }));
                              }
                            } else {
                              setDeleteCardTarget(sc);
                              setDeleteCardPassword('');
                            }
                          }}
                          title={isAdmin ? 'Delete (Admin Direct)' : 'Delete (Requires Principal Password)'}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {visibleSavedCards.length === 0 && (
                <tr><td colSpan={8} className="py-8 text-center text-slate-400">No Result Cards saved yet. Open any student DMC and click &quot;Save Result Card&quot; or &quot;Print Report Card&quot;.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Printable Official Consolidated Report Card (DMC) Modal */}
      <Modal open={Boolean(card)} onClose={() => setCard(null)} title="Official Result Card (DMC)" maxWidth="max-w-2xl" printable>
        {card && (
          <div className="space-y-4 text-xs">
            <div className="print-sheet border border-slate-200 rounded-2xl overflow-hidden bg-white">
              {/* Top official accent bar */}
              <div className="h-1.5 bg-gradient-to-r from-[#0a6560] via-[#0d8a8e] to-[#0a6560]" />

              <div className="p-4 sm:p-6 space-y-4">
                {/* School Header */}
                <div className="text-center border-b border-slate-200 pb-3.5 space-y-1">
                  {school?.logoUrl && (
                    <img
                      src={school.logoUrl}
                      alt={school.schoolName}
                      className="w-12 h-12 rounded-xl object-cover mx-auto mb-1.5 border border-slate-200"
                    />
                  )}
                  <h4 className="font-black text-base sm:text-lg text-slate-900 tracking-tight uppercase leading-tight">
                    {school?.schoolName || 'My School'}
                  </h4>
                  {(school?.address || school?.phone) && (
                    <p className="text-[10.5px] sm:text-[11px] text-slate-500">
                      {[school?.address, school?.phone].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  <div className="pt-1.5 flex flex-col items-center gap-1">
                    <span className="inline-block px-3 py-0.5 rounded-full bg-primary-600 text-white text-[10px] font-bold uppercase tracking-wider">
                      Detailed Marks Certificate (DMC)
                    </span>
                    <div className="text-[11.5px] font-bold text-slate-700">
                      {detail?.title || card.examName}
                    </div>
                  </div>
                </div>

                {!card.isComplete && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-semibold flex items-center gap-2 text-[11px]">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{card.dmcStatus}</span>
                  </div>
                )}

                {/* Structured 2-col / 3-col Student Details Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 bg-slate-50 border border-slate-200/80 rounded-xl p-3 sm:p-3.5">
                  <div className="min-w-0">
                    <div className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-400">Student Name</div>
                    <div className="text-[12px] font-bold text-slate-900 truncate mt-0.5">{card.studentName}</div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-400">Adm No</div>
                    <div className="text-[12px] font-bold font-mono text-primary-700 truncate mt-0.5">{card.admissionNo}</div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-400">Father Name</div>
                    <div className="text-[12px] font-semibold text-slate-800 truncate mt-0.5">{card.fatherName || '—'}</div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-400">Class / Section</div>
                    <div className="text-[12px] font-semibold text-slate-800 truncate mt-0.5">
                      {card.className}{card.section ? ` · Sec ${card.section}` : ''}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-400">Position</div>
                    <div className="text-[12px] font-bold text-slate-900 mt-0.5">
                      {card.position ? `#${card.position}` : '—'}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[9.5px] font-semibold uppercase tracking-wide text-slate-400">Attendance</div>
                    <div className="text-[12px] font-semibold text-slate-800 truncate mt-0.5">
                      {card.attendance?.totalDays
                        ? `${card.attendance.presentDays}/${card.attendance.totalDays} (${card.attendance.attendancePct}%)`
                        : '—'}
                    </div>
                  </div>
                </div>

                {/* Zero-overflow Subject Marks Table */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wide text-slate-600">
                        <th className="py-2 px-2.5 sm:px-3">Subject</th>
                        <th className="py-2 px-1.5 sm:px-3 text-center">Max</th>
                        <th className="py-2 px-1.5 sm:px-3 text-center">Obt.</th>
                        <th className="py-2 px-1.5 sm:px-3 text-center">%</th>
                        <th className="py-2 px-2 sm:px-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-[11.5px]">
                      {card.subjectBreakdown.map((s) => {
                        const pct = s.maxMarks > 0 && s.uploaded && !s.isAbsent
                          ? Math.round((s.obtainedMarks / s.maxMarks) * 100)
                          : null;
                        return (
                          <tr key={s.subjectId} className="even:bg-slate-50/40">
                            <td className="py-2 px-2.5 sm:px-3 font-semibold text-slate-800">{s.subjectName}</td>
                            <td className="py-2 px-1.5 sm:px-3 text-center text-slate-500 tabular-nums">{s.maxMarks}</td>
                            <td className="py-2 px-1.5 sm:px-3 text-center font-bold text-slate-900 tabular-nums">
                              {!s.uploaded ? '—' : s.isAbsent ? 'Leave' : s.obtainedMarks}
                            </td>
                            <td className="py-2 px-1.5 sm:px-3 text-center text-slate-700 tabular-nums">
                              {pct !== null ? `${pct}%` : '—'}
                            </td>
                            <td className="py-2 px-2 sm:px-3 text-right whitespace-nowrap">
                              {!s.uploaded ? (
                                <span className="text-[10px] font-semibold text-amber-700">Pending</span>
                              ) : s.isAbsent ? (
                                <span className="inline-block px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 text-[10px] font-bold">Leave</span>
                              ) : (
                                <span
                                  className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                    s.isPass
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-rose-50 text-rose-700'
                                  }`}
                                >
                                  {s.isPass ? 'Pass' : 'Fail'}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* 4-Box Official Result Summary Strip */}
                <div className="grid grid-cols-4 divide-x divide-primary-200/70 bg-primary-50/80 border border-primary-200/80 rounded-xl overflow-hidden text-center">
                  <div className="py-2.5 px-1.5">
                    <div className="text-[9px] font-bold uppercase tracking-wide text-primary-700/80">Total</div>
                    <div className="text-xs sm:text-sm font-black text-slate-900 tabular-nums mt-0.5">
                      {card.totalObtained}/{card.totalMax}
                    </div>
                  </div>
                  <div className="py-2.5 px-1.5">
                    <div className="text-[9px] font-bold uppercase tracking-wide text-primary-700/80">Percent</div>
                    <div className="text-xs sm:text-sm font-black text-primary-800 tabular-nums mt-0.5">
                      {card.percentage}%
                    </div>
                  </div>
                  <div className="py-2.5 px-1.5">
                    <div className="text-[9px] font-bold uppercase tracking-wide text-primary-700/80">Grade</div>
                    <div className="text-xs sm:text-sm font-black text-slate-900 mt-0.5">
                      {card.grade}
                    </div>
                  </div>
                  <div className="py-2.5 px-1.5">
                    <div className="text-[9px] font-bold uppercase tracking-wide text-primary-700/80">Result</div>
                    <div
                      className={`text-xs sm:text-sm font-black mt-0.5 ${
                        card.resultStatus === 'Pass' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {card.resultStatus || card.dmcStatus}
                    </div>
                  </div>
                </div>

                {/* Clean 3-Column Signature Lines with real gaps */}
                <div className="grid grid-cols-3 gap-4 sm:gap-8 pt-10 text-center text-[10px] sm:text-[10.5px] font-semibold text-slate-600">
                  <div className="border-t border-slate-400 pt-1.5">Class Teacher</div>
                  <div className="border-t border-slate-400 pt-1.5">Exam Controller</div>
                  <div className="border-t border-slate-400 pt-1.5">Principal</div>
                </div>
              </div>
            </div>

            {/* Balanced Action Bar */}
            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 no-print">
              {canStaffOrAdmin && card.subjectBreakdown && (
                <button
                  type="button"
                  onClick={() => openEditResultCard(card)}
                  className="h-9 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Edit className="w-3.5 h-3.5" /> Edit Marks
                </button>
              )}
              <button
                type="button"
                disabled={savingCardRecord}
                onClick={async () => {
                  try {
                    await persistCardToSystem(card);
                    dispatch(pushToast({ message: `Saved Result Card for ${card.studentName}.` }));
                  } catch (err) {
                    dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not save Result Card.' }));
                  }
                }}
                className="h-9 px-3 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5 text-primary-600" /> {savingCardRecord ? 'Saving...' : 'Save Card'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  try { await persistCardToSystem(card); } catch {}
                  window.print();
                }}
                className="col-span-2 sm:col-span-1 h-9 px-4 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs"
              >
                <Printer className="w-3.5 h-3.5" /> Print Report Card
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Student Result Card Modal */}
      <Modal open={Boolean(editingCard)} onClose={() => setEditingCard(null)} title={`Edit Result Card — ${editingCard?.studentName || ''}`} maxWidth="max-w-md">
        {editingCard && (
          <form onSubmit={handleSaveSingleCard} className="space-y-3 text-xs">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <div className="font-bold text-slate-900">{editingCard.studentName} ({editingCard.admissionNo})</div>
              <div className="text-[11px] text-slate-500">{editingCard.className} - Section {editingCard.section} · {detail?.title}</div>
            </div>
            <div className="space-y-2">
              {editingCard.subjectBreakdown.map((s) => (
                <div key={s.subjectId} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2">
                  <div>
                    <div className="font-semibold text-slate-800">{s.subjectName}</div>
                    <div className="text-[11px] text-slate-400">Max: {s.maxMarks} · Passing: {s.passingMarks}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editAbsent[s.subjectId])}
                        onChange={(e) => setEditAbsent({ ...editAbsent, [s.subjectId]: e.target.checked })}
                      />
                      Absent
                    </label>
                    <input
                      type="number"
                      required={!editAbsent[s.subjectId]}
                      disabled={Boolean(editAbsent[s.subjectId])}
                      min={0}
                      max={s.maxMarks}
                      value={editAbsent[s.subjectId] ? 0 : (editMarks[s.subjectId] ?? 0)}
                      onChange={(e) => setEditMarks({ ...editMarks, [s.subjectId]: e.target.value })}
                      className="w-20 px-2.5 py-1.5 border border-slate-200 rounded-lg text-center font-semibold disabled:bg-slate-100"
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingCard(null)} className="px-4 py-2 bg-slate-100 rounded-xl font-semibold">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold">
                {saving ? 'Saving...' : 'Save Result Card'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Principal Password Modal for Deleting Saved Result Card */}
      <Modal open={Boolean(deleteCardTarget)} onClose={() => setDeleteCardTarget(null)} title="Principal Password Required to Delete Result Card" maxWidth="max-w-sm">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const res = await deleteResultCard({ id: deleteCardTarget.id, password: deleteCardPassword }).unwrap();
              dispatch(pushToast({ message: res.message || 'Result Card moved to Records Archive.' }));
              setDeleteCardTarget(null);
              setDeleteCardPassword('');
            } catch (err) {
              dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Incorrect Principal password.' }));
            }
          }}
          className="space-y-3 text-xs"
        >
          <p className="text-slate-600">
            Enter Principal password to delete the saved Result Card for <strong>{deleteCardTarget?.studentName}</strong> ({deleteCardTarget?.examName}). It will be archived in Records &amp; Archive.
          </p>
          <input
            type="password"
            required
            placeholder="Enter Principal Password"
            value={deleteCardPassword}
            onChange={(e) => setDeleteCardPassword(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 rounded-xl"
          />
          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-1">
            <button type="button" onClick={() => setDeleteCardTarget(null)} className="px-4 py-2 bg-slate-100 rounded-xl font-semibold">Cancel</button>
            <button type="submit" disabled={deletingCardRecord} className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold">
              {deletingCardRecord ? 'Deleting...' : 'Delete & Archive'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Principal Password Modal for Unlocking 1-Hour Teacher Lock */}
      <Modal open={unlockModal} onClose={() => setUnlockModal(false)} title="Verify Principal Password to Unlock Marks" maxWidth="max-w-sm">
        <form onSubmit={handlePrincipalUnlockSubmit} className="space-y-3 text-xs">
          <p className="text-slate-600">
            Unlocking will allow Subject Teachers to edit submitted marks for another 1 hour (60 minutes). Enter your Principal password to proceed.
          </p>
          <input
            type="password"
            required
            placeholder="Enter Principal Password"
            value={unlockPassword}
            onChange={(e) => setUnlockPassword(e.target.value)}
            className="w-full px-3 py-2 border border-slate-200 rounded-xl"
          />
          <div className="grid grid-cols-2 sm:flex sm:justify-end gap-2 pt-1">
            <button type="button" onClick={() => setUnlockModal(false)} className="px-4 py-2 bg-slate-100 rounded-xl font-semibold">Cancel</button>
            <button type="submit" disabled={unlocking} className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-semibold">
              {unlocking ? 'Unlocking...' : 'Unlock for 1h'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
