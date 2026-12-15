import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {
  ArrowDown, ArrowRight, ArrowUp, Award, Calendar, CheckCircle, ClipboardList,
  Clock, Edit, MapPin, Plus, Printer, Search, X,
} from 'lucide-react';
import {
  useGetExamsQuery, useCreateExamMutation, useUpdateExamMutation, usePublishExamMutation,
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
  { subjectId: 'sub_eng', examDate: '2026-12-20', startTime: '09:00', endTime: '12:00', room: 'Hall A', maxMarks: 100, passingMarks: 40 },
  { subjectId: 'sub_urd', examDate: '2026-12-22', startTime: '09:00', endTime: '12:00', room: 'Hall A', maxMarks: 100, passingMarks: 40 },
  { subjectId: 'sub_math', examDate: '2026-12-24', startTime: '09:00', endTime: '12:00', room: 'Hall B', maxMarks: 100, passingMarks: 40 },
];

const EMPTY_FORM = {
  id: null,
  title: '',
  sessionId: '',
  classId: 'cls_9',
  sections: [],
  startDate: '2026-12-20',
  endDate: '2026-12-28',
  subjects: DEFAULT_SUBJECTS,
};

export default function ExamsScreen() {
  const dispatch = useDispatch();
  const { isPrincipalOrAdmin, isOfficeStaff } = useAuth();
  const canManageDatesheet = isPrincipalOrAdmin || isOfficeStaff;

  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [sessionFilter, setSessionFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [search, setSearch] = useState('');

  const { data: exRes, isLoading } = useGetExamsQuery({ sessionId: sessionFilter, classId: classFilter, search });
  const { data: clsRes } = useGetClassesQuery();
  const { data: subRes } = useGetSubjectsQuery();
  const { data: sessRes } = useGetSessionsQuery();

  const [createExam, { isLoading: creating }] = useCreateExamMutation();
  const [updateExam, { isLoading: updating }] = useUpdateExamMutation();
  const [publishExam] = usePublishExamMutation();

  const exams = exRes?.data || [];
  const sessions = sessRes?.data || [];
  const classes = clsRes?.data || [];
  const allSubjects = subRes?.data || [];
  const formClassObj = classes.find((c) => c.id === form.classId);
  const formClassSections = formClassObj?.sections || ['A'];

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setModal(true);
  };

  const openEdit = (ex) => {
    setForm({
      id: ex.id,
      title: ex.title || '',
      sessionId: ex.sessionId || '',
      classId: ex.classId || 'cls_9',
      sections: Array.isArray(ex.sections) ? ex.sections : [],
      startDate: ex.startDate || '2026-12-20',
      endDate: ex.endDate || '2026-12-28',
      subjects: (ex.subjects || []).map((s) => ({
        subjectId: s.subjectId,
        examDate: s.examDate || ex.startDate || '2026-12-20',
        startTime: s.startTime || '09:00',
        endTime: s.endTime || '12:00',
        room: s.room || 'Hall A',
        maxMarks: s.maxMarks ?? 100,
        passingMarks: s.passingMarks ?? 40,
      })),
    });
    setModal(true);
  };

  const toggleSubject = (subId, checked) => {
    if (checked) {
      setForm((prev) => ({
        ...prev,
        subjects: [
          ...prev.subjects,
          {
            subjectId: subId,
            examDate: prev.startDate || '2026-12-20',
            startTime: '09:00',
            endTime: '12:00',
            room: 'Hall A',
            maxMarks: 100,
            passingMarks: 40,
          },
        ],
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        subjects: prev.subjects.filter((s) => s.subjectId !== subId),
      }));
    }
  };

  const moveSubject = (index, direction) => {
    setForm((prev) => {
      const next = [...prev.subjects];
      const targetIdx = index + direction;
      if (targetIdx < 0 || targetIdx >= next.length) return prev;
      [next[index], next[targetIdx]] = [next[targetIdx], next[index]];
      return { ...prev, subjects: next };
    });
  };

  const setSubjectSequence = (index, seqValue) => {
    const pos = parseInt(seqValue, 10);
    if (!Number.isFinite(pos)) return;
    setForm((prev) => {
      const next = [...prev.subjects];
      const clampedIdx = Math.max(0, Math.min(next.length - 1, pos - 1));
      if (clampedIdx === index) return prev;
      const [item] = next.splice(index, 1);
      next.splice(clampedIdx, 0, item);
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
    setForm((prev) => ({
      ...prev,
      subjects: prev.subjects.map((s) => (s.subjectId === subId ? { ...s, [field]: value } : s)),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.subjects.length) {
      dispatch(pushToast({ type: 'error', message: 'Please select at least one subject for the datesheet.' }));
      return;
    }
    const payload = {
      title: form.title,
      sessionId: form.sessionId || undefined,
      classId: form.classId,
      sections: form.sections || [],
      startDate: form.startDate,
      endDate: form.endDate,
      subjects: form.subjects.map((s) => ({
        subjectId: s.subjectId,
        examDate: s.examDate || form.startDate,
        startTime: s.startTime || '09:00',
        endTime: s.endTime || '12:00',
        room: s.room || 'Hall A',
        maxMarks: Number(s.maxMarks) || 100,
        passingMarks: Number(s.passingMarks) || 40,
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
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to save exam schedule.' }));
    }
  };

  return (
    <div>
      <PageHeader
        title="Examinations & Date Sheets"
        subtitle="Create class-wise and section-wise exam terms, reorder subjects, and manage marks upload"
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to="/results"
              className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
            >
              <ClipboardList className="w-4 h-4 text-primary-600" /> Marks & Report Cards <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <button onClick={() => window.print()} className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5">
              <Printer className="w-4 h-4" /> Print Date Sheets
            </button>
            {canManageDatesheet && (
              <button onClick={openCreate} className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Schedule Exam
              </button>
            )}
          </div>
        }
      />

      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs no-print">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input type="text" placeholder="Search exam title or class..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full pl-9 pr-8 py-2 border rounded-lg" />
          {search && (<button type="button" onClick={() => setSearch('')} title="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"><X className="w-3.5 h-3.5" /></button>)}
        </div>
        <select value={sessionFilter} onChange={(e) => setSessionFilter(e.target.value)} className="px-3 py-2 border rounded-lg bg-white">
          <option value="">All Academic Sessions</option>
          {sessions.map((s) => <option key={s.id} value={s.id}>Session {s.name} ({s.status})</option>)}
        </select>
        <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)} className="px-3 py-2 border rounded-lg bg-white">
          <option value="">All Classes</option>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      <div className="bg-primary-50 border border-primary-200 rounded-xl p-3.5 mb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-primary-900 no-print">
        <div className="flex items-center gap-2 font-medium">
          <Award className="w-4 h-4 text-primary-600 shrink-0" />
          <span>
            <strong>Exam Datesheets:</strong> Admin, Principal, and Office Staff (drafts) can set sections, reorder subjects, and assign dates, timings, and rooms.
          </span>
        </div>
      </div>

      {isLoading ? (
        <TableSkeleton rows={5} cols={5} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          {exams.map((ex) => {
            const secLabel = Array.isArray(ex.sections) && ex.sections.length > 0
              ? `Sec ${ex.sections.join(', ')}`
              : 'All Sections';
            return (
              <div key={ex.id} className="print-sheet bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-slate-900">{ex.title}</h3>
                      <Badge label={ex.published ? 'Published' : 'Draft'} />
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-primary-600" />
                      <span>{ex.className} ({secLabel}) · Session {ex.sessionName || 'Active'} · {formatPKDate(ex.startDate)} to {formatPKDate(ex.endDate)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 no-print">
                    {canManageDatesheet && (
                      <button onClick={() => openEdit(ex)} title="Edit Exam Datesheet" className="p-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-primary-700 rounded-lg">
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {isPrincipalOrAdmin && (
                      <button
                        onClick={() => publishExam({ id: ex.id, published: !ex.published })}
                        className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-semibold inline-flex items-center gap-1"
                      >
                        <CheckCircle className="w-3.5 h-3.5" /> {ex.published ? 'Unpublish' : 'Publish'}
                      </button>
                    )}
                    <Link
                      to={`/results?examId=${ex.id}`}
                      className="px-2.5 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-semibold inline-flex items-center gap-1"
                    >
                      Marks / DMC <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                </div>

                <div className="overflow-x-auto thin-scroll">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-slate-50 border-b text-[11px] text-slate-500 uppercase whitespace-nowrap">
                        <th className="py-2.5 px-3">Subject</th>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Time</th>
                        <th className="py-2.5 px-3">Room</th>
                        <th className="py-2.5 px-3 text-center">Marks (Pass)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(ex.subjects || []).map((s) => (
                        <tr key={s.subjectId} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">{s.subjectName}</td>
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap">{formatPKDate(s.examDate || ex.startDate)}</td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                            <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3 text-slate-400" /> {s.startTime || '09:00'} – {s.endTime || '12:00'}</span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                            <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3 text-slate-400" /> {s.room || 'Hall A'}</span>
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap font-medium">{s.maxMarks} ({s.passingMarks})</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
          {exams.length === 0 && (
            <div className="col-span-full bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-400">
              No exams match the selected session, class, or search filter.
            </div>
          )}
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={form.id ? 'Edit Exam Datesheet' : 'Schedule New Examination'} maxWidth="max-w-3xl">
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-1">
              <label className="block text-[11px] text-slate-500 mb-1">Exam Title</label>
              <input type="text" required placeholder="e.g., Final Term 2026" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Academic Session</label>
              <select value={form.sessionId} onChange={(e) => setForm({ ...form, sessionId: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                <option value="">Active Session</option>
                {sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Class</label>
              <select
                value={form.classId}
                onChange={(e) => setForm({ ...form, classId: e.target.value, sections: [] })}
                className="w-full px-3 py-2 border rounded-lg bg-white"
              >
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Term Start Date</label>
              <input type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Term End Date</label>
              <input type="date" required value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Applicable Sections (leave unchecked for All)</label>
              <div className="flex flex-wrap gap-1.5">
                {formClassSections.map((sec) => {
                  const checked = (form.sections || []).includes(sec);
                  return (
                    <label key={sec} className={`inline-flex items-center gap-1 px-2.5 py-1.5 border rounded-lg cursor-pointer ${checked ? 'bg-primary-50 border-primary-300 text-primary-800 font-semibold' : 'bg-slate-50 border-slate-200'}`}>
                      <input type="checkbox" checked={checked} onChange={(e) => toggleSection(sec, e.target.checked)} />
                      Sec {sec}
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-600 mb-1.5 font-semibold">Select Subjects for Datesheet</div>
            <div className="flex flex-wrap gap-2">
              {allSubjects.map((s) => {
                const isSelected = form.subjects.some((item) => item.subjectId === s.id);
                return (
                  <label key={s.id} className={`flex items-center gap-1.5 px-2.5 py-1.5 border rounded-lg cursor-pointer transition ${isSelected ? 'bg-primary-50 border-primary-300 text-primary-800 font-semibold' : 'bg-slate-50 border-slate-200 text-slate-700'}`}>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={(e) => toggleSubject(s.id, e.target.checked)}
                    />
                    {s.name}
                  </label>
                );
              })}
            </div>
          </div>

          {form.subjects.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-50 px-3 py-2 border-b text-[11px] font-bold text-slate-700 uppercase flex items-center justify-between">
                <span>Subject-wise Date Sheet Details (Type Seq # or use arrows)</span>
                <span className="text-slate-400 font-normal">{form.subjects.length} subject(s)</span>
              </div>
              <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                {form.subjects.map((sub, idx) => {
                  const subName = allSubjects.find((x) => x.id === sub.subjectId)?.name || sub.subjectId;
                  return (
                    <div key={sub.subjectId} className="p-2.5 grid grid-cols-2 sm:grid-cols-7 gap-2 items-center">
                      <div className="flex items-center gap-1.5 sm:col-span-2">
                        <div className="flex flex-col gap-0.5">
                          <button type="button" disabled={idx === 0} onClick={() => moveSubject(idx, -1)} title="Move up" className="p-0.5 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30">
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button type="button" disabled={idx === form.subjects.length - 1} onClick={() => moveSubject(idx, 1)} title="Move down" className="p-0.5 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30">
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <input
                            key={`${sub.subjectId}-${idx}`}
                            type="number"
                            min={1}
                            max={form.subjects.length}
                            defaultValue={idx + 1}
                            title="Type sequence number and press Enter or click outside"
                            onBlur={(e) => setSubjectSequence(idx, e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                setSubjectSequence(idx, e.currentTarget.value);
                              }
                            }}
                            className="w-11 px-1.5 py-1 border border-slate-300 rounded text-center font-mono font-bold text-primary-700 bg-white shrink-0"
                          />
                          <span className="font-semibold text-slate-800 truncate">{subName}</span>
                        </div>
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400">Exam Date</label>
                        <input type="date" value={sub.examDate} onChange={(e) => updateSubjectField(sub.subjectId, 'examDate', e.target.value)} className="w-full px-2 py-1 border rounded text-[11px]" />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400">Start</label>
                        <input type="time" value={sub.startTime} onChange={(e) => updateSubjectField(sub.subjectId, 'startTime', e.target.value)} className="w-full px-2 py-1 border rounded text-[11px]" />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400">End</label>
                        <input type="time" value={sub.endTime} onChange={(e) => updateSubjectField(sub.subjectId, 'endTime', e.target.value)} className="w-full px-2 py-1 border rounded text-[11px]" />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-400">Room No.</label>
                        <input type="text" value={sub.room} onChange={(e) => updateSubjectField(sub.subjectId, 'room', e.target.value)} className="w-full px-2 py-1 border rounded text-[11px]" placeholder="Hall A" />
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        <div>
                          <label className="block text-[10px] text-slate-400">Max</label>
                          <input type="number" min={10} max={500} value={sub.maxMarks} onChange={(e) => updateSubjectField(sub.subjectId, 'maxMarks', e.target.value)} className="w-full px-1.5 py-1 border rounded text-[11px] text-center" />
                        </div>
                        <div>
                          <label className="block text-[10px] text-slate-400">Pass</label>
                          <input type="number" min={1} max={500} value={sub.passingMarks} onChange={(e) => updateSubjectField(sub.subjectId, 'passingMarks', e.target.value)} className="w-full px-1.5 py-1 border rounded text-[11px] text-center" />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModal(false)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
            <button type="submit" disabled={creating || updating} className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-semibold">
              {creating || updating ? 'Saving...' : form.id ? 'Save Changes' : 'Create Datesheet'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
