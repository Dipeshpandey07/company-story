// STEP 3 — FIND ISSUES
// Compares filings with each other, decides which value to use, and writes down why.
// Output: one model with the years, loans, people and a list of issues.
//
// Issue groups: 'error'   = the filings cannot be right as they stand
//               'gap'     = something is not in the file
//               'unusual' = could be fine; we changed nothing

import { UNITS } from './clean.js';
import { fy, fyLabel, fyOfDate, longDate, lakh, list, number, plural, safeText } from './format.js';

export const JUMP = 20;      // a year this many times smaller/bigger than its neighbours is suspicious
export const NEAR = 4;       // a corrected value must land within this many times of both neighbours

const ref = (r) => ({ id: r.id, index: r.index });
const refs = (rs) => rs.map(ref);
const show = (v) => v === undefined || v === null || v === '' ? 'nothing' : safeText(v, 60);
const ids = (rs, max = 6) => list([...new Set(rs.map((r) => r.id))], max);
const sameKey = (r) => JSON.stringify([r.form.toLowerCase(), r.filed.value ?? r.filed.original ?? null, r.fy?.value ?? null, r.note,
  Object.entries(r.values).map(([k, v]) => [k, v.value ?? v.original ?? null]), r.kind === 'other' ? r.raw : null]);
const times = (a, b) => (a > b ? a / b : b / a);
const groupBy = (items, key) => {
  const m = new Map();
  for (const i of items) { const k = key(i); if (!m.has(k)) m.set(k, []); m.get(k).push(i); }
  return m;
};

