/**
 * Per-class, per-section Roll Number utilities.
 * Roll numbers always start from 1 inside each (classId, section) pair.
 */

const groupKey = (classId, section) => `${String(classId || '').trim()}::${String(section || 'A').trim().toUpperCase()}`;

export function computeNextRollNo(students = [], classId, section = 'A', excludeId = null) {
  const key = groupKey(classId, section);
  let maxRoll = 0;
  for (const s of students) {
    if (!s || (excludeId && s.id === excludeId)) continue;
    if (s.status === 'Alumni' || s.status === 'Transferred') continue;
    if (groupKey(s.classId, s.section) !== key) continue;
    const n = Number(s.rollNo);
    if (Number.isInteger(n) && n > maxRoll) maxRoll = n;
  }
  return maxRoll + 1;
}

export function isRollNoTaken(students = [], classId, section = 'A', rollNo, excludeId = null) {
  const target = Number(rollNo);
  if (!Number.isInteger(target) || target < 1) return false;
  const key = groupKey(classId, section);
  return students.some((s) => {
    if (!s || (excludeId && s.id === excludeId)) return false;
    if (s.status === 'Alumni' || s.status === 'Transferred') return false;
    return groupKey(s.classId, s.section) === key && Number(s.rollNo) === target;
  });
}

/**
 * Ensures every student in the given array has a valid sequential rollNo
 * starting from 1 within their (classId, section). Preserves existing valid
 * unique roll numbers and fills missing/duplicate ones deterministically.
 */
export function ensureRollNumbers(students = []) {
  if (!Array.isArray(students) || students.length === 0) return false;
  let changed = false;

  const groups = new Map();
  for (const s of students) {
    if (!s) continue;
    const key = groupKey(s.classId, s.section);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }

  for (const list of groups.values()) {
    // Deterministic ordering by admissionNo then id
    list.sort((a, b) => {
      const admA = String(a.admissionNo || '');
      const admB = String(b.admissionNo || '');
      if (admA !== admB) return admA.localeCompare(admB, undefined, { numeric: true });
      return String(a.id || '').localeCompare(String(b.id || ''));
    });

    const used = new Set();
    for (const s of list) {
      const n = Number(s.rollNo);
      if (Number.isInteger(n) && n >= 1 && !used.has(n)) {
        used.add(n);
      }
    }

    const assigned = new Set();
    let next = 1;
    for (const s of list) {
      const n = Number(s.rollNo);
      if (Number.isInteger(n) && n >= 1 && !assigned.has(n)) {
        if (s.rollNo !== n) {
          s.rollNo = n;
          changed = true;
        }
        assigned.add(n);
        continue;
      }
      while (used.has(next) || assigned.has(next)) next++;
      s.rollNo = next;
      assigned.add(next);
      used.add(next);
      changed = true;
    }
  }

  return changed;
}

export function compareByRollNo(a, b) {
  const ra = Number(a?.rollNo);
  const rb = Number(b?.rollNo);
  const hasA = Number.isInteger(ra) && ra > 0;
  const hasB = Number.isInteger(rb) && rb > 0;
  if (hasA && hasB && ra !== rb) return ra - rb;
  if (hasA && !hasB) return -1;
  if (!hasA && hasB) return 1;
  return String(a?.admissionNo || '').localeCompare(String(b?.admissionNo || ''), undefined, { numeric: true });
}
