import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { AlertCircle, ArrowLeft, ArrowRight, Award, CheckCircle, ClipboardList, Clock, Edit, Eye, Lock, Printer, Save, Search, Trash2, Unlock, X } from 'lucide-react';
import {
  useGetExamsQuery, useGetExamResultsQuery, useSaveExamMarksMutation, useUnlockExamMarksMutation,
  usePublishExamMutation, useGetSettingsQuery, useGetSessionsQuery, useGetClassesQuery, useGetResultCardsQuery, useSaveResultCardMutation, useDeleteResultCardMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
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
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const { data: sessRes } = useGetSessionsQuery();
  const { data: clsRes, isLoading: loadingClasses } = useGetClassesQuery();
  const { data: exRes, isLoading: loadingExams } = useGetExamsQuery({ sessionId: sessionFilter });
  const classes = clsRes?.data || EMPTY;
  const allExams = exRes?.data || EMPTY;
  const selectedClassObj = classes.find((c) => c.id === selectedClassId) || null;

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
  }, [results, sectionFilter, search]);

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
    <div>
      <PageHeader
        title={isTeacher ? 'Subject Marks Upload' : 'Results & Report Cards (DMC)'}
        subtitle={
          selectedClassObj
            ? `${selectedClassObj.name} — ${isTeacher ? 'Upload exam marks for your assigned subjects' : 'Review subject-wise uploads, unlock expired teacher windows, and print DMCs'}`
            : 'Select a class to enter exam marks, publish results, and print report cards'
        }
        actions={
          selectedClassId ? (
            <button onClick={() => window.print()} className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5">
              <Printer className="w-4 h-4" /> Print Result Sheet
            </button>
          ) : null
        }
      />

      {!selectedClassId ? (
        /* ── Master List: All Classes ─────────────────────────────────────── */
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-4 mb-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs no-print">
            <SearchInput
              className="sm:col-span-2"
              placeholder="Search class name or section..."
              value={classSearch}
              onChange={setClassSearch}
            />
            <select value={sessionFilter} onChange={(e) => setSessionFilter(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="">All Sessions</option>
              {(sessRes?.data || []).map((s) => <option key={s.id} value={s.id}>Session {s.name}</option>)}
            </select>
          </div>

          {loadingClasses || loadingExams ? (
            <TableSkeleton rows={8} cols={5} />
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto thin-scroll">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase whitespace-nowrap">
                      <th className="py-3 px-4">Class Name</th>
                      <th className="py-3 px-4">Sections</th>
                      <th className="py-3 px-4 text-center">Total Students</th>
                      <th className="py-3 px-4 text-center">Published Exams</th>
                      <th className="py-3 px-4 text-right">Action</th>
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
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); openClassResults(cls.id); }}
                              className="font-semibold text-slate-900 group-hover:text-primary-700 group-hover:underline text-left"
                            >
                              {cls.name}
                            </button>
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
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5 text-xs no-print">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-slate-500">Students Appeared</div>
                <div className="text-xl font-bold text-slate-900 mt-1">{filteredResults.length}</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-slate-500">Class Pass Rate</div>
                <div className="text-xl font-bold text-emerald-700 mt-1">{passRate}%</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-slate-500">Highest Percentage</div>
                <div className="text-xl font-bold text-primary-700 mt-1">{topScore}%</div>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="text-slate-500">Result Status</div>
                <div className="mt-1.5 flex items-center gap-2">
                  <Badge label={detail.published ? 'Published' : 'Draft'} />
                  {hasAnyLockedMarks && <span className="text-[11px] font-semibold text-amber-700">1h Lock Active</span>}
                </div>
              </div>
            </div>
          )}

          {/* Back to Classes + Session, Exam Term, Section & Student Search Filters */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 mb-5 space-y-3 text-xs no-print">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleBackToClasses}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Classes
                </button>
                <div>
                  <div className="text-sm font-bold text-slate-900">{selectedClassObj?.name || 'Class'}</div>
                  <div className="text-[11px] text-slate-500">
                    {classExams.length} exam term(s) · {selectedClassObj?.studentCount ?? 0} enrolled student(s)
                  </div>
                </div>
              </div>

              {detail && (
                <div className="flex flex-wrap items-center gap-2">
                  {isPrincipalOrAdmin && hasAnyLockedMarks && (
                    <button
                      onClick={handleUnlockClick}
                      disabled={unlocking}
                      className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg inline-flex items-center gap-1.5"
                    >
                      <Unlock className="w-3.5 h-3.5" /> {unlocking ? 'Unlocking...' : 'Unlock Marks (1h)'}
                    </button>
                  )}
                  {canSaveAnyMarks && (
                    <button
                      disabled={saving}
                      onClick={handleSaveGridMarks}
                      className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg inline-flex items-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Marks'}
                    </button>
                  )}
                  {isPrincipalOrAdmin && (
                    <button onClick={() => publishExam({ id: detail.id, published: !detail.published })} className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-lg inline-flex items-center gap-1">
                      <CheckCircle className="w-3.5 h-3.5" /> {detail.published ? 'Unpublish' : 'Approve & Publish'}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <select value={sessionFilter} onChange={(e) => setSessionFilter(e.target.value)} className="px-3 py-2 border rounded-lg bg-white">
                <option value="">All Sessions</option>
                {(sessRes?.data || []).map((s) => <option key={s.id} value={s.id}>Session {s.name}</option>)}
              </select>
              <select value={examId} onChange={(e) => { setExamId(e.target.value); setSectionFilter(''); }} className="px-3 py-2 border rounded-lg font-semibold bg-white">
                {classExams.length === 0 && <option value="">No Exam Terms for This Class</option>}
                {classExams.map((e) => <option key={e.id} value={e.id}>{e.title} ({e.published ? 'Published' : 'Draft'})</option>)}
              </select>
              <select value={sectionFilter} onChange={(e) => setSectionFilter(e.target.value)} className="px-3 py-2 border rounded-lg bg-white">
                <option value="">All Sections</option>
                {sections.map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
              </select>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input type="text" placeholder={isTeacher ? 'Search student or Roll No...' : 'Search student, Roll No or Adm No...'} value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-8 pr-8 py-2 border rounded-lg" />
                {search && (<button type="button" onClick={() => setSearch('')} title="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"><X className="w-3.5 h-3.5" /></button>)}
              </div>
            </div>

            {isTeacher && detail && (
              <div className="text-[11px] text-slate-500">
                Only your assigned subjects are shown. Marks lock automatically 1 hour after first submission (afterwards Admin, Principal, or Office Staff can edit).
              </div>
            )}
          </div>

          {loadingExams || loadingResults ? (
            <TableSkeleton rows={6} cols={6} />
          ) : detail ? (
        <>
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto thin-scroll text-xs no-print">
          <div className="p-4 border-b flex items-center justify-between bg-slate-50/70">
            <div>
              <h3 className="text-sm font-bold text-slate-900">{school?.schoolName || 'My School'} — {detail.title} ({detail.className})</h3>
              <p className="text-[11px] text-slate-500">{formatPKDate(detail.startDate)} to {formatPKDate(detail.endDate)}</p>
            </div>
            <ClipboardList className="w-5 h-5 text-primary-600 no-print" />
          </div>
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50 border-b text-[11px] text-slate-500 uppercase whitespace-nowrap">
                <th className="py-2.5 px-2.5">Pos</th>
                <th className="py-2.5 px-2.5">Student</th>
                {visibleSubjects.map((s) => (
                  <th key={s.subjectId} className="py-2.5 px-2 text-center">
                    <div>{s.subjectName} ({s.maxMarks})</div>
                    {renderSubjectLockStatus(s.subjectId)}
                  </th>
                ))}
                {showConsolidatedCols && <th className="py-2.5 px-2.5 text-center">Attendance</th>}
                <th className="py-2.5 px-2.5 text-center">Total</th>
                <th className="py-2.5 px-2.5 text-center">%</th>
                <th className="py-2.5 px-2.5 text-center">Grade</th>
                <th className="py-2.5 px-2.5">DMC Status</th>
                {showConsolidatedCols && <th className="py-2.5 px-2.5 text-right no-print">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredResults.map((r) => (
                <tr key={r.studentId} className="hover:bg-slate-50">
                  <td className="py-2.5 px-2.5 font-bold text-primary-700 whitespace-nowrap">#{r.position}</td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap">
                    <div className="font-semibold text-slate-900">{r.studentName}</div>
                    <div className="text-[11px] text-slate-400 font-mono">{isTeacher ? `Roll #${r.rollNo ?? '—'} · Sec ${r.section}` : `${r.admissionNo} · Roll #${r.rollNo ?? '—'} · Sec ${r.section}`}</div>
                  </td>
                  {visibleSubjects.map((sub) => {
                    const s = r.subjectBreakdown.find((x) => x.subjectId === sub.subjectId) || { subjectId: sub.subjectId, maxMarks: sub.maxMarks };
                    const key = `${r.studentId}_${sub.subjectId}`;
                    const editable = canEditCell(r, sub.subjectId);
                    const isAbs = Boolean(absentMap[key]);
                    return (
                      <td key={sub.subjectId} className="py-2.5 px-2 text-center">
                        <div className="inline-flex flex-col items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={s.maxMarks}
                            disabled={!editable || isAbs}
                            placeholder={s.uploaded ? '' : '—'}
                            value={isAbs ? 0 : (marks[key] ?? '')}
                            onChange={(e) => setMarks({ ...marks, [key]: e.target.value })}
                            className="w-16 px-2 py-1 border rounded text-center disabled:bg-slate-100 disabled:text-slate-500"
                          />
                          {editable && (
                            <label className="inline-flex items-center gap-1 text-[10px] text-slate-500 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isAbs}
                                onChange={(e) => setAbsentMap({ ...absentMap, [key]: e.target.checked })}
                              />
                              Abs
                            </label>
                          )}
                          {!editable && s.isAbsent && <span className="text-[10px] font-semibold text-rose-600">Absent</span>}
                        </div>
                      </td>
                    );
                  })}
                  {showConsolidatedCols && (
                    <td className="py-2.5 px-2.5 text-center whitespace-nowrap text-[11px] font-semibold text-slate-600">
                      {r.attendance?.totalDays ? `${r.attendance.presentDays}/${r.attendance.totalDays} (${r.attendance.attendancePct}%)` : '—'}
                    </td>
                  )}
                  <td className="py-2.5 px-2.5 text-center font-bold whitespace-nowrap">{r.totalObtained}/{r.totalMax}</td>
                  <td className="py-2.5 px-2.5 text-center font-semibold whitespace-nowrap">{r.percentage}%</td>
                  <td className="py-2.5 px-2.5 text-center font-bold whitespace-nowrap">{r.grade}</td>
                  <td className="py-2.5 px-2.5 whitespace-nowrap"><Badge label={r.resultStatus} /></td>
                  {showConsolidatedCols && (
                    <td className="py-2.5 px-2.5 text-right whitespace-nowrap no-print">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {canStaffOrAdmin && (
                          <button onClick={() => openEditResultCard(r)} title="Edit Student Result Card" className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold inline-flex items-center gap-1">
                            <Edit className="w-3 h-3" /> Edit
                          </button>
                        )}
                        {(!isTeacher || r.isClassInchargeForSection) && (
                          <button onClick={() => setCard(r)} className="px-2.5 py-1 bg-primary-50 text-primary-700 hover:bg-primary-100 border border-primary-200 rounded-lg font-semibold inline-flex items-center gap-1">
                            <Award className="w-3.5 h-3.5" /> DMC
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {filteredResults.length === 0 && (
                <tr><td colSpan={visibleSubjects.length + 8} className="py-8 text-center text-slate-400">No students match your filter.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Dedicated Print-Only Whole Class Result Sheet (Roll No., Name, Father Name, Total Marks only) */}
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
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-400">
          No examination found for {selectedClassObj?.name || 'this class'} in the selected session.
        </div>
      )}
        </>
      )}

      {/* Printable Official Consolidated Report Card (DMC) Modal */}
      <Modal open={Boolean(card)} onClose={() => setCard(null)} title="Official Consolidated Result Card (DMC)" maxWidth="max-w-2xl" printable>
        {card && (
          <div className="space-y-4 text-xs">
            <div className="print-sheet border p-5 rounded-xl space-y-3">
              <div className="text-center border-b pb-3">
                <h4 className="font-bold text-base text-slate-900">{school?.schoolName || 'My School'}</h4>
                <p className="text-[11px] text-slate-500">{school?.address} · {school?.phone}</p>
                <div className="mt-1.5 inline-block px-3 py-0.5 bg-primary-600 text-white rounded text-[11px] font-semibold">
                  {detail?.title} — Detailed Marks Certificate (DMC)
                </div>
              </div>

              {!card.isComplete && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{card.dmcStatus}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-50 p-3 rounded-lg">
                <div>Student: <strong>{card.studentName}</strong></div>
                <div>Adm No: <strong className="font-mono">{card.admissionNo}</strong></div>
                <div>Father Name: <strong>{card.fatherName || '—'}</strong></div>
                <div>Class: <strong>{card.className} - Sec {card.section}</strong></div>
                <div>Position: <strong>#{card.position}</strong></div>
                <div>Attendance: <strong>{card.attendance?.totalDays ? `${card.attendance.presentDays} / ${card.attendance.totalDays} Days (${card.attendance.attendancePct}%)` : 'No Attendance Recorded'}</strong></div>
              </div>

              <div className="overflow-x-auto thin-scroll">
              <table className="w-full text-left border rounded-lg overflow-hidden">
                <thead>
                  <tr className="bg-slate-100 text-[11px] text-slate-600">
                    <th className="py-2 px-3">Subject</th>
                    <th className="py-2 px-3 text-center">Total Marks</th>
                    <th className="py-2 px-3 text-center">Obtained</th>
                    <th className="py-2 px-3 text-center">% / Grade</th>
                    <th className="py-2 px-3 text-right">Status / Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {card.subjectBreakdown.map((s) => {
                    const pct = s.maxMarks > 0 && s.uploaded && !s.isAbsent ? Math.round((s.obtainedMarks / s.maxMarks) * 100) : null;
                    return (
                      <tr key={s.subjectId}>
                        <td className="py-2 px-3 font-medium">{s.subjectName}</td>
                        <td className="py-2 px-3 text-center">{s.maxMarks}</td>
                        <td className="py-2 px-3 text-center font-bold">
                          {!s.uploaded ? '—' : s.isAbsent ? 'Absent' : s.obtainedMarks}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {pct !== null ? `${pct}%` : '—'}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {!s.uploaded ? (
                            <span className="text-amber-700 font-semibold">
                              Pending Upload (Subject Teacher: {s.teacherName || 'Unassigned'})
                            </span>
                          ) : s.isAbsent ? (
                            <span className="text-rose-700 font-semibold">Absent</span>
                          ) : (
                            <span className={s.isPass ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'}>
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

              <div className="p-3 bg-primary-50 border border-primary-100 rounded-lg flex flex-wrap justify-between gap-2 font-bold text-slate-900">
                <span>Total: {card.totalObtained}/{card.totalMax} ({card.percentage}%)</span>
                <span>Overall Grade: {card.grade} · Status: {card.dmcStatus}</span>
              </div>

              <div className="flex justify-between pt-6 text-[11px] text-slate-500">
                <span className="border-t border-slate-400 pt-1 px-4">Class Teacher</span>
                <span className="border-t border-slate-400 pt-1 px-4">Controller of Exams</span>
                <span className="border-t border-slate-400 pt-1 px-4">Principal Signature</span>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 no-print">
              {canStaffOrAdmin && card.subjectBreakdown && (
                <button onClick={() => openEditResultCard(card)} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold inline-flex items-center gap-1.5">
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
                className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg font-semibold inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5 text-primary-600" /> {savingCardRecord ? 'Saving...' : 'Save Result Card'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  try { await persistCardToSystem(card); } catch {}
                  window.print();
                }}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-semibold inline-flex items-center gap-1.5"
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
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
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
                      className="w-20 px-2.5 py-1.5 border rounded-lg text-center font-semibold disabled:bg-slate-100"
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingCard(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-semibold">
                {saving ? 'Saving...' : 'Save Result Card'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Saved Result Cards History */}
      <div className="mt-6 bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden no-print">
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Saved Result Cards History</h3>
            <p className="text-[11px] text-slate-500">
              Previously saved or printed Result Cards. Deleting a saved Result Card requires Principal password (Admin can delete directly); deleted cards are archived in Records &amp; Archive.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-primary-50 text-primary-700 border border-primary-200 text-xs font-semibold">
            {visibleSavedCards.length} Saved
          </span>
        </div>
        <div className="overflow-x-auto thin-scroll text-xs">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50 border-b text-[11px] text-slate-500 uppercase whitespace-nowrap">
                <th className="py-2 px-3">Saved At (PKT)</th>
                <th className="py-2 px-3">Exam</th>
                <th className="py-2 px-3">Student</th>
                <th className="py-2 px-3">Class &amp; Sec</th>
                <th className="py-2 px-3 text-center">Marks</th>
                <th className="py-2 px-3 text-center">Grade</th>
                <th className="py-2 px-3">Saved By</th>
                <th className="py-2 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleSavedCards.map((sc) => (
                <tr
                  key={sc.id}
                  onClick={() => sc.cardSnapshot && setCard(sc.cardSnapshot)}
                  className="hover:bg-emerald-50/50 cursor-pointer transition-colors"
                >
                  <td className="py-2 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">{sc.savedAt}</td>
                  <td className="py-2 px-3 font-semibold text-primary-700 whitespace-nowrap">{sc.examName}</td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <span className="font-semibold text-slate-900">{sc.studentName}</span>{' '}
                    <span className="font-mono text-[11px] text-slate-400">({sc.admissionNo})</span>
                  </td>
                  <td className="py-2 px-3 whitespace-nowrap">{sc.className}{sc.section ? ` - Sec ${sc.section}` : ''}</td>
                  <td className="py-2 px-3 text-center font-semibold whitespace-nowrap">{sc.totalObtained}/{sc.totalMax} ({sc.percentage}%)</td>
                  <td className="py-2 px-3 text-center whitespace-nowrap"><Badge label={sc.grade} tone={sc.resultStatus === 'Pass' ? 'emerald' : 'rose'} /></td>
                  <td className="py-2 px-3 whitespace-nowrap">{sc.savedBy} <span className="text-[11px] text-slate-400">({sc.savedByRole})</span></td>
                  <td className="py-2 px-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => sc.cardSnapshot && setCard(sc.cardSnapshot)}
                        title="View / Print Result Card"
                        className="p-1.5 text-primary-700 hover:bg-primary-50 rounded"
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
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded"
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
            className="w-full px-3 py-2 border rounded-lg"
          />
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setDeleteCardTarget(null)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
            <button type="submit" disabled={deletingCardRecord} className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold">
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
            className="w-full px-3 py-2 border rounded-lg"
          />
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setUnlockModal(false)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
            <button type="submit" disabled={unlocking} className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg font-semibold">
              {unlocking ? 'Unlocking...' : 'Unlock for 1h'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