export function findIssues(cleaned, { company = null, skipped = [], today = null } = {}) {
  const issues = [];
  const add = (group, id, title, problem, action, confidence, sources, changes = []) =>
    issues.push({ group, id, title, problem, action, confidence, sources, changes });

  if (!company) add('gap', 'no-company', 'The company has no name', 'The file does not give a company name.', 'We call it “this company”.', 'High', []);
  if (skipped.length) {
    add('error', 'unreadable', `${plural(skipped.length, 'record')} could not be read`,
      `${skipped[0].reason} Position in the file: ${list(skipped.map((s) => String(s.index + 1)))}.`, 'Left out. Everything else is still used.', 'High', []);
  }

  // ---- 1. Copies and clashing IDs -------------------------------------------------
  const dropped = new Set();
  const byId = groupBy(cleaned.filter((r) => r.hasId), (r) => r.id);
  for (const [id, group] of byId) {
    if (group.length < 2) continue;
    const kinds = groupBy(group, sameKey);
    for (const same of kinds.values()) {
      if (same.length < 2) continue;
      const keep = same.find((r) => !r.filed.changed) ?? same[0];
      const out = same.filter((r) => r !== keep);
      out.forEach((r) => dropped.add(r));
      const dateDiffers = out.filter((r) => r.filed.original !== keep.filed.original);
      add('error', `duplicate-${id}`, `${id} appears ${same.length === 2 ? 'twice' : `${number(same.length)} times`}`,
        dateDiffers.length ? 'The copies say the same thing; only the date is written differently.' : 'The copies are exactly the same.',
        'Counted once.', 'High', refs(same),
        [dateDiffers.length
          ? { label: 'Date filed', sourceId: id, original: `${show(dateDiffers[0].filed.original)} and ${show(keep.filed.original)}`, used: keep.filed.value ?? show(keep.filed.original) }
          : { label: 'Records counted', sourceId: id, original: number(same.length), used: '1' }]);
    }
    if (kinds.size > 1) {
      add('error', `id-clash-${id}`, `${id} is used for different filings`, 'One filing ID should belong to one filing, but these records do not match.',
        'We kept them all and treated each as its own filing.', 'Medium', refs(group));
    }
  }
  const live = cleaned.filter((r) => !dropped.has(r));

  // ---- 2. Values we could not read, and dates we had to interpret ------------------
  const broken = [];
  for (const r of live) {
    for (const v of [r.filed, r.fy, ...Object.values(r.values)]) if (v?.problem) broken.push({ r, v });
  }
  if (broken.length) {
    const rs = [...new Set(broken.map((b) => b.r))];
    add('error', 'unusable-values', `${plural(broken.length, 'value')} could not be used`,
      `Some values are missing or make no sense, for example “${show(broken[0].v.field)}” in ${broken[0].r.id}: ${broken[0].v.problem}`,
      'Left blank. We never guess a number.', 'High', refs(rs),
      broken.map(({ r, v }) => ({ label: v.field, sourceId: r.id, original: show(v.original), used: 'Not used' })));
  }
  const vague = live.filter((r) => r.filed.ambiguous);
  const reDated = live.filter((r) => r.filed.changed && !r.filed.ambiguous);
  if (vague.length) {
    add('error', 'ambiguous-dates', `${plural(vague.length, 'date')} can be read two ways`, 'The day and month could be swapped.',
      'Read as day/month/year, the usual Indian order.', 'Medium', refs(vague), vague.map((r) => ({ label: 'Date filed', sourceId: r.id, original: show(r.filed.original), used: r.filed.value })));
  }
  if (reDated.length) {
    add('error', 'date-format', `${plural(reDated.length, 'date')} written in another format`, 'Most dates are year-month-day, but not these.',
      'Rewritten in one format. The day itself did not change.', 'High', refs(reDated), reDated.map((r) => ({ label: 'Date filed', sourceId: r.id, original: show(r.filed.original), used: r.filed.value })));
  }

  // ---- 3. One set of accounts per year ---------------------------------------------
  const accounts = live.filter((r) => r.kind === 'accounts' && r.fy.value !== null);
  const years = new Map();
  const pick = (r) => ({ ...r.values.revenue });
  for (const [start, group] of groupBy(accounts, (r) => r.fy.value)) {
    const figures = groupBy(group, (r) => `${r.values.revenue.value}|${r.values.profit.value}`);
    let used = null; let status = 'ok';
    const inOrder = [...group].sort((a, b) => (a.filed.value ?? '').localeCompare(b.filed.value ?? ''));
    const revised = inOrder.filter((r) => r.revised);
    if (group.length === 1) used = group[0];
    else if (revised.length && revised.at(-1) === inOrder.at(-1)) { used = revised.at(-1); status = 'revised'; }
    else if (figures.size === 1) used = inOrder[0];
    else status = 'conflict';

    if (status === 'revised') {
      const before = inOrder.filter((r) => r !== used);
      const old = before.at(-1);
      add('error', `revised-${start}`, `${fy(start)} was filed again with new figures`,
        `${ids(before)} came first. ${used.id} followed on ${longDate(used.filed.value)} and is marked “${used.note}”.`,
        `Used the revised filing. The first version stays on the timeline.`, 'High', refs([...before, used]),
        ['revenue', 'profit'].filter((f) => old.values[f].value !== used.values[f].value)
          .map((f) => ({ label: f === 'revenue' ? 'Revenue' : 'Profit', sourceId: `${old.id}, then ${used.id}`, original: money(old.values[f].value), used: money(used.values[f].value) })));
    } else if (status === 'conflict') {
      add('error', `conflict-${start}`, `${fy(start)} has accounts that disagree`,
        `${ids(group)} give different figures and none is clearly the latest revision.`, 'Shown as a gap. We do not pick a side.', 'High', refs(group),
        inOrder.map((r) => ({ label: 'Revenue', sourceId: r.id, original: money(r.values.revenue.value), used: 'Not used' })));
    } else if (group.length > 1) {
      add('error', `same-accounts-${start}`, `${fy(start)} accounts were filed more than once`, `${ids(group)} give the same figures.`, 'Counted once.', 'High', refs(group));
    }
    years.set(start, {
      start, status, record: used, all: inOrder,
      revenue: used ? pick(used) : null, profit: used ? { ...used.values.profit } : null,
      flags: status === 'revised' ? ['Revised'] : [],
    });
  }
  const sorted = [...years.values()].sort((a, b) => a.start - b.start);

  // ---- 4. Figures filed in the wrong unit ------------------------------------------
  const known = sorted.filter((y) => y.revenue?.value > 0);
  const asFiled = known.map((y) => y.revenue.value);
  known.forEach((y, i) => {
    if (i === 0 || i === known.length - 1) return;
    const [prev, now, next] = [asFiled[i - 1], asFiled[i], asFiled[i + 1]];
    const tooSmall = now * JUMP <= prev && now * JUMP <= next;
    const tooBig = now >= prev * JUMP && now >= next * JUMP;
    if (!tooSmall && !tooBig) return;
    const fits = Object.entries(UNITS).map(([unit, size]) => ({ unit, factor: size / UNITS[y.revenue.unit] }))
      .filter(({ unit, factor }) => unit !== y.revenue.unit && times(now * factor, prev) <= NEAR && times(now * factor, next) <= NEAR);
    if (fits.length !== 1) return;
    const { unit, factor } = fits[0];
    const was = y.revenue.unit;
    const changes = [];
    for (const f of ['revenue', 'profit']) {
      const v = y[f];
      if (v?.value === null || v?.value === undefined) continue;
      const fixed = Math.round(v.value * factor);
      changes.push({ label: f === 'revenue' ? 'Revenue' : 'Profit', sourceId: y.record.id, original: `${show(v.original)} ${was}`, used: `${show(v.original)} ${unit}, which is ${money(fixed)}` });
      Object.assign(v, { value: fixed, changed: true, reason: `Filed as “${was}”, but it only fits the years around it if read as “${unit}”.` });
    }
    y.flags.push('Unit corrected');
    y.unitFixed = { was, unit };
    const [a, b] = [known[i - 1], known[i + 1]];
    add('error', `unit-${y.start}`, `${fy(y.start)} looks filed in the wrong unit`,
      `Read as ${was}, revenue would ${tooSmall ? 'fall' : 'jump'} from ${money(prev)} in ${fy(a.start)} to ${money(now)}, then ${tooSmall ? 'jump' : 'fall'} to ${money(next)} in ${fy(b.start)}.`,
      `Read as ${unit} instead, which fits both years. This is our reading, not a corrected filing, so confirm it with the company.`, 'High, but inferred', [ref(y.record)], changes);
  });
  for (let i = 1; i < known.length; i += 1) {
    const [a, b] = [known[i - 1], known[i]];
    if (times(a.revenue.value, b.revenue.value) < JUMP) continue;
    if (!b.flags.includes('Check unit')) b.flags.push('Check unit');
    add('unusual', `jump-${b.start}`, `Revenue changes ${number(times(a.revenue.value, b.revenue.value), 0)} times over by ${fy(b.start)}`,
      `It goes from ${money(a.revenue.value)} in ${fy(a.start)} to ${money(b.revenue.value)}. That may be a unit mistake, but the file cannot prove it.`,
      'Shown as filed. Check the unit.', 'Low', refs([a.record, b.record]));
  }

  // ---- 5. Mixed units ---------------------------------------------------------------
  const usedAccounts = sorted.filter((y) => y.record);
  const converted = usedAccounts.filter((y) => !y.unitFixed && y.revenue.unit && y.revenue.unit !== 'lakhs');
  const unitsSeen = new Set(accounts.map((r) => r.values.revenue.unit).filter(Boolean));
  if (unitsSeen.size > 1 && converted.length) {
    add('error', 'mixed-units', `Amounts are filed in ${list([...unitsSeen])}`, 'Comparing them as they are would give nonsense.',
      'Changed everything to lakh. 100 lakh is 1 crore.', 'High', converted.map((y) => ref(y.record)),
      converted.flatMap((y) => ['revenue', 'profit'].filter((f) => y[f].value !== null)
        .map((f) => ({ label: `${f === 'revenue' ? 'Revenue' : 'Profit'}, ${fy(y.start)}`, sourceId: y.record.id, original: `${show(y[f].original)} ${y[f].unit}`, used: money(y[f].value) }))));
  }

  // ---- 6. Years with nothing in the file --------------------------------------------
  const missing = [];
  if (sorted.length) {
    for (let s = sorted[0].start; s <= sorted.at(-1).start; s += 1) {
      if (!years.has(s)) { missing.push(s); years.set(s, { start: s, status: 'missing', record: null, all: [], revenue: null, profit: null, flags: [] }); }
    }
    if (missing.length) {
      add('gap', 'missing-accounts', `No accounts for ${missing.length > 3 ? `${missing.length} years` : list(missing.map(fy))}`,
        `The file has accounts before and after, but none for ${list(missing.map(fy))}.`,
        'Left as a gap in the charts. Not zero, and not estimated.', 'High', [],
        missing.slice(0, 12).map((s) => ({ label: fy(s), sourceId: null, original: 'Not in the file', used: 'Gap' })));
    }
  } else {
    add('gap', 'no-accounts', 'There are no usable accounts', 'The file has no accounts with a readable financial year.', 'No charts are shown.', 'High', []);
  }

  // ---- 7. Dates that cannot be true --------------------------------------------------
  const inc = live.find((r) => r.kind === 'incorporation' && r.filed.value);
  const setAside = new Map(); // record -> reason its date is not used
  const clue = idClue(live);
  if (inc) {
    const early = live.filter((r) => r !== inc && r.filed.value && r.filed.value < inc.filed.value);
    if (early.length) {
      early.forEach((r) => setAside.set(r, 'Dated before the company was incorporated.'));
      add('error', 'before-incorporation', `${plural(early.length, 'filing')} dated before the company existed`, `Incorporation was filed on ${longDate(inc.filed.value)} (${inc.id}).`,
        'Kept, but listed under “Date unclear”.', 'High', refs(early), early.slice(0, 12).map((r) => ({ label: r.form, sourceId: r.id, original: show(r.filed.original), used: 'Date unclear' })));
    }
  }
  const tooSoon = live.filter((r) => (r.kind === 'accounts' || r.kind === 'return') && r.fy.value !== null && r.filed.value && r.filed.value <= `${r.fy.value + 1}-03-31`);
  if (tooSoon.length) {
    tooSoon.forEach((r) => setAside.set(r, 'Dated before its financial year ended.'));
    add('error', 'before-year-end', `${plural(tooSoon.length, 'filing')} dated before the year ended`, `A year’s accounts or return cannot be filed before 31 March. See ${ids(tooSoon)}.`,
      'Kept the figures, but the date is marked as unclear.', 'High', refs(tooSoon), tooSoon.slice(0, 12).map((r) => ({ label: `${r.form}, ${fy(r.fy.value)}`, sourceId: r.id, original: show(r.filed.original), used: 'Date unclear' })));
  }
  if (today) {
    const future = live.filter((r) => r.filed.value && r.filed.value > today);
    if (future.length) {
      future.forEach((r) => setAside.set(r, 'Dated in the future.'));
      add('error', 'future', `${plural(future.length, 'filing')} dated in the future`, `See ${ids(future)}.`, 'Kept, but listed under “Date unclear”.', 'High', refs(future));
    }
  }

  // ---- 8. Loans ----------------------------------------------------------------------
  const loans = live.filter((r) => r.kind === 'loan').map((r) => ({ record: r, repayment: null, status: 'open' }));
  const key = (r) => `${(r.values.lender.value ?? '?').toLowerCase()}|${r.values.amount.value}`;
  for (const p of live.filter((r) => r.kind === 'repayment')) {
    const same = loans.filter((l) => !l.repayment && key(l.record) === key(p));
    const inOrder = same.find((l) => l.record.filed.value && p.filed.value && l.record.filed.value <= p.filed.value);
    const match = inOrder ?? same[0];
    if (!match) {
      add('error', `loan-unknown-${p.index}`, 'A repaid loan was never registered', `${p.id} says a loan was repaid, but no loan with that lender and amount is in the file.`, 'Shown on the timeline, but not matched to a loan.', 'Medium', [ref(p)]);
      continue;
    }
    match.repayment = p;
    if (inOrder) { match.status = 'repaid'; continue; }
    match.status = 'unclear';
    if (!match.record.filed.value || !p.filed.value) continue; // already reported as an unreadable date
    setAside.set(p, 'Dated before the loan was registered.');
    const c = clue.get(p);
    add('error', `loan-order-${p.index}`, 'The loan was “repaid” before it was registered',
      `${p.id} dates the repayment ${longDate(p.filed.value)}. ${match.record.id} registers the same loan on ${longDate(match.record.filed.value)}.`
        + (c ? ` The filing number of ${p.id} sits between ${c.before.id} (${longDate(c.before.filed.value)}) and ${c.after.id} (${longDate(c.after.filed.value)}), so the real date may be in that gap. That is a clue, not proof.` : ''),
      'Kept both filings but did not use the repayment date or guess a new one. Ask for proof that the loan is closed.', 'High that it is wrong; the true date is unknown', refs([match.record, p]),
      [{ label: 'Repayment date', sourceId: p.id, original: show(p.filed.original), used: 'Date unclear' }]);
  }

  // ---- 9. Directors ------------------------------------------------------------------
  const board = new Map();
  const norm = (s) => s.toLowerCase();
  for (const n of live.find((r) => r.kind === 'incorporation')?.values.directors.value ?? []) board.set(norm(n), n);
  const hadStart = board.size > 0;
  const moves = live.filter((r) => (r.kind === 'joined' || r.kind === 'left') && r.values.name.value)
    .sort((a, b) => (a.filed.value ?? '9').localeCompare(b.filed.value ?? '9') || (a.kind === 'joined' ? 0 : 1) - (b.kind === 'joined' ? 0 : 1));
  const odd = [];
  for (const m of moves) {
    const n = m.values.name.value;
    if (m.kind === 'joined') { if (board.has(norm(n))) odd.push({ m, why: `${n} joined, but was already a director` }); board.set(norm(n), n); }
    else { if (!board.delete(norm(n))) odd.push({ m, why: `${n} left, but was never recorded as joining` }); }
  }
  if (odd.length) {
    add('error', 'directors', 'Director records do not add up', `${odd[0].why} (${odd[0].m.id}).${odd.length > 1 ? ` There ${odd.length === 2 ? 'is 1 more like this' : `are ${odd.length - 1} more like this`}.` : ''}`,
      'Kept the filings. The list of current directors may be incomplete.', 'Medium', refs(odd.map((o) => o.m)));
  }

  // ---- 10. Shareholders and annual returns ---------------------------------------------
  const returns = live.filter((r) => r.kind === 'return' && r.fy.value !== null).sort((a, b) => a.fy.value - b.fy.value);
  const allotments = live.filter((r) => r.kind === 'allotment');
  const holders = returns.filter((r) => r.values.shareholders.value !== null);
  const moved = [];
  for (let i = 1; i < holders.length; i += 1) if (holders[i].values.shareholders.value !== holders[i - 1].values.shareholders.value) moved.push([holders[i - 1], holders[i]]);
  if (moved.length) {
    const [a, b] = moved[0];
    const between = allotments.filter((s) => s.filed.value && fyOfDate(s.filed.value) > a.fy.value && fyOfDate(s.filed.value) <= b.fy.value);
    add('unusual', 'shareholders', moved.length === 1
      ? `Shareholders went from ${number(a.values.shareholders.value)} to ${number(b.values.shareholders.value)}, but the file does not say who`
      : `The number of shareholders changed ${number(moved.length)} times`,
    `${a.id} counts ${number(a.values.shareholders.value)} in ${fy(a.fy.value)}; ${b.id} counts ${number(b.values.shareholders.value)} in ${fy(b.fy.value)}. ${between.length ? `Shares were issued in between (${ids(between)}), which could explain it, but no names are given.` : 'No share issue in between explains it.'}`,
    'Used the counts as filed. We do not show who owns what.', 'High', refs([a, ...between, b]));
  }
  if (sorted.length) {
    const have = new Set(live.filter((r) => r.kind === 'return' && r.fy.value !== null).map((r) => r.fy.value));
    const lacking = [];
    for (let s = sorted[0].start; s <= sorted.at(-1).start; s += 1) if (!have.has(s)) lacking.push(s);
    if (lacking.length) {
      add('gap', 'missing-returns', `Annual returns are missing for ${lacking.length} of ${sorted.at(-1).start - sorted[0].start + 1} years`,
        `There is none for ${list(lacking.map(fyLabel))}.`, 'Nothing filled in. The shareholder count is only as fresh as the last return.', 'High', refs(returns));
    }
  }

  // ---- 11. Unusual timing ----------------------------------------------------------------
  const late = usedAccounts.map((y) => y.all[0]).filter((r) => r.filed.value && !setAside.has(r) && r.filed.value > `${r.fy.value + 1}-10-30`);
  if (late.length) {
    const only2020 = late.every((r) => r.fy.value === 2019 && r.filed.value <= '2021-01-30');
    add('unusual', 'late-accounts', late.length === 1 ? `${fy(late[0].fy.value)} accounts came later than usual` : `${late.length} years’ accounts came later than usual`,
      `${late.length === 1 ? `${late[0].id} was filed on ${longDate(late[0].filed.value)}` : `See ${ids(late)}`}; accounts are normally in by 30 October.${only2020 ? ' For that year the government let companies hold their annual meeting up to 31 December 2020, so this may well be on time.' : ''}`,
      'Changed nothing.', 'High', refs(late));
  }
  const outOfOrder = [...clue.keys()].filter((r) => !setAside.has(r));
  if (outOfOrder.length) {
    const r = outOfOrder[0]; const c = clue.get(r);
    add('unusual', 'id-order', 'Filing numbers and dates run in a different order',
      outOfOrder.length === 1 && c.after
        ? `${r.id} has a lower number than ${c.after.id} but is dated later (${longDate(r.filed.value)} against ${longDate(c.after.filed.value)}).`
        : `The dates of ${ids(outOfOrder)} do not follow their numbers.`,
      'Used the dates as filed. Number order is only a clue.', 'Medium', refs(outOfOrder.length === 1 && c.after ? [r, c.after] : outOfOrder));
  }
  if (today && sorted.length) {
    const lastDue = today > `${today.slice(0, 4)}-10-30` ? Number(today.slice(0, 4)) - 1 : Number(today.slice(0, 4)) - 2;
    const last = sorted.at(-1).start;
    if (lastDue > last) {
      add('gap', 'stale', `The newest accounts are for ${fy(last)}`, `Accounts for ${fy(lastDue)} would normally be filed by 30 October ${lastDue + 1}. The file does not say when it was made, so it may just be older.`,
        'Nothing filled in. Check for a newer filing.', 'Medium', [ref(sorted.at(-1).record ?? sorted.at(-1).all[0])]);
    }
  }
  const unknown = live.filter((r) => r.kind === 'other');
  if (unknown.length) {
    add('gap', 'unknown-forms', `${plural(unknown.length, 'filing')} of a type we do not read`, `For example “${unknown[0].form}” (${unknown[0].id}).`, 'Listed on the timeline by name only.', 'High', refs(unknown));
  }

  const order = { error: 0, gap: 1, unusual: 2 };
  const weight = (i) => { const k = ['unit-', 'loan-order', 'conflict', 'revised'].findIndex((s) => i.id.startsWith(s)); return k < 0 ? 9 : k; };
  issues.sort((a, b) => order[a.group] - order[b.group] || weight(a) - weight(b));

  return {
    company, cleaned, live, dropped, issues, setAside, loans, allotments, skipped, missing,
    years: [...years.values()].sort((a, b) => a.start - b.start),
    incorporation: live.find((r) => r.kind === 'incorporation') ?? null,
    holders: holders.at(-1) ?? null,
    board: { names: [...board.values()], known: hadStart, certain: odd.length === 0, last: moves.at(-1) ?? null },
  };
}

