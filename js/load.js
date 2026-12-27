// STEP 1 — LOAD AND VALIDATE
// Turns text into records, or into a plain-English reason why it can't.
// The parsed file is frozen, so no later step can change the raw data.

import { safeText } from './format.js';

export const MAX_BYTES = 5 * 1024 * 1024;

function deepFreeze(root) {
  const stack = [root];
  while (stack.length) {
    const v = stack.pop();
    if (v && typeof v === 'object' && !Object.isFrozen(v)) {
      Object.freeze(v);
      for (const k of Object.keys(v)) stack.push(v[k]);
    }
  }
  return root;
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const fail = (status, title, message) => ({ ok: false, status, title, message });

export function loadText(text) {
  if (typeof text !== 'string' || text.trim() === '') {
    return fail('empty', 'This file is empty', 'There is nothing in it to read. Choose a file that has filings in it.');
  }
  if (text.length > MAX_BYTES) {
    return fail('too-big', 'This file is too big', 'The page reads files up to 5 MB. Split the file and try one part.');
  }
  let raw;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return fail('invalid', 'This file is not valid JSON',
      'It may be cut off, or be another type of file saved with a .json name. Export it again and retry.');
  }
  if (!isObject(raw) || !Array.isArray(raw.filings)) {
    return fail('wrong-shape', 'This file has a different layout',
      'It is valid JSON, but it has no list called “filings”. The page needs a company name and a list of filings.');
  }
  if (raw.filings.length === 0) {
    return fail('no-filings', 'There are no filings in this file',
      `The file is set up correctly${typeof raw.company === 'string' && raw.company.trim() ? ` for ${safeText(raw.company, 100)}` : ''}, but its list of filings is empty.`);
  }
  deepFreeze(raw);

  const records = [];
  const skipped = [];
  raw.filings.forEach((rec, index) => {
    if (isObject(rec) && typeof rec.form === 'string' && rec.form.trim()) records.push({ index, raw: rec });
    else skipped.push({ index, raw: rec, reason: isObject(rec) ? 'It does not say what form it is.' : 'It is not a filing record.' });
  });
  if (records.length === 0) {
    return fail('wrong-shape', 'We could not read any filing in this file',
      'The list called “filings” is there, but none of its entries says what form it is.');
  }
  const named = typeof raw.company === 'string' && raw.company.trim() !== '';
  return {
    ok: true, status: 'ok', raw, records, skipped,
    company: named ? raw.company : null,
    note: typeof raw.note === 'string' ? raw.note : null,
  };
}
