import { readFileSync } from 'node:fs';
import { loadText } from '../js/load.js';
import { cleanAll } from '../js/clean.js';
import { findIssues } from '../js/issues.js';
import { writeStory } from '../js/story.js';

export const exampleText = readFileSync(new URL('../data/filings.json', import.meta.url), 'utf8');
export function pipeline(input, today = '2026-12-27') {
  const loaded = loadText(typeof input === 'string' ? input : JSON.stringify(input));
  if (!loaded.ok) return { loaded };
  const cleaned = cleanAll(loaded.records);
  const model = findIssues(cleaned, { company: loaded.company, skipped: loaded.skipped, today });
  return { loaded, cleaned, model, story: writeStory(model, { note: loaded.note }) };
}
export const acc = (id, year, revenue, profit, extra = {}) => ({
  id, form: 'Accounts', filed: `${Number(year.slice(0, 4)) + 1}-10-20`, financial_year: year, unit: 'lakhs', revenue, profit, ...extra });
export const co = (...filings) => ({ company: 'Test Private Limited', filings });
export const issue = (r, start) => r.model.issues.find((i) => i.id.startsWith(start));
export const year = (r, start) => r.model.years.find((y) => y.start === start);