function money(inr) {
  if (inr === null || inr === undefined) return 'Not usable';
  return inr < 0 ? `loss of ${lakh(inr)}` : lakh(inr);
}

/** Records whose date breaks the order of filing numbers, with the in-order filings on each side. */
export function idClue(records) {
  const items = records.map((r) => ({ r, m: /^([A-Za-z]*)0*(\d{1,15})$/.exec(r.id) }))
    .filter(({ r, m }) => m && r.hasId && r.filed.value)
    .map(({ r, m }) => ({ r, prefix: m[1], n: Number(m[2]) }));
  const out = new Map();
  for (const group of groupBy(items, (i) => i.prefix).values()) {
    group.sort((a, b) => a.n - b.n || a.r.index - b.r.index);
    // Longest run of filings whose dates do go up; whatever is outside it is out of order.
    const tails = []; const prev = new Array(group.length).fill(-1);
    group.forEach((g, i) => {
      let lo = 0; let hi = tails.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (group[tails[mid]].r.filed.value <= g.r.filed.value) lo = mid + 1; else hi = mid; }
      if (lo > 0) prev[i] = tails[lo - 1];
      tails[lo] = i;
    });
    const good = new Set();
    for (let i = tails.at(-1) ?? -1; i >= 0; i = prev[i]) good.add(i);
    let before = null;
    const after = new Array(group.length).fill(null);
    for (let i = group.length - 1, a = null; i >= 0; i -= 1) { after[i] = a; if (good.has(i)) a = group[i].r; }
    group.forEach((g, i) => { if (good.has(i)) before = g.r; else out.set(g.r, { before, after: after[i] }); });
  }
  return out;
}
