// STEP 4 — WRITE THE STORY
// Turns the checked model into sentences, key numbers, chart rows and timeline entries.
// It only words things. It does not read the raw file or touch the page.

import { crore, fy, fyOfDate, lakh, list, longDate, monthYear, number, plural, safeText } from './format.js';

const ref = (r) => ({ id: r.id, index: r.index });
const result = (inr) => (inr < 0 ? `a loss of ${lakh(inr)}` : inr === 0 ? 'no profit or loss' : `a profit of ${lakh(inr)}`);
const usable = (y) => y.revenue?.value !== null && y.revenue !== null;

export function writeStory(model, { note = null } = {}) {
  const name = model.company ? safeText(model.company, 140) : 'This company';
  return {
    name, fullName: model.company && safeText(model.company, 140) !== safeText(model.company, 5000) ? safeText(model.company, 5000) : null,
    note: note ? safeText(note, 240) : null,
    sentences: sentences(model),
    numbers: keyNumbers(model),
    chart: chart(model),
    timeline: timeline(model),
    issues: model.issues,
    counts: { records: model.cleaned.length + model.skipped.length, filings: model.live.length, issues: model.issues.length },
  };
}

function sentences(m) {
  const out = [];
  const withRevenue = m.years.filter(usable);
  const last = withRevenue.at(-1);
  const born = m.incorporation?.filed.value ? monthYear(m.incorporation.filed.value) : null;
  if (last) {
    const big = last.revenue.value >= 1e7 ? ` (about ${crore(last.revenue.value)})` : '';
    const p = last.profit?.value;
    out.push(`${born ? `Incorporated in ${born}, this company` : 'This company'} reported revenue of ${lakh(last.revenue.value)}${big}${p === null || p === undefined ? '' : ` and ${result(p)}`} in ${fy(last.start)}.`);
  } else {
    out.push(`${born ? `Incorporated in ${born}, this company` : 'This company'} has no usable accounts in this file, so we cannot show how the business is doing.`);
  }

  const withProfit = m.years.filter((y) => y.profit?.value !== null && y.profit);
  if (withProfit.length > 1) {
    const losses = withProfit.filter((y) => y.profit.value < 0);
    let s;
    if (!losses.length) s = `It made no loss in any of the ${withProfit.length} years we have accounts for`;
    else if (losses.length === withProfit.length) s = `It made a loss in all ${withProfit.length} years we have accounts for`;
    else s = `It made a loss in ${losses.length > 4 ? `${losses.length} years` : list(losses.map((y) => fy(y.start)))}, and a profit in the other ${withProfit.length - losses.length === 1 ? 'year' : `${withProfit.length - losses.length} years`} we have accounts for`;
    const gaps = m.missing.length ? `; ${m.missing.length > 3 ? `${m.missing.length} years are` : `${list(m.missing.map(fy))} ${m.missing.length === 1 ? 'is' : 'are'}`} missing from the file` : '';
    out.push(`${s}${gaps}.`);
  }

  const checks = [];
  const fixed = m.years.filter((y) => y.unitFixed);
  if (fixed.length) checks.push(`the ${list(fixed.map((y) => fy(y.start)), 3)} figures, which look filed in the wrong unit and which we corrected`);
  const conflicts = m.years.filter((y) => y.status === 'conflict');
  if (conflicts.length) checks.push(`${list(conflicts.map((y) => fy(y.start)), 3)}, where the accounts disagree`);
  if (m.loans.some((l) => l.status === 'unclear')) checks.push('the bank loan, whose repayment date is not reliable');
  if (checks.length) out.push(`Before you rely on this, check ${checks.length > 1 ? `${checks.length === 2 ? 'two' : 'three'} things: ` : ''}${checks.join('; and ')}.`);
  return out;
}

