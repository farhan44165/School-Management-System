import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {
  ArrowDown, ArrowRight, ArrowUp, Award, Calendar, CheckCircle, ClipboardList,
  Clock, Edit2, MapPin, Plus, Printer, Search, Trash2, X,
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

export default function ExamsScreen() {
  const dispatch  = useDispatch();
  const { isPrincipalOrAdmin, isOfficeStaff } = useAuth();
  const canManage = isPrincipalOrAdmin || isOfficeStaff;

  const [modal,         setModal]         = useState(false);
  const [form,          setForm]          = useState(EMPTY_FORM);
  const [deleteId,      setDeleteId]      = useState(null);
  const [sessionFilter, setSessionFilter] = useState('');
  const [classFilter,   setClassFilter]   = useState('');
  const [search,        setSearch]        = useState('');

  const { data: exRes, isLoading } = useGetExamsQuery({ sessionId: sessionFilter, classId: classFilter, search });
  const { data: clsRes  } = useGetClassesQuery();
  const { data: subRes  } = useGetSubjectsQuery();
  const { data: sessRes } = useGetSessionsQuery();

  const [createExam, { isLoading: creating }] = useCreateExamMutation();
  const [updateExam, { isLoading: updating }] = useUpdateExamMutation();
  const [publishExam]                         = usePublishExamMutation();
  const [deleteExam,  { isLoading: deleting }] = useDeleteExamMutation();

  const exams      = exRes?.data   || [];
  const sessions   = sessRes?.data || [];
  const classes    = clsRes?.data  || [];
  const allSubjects = subRes?.data || [];
  const formClassSections = (classes.find((c) => c.id === form.classId))?.sections || ['A'];

  const openCreate = () => { setForm(EMPTY_FORM); setModal(true); };
  const openEdit   = (ex) => {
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
      setForm((prev) => ({ ...prev, subjects: [...prev.subjects, { subjectId: subId, examDate: prev.startDate || '2026-12-20', startTime: '09:00', endTime: '12:00', room: 'Hall A', maxMarks: 100, passingMarks: 40 }] }));
    } else {
      setForm((prev) => ({ ...prev, subjects: prev.subjects.filter((s) => s.subjectId !== subId) }));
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

  const updateSubjectField = (subId, field, value) =>
    setForm((prev) => ({ ...prev, subjects: prev.subjects.map((s) => s.subjectId === subId ? { ...s, [field]: value } : s) }));

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.subjects.length) {
      dispatch(pushToast({ type: 'error', message: 'Please select at least one subject.' }));
      return;
    }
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
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to save exam.' }));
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
        subtitle="Create class-wise exam terms, manage datesheets and marks"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/results" className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5">
              <ClipboardList className="w-4 h-4 text-primary-600" /> Marks & Report Cards <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <button onClick={() => window.print()} className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 no-print">
              <Printer className="w-4 h-4" /> Print Date Sheets
            </button>
            {canManage && (
              <button onClick={openCreate} className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Schedule Exam
              </button>
            )}
          </div>
        }
      />

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs no-print">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input type="text" placeholder="Search exam title or class..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-9 pr-8 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-300" />
          {search && <button type="button" onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700"><X className="w-3.5 h-3.5" /></button>}
        </div>
        <select value={sessionFilter} onChange={(e) => setSessionFilter(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-300">
          <option value="">All Academic Sessions</option>
          {sessions.map((s) => <option key={s.id} value={s.id}>Session {s.name} ({s.status})</option>)}
        </select>
        <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className="px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-300">
          <option value="">All Classes</option>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      {/* Info banner */}
      <div className="bg-primary-50 border border-primary-200 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs text-primary-900 no-print">
        <Award className="w-4 h-4 text-primary-600 shrink-0" />
        <span><strong>Exam Datesheets:</strong> Admin, Principal, and Office Staff can set sections, reorder subjects, assign dates, timings, and rooms.</span>
      </div>

      {/* Exam cards */}
      {isLoading ? <TableSkeleton rows={5} cols={5} /> : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {exams.map((ex) => {
            const secLabel = Array.isArray(ex.sections) && ex.sections.length > 0
              ? `Sec ${ex.sections.join(', ')}` : 'All Sections';
            return (
              <div key={ex.id} className="print-sheet bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
                {/* Card header */}
                <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/60">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <h3 className="text-sm font-bold text-slate-900 truncate">{ex.title}</h3>
                        <Badge label={ex.published ? 'Published' : 'Draft'} />
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                        <Calendar className="w-3.5 h-3.5 text-primary-500 shrink-0" />
                        <span>{ex.className} · {secLabel}</span>
                        <span className="text-slate-300">·</span>
                        <span>Session {ex.sessionName || 'Active'}</span>
                        <span className="text-slate-300">·</span>
                        <span>{formatPKDate(ex.startDate)} – {formatPKDate(ex.endDate)}</span>
                      </div>
                    </div>
                    {/* Action buttons */}
                    <div className="flex items-center gap-1.5 shrink-0 no-print">
                      {canManage && (
                        <button onClick={() => openEdit(ex)} title="Edit" className="p-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors">
                          <Edit2 className="w-3.5 h-3.5" />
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
                            className="p-2 rounded-lg bg-white border border-slate-200 hover:bg-rose-50 hover:border-rose-200 text-slate-400 hover:text-rose-600 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <Link
                        to={`/results?examId=${ex.id}`}
                        className="px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        Marks / DMC <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                </div>

                {/* Subject table */}
                <div className="overflow-x-auto thin-scroll flex-1">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-100 text-[11px] text-slate-500 uppercase whitespace-nowrap">
                        <th className="py-2.5 px-4">Subject</th>
                        <th className="py-2.5 px-4">Date</th>
                        <th className="py-2.5 px-4">Time</th>
                        <th className="py-2.5 px-4">Room</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {(ex.subjects || []).map((s) => (
                        <tr key={s.subjectId} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-2.5 px-4 font-semibold text-slate-800 whitespace-nowrap">{s.subjectName}</td>
                          <td className="py-2.5 px-4 font-mono text-slate-600 whitespace-nowrap">{formatPKDate(s.examDate || ex.startDate)}</td>
                          <td className="py-2.5 px-4 whitespace-nowrap text-slate-600">
                            <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3 text-slate-400" />{s.startTime || '09:00'} – {s.endTime || '12:00'}</span>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap text-slate-600">
                            <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3 text-slate-400" />{s.room || 'Hall A'}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
          {exams.length === 0 && (
            <div className="col-span-full bg-white border border-slate-200 rounded-2xl p-14 text-center">
              <Award className="w-10 h-10 text-slate-200 mx-auto mb-3" />
              <p className="text-slate-400 text-sm">No exams match your filters.</p>
              {canManage && <button onClick={openCreate} className="mt-4 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg">Schedule First Exam</button>}
            </div>
          )}
        </div>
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
      <Modal open={modal} onClose={() => setModal(false)} title={form.id ? 'Edit Exam Datesheet' : 'Schedule New Examination'} maxWidth="max-w-3xl">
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
              <select value={form.classId} onChange={(e) => setForm({ ...form, classId: e.target.value, sections: [] })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-300">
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
              <div className="bg-slate-50 px-4 py-2.5 border-b text-[11px] font-bold text-slate-700 uppercase flex items-center justify-between">
                <span>Subject-wise Schedule</span>
                <span className="text-slate-400 font-normal">{form.subjects.length} subject(s) · drag sequence number to reorder</span>
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                {form.subjects.map((sub, idx) => {
                  const subName = allSubjects.find((x) => x.id === sub.subjectId)?.name || sub.subjectId;
                  return (
                    <div key={sub.subjectId} className="p-3 grid grid-cols-2 sm:grid-cols-6 gap-2 items-center hover:bg-slate-50/50">
                      <div className="flex items-center gap-2 sm:col-span-2">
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
                          <span className="font-semibold text-slate-800 truncate">{subName}</span>
                        </div>
                      </div>
                      <div className="space-y-0.5">
                        <label className="block text-[10px] text-slate-400">Date</label>
                        <input type="date" value={sub.examDate} onChange={(e) => updateSubjectField(sub.subjectId, 'examDate', e.target.value)} className="w-full px-2 py-1 border border-slate-200 rounded text-[11px]" />
                      </div>
                      <div className="space-y-0.5">
                        <label className="block text-[10px] text-slate-400">Start</label>
                        <input type="time" value={sub.startTime} onChange={(e) => updateSubjectField(sub.subjectId, 'startTime', e.target.value)} className="w-full px-2 py-1 border border-slate-200 rounded text-[11px]" />
                      </div>
                      <div className="space-y-0.5">
                        <label className="block text-[10px] text-slate-400">End</label>
                        <input type="time" value={sub.endTime} onChange={(e) => updateSubjectField(sub.subjectId, 'endTime', e.target.value)} className="w-full px-2 py-1 border border-slate-200 rounded text-[11px]" />
                      </div>
                      <div className="space-y-0.5">
                        <label className="block text-[10px] text-slate-400">Room</label>
                        <input type="text" value={sub.room} onChange={(e) => updateSubjectField(sub.subjectId, 'room', e.target.value)} placeholder="Hall A" className="w-full px-2 py-1 border border-slate-200 rounded text-[11px]" />
                      </div>

                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setModal(false)} className="px-4 py-2 text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors">Cancel</button>
            <button type="submit" disabled={creating || updating} className="px-5 py-2 text-sm font-semibold bg-primary-600 hover:bg-primary-700 text-white rounded-xl shadow-sm transition-colors disabled:opacity-60">
              {creating || updating ? 'Saving…' : form.id ? 'Save Changes' : 'Create Datesheet'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
