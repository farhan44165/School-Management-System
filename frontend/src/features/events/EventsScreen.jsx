import { useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { CalendarDays, Edit, Filter, LayoutGrid, List, MapPin, Plus, Trash2, Wallet } from 'lucide-react';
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

const CATEGORY_AVATAR_STYLES = {
  Holiday: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Meeting: 'bg-sky-50 text-sky-700 border-sky-200',
  Trip: 'bg-amber-50 text-amber-700 border-amber-200',
  'Sports Day': 'bg-violet-50 text-violet-700 border-violet-200',
  Event: 'bg-primary-50 text-primary-700 border-primary-200',
};

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function getDateBadge(isoDate) {
  const [, m, d] = String(isoDate || '').split('-').map(Number);
  if (!d || !m) return { day: '—', month: '' };
  return { day: String(d).padStart(2, '0'), month: SHORT_MONTHS[m - 1] || '' };
}

const DATE_FILTERS = [
  { id: 'all', label: 'All Dates' },
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'past', label: 'Past' },
];

function diffDaysISO(fromISO, toISO) {
  const [fy, fm, fd] = String(fromISO).split('-').map(Number);
  const [ty, tm, td] = String(toISO).split('-').map(Number);
  return Math.round((Date.UTC(ty, (tm || 1) - 1, td || 1) - Date.UTC(fy, (fm || 1) - 1, fd || 1)) / 86400000);
}

