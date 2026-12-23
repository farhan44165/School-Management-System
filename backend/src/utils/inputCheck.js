export function hasText(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

export function validEmail(v) {
  return typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
}

export function validPakPhone(v) {
  if (typeof v !== 'string') return false;
  const digits = v.replace(/[\s\-()]/g, '');
  return /^(\+92|0)?3\d{9}$/.test(digits) || /^(\+92|0)?\d{2,3}\d{7,8}$/.test(digits);
}

export function validCnic(v) {
  if (!v) return true;
  const s = String(v).trim();
  return /^\d{5}-\d{7}-\d{1}$/.test(s) || /^\d{13}$/.test(s);
}

export function positiveAmount(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0;
}

export function nonNegativeAmount(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0;
}

export function validISODate(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
}

export function validCity(v) {
  if (!v) return true;
  const s = String(v).trim();
  if (!s) return true;
  return /[a-zA-Z]/.test(s) && /^[a-zA-Z\s.\-']+$/.test(s);
}

export function validPersonName(v) {
  if (!hasText(v)) return false;
  const s = String(v).trim();
  return /[a-zA-Z]/.test(s);
}

export function matchesSearch(query, ...fields) {
  const tokens = String(query || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = fields.map((f) => String(f ?? '')).join(' ').toLowerCase();
  return tokens.every((t) => haystack.includes(t));
}
