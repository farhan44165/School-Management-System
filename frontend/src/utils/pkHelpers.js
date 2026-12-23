export function formatPKR(val) {
  const num = Number(val || 0);
  const abs = Math.abs(num).toLocaleString('en-PK', { maximumFractionDigits: 0 });
  return num < 0 ? `-Rs. ${abs}` : `Rs. ${abs}`;
}

export function matchesSearch(query, ...fields) {
  const tokens = String(query || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = fields.map((f) => String(f ?? '')).join(' ').toLowerCase();
  return tokens.every((t) => haystack.includes(t));
}

export function formatPKDate(iso) {
  if (!iso) return '-';
  if (/^\d{2}-\d{2}-\d{4}$/.test(iso)) return iso;
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : iso;
}

export function formatPKDateFriendly(iso) {
  if (!iso) return '-';
  const value = String(iso);
  const ymd = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const dmy = value.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  const parts = ymd
    ? [Number(ymd[1]), Number(ymd[2]), Number(ymd[3])]
    : dmy
      ? [Number(dmy[3]), Number(dmy[2]), Number(dmy[1])]
      : null;
  if (!parts) return value;

  const [year, month, day] = parts;
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) return value;

  return new Intl.DateTimeFormat('en-PK', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function karachiToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function karachiMonth() {
  return karachiToday().slice(0, 7);
}

export const PROVINCES = [
  'Punjab',
  'Sindh',
  'Khyber Pakhtunkhwa',
  'Balochistan',
  'Islamabad Capital Territory',
  'Gilgit-Baltistan',
  'Azad Jammu and Kashmir',
];

export const PAY_METHODS = ['Cash', 'Bank Transfer', 'JazzCash', 'Easypaisa', 'Cheque', 'Card'];

export const ROLE_NAMES = {
  ADMIN: 'School Admin',
  PRINCIPAL: 'Principal',
  STAFF: 'Office Staff',
  TEACHER: 'Teacher',
};

export function downloadCSV(filename, rows) {
  if (!rows?.length) return;
  const cols = Object.keys(rows[0]);
  const lines = [
    cols.join(','),
    ...rows.map((r) => cols.map((c) => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function formatCNICInput(raw = '') {
  const digits = String(raw).replace(/\D/g, '').slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

export function formatPakPhoneInput(raw = '') {
  const str = String(raw);
  let digits = str.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('92')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  digits = digits.slice(0, 10);
  if (!digits) return '';
  if (digits.length <= 3) return `+92 ${digits}`;
  return `+92 ${digits.slice(0, 3)} ${digits.slice(3)}`;
}

export function calculateAgeFromDob(dobStr = '') {
  if (!dobStr) return '';
  const d = new Date(dobStr);
  if (Number.isNaN(d.getTime())) return '';
  const diff = Date.now() - d.getTime();
  return Math.max(0, Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000)));
}

export function getDocUrl(doc) {
  return doc?.url || doc?.dataUrl || '';
}

export function isImageDoc(doc) {
  const url = getDocUrl(doc);
  if (!url) return false;
  if (doc?.mimeType?.startsWith('image/')) return true;
  if (url.startsWith('data:image/')) return true;
  return /\.(jpe?g|png|webp|gif)(\?|$)/i.test(url);
}

export function compressImageFile(file, maxDim = 720) {
  return new Promise((resolve) => {
    if (!file || !file.type?.startsWith('image/') || file.size <= 180 * 1024) {
      return resolve(file);
    }
    const reader = new FileReader();
    reader.onerror = () => resolve(file);
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            if (!blob) return resolve(file);
            const base = (file.name || 'photo').replace(/\.[^.]+$/, '');
            resolve(new File([blob], `${base}.jpg`, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.8
        );
      };
      img.onerror = () => resolve(file);
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function readImageAsDataUrl(file, maxDim = 720) {
  return new Promise((resolve, reject) => {
    if (!file) return resolve('');
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => {
      const result = String(reader.result || '');
      if (!file.type.startsWith('image/') || file.size <= 180 * 1024) {
        return resolve(result);
      }
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => resolve(result);
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}