function getTimingMeta(evt, today) {
  const start = String(evt.date || '');
  const end = String(evt.endDate && evt.endDate >= start ? evt.endDate : start);
  if (start <= today && end >= today) {
    return {
      status: 'today',
      daysUntil: 0,
      label: start === end ? 'Today' : 'Ongoing Today',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (start > today) {
    const days = diffDaysISO(today, start);
    return {
      status: 'upcoming',
      daysUntil: days,
      label: days === 1 ? 'Tomorrow' : `In ${days} days`,
      badgeClass: 'bg-primary-50 text-primary-700 border-primary-200',
    };
  }
  const ago = Math.abs(diffDaysISO(today, end));
  return {
    status: 'past',
    daysUntil: -ago,
    label: ago === 1 ? 'Yesterday' : `${ago}d ago`,
    badgeClass: 'bg-slate-100 text-slate-500 border-slate-200',
  };
}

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
  const [dateFilter, setDateFilter] = useState('all'); // 'all' | 'today' | 'upcoming' | 'past'
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [showFilters, setShowFilters] = useState(false);

  const activeFilterCount = (typeFilter ? 1 : 0) + (dateFilter !== 'all' ? 1 : 0);

  const { data: evtRes, isLoading } = useGetEventsQuery();
  const [createEvent, { isLoading: creating }] = useCreateEventMutation();
  const [updateEvent, { isLoading: updating }] = useUpdateEventMutation();
  const [deleteEvent] = useDeleteEventMutation();

  const today = evtRes?.today || karachiToday();
  const allEvents = evtRes?.data || [];

  const handleDelete = async (id) => {
    try {
      await deleteEvent(id).unwrap();
      dispatch(pushToast({ message: 'Event deleted.' }));
    } catch (err) {
      dispatch(pushToast({ type: 'error', message: err?.data?.message || 'Could not delete event.' }));
    }
  };

  const sortedEvents = useMemo(() => {
    const rank = { today: 0, upcoming: 1, past: 2 };
    return allEvents
      .map((e) => ({ ...e, _timing: getTimingMeta(e, today) }))
      .sort((a, b) => {
        if (rank[a._timing.status] !== rank[b._timing.status]) {
          return rank[a._timing.status] - rank[b._timing.status];
        }
        if (a._timing.status === 'past') {
          const ae = a.endDate && a.endDate >= a.date ? a.endDate : a.date;
          const be = b.endDate && b.endDate >= b.date ? b.endDate : b.date;
          return ae < be ? 1 : ae > be ? -1 : a.date < b.date ? 1 : -1;
        }
        return a.date > b.date ? 1 : a.date < b.date ? -1 : 0;
      });
  }, [allEvents, today]);

  const dateCounts = useMemo(() => ({
    all: sortedEvents.length,
    today: sortedEvents.filter((e) => e._timing.status === 'today').length,
    upcoming: sortedEvents.filter((e) => e._timing.status === 'upcoming').length,
    past: sortedEvents.filter((e) => e._timing.status === 'past').length,
  }), [sortedEvents]);

  const filteredEvents = useMemo(() => {
    const q = search.toLowerCase().trim();
    return sortedEvents.filter((e) => {
      if (typeFilter && e.type !== typeFilter) return false;
      if (dateFilter !== 'all' && e._timing.status !== dateFilter) return false;
      if (!q) return true;
      return (
        (e.title || '').toLowerCase().includes(q) ||
        (e.description || '').toLowerCase().includes(q) ||
        (e.location || '').toLowerCase().includes(q) ||
        (e.type || '').toLowerCase().includes(q) ||
        formatPKDate(e.date).toLowerCase().includes(q)
      );
    });
  }, [sortedEvents, search, typeFilter, dateFilter]);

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
      {/* Compact mobile header — matches Student Directory */}
      <div className="flex items-center justify-between gap-2 mb-3 no-print sm:hidden">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-slate-900 truncate">Events &amp; Holidays</h2>
          <p className="text-[11px] text-slate-500 leading-tight">{filteredEvents.length} shown</p>
        </div>
        {!isTeacher && (
          <button
            type="button"
            onClick={openCreate}
            className="shrink-0 flex items-center gap-1 px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New
          </button>
        )}
      </div>

      {/* Full header on sm+ (no phantom space-y margin) */}
      <div className="hidden sm:block">
        <PageHeader
          title="Events & Holidays"
          subtitle={`Upcoming events shown first · ${filteredEvents.length} shown`}
          actions={!isTeacher && (
            <button
              onClick={openCreate}
              className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Event
            </button>
          )}
        />
      </div>

      {/* Search + compact icon controls on mobile; full toolbar on sm+ */}
      <div className="bg-white border border-slate-200 rounded-xl p-2.5 sm:p-4 mb-3 sm:mb-5 text-xs">
        <div className="flex items-center gap-1.5 sm:gap-3">
          <SearchInput
            className="flex-1 min-w-0"
            placeholder="Search events..."
            value={search}
            onChange={setSearch}
          />

          {/* Mobile compact icon-only Grid / List toggle */}
          <div className="sm:hidden inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              title="Grid view"
              aria-label="Grid view"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'grid' ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              title="List view"
              aria-label="List view"
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'list' ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <List className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Mobile compact Filters icon button */}
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            title="Filters"
            aria-label="Filters"
            className={`sm:hidden relative p-2 border rounded-lg transition-colors shrink-0 cursor-pointer ${
              showFilters ? 'bg-primary-50 border-primary-300 text-primary-700' : 'border-slate-200 text-slate-600'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            {activeFilterCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-primary-600 text-white text-[9px] font-bold flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* Desktop Category & View Toggle */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="hidden sm:block px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-primary-300 cursor-pointer"
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>

          <div className="hidden sm:inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-3 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'grid' ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-md font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'list' ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" /> List
            </button>
          </div>
        </div>

        {/* Collapsible filter panel on mobile; always-visible date pills on sm+ */}
        <div className={`${showFilters ? 'block' : 'hidden'} sm:block mt-3 pt-2.5 border-t border-slate-100 space-y-2.5 sm:space-y-0`}>
          <div className="sm:hidden">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-primary-300 cursor-pointer"
            >
              <option value="">All Categories</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {DATE_FILTERS.map((f) => {
              const active = dateFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setDateFilter(f.id)}
                  className={`whitespace-nowrap shrink-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-primary-600 text-white border-primary-600 shadow-sm'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span>{f.label}</span>
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-slate-500 border border-slate-200'
                  }`}>
                    {dateCounts[f.id]}
                  </span>
                </button>
              );
            })}
          </div>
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
        /* ── Grid / Card View (mobile + desktop) ─────────────────────────── */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4 text-xs">
          {filteredEvents.map((e) => {
            const catClass = CATEGORY_STYLES[e.type] || CATEGORY_STYLES.Event;
            const dateRange = e.endDate && e.endDate !== e.date
              ? `${formatPKDate(e.date)} – ${formatPKDate(e.endDate)}`
              : formatPKDate(e.date);
            const timing = e._timing;
            const isPast = timing.status === 'past';
            const isToday = timing.status === 'today';
            return (
              <div
                key={e.id}
                className={`bg-white border rounded-xl p-3.5 sm:p-4 shadow-sm flex flex-col justify-between transition-all ${
                  isToday
                    ? 'border-emerald-300 ring-1 ring-emerald-200 hover:shadow-md'
                    : isPast
                      ? 'border-slate-200 opacity-75 hover:opacity-100'
                      : 'border-slate-200 hover:border-primary-300 hover:shadow'
                }`}
              >
                <div>
                  <div className="flex justify-between items-center gap-2 mb-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className={`px-2.5 py-0.5 rounded-full border font-semibold text-[11px] ${catClass}`}>
                        {e.type}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full border font-semibold text-[10px] inline-flex items-center gap-1 ${timing.badgeClass}`}>
                        {isToday && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />}
                        {timing.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                      {!isTeacher && (
                        <button onClick={() => openEdit(e)} title="Edit Event" className="p-2 sm:p-1.5 rounded-lg text-primary-700 hover:bg-primary-50 transition-colors cursor-pointer">
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isPrincipalOrAdmin && (
                        <button onClick={() => handleDelete(e.id)} title="Delete Event" className="p-2 sm:p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 break-words">{e.title}</h3>
                  {e.description && <p className="text-slate-600 mt-1.5 leading-relaxed break-words">{e.description}</p>}
                </div>
                <div className="mt-3.5 sm:mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                    <span className="inline-flex items-center gap-1 font-mono text-slate-600 whitespace-nowrap">
                      <CalendarDays className="w-3.5 h-3.5 text-primary-600 shrink-0" /> {dateRange}
                    </span>
                    <span className="inline-flex items-center gap-1 min-w-0 break-words">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" /> {e.location || 'School Campus'}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md whitespace-nowrap shrink-0">
                    <Wallet className="w-3 h-3 text-slate-500 shrink-0" /> {formatPKR(e.budget)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ── List View (clean rows on mobile, table on desktop) ──────────── */
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          {/* Mobile clean divided list (< sm) */}
          <div className="sm:hidden divide-y divide-slate-100">
            {filteredEvents.map((e) => {
              const catClass = CATEGORY_STYLES[e.type] || CATEGORY_STYLES.Event;
              const avatarClass = CATEGORY_AVATAR_STYLES[e.type] || CATEGORY_AVATAR_STYLES.Event;
              const { day, month } = getDateBadge(e.date);
              const timing = e._timing;
              const isToday = timing.status === 'today';
              return (
                <div key={e.id} className="p-3 flex items-center gap-3">
                  {/* Date badge */}
                  <div className={`w-10 h-10 rounded-full border shrink-0 flex flex-col items-center justify-center leading-none ${avatarClass}`}>
                    <span className="text-xs font-bold">{day}</span>
                    <span className="text-[9px] font-semibold uppercase mt-0.5">{month}</span>
                  </div>

                  {/* Info */}
                  <div className="flex-1 text-left min-w-0">
                    <div className="font-semibold text-slate-900 text-[13px] truncate">{e.title}</div>
                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                      <span className={`font-medium ${isToday ? 'text-emerald-600 font-semibold' : 'text-primary-700'}`}>
                        {timing.label}
                      </span>
                      <span className="truncate">{e.location || 'School Campus'}</span>
                      {Number(e.budget) > 0 && (
                        <span className="font-semibold text-slate-700">{formatPKR(e.budget)}</span>
                      )}
                    </div>
                    {e.description && (
                      <div className="text-[11px] text-slate-400 mt-0.5 truncate">{e.description}</div>
                    )}
                  </div>

                  {/* Category pill + action icons */}
                  <div className="shrink-0 flex flex-col items-end gap-1">
                    <span className={`px-2 py-0.5 rounded-full border font-semibold text-[10px] whitespace-nowrap ${catClass}`}>
                      {e.type}
                    </span>
                    <div className="flex items-center gap-0.5">
                      {!isTeacher && (
                        <button onClick={() => openEdit(e)} title="Edit Event" className="p-1.5 rounded hover:bg-primary-50 text-primary-600 transition-colors cursor-pointer">
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {isPrincipalOrAdmin && (
                        <button onClick={() => handleDelete(e.id)} title="Delete Event" className="p-1.5 rounded hover:bg-rose-50 text-rose-500 transition-colors cursor-pointer">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop table (≥ sm) */}
          <div className="hidden sm:block overflow-x-auto thin-scroll">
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
                  const timing = e._timing;
                  const isToday = timing.status === 'today';
                  const isPast = timing.status === 'past';
                  return (
                    <tr key={e.id} className={`hover:bg-slate-50/80 transition-colors ${isPast ? 'opacity-70 hover:opacity-100' : ''}`}>
                      <td className="py-3 px-4 max-w-md">
                        <div className="font-semibold text-slate-900">{e.title}</div>
                        {e.description && <div className="text-[11px] text-slate-500 truncate mt-0.5">{e.description}</div>}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`px-2.5 py-0.5 rounded-full border font-semibold text-[11px] ${catClass}`}>
                          {e.type}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono text-slate-700">{dateRange}</div>
                        <span className={`mt-1 px-2 py-0.5 rounded-full border font-semibold text-[10px] inline-flex items-center gap-1 ${timing.badgeClass}`}>
                          {isToday && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />}
                          {timing.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{e.location || 'School Campus'}</td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-800 whitespace-nowrap">{formatPKR(e.budget)}</td>
                      {(!isTeacher || isPrincipalOrAdmin) && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            {!isTeacher && (
                              <button onClick={() => openEdit(e)} title="Edit Event" className="p-1.5 rounded-lg text-primary-700 hover:bg-primary-50 cursor-pointer">
                                <Edit className="w-4 h-4" />
                              </button>
                            )}
                            {isPrincipalOrAdmin && (
                              <button onClick={() => handleDelete(e.id)} title="Delete Event" className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer">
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-2">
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Start Date</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setForm((p) => ({
                    ...p,
                    date: nextDate,
                    endDate: !p.endDate || p.endDate < nextDate ? nextDate : p.endDate,
                  }));
                }}
                className="w-full px-3 py-2 border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">End Date</label>
              <input
                type="date"
                min={form.date}
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
              />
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
