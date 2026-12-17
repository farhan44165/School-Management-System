import crypto from 'crypto';

function extractKarachiParts(dateObj = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const result = {};
  for (const part of fmt.formatToParts(dateObj)) {
    if (part.type !== 'literal') result[part.type] = part.value;
  }
  return result;
}

export function todayKarachiISO(dateObj = new Date()) {
  const p = extractKarachiParts(dateObj);
  return `${p.year}-${p.month}-${p.day}`;
}

export function monthKarachiKey(dateObj = new Date()) {
  const p = extractKarachiParts(dateObj);
  return `${p.year}-${p.month}`;
}

export function timeKarachiHM(dateObj = new Date()) {
  const p = extractKarachiParts(dateObj);
  return `${p.hour}:${p.minute}`;
}

export function timestampKarachi(dateObj = new Date()) {
  const p = extractKarachiParts(dateObj);
  return `${p.day}-${p.month}-${p.year} ${p.hour}:${p.minute}:${p.second} PKT`;
}

export function toDDMMYYYY(isoStr) {
  if (!isoStr) return '';
  if (/^\d{2}-\d{2}-\d{4}$/.test(isoStr)) return isoStr;
  const m = String(isoStr).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : isoStr;
}

export function compactDateParts(dateObj = new Date()) {
  return extractKarachiParts(dateObj);
}

export function uid(prefix = 'rec') {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}
