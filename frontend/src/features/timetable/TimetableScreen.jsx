import { useEffect, useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { ArrowLeftRight, Plus, Printer, Settings2, Share2, Trash2 } from 'lucide-react';
import {
  useGetTimetableQuery, useCreateTimetableSlotMutation, useDeleteTimetableSlotMutation, useSaveTimetableConfigMutation,
  useGetClassesQuery, useGetSubjectsQuery, useGetStaffQuery, useGetSettingsQuery,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { CardsSkeleton } from '../../components/ui/Skeleton.jsx';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function TimetableScreen() {
  const dispatch = useDispatch();
  const { user, isPrincipalOrAdmin, isOfficeStaff, isTeacher } = useAuth();
  const canManageTimetable = isPrincipalOrAdmin || isOfficeStaff;
  const [viewMode, setViewMode] = useState(isTeacher ? 'teacher' : 'class');
  const [layoutMode, setLayoutMode] = useState('periods-rows'); // 'periods-rows' | 'days-rows'
  const [selectedClass, setSelectedClass] = useState('cls_9');
  const [selectedSection, setSelectedSection] = useState('A');
  const [selectedTeacher, setSelectedTeacher] = useState(user?.staffId || 'stf_2');
  const [modal, setModal] = useState(false);
  const [slotError, setSlotError] = useState('');
  const [configModal, setConfigModal] = useState(false);
  const [configDraft, setConfigDraft] = useState([]);
  const [form, setForm] = useState({
    classId: 'cls_9', section: 'A', day: 'Monday', startTime: '08:00', endTime: '08:45',
    subjectId: 'sub_math', teacherId: 'stf_2', room: 'Room 101',
  });

  const { data: ttRes, isLoading } = useGetTimetableQuery(
    viewMode === 'class' ? { classId: selectedClass } : { teacherId: selectedTeacher }
  );
  const { data: clsRes } = useGetClassesQuery();
  const { data: subRes } = useGetSubjectsQuery();
  const { data: stfRes } = useGetStaffQuery({ isTeacher: 'true' });
  const { data: setRes } = useGetSettingsQuery();
  const [createSlot] = useCreateTimetableSlotMutation();
  const [deleteSlot] = useDeleteTimetableSlotMutation();
  const [saveConfig, { isLoading: savingConfig }] = useSaveTimetableConfigMutation();

  const classes = clsRes?.data || [];
  const teachers = stfRes?.data || [];
  const school = setRes?.data?.settings;
  const slotsConfig = ttRes?.slotsConfig || [];
  const currentClassObj = classes.find((c) => c.id === selectedClass);
  const formClassObj = classes.find((c) => c.id === form.classId);

  useEffect(() => {
    if (isTeacher && user?.staffId) {
      setViewMode('teacher');
      setSelectedTeacher(user.staffId);
    }
  }, [isTeacher, user]);

  const slots = useMemo(() => {
    return [...(ttRes?.data || [])]
      .filter((s) => viewMode !== 'class' || !selectedSection || s.section === selectedSection)
      .sort((a, b) => (a.startTime > b.startTime ? 1 : -1));
  }, [ttRes, viewMode, selectedSection]);

  const targetTitle = viewMode === 'class'
    ? `${currentClassObj?.name || 'Class'}${selectedSection ? ` - Section ${selectedSection}` : ''}`
    : `${teachers.find((t) => t.id === selectedTeacher)?.name || user?.name || 'Teacher'}`;

  const openAddForCell = (day, cfg) => {
    const cid = viewMode === 'class' ? selectedClass : (classes[0]?.id || form.classId);
    const sec = viewMode === 'class' ? (selectedSection || 'A') : 'A';
    const clsObj = classes.find((c) => c.id === cid);
    const defaultRoom = `Room ${clsObj?.name?.replace(/\D+/g, '') || '1'}${sec}`;
    setSlotError('');
    setForm((p) => ({
      ...p,
      classId: cid,
      section: sec,
      teacherId: viewMode === 'teacher' ? selectedTeacher : (teachers[0]?.id || p.teacherId),
      day,
      startTime: cfg.startTime,
      endTime: cfg.endTime,
      room: defaultRoom,
    }));
    setModal(true);
  };

  const handleShare = async () => {
    const lines = [`*${school?.schoolName || 'My School'} — Weekly Timetable (${targetTitle})*`, ''];
    for (const day of DAYS) {
      const ds = slots.filter((s) => s.day === day);
      if (!ds.length) continue;
      lines.push(`*${day}:*`);
      for (const s of ds) {
        const extra = viewMode === 'class' ? `${s.teacherName} | ${s.room}` : `${s.className}-${s.section} | ${s.room}`;
        lines.push(`  • ${s.startTime}-${s.endTime}: ${s.subjectName} (${extra})`);
      }
    }
    const text = lines.join('\n');
    try {
      if (navigator.share) {
        await navigator.share({ title: `${school?.schoolName || 'My School'} Timetable`, text });
      } else {
        await navigator.clipboard.writeText(text);
        dispatch(pushToast({ message: 'Timetable copied to clipboard!' }));
      }
    } catch {
      await navigator.clipboard.writeText(text);
      dispatch(pushToast({ message: 'Timetable copied to clipboard!' }));
    }
  };

  const renderSlotCell = (day, cfg) => {
    if (cfg.isBreak) {
      return (
        <div className="h-9 rounded-md bg-amber-50/80 border border-amber-200/70 flex items-center justify-center text-[10px] font-bold uppercase tracking-wider text-amber-700">
          Break
        </div>
      );
    }
    const matches = slots.filter((s) => s.day === day && s.startTime < cfg.endTime && cfg.startTime < s.endTime);
    if (matches.length === 0) {
      return (
        <div className="h-10 rounded-md flex items-center justify-center text-[11px] text-slate-300 group hover:bg-slate-50/80 transition-colors relative">
          <span className={canManageTimetable ? 'group-hover:hidden' : ''}>{viewMode === 'teacher' ? 'Free' : '—'}</span>
          {canManageTimetable && (
            <button
              type="button"
              onClick={() => openAddForCell(day, cfg)}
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
          <div key={s.id} className="px-2 py-1.5 rounded-md bg-primary-50/60 border border-primary-200/60 border-l-2 border-l-primary-600 relative group">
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
                onClick={() => deleteSlot(s.id)}
                className="absolute top-1 right-1 p-0.5 text-rose-500 opacity-0 group-hover:opacity-100 hover:bg-rose-50 rounded no-print"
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
    <div>
      <PageHeader
        title="Weekly Timetable"
        subtitle="Single-page Monday–Saturday weekly schedule by Class & Section or by Teacher"
        actions={
          <div className="flex flex-wrap gap-2 no-print">
            <button
              type="button"
              onClick={() => setLayoutMode((m) => (m === 'periods-rows' ? 'days-rows' : 'periods-rows'))}
              className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
              title="Switch rows and columns"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-primary-600" />
              {layoutMode === 'periods-rows' ? 'Periods on Rows' : 'Days on Rows'}
            </button>
            <button onClick={handleShare} className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5">
              <Share2 className="w-3.5 h-3.5" /> Share
            </button>
            <button onClick={() => window.print()} className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5">
              <Printer className="w-3.5 h-3.5" /> Print Timetable
            </button>
            {canManageTimetable && (
              <>
                <button
                  onClick={() => { setConfigDraft(slotsConfig.map((s) => ({ ...s }))); setConfigModal(true); }}
                  className="px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                >
                  <Settings2 className="w-3.5 h-3.5" /> Time Slots
                </button>
                <button onClick={() => { setSlotError(''); setModal(true); }} className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1">
                  <Plus className="w-4 h-4" /> Add Period
                </button>
              </>
            )}
          </div>
        }
      />

      <div className="bg-white border rounded-xl p-3.5 mb-4 flex flex-wrap items-center justify-between gap-3 text-xs no-print">
        <div className="flex flex-wrap gap-2">
          {isTeacher ? (
            <>
              <button onClick={() => setViewMode('teacher')} className={`px-3.5 py-2 rounded-lg font-semibold ${viewMode === 'teacher' ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700'}`}>
                My Weekly Schedule
              </button>
              <button onClick={() => setViewMode('class')} className={`px-3.5 py-2 rounded-lg font-semibold ${viewMode === 'class' ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700'}`}>
                View by Class &amp; Section
              </button>
            </>
          ) : (
            <>
              <button onClick={() => setViewMode('class')} className={`px-3.5 py-2 rounded-lg font-semibold ${viewMode === 'class' ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700'}`}>
                View by Class &amp; Section
              </button>
              <button onClick={() => setViewMode('teacher')} className={`px-3.5 py-2 rounded-lg font-semibold ${viewMode === 'teacher' ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700'}`}>
                View by Teacher
              </button>
            </>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {viewMode === 'class' ? (
            <>
              <select value={selectedClass} onChange={(e) => { setSelectedClass(e.target.value); setSelectedSection('A'); }} className="px-3 py-2 border rounded-lg font-semibold">
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={selectedSection} onChange={(e) => setSelectedSection(e.target.value)} className="px-3 py-2 border rounded-lg font-semibold">
                <option value="">All Sections</option>
                {(currentClassObj?.sections || ['A']).map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
              </select>
            </>
          ) : isTeacher ? (
            <div className="px-3 py-2 bg-primary-50 text-primary-800 border border-primary-200 rounded-lg font-semibold">
              {user?.name}
            </div>
          ) : (
            <select value={selectedTeacher} onChange={(e) => setSelectedTeacher(e.target.value)} className="px-3 py-2 border rounded-lg font-semibold">
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          )}
        </div>
      </div>

      {isLoading ? (
        <CardsSkeleton count={6} />
      ) : (
        <div className="print-sheet bg-white border border-slate-200 rounded-xl shadow-sm overflow-x-auto text-xs">
          <div className="p-3.5 border-b bg-slate-50/70 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">{school?.schoolName || 'My School'} — Weekly Timetable ({targetTitle})</h3>
              <p className="text-[11px] text-slate-500">Monday to Saturday · {viewMode === 'teacher' ? 'Faculty Schedule (Free periods shown)' : 'Class & Section Schedule'}</p>
            </div>
            <span className="text-[11px] font-semibold text-primary-700 bg-primary-50 px-2.5 py-1 rounded-full">{slots.length} Scheduled Period(s)</span>
          </div>

          {layoutMode === 'periods-rows' ? (
            <table className="w-full border-collapse min-w-[820px]">
              <thead>
                <tr className="bg-slate-50 border-b text-[11px] uppercase text-slate-500">
                  <th className="py-2.5 px-3 text-left w-32 border-r">Time Slot</th>
                  {DAYS.map((day) => (
                    <th key={day} className="py-2.5 px-3 text-center border-r last:border-r-0">{day}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {slotsConfig.map((cfg, rIdx) => {
                  if (cfg.isBreak) {
                    return (
                      <tr key={rIdx} className="bg-amber-50/60">
                        <td className="py-2 px-3 font-mono font-semibold text-amber-800 border-r">
                          <div>{cfg.label || 'Break'}</div>
                          <div className="text-[10px] font-normal">{cfg.startTime} - {cfg.endTime}</div>
                        </td>
                        <td colSpan={6} className="py-2 px-3 text-center text-[11px] font-bold uppercase tracking-widest text-amber-700">
                          Recess / Break ({cfg.startTime} – {cfg.endTime})
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <tr key={rIdx} className="hover:bg-slate-50/40">
                      <td className="py-2 px-3 border-r align-middle bg-slate-50/60">
                        <div className="font-bold text-slate-800">{cfg.label}</div>
                        <div className="font-mono text-[11px] text-slate-500">{cfg.startTime} - {cfg.endTime}</div>
                      </td>
                      {DAYS.map((day) => (
                        <td key={day} className="p-1 border-r last:border-r-0 align-middle min-w-[120px]">
                          {renderSlotCell(day, cfg)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full border-collapse min-w-[880px]">
              <thead>
                <tr className="bg-slate-50 border-b text-[11px] uppercase text-slate-500">
                  <th className="py-2.5 px-3 text-left w-28 border-r">Day</th>
                  {slotsConfig.map((cfg, cIdx) => (
                    <th key={cIdx} className="py-2.5 px-2 text-center border-r last:border-r-0">
                      <div>{cfg.label}</div>
                      <div className="font-mono text-[10px] font-normal text-slate-400">{cfg.startTime}–{cfg.endTime}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {DAYS.map((day) => (
                  <tr key={day} className="hover:bg-slate-50/40">
                    <td className="py-2.5 px-3 border-r font-bold text-slate-800 bg-slate-50/50 align-middle">{day}</td>
                    {slotsConfig.map((cfg, cIdx) => (
                      <td key={cIdx} className="p-1 border-r last:border-r-0 align-middle min-w-[110px]">
                        {renderSlotCell(day, cfg)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Add Period Slot Modal */}
      <Modal open={modal} onClose={() => { setModal(false); setSlotError(''); }} title="Add Timetable Period Slot" maxWidth="max-w-md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSlotError('');
            try {
              await createSlot(form).unwrap();
              dispatch(pushToast({ message: 'Period added to timetable.' }));
              setModal(false);
            } catch (err) {
              const msg = err?.data?.message || 'Schedule conflict detected.';
              setSlotError(msg);
              dispatch(pushToast({ type: 'error', message: msg }));
            }
          }}
          className="space-y-3 text-xs"
        >
          {slotError && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg font-medium">
              {slotError}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Class</label>
              <select value={form.classId} onChange={(e) => { const nextId = e.target.value; const nextCls = classes.find((c) => c.id === nextId); setSlotError(''); setForm({ ...form, classId: nextId, section: nextCls?.sections?.[0] || 'A' }); }} className="w-full px-3 py-2 border rounded-lg bg-white">
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Section</label>
              <select value={form.section} onChange={(e) => { setSlotError(''); setForm({ ...form, section: e.target.value }); }} className="w-full px-3 py-2 border rounded-lg bg-white">
                {(formClassObj?.sections || ['A']).map((sec) => <option key={sec} value={sec}>Section {sec}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Day</label>
              <select value={form.day} onChange={(e) => { setSlotError(''); setForm({ ...form, day: e.target.value }); }} className="w-full px-3 py-2 border rounded-lg bg-white">
                {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Room No</label>
              <input type="text" required placeholder="e.g. Room 9A" value={form.room} onChange={(e) => { setSlotError(''); setForm({ ...form, room: e.target.value }); }} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Start Time</label>
              <input type="time" required value={form.startTime} onChange={(e) => { setSlotError(''); setForm({ ...form, startTime: e.target.value }); }} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">End Time</label>
              <input type="time" required value={form.endTime} onChange={(e) => { setSlotError(''); setForm({ ...form, endTime: e.target.value }); }} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Subject</label>
              <select value={form.subjectId} onChange={(e) => { setSlotError(''); setForm({ ...form, subjectId: e.target.value }); }} className="w-full px-3 py-2 border rounded-lg bg-white">
                {(subRes?.data || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Teacher</label>
              <select value={form.teacherId} onChange={(e) => { setSlotError(''); setForm({ ...form, teacherId: e.target.value }); }} className="w-full px-3 py-2 border rounded-lg bg-white">
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => { setModal(false); setSlotError(''); }} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
            <button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded-lg font-semibold">Save Slot</button>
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
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {configDraft.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center p-2 bg-slate-50 border rounded-lg">
                <input type="text" value={row.label} onChange={(e) => setConfigDraft((p) => p.map((x, i) => i === idx ? { ...x, label: e.target.value } : x))} className="col-span-4 px-2 py-1 border rounded bg-white" placeholder="Label" />
                <input type="time" value={row.startTime} onChange={(e) => setConfigDraft((p) => p.map((x, i) => i === idx ? { ...x, startTime: e.target.value } : x))} className="col-span-3 px-2 py-1 border rounded bg-white" />
                <input type="time" value={row.endTime} onChange={(e) => setConfigDraft((p) => p.map((x, i) => i === idx ? { ...x, endTime: e.target.value } : x))} className="col-span-3 px-2 py-1 border rounded bg-white" />
                <label className="col-span-1 flex items-center justify-center gap-1 text-[10px]" title="Break?">
                  <input type="checkbox" checked={row.isBreak} onChange={(e) => setConfigDraft((p) => p.map((x, i) => i === idx ? { ...x, isBreak: e.target.checked } : x))} />
                </label>
                <button type="button" onClick={() => setConfigDraft((p) => p.filter((_, i) => i !== idx))} className="col-span-1 text-rose-600 font-bold">×</button>
              </div>
            ))}
          </div>
          <div className="flex justify-between pt-2 border-t">
            <button
              type="button"
              onClick={() => setConfigDraft((p) => [...p, { label: `Period ${p.length + 1}`, startTime: '13:00', endTime: '13:45', isBreak: false }])}
              className="px-3 py-1.5 bg-slate-100 rounded-lg font-semibold"
            >
              + Add Row
            </button>
            <div className="flex gap-2">
              <button type="button" onClick={() => setConfigModal(false)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" disabled={savingConfig} className="px-4 py-2 bg-primary-600 text-white font-semibold rounded-lg">Save Structure</button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
