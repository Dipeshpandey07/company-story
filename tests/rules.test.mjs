import test from 'node:test';
import assert from 'node:assert/strict';
import { loadText } from '../js/load.js';
import { readDate, readYear, readNumber, toRupees, cleanRecord } from '../js/clean.js';
import { safeText } from '../js/format.js';
import { pipeline, exampleText, acc, co, issue, year } from './helpers.mjs';

// ---------- The example file ----------
const ex = pipeline(exampleText);

test('example: 19 records read, S1081 counted once', () => {
  assert.equal(ex.cleaned.length, 19);
  assert.equal(ex.model.live.length, 18);
  assert.deepEqual(issue(ex, 'duplicate-S1081').changes[0], { label: 'Date filed', sourceId: 'S1081', original: '29/10/2019 and 2019-10-29', used: '2019-10-29' });
});
test('example: all years in rupees, FY 2020-21 is null and not zero', () => {
  assert.deepEqual(ex.model.years.map((y) => [y.start, y.revenue?.value ?? null, y.profit?.value ?? null]), [
    [2016, 1840000, -310000], [2017, 9640000, 410000], [2018, 21470000, 1820000], [2019, 19830000, -2260000], [2020, null, null],
    [2021, 41290000, 2980000], [2022, 63800000, 5400000], [2023, 89100000, 7700000], [2024, 112460000, 10230000]]);
});
test('example: S1239 read as crores, with original and reason kept', () => {
  const v = year(ex, 2023).revenue;
  assert.equal(v.sourceId, 'S1239'); assert.equal(v.original, 8.91); assert.equal(v.changed, true); assert.match(v.reason, /lakhs.*crores/);
});
test('example: revised FY 2021-22 uses S1171, S1166 stays on the timeline', () => {
  assert.equal(year(ex, 2021).record.id, 'S1171');
  const e = ex.story.timeline.years.find((g) => g.start === 2021).entries;
  assert.deepEqual(e.map((x) => [x.source.id, x.muted]), [['S1166', true], ['S1171', false]]);
});
test('example: impossible loan date is set aside, not replaced', () => {
  assert.equal(ex.model.loans[0].status, 'unclear');
  assert.deepEqual(ex.story.timeline.unclear.map((e) => e.source.id), ['S1190']);
  assert.match(issue(ex, 'loan-order').problem, /S1171 .* S1204/);
});
test('example: two directors now, and no director error', () => {
  assert.deepEqual(ex.model.board.names, ['Meera Joshi', 'Farah Khan']); assert.equal(issue(ex, 'directors'), undefined);
});
test('example: exact list of findings', () => {
  assert.deepEqual(ex.model.issues.map((i) => i.id), ['unit-2023', 'loan-order-14', 'revised-2021', 'duplicate-S1081', 'mixed-units', 'missing-accounts', 'missing-returns', 'stale', 'shareholders', 'late-accounts', 'id-order']);
});
test('raw data is untouched and cannot be changed', () => {
  assert.deepEqual(ex.loaded.raw, JSON.parse(exampleText));
  assert.throws(() => { ex.loaded.raw.filings[0].id = 'x'; }, TypeError);
});
test('every cleaned value keeps filing ID, original value and a reason', () => {
  for (const r of ex.cleaned) for (const v of [r.filed, r.fy, ...Object.values(r.values)].filter(Boolean)) {
    assert.equal(v.sourceId, r.raw.id); assert.deepEqual(v.original, r.raw[v.field]); assert.ok(v.reason, `${r.id} ${v.field}`);
  }
});
test('story is 2 or 3 sentences', () => assert.ok([2, 3].includes(ex.story.sentences.length)));

