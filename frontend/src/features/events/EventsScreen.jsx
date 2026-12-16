import { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { CalendarDays, Edit, LayoutGrid, List, MapPin, Plus, Trash2, Wallet } from 'lucide-react';
import {
  useGetEventsQuery, useCreateEventMutation, useUpdateEventMutation, useDeleteEventMutation,
} from '../../services/smsApi.js';
import { useAuth } from '../../hooks/useAuth.js';
import { pushToast } from '../../components/ui/toastSlice.js';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Modal from '../../components/ui/Modal.jsx';
import SearchInput from '../../components/ui/SearchInput.jsx';
import { CardsSkeleton, TableSkeleton } from '../../components/ui/Skeleton.jsx';
import { formatPKDate, formatPKR, karachiToday } from '../../utils/pkHelpers.js';

const CATEGORIES = ['Event', 'Holiday', 'Meeting', 'Trip', 'Sports Day'];

const CATEGORY_STYLES = {
  Holiday: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Meeting: 'bg-sky-50 text-sky-700 border-sky-200',
  Trip: 'bg-amber-50 text-amber-700 border-amber-200',
  'Sports Day': 'bg-violet-50 text-violet-700 border-violet-200',
  Event: 'bg-primary-50 text-primary-700 border-primary-200',
};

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
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'

  const { data: evtRes, isLoading } = useGetEventsQuery();
  const [createEvent, { isLoading: creating }] = useCreateEventMutation();
  const [updateEvent, { isLoading: updating }] = useUpdateEventMutation();
  const [deleteEvent] = useDeleteEventMutation();

  const allEvents = evtRes?.data || [];

  const filteredEvents = useMemo(() => {
    const q = search.toLowerCase().trim();
    return allEvents.filter((e) => {
      if (typeFilter && e.type !== typeFilter) return false;
      if (!q) return true;
      return (
        (e.title || '').toLowerCase().includes(q) ||
        (e.description || '').toLowerCase().includes(q) ||
        (e.location || '').toLowerCase().includes(q) ||
        (e.type || '').toLowerCase().includes(q) ||
        formatPKDate(e.date).toLowerCase().includes(q)
      );
    });
  }, [allEvents, search, typeFilter]);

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
    <div className="space-y-5">
      <PageHeader
        title="Events & Holidays"
        subtitle={`School events, Pakistani holidays, PTMs & budgets (${filteredEvents.length} shown)`}
        actions={!isTeacher && (
          <button onClick={openCreate} className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 shadow-sm">
            <Plus className="w-4 h-4" /> Add Event
          </button>
        )}
      />

      {/* Search, Category Filter & Grid/List View Toggle */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
          <SearchInput
            className="flex-1 min-w-[220px] max-w-md"
            placeholder="Search event title, description, location, or date..."
            value={search}
            onChange={setSearch}
          />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-primary-300"
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`px-3 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 transition-colors ${
              viewMode === 'grid' ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Grid
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`px-3 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 transition-colors ${
              viewMode === 'list' ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="w-3.5 h-3.5" /> List
          </button>
        </div>
      </div>

      {isLoading ? (
        viewMode === 'grid' ? <CardsSkeleton count={6} /> : <TableSkeleton rows={6} cols={5} />
      ) : filteredEvents.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-xs">
          <CalendarDays className="w-10 h-10 text-slate-200 mx-auto mb-3" />
          <p className="text-slate-500 font-medium">No events or holidays match your search.</p>
          {!isTeacher && allEvents.length === 0 && (
            <button onClick={openCreate} className="mt-4 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white font-semibold rounded-lg inline-flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Add First Event
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        /* ── Grid / Card View ─────────────────────────────────────────────── */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 text-xs">
          {filteredEvents.map((e) => {
            const catClass = CATEGORY_STYLES[e.type] || CATEGORY_STYLES.Event;
            const dateRange = e.endDate && e.endDate !== e.date
              ? `${formatPKDate(e.date)} – ${formatPKDate(e.endDate)}`
              : formatPKDate(e.date);
            return (
              <div key={e.id} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm flex flex-col justify-between hover:border-primary-300 hover:shadow transition-all">
                <div>
                  <div className="flex justify-between items-center gap-2 mb-2.5">
                    <span className={`px-2.5 py-0.5 rounded-full border font-semibold text-[11px] ${catClass}`}>
                      {e.type}
                    </span>
                    <div className="flex items-center gap-1">
                      {!isTeacher && (
                        <button onClick={() => openEdit(e)} title="Edit Event" className="p-1.5 rounded-lg text-primary-700 hover:bg-primary-50 transition-colors">
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isPrincipalOrAdmin && (
                        <button onClick={() => deleteEvent(e.id)} title="Delete Event" className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 transition-colors">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{e.title}</h3>
                  {e.description && <p className="text-slate-600 mt-1.5 leading-relaxed">{e.description}</p>}
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1 font-mono text-slate-600">
                      <CalendarDays className="w-3.5 h-3.5 text-primary-600" /> {dateRange}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" /> {e.location || 'School Campus'}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md">
                    <Wallet className="w-3 h-3 text-slate-500" /> {formatPKR(e.budget)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ── List / Table View ────────────────────────────────────────────── */
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto thin-scroll">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase whitespace-nowrap">
                  <th className="py-3 px-4">Event / Holiday</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4 text-right">Budget</th>
                  {(!isTeacher || isPrincipalOrAdmin) && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEvents.map((e) => {
                  const catClass = CATEGORY_STYLES[e.type] || CATEGORY_STYLES.Event;
                  const dateRange = e.endDate && e.endDate !== e.date
                    ? `${formatPKDate(e.date)} – ${formatPKDate(e.endDate)}`
                    : formatPKDate(e.date);
                  return (
                    <tr key={e.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 max-w-md">
                        <div className="font-semibold text-slate-900">{e.title}</div>
                        {e.description && <div className="text-[11px] text-slate-500 truncate mt-0.5">{e.description}</div>}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`px-2.5 py-0.5 rounded-full border font-semibold text-[11px] ${catClass}`}>
                          {e.type}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">{dateRange}</td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{e.location || 'School Campus'}</td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-800 whitespace-nowrap">{formatPKR(e.budget)}</td>
                      {(!isTeacher || isPrincipalOrAdmin) && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            {!isTeacher && (
                              <button onClick={() => openEdit(e)} title="Edit Event" className="p-1.5 rounded-lg text-primary-700 hover:bg-primary-50">
                                <Edit className="w-4 h-4" />
                              </button>
                            )}
                            {isPrincipalOrAdmin && (
                              <button onClick={() => deleteEvent(e.id)} title="Delete Event" className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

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
                {CATEGORIES.map((t) => <option key={t} value={t}>{t}</option>)}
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