function keyNumbers(m) {
  const out = [];
  const withRevenue = m.years.filter(usable);
  const last = withRevenue.at(-1);
  if (last) {
    const prev = m.years.find((y) => y.start === last.start - 1);
    let detail = '';
    const sources = [ref(last.record)];
    if (prev && usable(prev) && prev.revenue.value > 0) {
      const g = (last.revenue.value / prev.revenue.value - 1) * 100;
      detail = `${g === 0 ? 'Same as' : `${g > 0 ? 'Up' : 'Down'} ${number(Math.abs(g), 1)}% on`} ${fy(prev.start)}${prev.unitFixed ? ', using our corrected figure' : ''}`;
      sources.push(ref(prev.record));
    }
    out.push({ label: `Revenue, ${fy(last.start)}`, value: lakh(last.revenue.value), detail, sources });
    const p = last.profit?.value;
    if (p !== null && p !== undefined) {
      out.push({
        label: `${p < 0 ? 'Loss' : 'Profit'}, ${fy(last.start)}`, value: lakh(p), loss: p < 0,
        detail: last.revenue.value > 0 ? `${number(Math.abs(p) / last.revenue.value * 100, 1)}% of revenue` : '', sources: [ref(last.record)],
      });
    }
  }
  const raised = m.allotments.filter((a) => a.values.raised.value !== null);
  if (raised.length) {
    const total = raised.reduce((s, a) => s + a.values.raised.value, 0);
    const one = raised.length === 1 ? raised[0] : null;
    const shares = one?.values.shares.value;
    const when = one?.filed.value ? `, ${monthYear(one.filed.value)}` : '';
    out.push({ label: 'Raised by issuing shares', value: lakh(total), sources: raised.map(ref),
      detail: one ? (shares ? `${number(shares)} shares at ₹${number(total / shares)} each${when}` : `One share issue${when}`) : `Across ${raised.length} share issues` });
  }
  const loans = m.loans.filter((l) => l.record.values.amount.value !== null);
  if (loans.length) {
    const total = loans.reduce((s, l) => s + l.record.values.amount.value, 0);
    const n = (s) => loans.filter((l) => l.status === s).length;
    const lender = loans[0].record.values.lender.value;
    const one = { open: 'No repayment in the file', repaid: 'Repaid, per the filings', unclear: 'Repayment filed, but its date is not reliable' };
    out.push({ label: loans.length === 1 ? `Loan${lender ? ` from ${safeText(lender, 50)}` : ''}` : `${loans.length} loans registered`, value: lakh(total),
      detail: loans.length === 1 ? one[loans[0].status] : `${n('repaid')} repaid, ${n('open')} with no repayment filed${n('unclear') ? `, ${n('unclear')} unclear` : ''}`,
      sources: loans.flatMap((l) => [ref(l.record), ...(l.repayment ? [ref(l.repayment)] : [])]) });
  }
  if (m.board.known || m.board.names.length) {
    const b = m.board;
    out.push({ label: b.known && b.certain ? 'Directors' : 'Directors we know of', value: number(b.names.length),
      detail: list(b.names.map((n) => safeText(n, 60)), 4), sources: [...(m.incorporation ? [ref(m.incorporation)] : []), ...m.live.filter((r) => r.kind === 'joined' || r.kind === 'left').map(ref)] });
  }
  if (m.holders) {
    out.push({ label: 'Shareholders', value: number(m.holders.values.shareholders.value), detail: `In ${fy(m.holders.fy.value)}, the latest annual return`, sources: [ref(m.holders)] });
  }
  return out;
}

function chart(m) {
  const incYear = m.incorporation?.filed.value ? fyOfDate(m.incorporation.filed.value) : null;
  const rows = m.years.map((y) => ({
    start: y.start, label: fy(y.start), short: fy(y.start).slice(5),
    revenue: y.revenue?.value ?? null, profit: y.profit?.value ?? null,
    gap: y.status === 'missing' ? 'No accounts' : y.status === 'conflict' ? 'Accounts disagree' : 'Not usable',
    flags: [...(y.start === incYear && !m.incorporation.filed.value.endsWith('-04-01') ? ['Part year'] : []), ...y.flags],
    sources: y.record ? [ref(y.record)] : y.all.map(ref),
  }));
  return { rows, any: rows.some((r) => r.revenue !== null || r.profit !== null) };
}

