import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Edit, Plus, Trash2 } from 'lucide-react';
import {
  useGetEventsQuery, useCreateEventMutation, useUpdateEventMutation, useDeleteEventMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { formatPKDate, formatPKR, karachiToday } from '../../utils/pkHelpers.js';

const EMPTY_FORM = () => ({
  id: null,
  title: '',
  type: 'Event',
  date: karachiToday(),
  endDate: karachiToday(),
  location: 'School Campus',
  budget: 0,
  description: '',
});

export default function EventsScreen() {
  const dispatch = useDispatch();
  const { isPrincipalOrAdmin, isTeacher } = useAuth();
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const { data: evtRes } = useGetEventsQuery();
  const [createEvent, { isLoading: creating }] = useCreateEventMutation();
  const [updateEvent, { isLoading: updating }] = useUpdateEventMutation();
  const [deleteEvent] = useDeleteEventMutation();

  const openCreate = () => {
    setForm(EMPTY_FORM());
    setModal(true);
  };

  const openEdit = (evt) => {
    setForm({
      id: evt.id,
      title: evt.title || '',
      type: evt.type || 'Event',
      date: evt.date || karachiToday(),
      endDate: evt.endDate || evt.date || karachiToday(),
      location: evt.location || 'School Campus',
      budget: evt.budget ?? 0,
      description: evt.description || '',
    });
    setModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...form, budget: Number(form.budget) || 0 };
      if (form.id) {
        await updateEvent(payload).unwrap();
        dispatch(pushToast({ message: 'Event updated.' }));
      } else {
        await createEvent(payload).unwrap();
        dispatch(pushToast({ message: 'Event added.' }));
      }
      setModal(false);
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Failed to save event.' }));
    }
  };

  return (
    <div>
      <PageHeader
        title="Events & Holidays"
        subtitle="School events, Pakistani holidays, PTMs & budgets"
        actions={!isTeacher && (
          <button onClick={openCreate} className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1">
            <Plus className="w-4 h-4" /> Add Event
          </button>
        )}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        {(evtRes?.data || []).map((e) => (
          <div key={e.id} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col justify-between hover:border-primary-200 transition-colors">
            <div>
              <div className="flex justify-between items-center mb-2">
                <span className="px-2.5 py-0.5 rounded-full bg-primary-50 text-primary-700 border border-primary-100 font-semibold">{e.type}</span>
                <div className="flex items-center gap-1">
                  {!isTeacher && (
                    <button onClick={() => openEdit(e)} title="Edit Event" className="p-1.5 rounded-lg text-primary-700 hover:bg-primary-50">
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {isPrincipalOrAdmin && (
                    <button onClick={() => deleteEvent(e.id)} title="Delete Event" className="p-1.5 rounded-lg text-red-500 hover:bg-red-50">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <h3 className="text-sm font-bold text-slate-900">{e.title}</h3>
              {e.description && <p className="text-slate-600 mt-1">{e.description}</p>}
            </div>
            <div className="mt-4 pt-2.5 border-t border-slate-100 text-[11px] text-slate-500 flex justify-between">
              <span>{formatPKDate(e.date)} · {e.location}</span>
              <span className="font-semibold text-slate-800">{formatPKR(e.budget)}</span>
            </div>
          </div>
        ))}
      </div>

      <Modal open={modal} onClose={() => setModal(false)} title={form.id ? 'Edit Event / Holiday' : 'Add Event / Holiday'} maxWidth="max-w-md">
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Title</label>
            <input type="text" required placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Category</label>
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="w-full px-3 py-2 border rounded-lg bg-white">
                {['Event', 'Holiday', 'Meeting', 'Trip', 'Sports Day'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Budget (Rs.)</label>
              <input type="number" min={0} placeholder="Budget (Rs.)" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Start Date</label>
              <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">End Date</label>
              <input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Location</label>
            <input type="text" placeholder="Location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Description</label>
            <textarea rows={2} placeholder="Event details..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={() => setModal(false)} className="px-4 py-2 bg-slate-100 rounded-lg">Cancel</button>
            <button type="submit" disabled={creating || updating} className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg font-semibold">
              {creating || updating ? 'Saving...' : form.id ? 'Save Changes' : 'Add Event'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
