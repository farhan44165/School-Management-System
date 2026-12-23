/**
 * db.js — Database driver switcher
 *
 * Exports a `db` proxy object that forwards every call to whichever
 * driver is active (set DB_DRIVER=supabase or DB_DRIVER=json in .env).
 *
 * Only the active driver is imported, so the inactive driver never boots
 * and never touches disk or network on startup.
 *
 * Usage in every controller / service:
 *   import { db } from '../../storage/db.js';
 */
import { DB_DRIVER } from '../config/env.js';

let driver;

if (DB_DRIVER === 'supabase') {
  const { supabaseDb } = await import('./supabaseDatabase.js');
  driver = supabaseDb;
} else {
  const { jsonDb } = await import('./jsonDatabase.js');
  driver = jsonDb;
}

export const db = driver;
