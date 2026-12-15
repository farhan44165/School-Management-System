import { EVENT_CATEGORIES } from '../../config/env.js';
import { db } from '../../storage/db.js';
import { uid } from '../../utils/dateKarachi.js';
import { hasText, nonNegativeAmount } from '../../utils/inputCheck.js';

export function listEvents(req, res) {
  const list = [...db.read().events].sort((a, b) => (a.date > b.date ? 1 : -1));
  res.json({ success: true, data: list });
}

export async function createEvent(req, res, next) {
  try {
    const { title, type = 'Event', date, endDate, location = 'School Campus', budget = 0, description = '' } = req.body || {};
    if (!hasText(title) || !hasText(date) || !EVENT_CATEGORIES.includes(type) || !nonNegativeAmount(budget)) {
      return res.status(400).json({ success: false, message: 'Valid title, type, date, and budget required.' });
    }
    const created = await db.commit((draft) => {
      const evt = {
        id: uid('evt'),
        title: title.trim(),
        type,
        date,
        endDate: endDate || date,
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
    const updated = await db.commit((draft) => {
      const evt = draft.events.find((e) => e.id === req.params.id);
      if (!evt) throw Object.assign(new Error('Event not found.'), { statusCode: 404 });
      Object.assign(evt, {
        title: title.trim(),
        type,
        date,
        endDate: endDate || date,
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


