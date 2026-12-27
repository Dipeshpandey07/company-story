// Small helpers shared by every step: safe text, dates, years and money words.
// Money is always held as whole rupees and only turned into lakh for display.

export const LAKH = 100000;
export const CRORE = 10000000;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

/** Text from a file is untrusted: drop control and direction-changing characters, and cap the length. */
export function safeText(value, max = 160) {
  let s = typeof value === 'string' ? value : value === undefined ? '' : JSON.stringify(value) ?? '';
  s = s.replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, ' ')
    .replace(/\s+/g, ' ').trim();
  const chars = Array.from(s);
  return chars.length > max ? chars.slice(0, max - 1).join('').trimEnd() + '…' : s;
}

export function number(n, digits = 2) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits }).format(n);
}

/** Rupees -> bare lakh figure, e.g. 112460000 -> "1,124.6" */
export function lakhFigure(inr) {
  const v = Math.abs(inr) / LAKH;
  if (v !== 0 && v < 0.01) return 'under 0.01';
  return number(v);
}

/** Rupees -> "₹1,124.6 lakh". The sign is said in words ("loss of"), never by a small minus. */
export const lakh = (inr) => `₹${lakhFigure(inr)} lakh`;
export const crore = (inr) => `₹${number(Math.abs(inr) / CRORE)} crore`;

export function longDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
export function monthYear(iso) {
  const [y, m] = iso.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** Financial years are held by the year they start in: 2016 means FY 2016-17. */
export const fyLabel = (start) => `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
export const fy = (start) => `FY ${fyLabel(start)}`;
export function fyOfDate(iso) {
  const [y, m] = iso.split('-').map(Number);
  return m >= 4 ? y : y - 1;
}

export function list(items, max = 8) {
  const a = items.length > max ? [...items.slice(0, max), `${items.length - max} more`] : items;
  if (a.length < 2) return a.join('');
  return `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
}
export const plural = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
