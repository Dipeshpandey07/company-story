// STEP 2 — CLEAN
// Reads one filing at a time and puts its values into one standard form.
// It never compares filings with each other; that is the next step's job.
// Every cleaned value keeps: filing ID, position in the file, original value, reason.

import { LAKH, CRORE, safeText } from './format.js';

export const UNITS = { rupees: 1, lakhs: LAKH, crores: CRORE };
const UNIT_WORDS = new Map(Object.entries({ rupee: 'rupees', rupees: 'rupees', inr: 'rupees', rs: 'rupees', lakh: 'lakhs', lakhs: 'lakhs', lac: 'lakhs', lacs: 'lakhs', crore: 'crores', crores: 'crores', cr: 'crores' }));

const KINDS = new Map(Object.entries({
  'incorporation': 'incorporation', 'accounts': 'accounts', 'annual return': 'return',
  'share allotment': 'allotment', 'loan registered': 'loan', 'loan repaid': 'repayment',
  'director joined': 'joined', 'director left': 'left',
}));

export function makeValue(source, field, original, value, reason, extra = {}) {
  return { value, field, original, sourceId: source.id, sourceIndex: source.index, reason, changed: false, problem: null, ...extra };
}

const realDate = (y, m, d) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return y >= 1850 && y <= 2200 && t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

export function readDate(input) {
  const s = typeof input === 'string' ? input.trim() : '';
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) {
    const [y, mo, d] = m.slice(1).map(Number);
    return realDate(y, mo, d) ? { value: s, reason: 'Used as filed.' } : { value: null, problem: 'This date does not exist.' };
  }
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) {
    const [a, b, y] = m.slice(1).map(Number);
    if (a > 12 && realDate(y, b, a)) return { value: iso(y, b, a), changed: true, reason: `Read as day/month/year, because there is no month ${a}.` };
    if (b > 12 && realDate(y, a, b)) return { value: iso(y, a, b), changed: true, reason: `Read as month/day/year, because there is no month ${b}.` };
    if (realDate(y, b, a)) {
      return a === b
        ? { value: iso(y, b, a), changed: true, reason: 'Rewritten in the standard date format.' }
        : { value: iso(y, b, a), changed: true, ambiguous: true, reason: 'Read as day/month/year, the usual Indian order. It could also be month/day.' };
    }
    return { value: null, problem: 'This date does not exist.' };
  }
  return { value: null, problem: s ? 'We could not read this date.' : 'No date given.' };
}

export function readYear(input) {
  const s = typeof input === 'string' ? input.trim() : '';
  const m = /^(?:FY\s*)?(\d{4})\s*[-/–]\s*(\d{2}|\d{4})$/i.exec(s);
  if (!m) return { value: null, problem: s ? 'We could not read this financial year.' : 'No financial year given.' };
  const start = Number(m[1]);
  const end = Number(m[2]);
  const ok = m[2].length === 2 ? end === (start + 1) % 100 : end === start + 1;
  if (!ok || start < 1850 || start > 2200) return { value: null, problem: 'A financial year must cover two years in a row.' };
  return { value: start, reason: 'Used as filed.' };
}

export function readNumber(input) {
  if (typeof input === 'number') return Number.isFinite(input) ? { value: input } : { value: null, problem: 'Not a number.' };
  if (typeof input === 'string' && /^\s*-?[\d,]*\.?\d+\s*$/.test(input)) {
    const v = Number(input.replace(/,/g, ''));
    if (Number.isFinite(v)) return { value: v, changed: true, reason: 'Number was stored as text.' };
  }
  return { value: null, problem: input === undefined || input === null || input === '' ? 'Not given.' : 'Not a number.' };
}

/** Amount + unit -> whole rupees. Rounding only removes computer rounding noise (0.54 × 1 crore). */
export function toRupees(input, unitName) {
  const n = readNumber(input);
  if (n.value === null) return n;
  const unit = UNIT_WORDS.get(String(unitName ?? '').trim().toLowerCase());
  if (!unit) return { value: null, problem: unitName ? `We do not know the unit “${safeText(unitName, 30)}”.` : 'No unit given.' };
  const value = Math.round(n.value * UNITS[unit]);
  if (!Number.isSafeInteger(value)) return { value: null, problem: 'This number is too large to be real.' };
  const why = unit === 'lakhs' ? 'Used as filed.' : `Filed in ${unit}; shown in lakh so all years match.`;
  return { value, unit, changed: unit !== 'lakhs' || !!n.changed, reason: n.changed ? `${n.reason} ${why}` : why };
}

function count(input) {
  const n = readNumber(input);
  if (n.value === null) return n;
  if (!Number.isSafeInteger(n.value) || n.value < 0) return { value: null, problem: 'This should be a whole number of zero or more.' };
  return { ...n, reason: n.reason ?? 'Used as filed.' };
}
function positiveRupees(input) {
  const r = toRupees(input, 'rupees');
  if (r.value !== null && r.value < 0) return { value: null, problem: 'This amount should not be negative.' };
  return r;
}
function name(input) {
  if (typeof input !== 'string' || !input.trim()) return { value: null, problem: 'No name given.' };
  return { value: safeText(input, 120), reason: 'Used as filed.' };
}

export function cleanRecord({ index, raw }) {
  const hasId = (typeof raw.id === 'string' && raw.id.trim() !== '') || Number.isFinite(raw.id);
  const source = { index, id: hasId ? safeText(String(raw.id), 40) : `Record ${index + 1}` };
  const wrap = (field, r, original = raw[field]) =>
    makeValue(source, field, original, r.value, r.reason ?? r.problem, { ...r });
  const kind = KINDS.get(raw.form.trim().toLowerCase()) ?? 'other';
  const rec = {
    index, id: source.id, hasId, kind, raw, form: safeText(raw.form, 80),
    note: typeof raw.note === 'string' ? safeText(raw.note, 160) : null,
    revised: typeof raw.note === 'string' && /\b(revis|amend)/i.test(raw.note),
    filed: wrap('filed', readDate(raw.filed)),
    fy: null, values: {},
  };
  if (kind === 'accounts' || kind === 'return' || (raw.financial_year ?? null) !== null) rec.fy = wrap('financial_year', readYear(raw.financial_year));

  const v = rec.values;
  if (kind === 'accounts') {
    for (const f of ['revenue', 'profit']) v[f] = wrap(f, toRupees(raw[f], raw.unit));
    if (v.revenue.value !== null && v.revenue.value < 0) Object.assign(v.revenue, { value: null, problem: 'Revenue should not be negative.', reason: 'Revenue should not be negative.' });
  }
  if (kind === 'return') v.shareholders = wrap('shareholders', count(raw.shareholders));
  if (kind === 'allotment') {
    v.shares = wrap('shares', count(raw.shares));
    v.raised = wrap('raised_inr', positiveRupees(raw.raised_inr));
  }
  if (kind === 'loan' || kind === 'repayment') {
    v.lender = wrap('lender', name(raw.lender));
    v.amount = wrap('amount_inr', positiveRupees(raw.amount_inr));
  }
  if (kind === 'joined' || kind === 'left') v.name = wrap('name', name(raw.name));
  if (kind === 'incorporation') {
    v.capital = wrap('capital_inr', positiveRupees(raw.capital_inr));
    const names = Array.isArray(raw.directors) ? raw.directors.map(name).filter((n) => n.value).map((n) => n.value) : [];
    v.directors = wrap('directors', names.length ? { value: names, reason: 'Used as filed.' } : { value: null, problem: 'No directors listed.' });
  }
  return rec;
}

export const cleanAll = (records) => records.map(cleanRecord);
