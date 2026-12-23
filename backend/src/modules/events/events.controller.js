import { EVENT_CATEGORIES } from '../../config/env.js';
import { db } from '../../storage/db.js';
import { todayKarachiISO, uid } from '../../utils/dateKarachi.js';
import { hasText, nonNegativeAmount } from '../../utils/inputCheck.js';

function diffDaysISO(fromISO, toISO) {
  const [fy, fm, fd] = String(fromISO).split('-').map(Number);
  const [ty, tm, td] = String(toISO).split('-').map(Number);
  const fromUtc = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const toUtc = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.round((toUtc - fromUtc) / 86400000);
}

export function sortEventsByUpcoming(events = [], today = todayKarachiISO()) {
  const enriched = events.map((e) => {
    const start = String(e.date || '');
    const end = String(e.endDate && e.endDate >= start ? e.endDate : start);
    let timingStatus = 'upcoming';
    let daysUntil = diffDaysISO(today, start);
    if (start <= today && end >= today) {
      timingStatus = 'today';
      daysUntil = 0;
    } else if (end < today) {
      timingStatus = 'past';
      daysUntil = diffDaysISO(today, end); // negative
    }
    return { ...e, endDate: end, timingStatus, daysUntil };
  });

  const rank = { today: 0, upcoming: 1, past: 2 };
  return enriched.sort((a, b) => {
    if (rank[a.timingStatus] !== rank[b.timingStatus]) {
      return rank[a.timingStatus] - rank[b.timingStatus];
    }
    if (a.timingStatus === 'past') {
      // Most recent past event first
      return a.endDate < b.endDate ? 1 : a.endDate > b.endDate ? -1 : a.date < b.date ? 1 : -1;
    }
    // Today/ongoing & upcoming: soonest date first
    return a.date > b.date ? 1 : a.date < b.date ? -1 : 0;
  });
}

export function listEvents(req, res) {
  const today = todayKarachiISO();
  const list = sortEventsByUpcoming(db.read().events || [], today);
  res.json({ success: true, data: list, today });
}

export async function createEvent(req, res, next) {
  try {
    const { title, type = 'Event', date, endDate, location = 'School Campus', budget = 0, description = '' } = req.body || {};
    if (!hasText(title) || !hasText(date) || !EVENT_CATEGORIES.includes(type) || !nonNegativeAmount(budget)) {
      return res.status(400).json({ success: false, message: 'Valid title, type, date, and budget required.' });
    }
    const safeEndDate = endDate && endDate >= date ? endDate : date;
    const created = await db.commit((draft) => {
      const evt = {
        id: uid('evt'),
        title: title.trim(),
        type,
        date,
        endDate: safeEndDate,
        location: location.trim(),
        budget: Number(budget) || 0,
        description: description.trim(),
      };
      draft.events.push(evt);
      db.appendAudit(draft, { user: req.user, action: 'EVENT_CREATED', module: 'Events', details: `Added ${evt.type}: ${evt.title} (${evt.date}).` });
      return evt;
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
}

export async function updateEvent(req, res, next) {
  try {
    const { title, type = 'Event', date, endDate, location = 'School Campus', budget = 0, description = '' } = req.body || {};
    if (!hasText(title) || !hasText(date) || !EVENT_CATEGORIES.includes(type) || !nonNegativeAmount(budget)) {
      return res.status(400).json({ success: false, message: 'Valid title, type, date, and budget required.' });
    }
    const safeEndDate = endDate && endDate >= date ? endDate : date;
    const updated = await db.commit((draft) => {
      const evt = draft.events.find((e) => e.id === req.params.id);
      if (!evt) throw Object.assign(new Error('Event not found.'), { statusCode: 404 });
      Object.assign(evt, {
        title: title.trim(),
        type,
        date,
        endDate: safeEndDate,
        location: location.trim(),
        budget: Number(budget) || 0,
        description: description.trim(),
      });
      db.appendAudit(draft, { user: req.user, action: 'EVENT_UPDATED', module: 'Events', details: `Updated ${evt.type}: ${evt.title}.` });
      return evt;
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteEvent(req, res, next) {
  try {
    await db.commit((draft) => {
      draft.events = draft.events.filter((e) => e.id !== req.params.id);
    });
    res.json({ success: true, message: 'Event deleted.' });
  } catch (err) {
    next(err);
  }
}