// ---------- Single-value rules ----------
test('dates', () => {
  assert.equal(readDate('2019-10-29').value, '2019-10-29');
  assert.equal(readDate('29/10/2019').value, '2019-10-29');
  assert.equal(readDate('10/29/2019').value, '2019-10-29');
  const v = readDate('05/06/2020'); assert.equal(v.value, '2020-06-05'); assert.equal(v.ambiguous, true);
  assert.ok(!readDate('05/05/2020').ambiguous);
  for (const bad of ['2021-02-30', '31/02/2021', '2020-13-01', 'soon', '', null, 20200101, {}]) assert.equal(readDate(bad).value, null, String(bad));
  assert.equal(readDate('29/02/2020').value, '2020-02-29');
});
test('financial years', () => {
  assert.equal(readYear('2016-17').value, 2016); assert.equal(readYear('FY 2016-2017').value, 2016); assert.equal(readYear('1999-00').value, 1999);
  for (const bad of ['2016-18', '2016', '16-17', null, 2016]) assert.equal(readYear(bad).value, null, String(bad));
});
test('units convert exactly, without computer rounding noise', () => {
  assert.equal(toRupees(0.54, 'crores').value, 5400000); assert.equal(toRupees(96.4, 'lakhs').value, 9640000);
  assert.equal(toRupees(1840000, 'rupees').value, 1840000); assert.equal(toRupees('2,14,700', 'Rupees').value, 214700);
  for (const u of ['dollars', undefined, null, 'constructor', '__proto__']) assert.equal(toRupees(5, u).value, null, String(u));
  assert.equal(toRupees(1e300, 'crores').value, null);
});
test('numbers', () => {
  for (const bad of ['abc', '', null, undefined, true, [], {}, '1e5', '--4']) assert.equal(readNumber(bad).value, null, String(bad));
  assert.equal(readNumber(0).value, 0);
});
test('a form called "constructor" is just an unknown form', () => assert.equal(cleanRecord({ index: 0, raw: { id: 'A1', form: 'constructor' } }).kind, 'other'));
test('hidden and direction-changing characters are removed from file text', () => assert.equal(safeText('a\u202Eb\u0000c\nd'), 'a b c d'));

// ---------- Rules across filings ----------
test('a real fall in revenue is not "corrected"', () => {
  const r = pipeline(co(acc('A1', '2018-19', 600, 1), acc('A2', '2019-20', 60, -90), acc('A3', '2020-21', 700, 1)));
  assert.equal(year(r, 2019).revenue.value, 6000000); assert.equal(issue(r, 'unit-'), undefined);
});
test('a wrong unit in the newest year is flagged but not changed', () => {
  const r = pipeline(co(acc('A1', '2018-19', 600, 1), acc('A2', '2019-20', 700, 1), acc('A3', '2020-21', 8, 1)));
  assert.equal(year(r, 2020).revenue.value, 800000); assert.ok(issue(r, 'jump-2020')); assert.equal(issue(r, 'unit-'), undefined);
});
test('a too-small year that no unit explains is left alone', () => {
  const r = pipeline(co(acc('A1', '2018-19', 5000, 1), acc('A2', '2019-20', 9, 1), acc('A3', '2020-21', 6000, 1)));
  assert.equal(year(r, 2019).revenue.value, 900000); assert.ok(issue(r, 'jump-2019'));
});
test('accounts that disagree without a revision become a gap', () => {
  const r = pipeline(co(acc('A1', '2018-19', 100, 1), acc('A2', '2018-19', 150, 1)));
  assert.equal(year(r, 2018).revenue, null); assert.ok(issue(r, 'conflict-2018')); assert.match(r.story.chart.rows[0].gap, /disagree/);
});
test('a "revised" filing that is older than the other one is a conflict', () => {
  const r = pipeline(co(acc('A1', '2018-19', 100, 1, { note: 'Revised', filed: '2019-05-01' }), acc('A2', '2018-19', 150, 1)));
  assert.equal(year(r, 2018).status, 'conflict');
});
test('same ID with different content keeps both and says so', () => {
  const r = pipeline(co(acc('A1', '2018-19', 100, 1), acc('A1', '2019-20', 120, 1)));
  assert.equal(r.model.live.length, 2); assert.ok(issue(r, 'id-clash-A1'));
});
test('two identical filings without an ID are not merged', () => {
  const a = acc('x', '2018-19', 100, 1); delete a.id;
  assert.equal(pipeline(co(a, a)).model.dropped.size, 0);
});
test('unreadable dates do not make different filings look like copies', () => {
  const r = pipeline(co(acc('A1', '2018-19', 100, 1, { filed: 'soon' }), acc('A1', '2018-19', 100, 1, { filed: 'later' })));
  assert.equal(r.model.dropped.size, 0);
});
test('loans: normal, open, and repaid but never registered', () => {
  const L = (id, form, filed, amount_inr) => ({ id, form, filed, lender: 'Bank', amount_inr });
  const r = pipeline(co(L('A1', 'Loan registered', '2019-01-01', 500000), L('A2', 'Loan repaid', '2020-01-01', 500000), L('A3', 'Loan registered', '2020-02-01', 900000), L('A4', 'Loan repaid', '2020-03-01', 7)));
  assert.deepEqual(r.model.loans.map((l) => l.status), ['repaid', 'open']); assert.ok(issue(r, 'loan-unknown'));
});
test('directors who leave without joining are reported', () => {
  assert.match(issue(pipeline(co({ id: 'A1', form: 'Director left', filed: '2020-01-01', name: 'Q' })), 'directors').problem, /never recorded/);
});
test('dates before incorporation, before year end and in the future', () => {
  const r = pipeline(co({ id: 'A1', form: 'Incorporation', filed: '2018-05-01', capital_inr: 1, directors: ['A'] },
    { id: 'A2', form: 'Share allotment', filed: '2017-01-01', shares: 1, raised_inr: 5 }, acc('A3', '2019-20', 5, 1, { filed: '2019-12-01' }), { id: 'A4', form: 'Director joined', filed: '2090-01-01', name: 'Z' }));
  for (const k of ['before-incorporation', 'before-year-end', 'future']) assert.ok(issue(r, k), k);
  assert.equal(r.story.timeline.unclear.length, 2);
});