function entryText(r, m) {
  const v = r.values;
  switch (r.kind) {
    case 'incorporation':
      return `Company incorporated${v.capital.value !== null ? ` with ${lakh(v.capital.value)} of capital` : ''}.${v.directors.value ? ` First directors: ${list(v.directors.value)}.` : ''}`;
    case 'return':
      return v.shareholders.value === null ? 'Annual return filed, without a usable shareholder count.' : `Annual return shows ${plural(v.shareholders.value, 'shareholder')}.`;
    case 'allotment': {
      const s = v.shares.value; const a = v.raised.value;
      return `Issued ${s === null ? 'shares' : plural(s, 'new share')}${a === null ? '' : `, raising ${lakh(a)}`}${s && a !== null ? ` (₹${number(a / s)} a share)` : ''}.`;
    }
    case 'loan':
    case 'repayment':
      return `${r.kind === 'loan' ? 'Loan registered' : 'Loan repaid'}${v.amount.value === null ? '' : `: ${lakh(v.amount.value)}`}${v.lender.value ? `, ${v.lender.value}` : ''}.`;
    case 'joined': return `${v.name.value ?? 'A director'} joined as a director.`;
    case 'left': return `${v.name.value ?? 'A director'} left as a director.`;
    case 'accounts': return accountsText(r, m);
    default: return `${r.form} filed.`;
  }
}

function accountsText(r, m) {
  const y = m.years.find((x) => x.start === r.fy.value);
  const isUsed = y?.record === r;
  const rev = isUsed ? y.revenue.value : r.values.revenue.value;
  const pro = isUsed ? y.profit.value : r.values.profit.value;
  if (rev === null && pro === null) return 'Accounts filed, but the figures cannot be used.';
  const parts = [rev === null ? null : `revenue of ${lakh(rev)}`, pro === null ? null : result(pro)].filter(Boolean).join(' and ');
  if (isUsed) return `${y.status === 'revised' ? 'Revised accounts' : 'Accounts'} show ${parts}.`;
  return y?.status === 'conflict' ? `One set of accounts shows ${parts}.` : `First version showed ${parts}. Not used.`;
}

function timeline(m) {
  const groups = new Map();
  const unclear = [];
  const entry = (r) => ({
    text: entryText(r, m), source: ref(r), sort: r.filed.value ?? '9999',
    date: r.filed.value && !m.setAside.has(r) ? `Filed ${longDate(r.filed.value)}` : m.setAside.has(r) ? `Filing says ${longDate(r.filed.value)}. ${m.setAside.get(r)}` : 'No usable date',
    muted: r.kind === 'accounts' && m.years.find((y) => y.start === r.fy.value)?.record !== r,
    flags: r.kind === 'accounts' && m.years.find((y) => y.start === r.fy.value)?.record === r ? m.years.find((y) => y.start === r.fy.value).flags : [],
  });
  const group = (s) => { if (!groups.has(s)) groups.set(s, { start: s, label: fy(s), entries: [], gap: null }); return groups.get(s); };
  for (const y of m.years) {
    const g = group(y.start);
    if (y.status === 'missing') g.gap = 'No accounts for this year in the file, so we cannot say how the company did.';
    if (y.status === 'conflict') g.gap = 'The accounts for this year disagree, so no figure is used.';
  }
  for (const r of m.live) {
    const covers = (r.kind === 'accounts' || r.kind === 'return') && r.fy.value !== null ? r.fy.value : null;
    const s = covers ?? (r.filed.value && !m.setAside.has(r) ? fyOfDate(r.filed.value) : null);
    if (s === null) unclear.push(entry(r)); else group(s).entries.push(entry(r));
  }
  const years = [...groups.values()].sort((a, b) => a.start - b.start);
  years.forEach((g) => g.entries.sort((a, b) => a.sort.localeCompare(b.sort) || a.source.index - b.source.index));
  return { years, unclear };
}
