import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {
  AlertCircle, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Award, Calendar, CheckCircle,
  ClipboardList, Clock, Edit2, MapPin, Plus, Printer, Trash2,
} from 'lucide-react';
import {
  useGetExamsQuery, useCreateExamMutation, useUpdateExamMutation, usePublishExamMutation, useDeleteExamMutation,
  useGetClassesQuery, useGetSubjectsQuery, useGetSessionsQuery,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Modal from '../../components/ui/Modal.jsx';
import SearchInput from '../../components/ui/SearchInput.jsx';
import { TableSkeleton } from '../../components/ui/Skeleton.jsx';
import { formatPKDate } from '../../utils/pkHelpers.js';

const DEFAULT_SUBJECTS = [
  { subjectId: 'sub_eng',  examDate: '2026-12-20', startTime: '09:00', endTime: '12:00', room: 'Hall A', maxMarks: 100, passingMarks: 40 },
  { subjectId: 'sub_urd',  examDate: '2026-12-22', startTime: '09:00', endTime: '12:00', room: 'Hall A', maxMarks: 100, passingMarks: 40 },
  { subjectId: 'sub_math', examDate: '2026-12-24', startTime: '09:00', endTime: '12:00', room: 'Hall B', maxMarks: 100, passingMarks: 40 },
];

const EMPTY_FORM = {
  id: null, title: '', sessionId: '', classId: 'cls_9', sections: [],
  startDate: '2026-12-20', endDate: '2026-12-28', subjects: DEFAULT_SUBJECTS,
};

function formatWeekday(iso) {
  if (!iso) return '';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-PK', { weekday: 'short', timeZone: 'UTC' }).format(d);
}

function formatTime12h(hhmm) {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return hhmm || '';
  const [hRaw, min] = hhmm.split(':').map(Number);
  const suffix = hRaw >= 12 ? 'PM' : 'AM';
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${String(h12).padStart(2, '0')}:${String(min).padStart(2, '0')} ${suffix}`;
}

function formatDuration(start, end) {
  if (!start || !end) return '';
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if (![sh, sm, eh, em].every(Number.isFinite)) return '';
  const mins = (eh * 60 + em) - (sh * 60 + sm);
  if (mins <= 0) return '';
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hrs && rem) return `${hrs}h ${rem}m`;
  return hrs ? `${hrs}h` : `${rem}m`;
}

export default function ExamsScreen() {
  const dispatch = useDispatch();
  const { isPrincipalOrAdmin, isOfficeStaff } = useAuth();
  const canManage = isPrincipalOrAdmin || isOfficeStaff;

  const [selectedClassId, setSelectedClassId] = useState('');
  const [classSearch, setClassSearch] = useState('');
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [deleteId, setDeleteId] = useState(null);
  const [sessionFilter, setSessionFilter] = useState('');
  const [search, setSearch] = useState('');
  const [conflictErrors, setConflictErrors] = useState([]);
  const [subjectConflicts, setSubjectConflicts] = useState({});

  const { data: exRes, isLoading: loadingExams } = useGetExamsQuery({
    sessionId: sessionFilter,
  });
  const { data: clsRes, isLoading: loadingClasses } = useGetClassesQuery();
  const { data: subRes } = useGetSubjectsQuery();
  const { data: sessRes } = useGetSessionsQuery();

  const [createExam, { isLoading: creating }] = useCreateExamMutation();
  const [updateExam, { isLoading: updating }] = useUpdateExamMutation();
  const [publishExam] = usePublishExamMutation();
  const [deleteExam, { isLoading: deleting }] = useDeleteExamMutation();

  const allExams = exRes?.data || [];
  const sessions = sessRes?.data || [];
  const classes = clsRes?.data || [];
  const allSubjects = subRes?.data || [];
  const selectedClassObj = classes.find((c) => c.id === selectedClassId) || null;
  const formClassSections = (classes.find((c) => c.id === form.classId))?.sections || ['A'];

  const exams = useMemo(() => {
    if (!selectedClassId) return [];
    const q = search.toLowerCase().trim();
    return allExams.filter((e) => {
      if (e.classId !== selectedClassId) return false;
      if (q && !(e.title || '').toLowerCase().includes(q) && !(e.className || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allExams, selectedClassId, search]);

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

  // Real-time conflict check while typing/editing inside the Schedule/Edit modal
  const liveSubjectConflicts = useMemo(() => {
    if (!modal || !form.subjects?.length) return {};
    const out = {};
    const seen = new Set();
    const activeSessionId = sessions.find((s) => s.status === 'Active')?.id || '';
    const targetSessionId = form.sessionId || activeSessionId;
    const subNameMap = Object.fromEntries(allSubjects.map((s) => [s.id, s.name]));
    const clsNameMap = Object.fromEntries(classes.map((c) => [c.id, c.name]));

    const push = (subjectId, key, msg) => {
      if (seen.has(key)) return;
      seen.add(key);
      if (!out[subjectId]) out[subjectId] = [];
      if (!out[subjectId].includes(msg)) out[subjectId].push(msg);
    };

    for (let i = 0; i < form.subjects.length; i++) {
      const sub = form.subjects[i];
      const { subjectId, examDate, startTime, endTime, room } = sub;
      if (!examDate || !startTime || !endTime) continue;
      const thisSubName = subNameMap[subjectId] || subjectId;
      const timeRange = `${startTime}–${endTime}`;

      if (startTime >= endTime) {
        push(subjectId, `time:${subjectId}`, `End time (${endTime}) must be after start time (${startTime}).`);
        continue;
      }

      // 1) Intra-exam check (same exam, two subjects at overlapping date & time)
      for (let j = 0; j < form.subjects.length; j++) {
        if (i === j) continue;
        const peer = form.subjects[j];
        if (!peer.examDate || peer.examDate !== examDate || !peer.startTime || !peer.endTime) continue;
        if (startTime < peer.endTime && peer.startTime < endTime) {
          const peerName = subNameMap[peer.subjectId] || peer.subjectId;
          push(
            subjectId,
            `intra:${subjectId}:${peer.subjectId}`,
            `Overlaps with ${peerName} (${peer.startTime}–${peer.endTime}) in this same exam on ${formatPKDate(examDate)}.`
          );
        }
      }

      // 2) Cross-exam check against all existing exams in the same session
      const normRoom = String(room || '').trim().toLowerCase();
      const targetSections = Array.isArray(form.sections) && form.sections.length > 0 ? form.sections : null;

      for (const otherEx of allExams) {
        if (form.id && otherEx.id === form.id) continue;
        if (targetSessionId && otherEx.sessionId && otherEx.sessionId !== targetSessionId) continue;

        const otherSections = Array.isArray(otherEx.sections) && otherEx.sections.length > 0 ? otherEx.sections : null;
        const sameClass = otherEx.classId === form.classId;
        const sectionsOverlap = !targetSections || !otherSections || targetSections.some((s) => otherSections.includes(s));

        for (const otherSub of otherEx.subjects || []) {
          const oDate = otherSub.examDate || otherEx.startDate;
          const oStart = otherSub.startTime || '09:00';
          const oEnd = otherSub.endTime || '12:00';
          if (!oDate || oDate !== examDate) continue;
          if (!(startTime < oEnd && oStart < endTime)) continue;

          const otherClassName = otherEx.className || clsNameMap[otherEx.classId] || otherEx.classId;
          const otherSubName = otherSub.subjectName || subNameMap[otherSub.subjectId] || otherSub.subjectId;
          const otherTimeRange = `${oStart}–${oEnd}`;

          if (sameClass && sectionsOverlap) {
            const secLabel = targetSections ? `Sec ${targetSections.join(', ')}` : 'All Sections';
            push(
              subjectId,
              `cls:${subjectId}:${otherEx.id}:${otherSub.subjectId}`,
              `${thisSubName} (${timeRange}) overlaps with ${otherEx.title} · ${otherSubName} (${otherTimeRange}) for ${otherClassName} (${secLabel}) on ${formatPKDate(examDate)}.`
            );
          }

          const otherRoom = String(otherSub.room || '').trim().toLowerCase();
          if (normRoom && otherRoom && normRoom === otherRoom) {
            push(
              subjectId,
              `room:${subjectId}:${otherEx.id}:${examDate}:${otherTimeRange}:${normRoom}`,
              `Room "${String(room).trim()}" is already booked for ${otherClassName} (${otherEx.title}) on ${formatPKDate(examDate)} at ${otherTimeRange}.`
            );
          }
        }
      }
    }
    return out;
  }, [modal, form, allExams, allSubjects, classes, sessions]);

  const effectiveSubjectConflicts = useMemo(() => {
    const merged = { ...subjectConflicts };
    for (const [sid, list] of Object.entries(liveSubjectConflicts)) {
      merged[sid] = Array.from(new Set([...(merged[sid] || []), ...list]));
    }
    return merged;
  }, [subjectConflicts, liveSubjectConflicts]);

  const conflictRowCount = Object.keys(effectiveSubjectConflicts).length;
  const hasAnyConflict = conflictRowCount > 0 || conflictErrors.length > 0;

  const getDefaultRoomForClass = (clsId) => {
    const cls = classes.find((c) => c.id === clsId);
    const num = cls?.name?.match(/\d+/)?.[0];
    if (num) return `Room ${num}A`;
    if (cls?.name) return `${cls.name} Room`;
    return 'Room 1A';
  };

  const openCreate = (overrideClassId = '') => {
    const targetClassId = overrideClassId || selectedClassId || classes[0]?.id || 'cls_9';
    const defaultRoom = getDefaultRoomForClass(targetClassId);
    setForm({
      ...EMPTY_FORM,
      classId: targetClassId,
      sessionId: sessionFilter || '',
      subjects: DEFAULT_SUBJECTS.map((s) => ({ ...s, room: defaultRoom })),
    });
    setConflictErrors([]);
    setSubjectConflicts({});
    setModal(true);
  };

  const openEdit = (ex) => {
    setConflictErrors([]);
    setSubjectConflicts({});
    setForm({
      id: ex.id, title: ex.title || '', sessionId: ex.sessionId || '',
      classId: ex.classId || 'cls_9',
      sections: Array.isArray(ex.sections) ? ex.sections : [],
      startDate: ex.startDate || '2026-12-20', endDate: ex.endDate || '2026-12-28',
      subjects: (ex.subjects || []).map((s) => ({
        subjectId: s.subjectId,
        examDate: s.examDate || ex.startDate || '2026-12-20',
        startTime: s.startTime || '09:00', endTime: s.endTime || '12:00',
        room: s.room || 'Hall A', maxMarks: s.maxMarks ?? 100, passingMarks: s.passingMarks ?? 40,
      })),
    });
    setModal(true);
  };

  const toggleSubject = (subId, checked) => {
    if (checked) {
      const defaultRoom = getDefaultRoomForClass(form.classId);
      setForm((prev) => ({
        ...prev,
        subjects: [
          ...prev.subjects,
          { subjectId: subId, examDate: prev.startDate || '2026-12-20', startTime: '09:00', endTime: '12:00', room: defaultRoom, maxMarks: 100, passingMarks: 40 },
        ],
      }));
    } else {
      setForm((prev) => ({ ...prev, subjects: prev.subjects.filter((s) => s.subjectId !== subId) }));
      setSubjectConflicts((prev) => {
        if (!prev[subId]) return prev;
        const next = { ...prev };
        delete next[subId];
        return next;
      });
    }
  };

  const moveSubject = (index, dir) => {
    setForm((prev) => {
      const next = [...prev.subjects];
      const to = index + dir;
      if (to < 0 || to >= next.length) return prev;
      [next[index], next[to]] = [next[to], next[index]];
      return { ...prev, subjects: next };
    });
  };

  const setSubjectSequence = (index, val) => {
    const pos = parseInt(val, 10);
    if (!Number.isFinite(pos)) return;
    setForm((prev) => {
      const next = [...prev.subjects];
      const to = Math.max(0, Math.min(next.length - 1, pos - 1));
      if (to === index) return prev;
      const [item] = next.splice(index, 1);
      next.splice(to, 0, item);
      return { ...prev, subjects: next };
    });
  };

  const toggleSection = (sec, checked) => {
    setForm((prev) => {
      const cur = prev.sections || [];
      if (checked) return { ...prev, sections: Array.from(new Set([...cur, sec])).sort() };
      return { ...prev, sections: cur.filter((x) => x !== sec) };
    });
  };

  const updateSubjectField = (subId, field, value) => {
    setSubjectConflicts((prev) => {
      if (!prev[subId]) return prev;
      const next = { ...prev };
      delete next[subId];
      return next;
    });
    setConflictErrors([]);
    setForm((prev) => ({ ...prev, subjects: prev.subjects.map((s) => (s.subjectId === subId ? { ...s, [field]: value } : s)) }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.subjects.length) {
      dispatch(pushToast({ type: 'error', message: 'Please select at least one subject.' }));
      return;
    }
    setConflictErrors([]);
    setSubjectConflicts({});
    const payload = {
      title: form.title, sessionId: form.sessionId || undefined,
      classId: form.classId, sections: form.sections || [],
      startDate: form.startDate, endDate: form.endDate,
      subjects: form.subjects.map((s) => ({
        subjectId: s.subjectId, examDate: s.examDate || form.startDate,
        startTime: s.startTime || '09:00', endTime: s.endTime || '12:00',
        room: s.room || 'Hall A', maxMarks: Number(s.maxMarks) || 100, passingMarks: Number(s.passingMarks) || 40,
      })),
    };
    try {
      if (form.id) {
        await updateExam({ id: form.id, ...payload }).unwrap();
        dispatch(pushToast({ message: 'Exam datesheet updated.' }));
      } else {
        await createExam(payload).unwrap();
        dispatch(pushToast({ message: 'Exam datesheet created.' }));
      }
      setModal(false);
      setForm(EMPTY_FORM);
      setConflictErrors([]);
      setSubjectConflicts({});
    } catch (err) {
      const errorMsg = err?.data?.message || 'Failed to save exam.';
      const conflictList = err?.data?.conflictList || [];
      const perSubject = err?.data?.subjectConflicts || {};
      setConflictErrors(conflictList);
      setSubjectConflicts(perSubject);
      dispatch(pushToast({ type: 'error', message: errorMsg }));
    }
  };

  const handleDelete = async () => {
    try {
      await deleteExam(deleteId).unwrap();
      dispatch(pushToast({ message: 'Exam deleted.' }));
      setDeleteId(null);
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not delete exam.' }));
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Examinations & Date Sheets"
        subtitle={
          selectedClassObj
            ? `${selectedClassObj.name} — Exam terms, datesheets & marks schedule`
            : 'Select a class to view or manage exam datesheets'
        }
        actions={
          <div className="flex flex-wrap gap-2 no-print">
            <Link to="/results" className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5">
              <ClipboardList className="w-4 h-4 text-primary-600" /> Marks &amp; Report Cards <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <button onClick={() => window.print()} className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5">
              <Printer className="w-4 h-4" /> Print Date Sheets
            </button>
            {canManage && (
              <button onClick={() => openCreate()} className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Schedule Exam
              </button>
            )}
          </div>
        }
      />

      {!selectedClassId ? (
        /* ── Master List: All Classes ─────────────────────────────────────── */
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs no-print">
            <SearchInput
              className="sm:col-span-2"
              placeholder="Search class name or section..."
              value={classSearch}
              onChange={setClassSearch}
            />
            <select
              value={sessionFilter}
              onChange={(e) => setSessionFilter(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-300"
            >
              <option value="">All Academic Sessions</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>Session {s.name} ({s.status})</option>
              ))}
            </select>
          </div>

          {loadingClasses || loadingExams ? (
            <TableSkeleton rows={8} cols={4} />
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="overflow-x-auto thin-scroll">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase whitespace-nowrap">
                      <th className="py-3 px-4">Class Name</th>
                      <th className="py-3 px-4">Sections</th>
                      <th className="py-3 px-4 text-center">Active Exam Count</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredClasses.map((cls) => {
                      const stats = examStatsByClass[cls.id] || { total: 0, published: 0 };
                      return (
                        <tr
                          key={cls.id}
                          onClick={() => { setSelectedClassId(cls.id); setSearch(''); }}
                          className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                        >
                          <td className="py-3 px-4 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); setSelectedClassId(cls.id); setSearch(''); }}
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
                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            {stats.total > 0 ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary-50 text-primary-700 border border-primary-200 font-semibold text-[11px]">
                                {stats.total} Exam{stats.total !== 1 ? 's' : ''}
                                {stats.published > 0 && (
                                  <span className="text-emerald-700">· {stats.published} Published</span>
                                )}
                              </span>
                            ) : (
                              <span className="text-slate-400">0 Exams</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 text-primary-700 font-semibold group-hover:underline">
                              Open Datesheets <ArrowRight className="w-3.5 h-3.5" />
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredClasses.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-400">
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
        /* ── Class Detail View: Datesheets for Selected Class ─────────────── */
        <>
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs no-print">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => { setSelectedClassId(''); setSearch(''); }}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Classes
              </button>
              <div>
                <div className="text-sm font-bold text-slate-900">{selectedClassObj?.name || 'Class'}</div>
                <div className="text-[11px] text-slate-500">
                  Sections: {(selectedClassObj?.sections || ['A']).join(', ')} · {exams.length} exam datesheet(s)
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
              <SearchInput
                className="min-w-[210px]"
                placeholder="Search exam title..."
                value={search}
                onChange={setSearch}
              />
              <select
                value={sessionFilter}
                onChange={(e) => setSessionFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-300"
              >
                <option value="">All Academic Sessions</option>
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>Session {s.name} ({s.status})</option>
                ))}
              </select>
            </div>
          </div>

          <div className="bg-primary-50 border border-primary-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs text-primary-900 no-print">
            <Award className="w-4 h-4 text-primary-600 shrink-0" />
            <span>
              <strong>Exam Datesheets:</strong> Admin, Principal, and Office Staff can set sections, reorder subjects, assign dates, timings, and rooms.{' '}
              <strong className="text-primary-800">The system checks class/section, time, and room conflicts automatically.</strong>
            </span>
          </div>

          {loadingExams ? (
            <TableSkeleton rows={5} cols={5} />
          ) : (
            <div className="space-y-4">
              {exams.map((ex) => {
                const secLabel = Array.isArray(ex.sections) && ex.sections.length > 0
                  ? `Sec ${ex.sections.join(', ')}` : 'All Sections';
                const subjectList = ex.subjects || [];
                const totalExamMarks = subjectList.reduce((sum, s) => sum + (Number(s.maxMarks) || 100), 0);
                return (
                  <div key={ex.id} className="print-sheet avoid-break bg-white border border-slate-200 border-t-4 border-t-primary-600 rounded-xl shadow-sm overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-white to-primary-50/30 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-primary-50 border border-primary-100 flex items-center justify-center shrink-0">
                            <Calendar className="w-4 h-4 text-primary-600" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-base font-bold text-slate-900 truncate">{ex.title}</h3>
                              <Badge label={ex.published ? 'Published' : 'Draft'} />
                            </div>
                            <p className="text-[11px] text-slate-500">
                              Official Examination Date Sheet · {ex.className} ({secLabel})
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0 no-print">
                          {canManage && (
                            <button onClick={() => openEdit(ex)} title="Edit Datesheet" className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors">
                              <Edit2 className="w-3.5 h-3.5" /> Edit
                            </button>
                          )}
                          {isPrincipalOrAdmin && (
                            <>
                              <button
                                onClick={() => publishExam({ id: ex.id, published: !ex.published })}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${ex.published ? 'bg-amber-50 border border-amber-200 text-amber-700 hover:bg-amber-100' : 'bg-slate-800 hover:bg-slate-900 text-white'}`}
                              >
                                <CheckCircle className="w-3.5 h-3.5" />
                                {ex.published ? 'Unpublish' : 'Publish'}
                              </button>
                              <button
                                onClick={() => setDeleteId(ex.id)}
                                title="Delete exam"
                                className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-rose-50 hover:border-rose-200 text-slate-400 hover:text-rose-600 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <Link
                            to={`/results?examId=${ex.id}`}
                            className="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                          >
                            Marks / DMC <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-slate-200 font-semibold text-slate-700 whitespace-nowrap">
                          <Calendar className="w-3.5 h-3.5 text-primary-600" />
                          {ex.className} · {secLabel}
                        </span>
                        <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200 font-medium whitespace-nowrap">
                          Session {ex.sessionName || 'Active'}
                        </span>
                        <span className="px-2.5 py-1 rounded-md bg-white border border-slate-200 font-mono whitespace-nowrap">
                          {formatPKDate(ex.startDate)} – {formatPKDate(ex.endDate)}
                        </span>
                        <span className="px-2.5 py-1 rounded-md bg-primary-50 border border-primary-200 text-primary-700 font-semibold whitespace-nowrap">
                          {subjectList.length} Paper{subjectList.length !== 1 ? 's' : ''}
                        </span>
                        <span className="px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-semibold whitespace-nowrap">
                          Total Marks: {totalExamMarks}
                        </span>
                      </div>
                    </div>

                    <div className="overflow-x-auto thin-scroll">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap">
                            <th className="py-2.5 px-4 w-12 text-center">#</th>
                            <th className="py-2.5 px-4">Subject</th>
                            <th className="py-2.5 px-4">Day &amp; Date</th>
                            <th className="py-2.5 px-4">Timing</th>
                            <th className="py-2.5 px-4">Room / Hall</th>
                            <th className="py-2.5 px-4 text-right">Max Marks</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {subjectList.map((s, idx) => {
                            const dateStr = s.examDate || ex.startDate;
                            const dayName = formatWeekday(dateStr);
                            const startStr = s.startTime || '09:00';
                            const endStr = s.endTime || '12:00';
                            const duration = formatDuration(startStr, endStr);
                            return (
                              <tr key={s.subjectId} className="hover:bg-primary-50/30 transition-colors">
                                <td className="py-3 px-4 text-center">
                                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 text-slate-600 font-mono text-[11px] font-semibold">
                                    {idx + 1}
                                  </span>
                                </td>
                                <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">{s.subjectName}</td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <div className="inline-flex items-center gap-2">
                                    {dayName && (
                                      <span className="px-2 py-0.5 rounded bg-primary-50 border border-primary-100 text-primary-700 font-semibold text-[10px] uppercase">
                                        {dayName}
                                      </span>
                                    )}
                                    <span className="font-mono text-slate-700 font-medium">{formatPKDate(dateStr)}</span>
                                  </div>
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                                  <div className="inline-flex items-center gap-1.5">
                                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    <span className="font-medium">{formatTime12h(startStr)} – {formatTime12h(endStr)}</span>
                                    {duration && (
                                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-medium">
                                        {duration}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 font-medium">
                                    <MapPin className="w-3 h-3 text-primary-600" />{s.room || 'Hall A'}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-800 font-mono font-semibold">
                                    {s.maxMarks ?? 100}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    <div className="px-5 py-2.5 bg-slate-50/70 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>Note: Students should report to the exam hall 15 minutes before paper start time.</span>
                      <span className="font-semibold text-slate-700">
                        {subjectList.length} Paper{subjectList.length !== 1 ? 's' : ''} · Total Max Marks: {totalExamMarks}
                      </span>
                    </div>
                  </div>
                );
              })}
              {exams.length === 0 && (
                <div className="bg-white border border-slate-200 rounded-2xl p-14 text-center">
                  <Award className="w-10 h-10 text-slate-200 mx-auto mb-3" />
                  <p className="text-slate-400 text-sm">No exam datesheets scheduled for {selectedClassObj?.name || 'this class'} yet.</p>
                  {canManage && (
                    <button
                      onClick={() => openCreate(selectedClassId)}
                      className="mt-4 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" /> Schedule Exam for {selectedClassObj?.name || 'Class'}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Delete confirm modal */}
      <Modal open={!!deleteId} onClose={() => setDeleteId(null)} title="Delete Exam" maxWidth="max-w-sm">
        <div className="space-y-5">
          <div className="flex gap-3 p-4 bg-rose-50 border border-rose-200 rounded-xl">
            <Trash2 className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            <p className="text-xs text-rose-700 leading-relaxed">
              This will permanently delete the exam datesheet. Exams with marks already entered <strong>cannot</strong> be deleted — unpublish them instead.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteId(null)} className="px-4 py-2 text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors">Cancel</button>
            <button type="button" onClick={handleDelete} disabled={deleting} className="px-5 py-2 text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-xl transition-colors disabled:opacity-60">
              {deleting ? 'Deleting…' : 'Delete Exam'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Create / Edit modal */}
      <Modal open={modal} onClose={() => { setModal(false); setConflictErrors([]); setSubjectConflicts({}); }} title={form.id ? 'Edit Exam Datesheet' : 'Schedule New Examination'} maxWidth="max-w-4xl">
        <form onSubmit={handleSave} className="space-y-5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-1 space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600">Exam Title <span className="text-rose-500">*</span></label>
              <input type="text" required placeholder="e.g., Final Term 2026" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-300" />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600">Academic Session</label>
              <select value={form.sessionId} onChange={(e) => setForm({ ...form, sessionId: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-300">
                <option value="">Active Session</option>
                {sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600">Class <span className="text-rose-500">*</span></label>
              <select
                value={form.classId}
                onChange={(e) => {
                  const nextCid = e.target.value;
                  const oldDefault = getDefaultRoomForClass(form.classId);
                  const nextDefault = getDefaultRoomForClass(nextCid);
                  setConflictErrors([]);
                  setSubjectConflicts({});
                  setForm((prev) => ({
                    ...prev,
                    classId: nextCid,
                    sections: [],
                    subjects: prev.id
                      ? prev.subjects
                      : prev.subjects.map((s) => (s.room === oldDefault ? { ...s, room: nextDefault } : s)),
                  }));
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-300"
              >
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600">Start Date <span className="text-rose-500">*</span></label>
              <input type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-300" />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600">End Date <span className="text-rose-500">*</span></label>
              <input type="date" required value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-300" />
            </div>
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold text-slate-600">Sections (blank = All)</label>
              <div className="flex flex-wrap gap-1.5">
                {formClassSections.map((sec) => {
                  const checked = (form.sections || []).includes(sec);
                  return (
                    <label key={sec} className={`inline-flex items-center gap-1 px-2.5 py-1.5 border rounded-lg cursor-pointer transition-colors ${checked ? 'bg-primary-50 border-primary-300 text-primary-800 font-semibold' : 'bg-slate-50 border-slate-200 text-slate-700'}`}>
                      <input type="checkbox" checked={checked} onChange={(e) => toggleSection(sec, e.target.checked)} className="accent-primary-600" />
                      Sec {sec}
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold text-slate-600">Subjects</label>
            <div className="flex flex-wrap gap-2">
              {allSubjects.map((s) => {
                const isSelected = form.subjects.some((item) => item.subjectId === s.id);
                return (
                  <label key={s.id} className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 border rounded-lg cursor-pointer transition-colors ${isSelected ? 'bg-primary-50 border-primary-300 text-primary-800 font-semibold' : 'bg-slate-50 border-slate-200 text-slate-700'}`}>
                    <input type="checkbox" checked={isSelected} onChange={(e) => toggleSubject(s.id, e.target.checked)} className="accent-primary-600" />
                    {s.name}
                  </label>
                );
              })}
            </div>
          </div>

          {form.subjects.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-50 px-4 py-2.5 border-b text-[11px] font-bold text-slate-700 uppercase flex flex-wrap items-center justify-between gap-2">
                <span>Subject-wise Schedule</span>
                {conflictRowCount > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 normal-case font-semibold">
                    <AlertCircle className="w-3 h-3" /> {conflictRowCount} conflict{conflictRowCount !== 1 ? 's' : ''} detected
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 normal-case font-semibold">
                    <CheckCircle className="w-3 h-3" /> No conflicts · {form.subjects.length} subject(s)
                  </span>
                )}
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                {form.subjects.map((sub, idx) => {
                  const subName = allSubjects.find((x) => x.id === sub.subjectId)?.name || sub.subjectId;
                  const rowConflicts = effectiveSubjectConflicts[sub.subjectId] || [];
                  const hasRowConflict = rowConflicts.length > 0;
                  return (
                    <div key={sub.subjectId} className={`p-3 transition-colors ${hasRowConflict ? 'bg-rose-50/80' : 'hover:bg-slate-50/50'}`}>
                      <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center">
                        <div className="flex items-center gap-2 col-span-2 sm:col-span-3">
                          <div className="flex flex-col gap-0.5">
                            <button type="button" disabled={idx === 0} onClick={() => moveSubject(idx, -1)} className="p-0.5 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30"><ArrowUp className="w-3 h-3" /></button>
                            <button type="button" disabled={idx === form.subjects.length - 1} onClick={() => moveSubject(idx, 1)} className="p-0.5 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30"><ArrowDown className="w-3 h-3" /></button>
                          </div>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <input
                              key={`${sub.subjectId}-${idx}`} type="number" min={1} max={form.subjects.length} defaultValue={idx + 1}
                              onBlur={(e) => setSubjectSequence(idx, e.target.value)}
                              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setSubjectSequence(idx, e.currentTarget.value); } }}
                              className="w-10 px-1.5 py-1 border border-slate-300 rounded text-center font-mono font-bold text-primary-700 bg-white shrink-0"
                            />
                            <span className={`font-semibold truncate ${hasRowConflict ? 'text-rose-900' : 'text-slate-800'}`}>{subName}</span>
                          </div>
                        </div>
                        <div className="space-y-0.5 sm:col-span-2">
                          <label className="block text-[10px] text-slate-400">Date</label>
                          <input
                            type="date"
                            value={sub.examDate}
                            onChange={(e) => updateSubjectField(sub.subjectId, 'examDate', e.target.value)}
                            className={`w-full px-2 py-1 border rounded text-[11px] bg-white ${hasRowConflict ? 'border-rose-300' : 'border-slate-200'}`}
                          />
                        </div>
                        <div className="space-y-0.5 sm:col-span-2">
                          <label className="block text-[10px] text-slate-400">Start</label>
                          <input
                            type="time"
                            value={sub.startTime}
                            onChange={(e) => updateSubjectField(sub.subjectId, 'startTime', e.target.value)}
                            className={`w-full px-2 py-1 border rounded text-[11px] bg-white ${hasRowConflict ? 'border-rose-300' : 'border-slate-200'}`}
                          />
                        </div>
                        <div className="space-y-0.5 sm:col-span-2">
                          <label className="block text-[10px] text-slate-400">End</label>
                          <input
                            type="time"
                            value={sub.endTime}
                            onChange={(e) => updateSubjectField(sub.subjectId, 'endTime', e.target.value)}
                            className={`w-full px-2 py-1 border rounded text-[11px] bg-white ${hasRowConflict ? 'border-rose-300' : 'border-slate-200'}`}
                          />
                        </div>
                        <div className="space-y-0.5 sm:col-span-2">
                          <label className="block text-[10px] text-slate-400">Room</label>
                          <input
                            type="text"
                            value={sub.room}
                            onChange={(e) => updateSubjectField(sub.subjectId, 'room', e.target.value)}
                            placeholder="Room 8A"
                            className={`w-full px-2 py-1 border rounded text-[11px] bg-white ${hasRowConflict ? 'border-rose-400 ring-1 ring-rose-200' : 'border-slate-200'}`}
                          />
                        </div>
                        <div className="space-y-0.5 sm:col-span-1">
                          <label className="block text-[10px] text-slate-400">Marks</label>
                          <input
                            type="number"
                            min={1}
                            max={1000}
                            value={sub.maxMarks ?? 100}
                            onChange={(e) => updateSubjectField(sub.subjectId, 'maxMarks', e.target.value)}
                            className="w-full px-2 py-1 border border-slate-200 rounded text-[11px] font-mono text-center bg-white"
                          />
                        </div>
                      </div>
                      {hasRowConflict && (
                        <div className="mt-2 ml-7 px-2.5 py-1.5 rounded-lg bg-rose-100/80 border border-rose-200 text-[11px] text-rose-800 space-y-0.5">
                          {rowConflicts.map((msg, cIdx) => (
                            <div key={cIdx} className="flex items-start gap-1.5">
                              <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                              <span>{msg}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {hasAnyConflict && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start justify-between gap-2 text-xs text-rose-800">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-rose-900">
                    {conflictRowCount} subject row(s) have schedule conflicts.
                  </span>{' '}
                  Fix the highlighted <strong>Room</strong>, <strong>Date</strong>, or <strong>Time</strong> above to enable saving.
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setModal(false)} className="px-4 py-2 text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors">Cancel</button>
            <button
              type="submit"
              disabled={creating || updating || hasAnyConflict}
              className="px-5 py-2 text-sm font-semibold bg-primary-600 hover:bg-primary-700 text-white rounded-xl shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {creating || updating ? 'Saving…' : form.id ? 'Save Changes' : 'Create Datesheet'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