// ---------- Bad files ----------
test('bad files give a friendly state', () => {
  const s = (t) => loadText(t).status;
  assert.equal(s(''), 'empty'); assert.equal(s('  \n'), 'empty'); assert.equal(s('{"a":'), 'invalid'); assert.equal(s('<html>'), 'invalid');
  for (const t of ['[]', 'null', '5', '{}', '{"filings":{}}', '{"filings":[null,5,"x"]}']) assert.equal(s(t), 'wrong-shape', t);
  assert.equal(s('{"company":"A","filings":[]}'), 'no-filings');
  assert.equal(s('x'.repeat(5 * 1024 * 1024 + 1)), 'too-big');
});
test('incomplete files still work, with blanks and no guesses', () => {
  const r = pipeline({ filings: [null, { form: 'Accounts' }, { id: 'A2', form: 'Accounts', financial_year: '2020-21', unit: 'lakhs', revenue: 5 }, { id: 'A3', form: 'Loan repaid' }, { id: 'A4', form: 'Incorporation' }, { id: 'A5', form: 'Mystery' }] });
  assert.equal(r.story.name, 'This company'); assert.equal(year(r, 2020).profit.value, null);
  for (const k of ['no-company', 'unreadable', 'unusable-values', 'unknown-forms']) assert.ok(issue(r, k), k);
  assert.doesNotMatch(JSON.stringify(r.story), /NaN|undefined|Infinity/);
});
test('zero revenue does not divide by zero', () => {
  const r = pipeline(co(acc('A1', '2018-19', 0, 0), acc('A2', '2019-20', 0, -2)));
  assert.doesNotMatch(JSON.stringify(r.story), /NaN|Infinity/);
});
test('500 filings finish quickly', () => {
  const f = Array.from({ length: 500 }, (_, i) => acc(`B${1000 + i}`, `${1900 + (i % 100)}-${String((1901 + (i % 100)) % 100).padStart(2, '0')}`, 100 + i, i % 7 - 2));
  const t = performance.now(); const r = pipeline(co(...f));
  assert.equal(r.cleaned.length, 500); assert.ok(performance.now() - t < 1000);
});
test('random junk never crashes the page logic', () => {
  let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const junk = [null, undefined, '', 'x', -1, 0, 1e308, '29/10/2019', '2019-10-29', '2016-17', '2019-20', 'lakhs', 'crores', [], {}, ['A', 3], true, 'Revised', 'S12', 'S1'];
  const forms = ['Accounts', 'Annual return', 'Incorporation', 'Share allotment', 'Loan registered', 'Loan repaid', 'Director left', 'Director joined', 'Other', '__proto__'];
  const keys = ['id', 'filed', 'financial_year', 'unit', 'revenue', 'profit', 'shareholders', 'shares', 'raised_inr', 'lender', 'amount_inr', 'name', 'capital_inr', 'directors', 'note'];
  for (let n = 0; n < 1500; n += 1) {
    const filings = Array.from({ length: 1 + rnd(12) }, () => Object.fromEntries([['form', forms[rnd(forms.length)]], ...keys.map((k) => [k, junk[rnd(junk.length)]])]));
    const r = pipeline({ company: junk[rnd(junk.length)], filings });
    assert.doesNotMatch(JSON.stringify(r.story), /NaN|undefined|Infinity/);
  }
});
