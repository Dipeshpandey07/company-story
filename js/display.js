// STEP 5 — DISPLAY
// Puts the finished story on the page. All text goes in with textContent, so
// nothing inside a file can run as code. No numbers are worked out here.

import { lakh, lakhFigure, safeText } from './format.js';

const FIRST_YEARS = 12; const FIRST_ENTRIES = 8; const FIRST_ISSUES = 20; const FIRST_CHANGES = 6; const COLUMN_YEARS = 14; const MAX_LABEL_ROOM = 84;

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'text') n.textContent = v;
    else if (k === 'rich') n.append(...rich(v));
    else if (k === 'on') n.addEventListener('click', v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return n;
}
/** Keeps years, dates and amounts on one line when a sentence wraps. */
function rich(text) {
  const parts = String(text).split(/((?:FY )?\d{4}-\d{2}(?:-\d{2})?(?!\d)|\d{1,2}\/\d{1,2}\/\d{4}|₹[\d.,]*\d (?:lakh|crore))/);
  return parts.map((p, i) => (i % 2 ? el('span', { class: 'keep', text: p }) : p)).filter((p) => p !== '');
}
const main = () => document.getElementById('main');
let book = new Map(); // filing ID -> cleaned records, for the source window
let usedYears = new Map(); // record index -> year, so the window can show corrected values

/** Shows the first few items, and a button for the rest. */
function shortList(container, items, make, first, what) {
  container.append(...items.slice(0, first).map(make));
  if (items.length <= first) return container;
  const more = el('button', { type: 'button', class: 'more', text: `Show ${items.length - first} more ${what}` });
  const holder = el(container.matches('ol,ul') ? 'li' : 'div', { class: 'more-row' }, more);
  more.addEventListener('click', () => {
    const rest = items.slice(first).map(make);
    holder.replaceWith(...rest);
    const target = rest[0].querySelector('button') ?? rest[0];
    if (target === rest[0]) target.tabIndex = -1;
    target.focus();
  });
  container.append(holder);
  return container;
}

// ---- Source buttons and window -------------------------------------------------------

function chips(sources, max = 6) {
  const unique = [...new Map(sources.map((s) => [s.id, s])).values()];
  if (!unique.length) return null;
  const box = el('span', { class: 'chips' });
  box.append(...unique.slice(0, max).map((s) => el('button', { type: 'button', class: 'chip', 'aria-label': `Open filing ${s.id}`, text: s.id, on: () => openSource(s.id) })));
  if (unique.length > max) box.append(el('span', { class: 'chip-more', text: `and ${unique.length - max} more` }));
  return box;
}

const FIELD_NAMES = { filed: 'Date filed', financial_year: 'Financial year', revenue: 'Revenue', profit: 'Profit', shareholders: 'Shareholders', shares: 'Shares', raised_inr: 'Money raised', lender: 'Lender', amount_inr: 'Loan amount', name: 'Name', capital_inr: 'Capital', directors: 'Directors' };
const MONEY = new Set(['revenue', 'profit', 'raised_inr', 'amount_inr', 'capital_inr']);
function plain(v) {
  if (v.value === null) return 'Not used';
  if (MONEY.has(v.field)) return `${v.value < 0 ? 'loss of ' : ''}${lakh(v.value)}`;
  if (v.field === 'financial_year') return `${v.value}-${String((v.value + 1) % 100).padStart(2, '0')}`;
  return Array.isArray(v.value) ? v.value.join(', ') : String(v.value);
}

function openSource(id) {
  const dialog = document.getElementById('source');
  const records = book.get(id) ?? [];
  const body = records.slice(0, 5).flatMap((r) => {
    const y = usedYears.get(r.index);
    const values = [r.filed, r.fy, ...Object.values(r.values)].filter(Boolean).map((v) => (y && y[v.field]) || v);
    const raw = JSON.stringify(r.raw, null, 2);
    return [
      el('h3', { text: `${r.form}${records.length > 1 ? `, record ${r.index + 1} in the file` : ''}` }),
      el('p', { class: 'small', text: 'As it is in the file' }),
      el('pre', { tabindex: '0', role: 'region', 'aria-label': `Raw record ${id}` }, raw.length > 4000 ? `${raw.slice(0, 4000)}\n… cut here, the record is very long` : raw),
      el('table', { class: 'plain' },
        el('thead', {}, el('tr', {}, ...['Value', 'We used', 'Why'].map((t) => el('th', { scope: 'col', text: t })))),
        el('tbody', {}, ...values.map((v) => el('tr', {},
          el('th', { scope: 'row', text: FIELD_NAMES[v.field] ?? v.field }), el('td', { rich: safeText(plain(v), 300) }), el('td', { text: v.reason ?? '' }))))),
    ];
  });
  dialog.replaceChildren(
    el('div', { class: 'dialog-head' }, el('h2', { id: 'source-title', text: `Filing ${id}` }), el('button', { type: 'button', text: 'Close', on: () => dialog.close() })),
    ...body);
  dialog.showModal();
  dialog.scrollTop = 0;
}

// ---- 1. Story --------------------------------------------------------------------------

function storySection(s) {
  return el('section', { class: 'wrap story', 'aria-labelledby': 'name' },
    el('div', { class: 'story-text' },
      el('h1', { id: 'name', class: s.name.length > 60 ? 'long' : null, text: s.name }),
      s.fullName && el('details', {}, el('summary', { text: 'Show the full name' }), el('p', { class: 'break', text: s.fullName })),
      ...s.sentences.map((t, i) => el('p', { class: i === 0 ? 'lead' : 'lead-more', rich: t })),
      s.note && el('p', { class: 'note', text: `Note in the file: ${s.note}` })),
    s.numbers.length ? el('div', { class: 'numbers' },
      el('h2', { text: 'Key numbers' }),
      el('dl', {}, ...s.numbers.map((n) => el('div', { class: n.loss ? 'loss' : null },
        el('dt', { rich: n.label }),
        el('dd', {}, el('span', { class: 'big', text: n.value }), n.detail && el('span', { class: 'detail', rich: n.detail })), el('dd', { class: 'from' }, chips(n.sources, 4)))))) : null);
}

// ---- 2. Charts ---------------------------------------------------------------------------

function chartFigure(rows, field, title) {
  const values = rows.map((r) => r[field]).filter((v) => v !== null);
  const top = Math.max(0, ...values); const bottom = Math.min(0, ...values);
  const span = top - bottom || 1;
  // Rows, not columns, when there are many years or very wide figures.
  const widest = Math.max(...values.map((v) => lakhFigure(v).length + (v < 0 ? 5 : 0)), 0);
  const many = rows.length > COLUMN_YEARS || rows.length * widest > MAX_LABEL_ROOM;
  const fig = el('figure', { class: `chart ${many ? 'many' : ''} ${bottom < 0 ? 'has-loss' : ''}` });
  const zero = (-bottom / span) * 100;
  fig.style.setProperty('--zero', zero);
  fig.style.setProperty('--room', `${Math.max(4.25, widest * 0.62 + 0.5)}rem`);
  const bars = rows.map((r) => {
    const v = r[field];
    const plot = el('span', { class: 'plot' });
    if (v === null) plot.append(el('span', { class: 'gap', text: r.gap }));
    else {
      plot.append(
        el('span', { class: `bar ${v < 0 ? 'neg' : ''} ${r.flags.includes('Unit corrected') ? 'fixed' : ''}` }),
        el('span', { class: `val ${v < 0 ? 'neg' : ''}`, text: `${v < 0 ? 'Loss ' : ''}${lakhFigure(v)}` }));
      plot.style.setProperty('--h', (Math.abs(v) / span) * 100);
    }
    return el('li', {},
      el('span', { class: 'yr' }, el('span', { class: 'visually-hidden', text: 'FY ' }), rows.length > COLUMN_YEARS ? r.label.slice(3) : r.short, ...r.flags.map((f) => el('small', { text: f }))), plot);
  });
  fig.append(
    el('figcaption', {}, el('h3', { text: title }), el('span', { text: '₹ lakh' })),
    el('ol', { class: 'bars', tabindex: many ? '0' : null, 'aria-label': `${title} by financial year, in lakh rupees` }, ...bars));
  return fig;
}

function chartSection(c) {
  const sec = el('section', { class: 'wrap', 'aria-labelledby': 'h-chart' }, el('h2', { id: 'h-chart', text: 'Revenue and profit' }));
  if (!c.any) {
    sec.append(el('p', { class: 'empty', text: 'There are no accounts with usable figures in this file, so there is nothing to chart.' }));
    return sec;
  }
  const gaps = c.rows.some((r) => r.revenue === null || r.profit === null);
  const losses = c.rows.some((r) => r.profit < 0);
  sec.append(
    el('p', { class: 'intro', text: `Every year is in lakh rupees; 100 lakh is 1 crore. The two charts use different scales.${losses ? ' Losses are striped and sit on the other side of the zero line.' : ''}${gaps ? ' A dashed box means there is no usable figure. It does not mean zero.' : ''}` }),
    el('div', { class: 'charts' }, chartFigure(c.rows, 'revenue', 'Revenue'), chartFigure(c.rows, 'profit', losses ? 'Profit or loss' : 'Profit')));
  const cell = (v, r) => el('td', { class: 'num', text: v === null ? r.gap : `${v < 0 ? 'Loss ' : ''}${lakhFigure(v)}` });
  sec.append(el('details', { class: 'table-view' }, el('summary', { text: 'See these figures as a table' }),
    el('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': 'Table of revenue and profit' },
      el('table', { class: 'plain' },
        el('thead', {}, el('tr', {}, el('th', { scope: 'col', text: 'Year' }), el('th', { scope: 'col', class: 'num', text: 'Revenue, ₹ lakh' }), el('th', { scope: 'col', class: 'num', text: 'Profit, ₹ lakh' }), el('th', { scope: 'col', text: 'Note' }), el('th', { scope: 'col', text: 'Filing' }))),
        el('tbody', {}, ...c.rows.map((r) => el('tr', {}, el('th', { scope: 'row', text: r.label }), cell(r.revenue, r), cell(r.profit, r), el('td', { text: r.flags.join(', ') }), el('td', {}, chips(r.sources) ?? 'None'))))))));
  return sec;
}

// ---- 3. Timeline ---------------------------------------------------------------------------

const entryItem = (e) => el('li', { class: e.muted ? 'muted' : null },
  el('p', { rich: e.text }),
  el('p', { class: 'meta' }, chips([e.source]), el('span', { text: e.date }), ...e.flags.map((f) => el('span', { class: 'flag', text: f }))));

function yearItem(g) {
  return el('li', { class: `year ${g.gap ? 'is-gap' : ''}` }, el('h3', { text: g.label }),
    el('div', {}, g.gap && el('p', { class: 'gap-note', text: g.gap }), g.entries.length ? shortList(el('ul', {}), g.entries, entryItem, FIRST_ENTRIES, 'filings') : null));
}

function timelineSection(t) {
  const ol = shortList(el('ol', { class: 'timeline' }), t.years, yearItem, FIRST_YEARS, 'years');
  return el('section', { class: 'wrap', 'aria-labelledby': 'h-time' }, el('h2', { id: 'h-time', text: 'Year by year' }),
    el('p', { class: 'intro', text: 'Accounts and annual returns sit in the year they cover. Everything else sits in the year it was filed. Press a filing number to see the original record.' }),
    t.years.length ? ol : null,
    t.unclear.length ? el('div', { class: 'timeline unclear' }, el('div', { class: 'year is-gap' }, el('h3', { text: 'Date unclear' }), shortList(el('ul', {}), t.unclear, entryItem, FIRST_ENTRIES, 'filings'))) : null);
}

// ---- 4. What we found ------------------------------------------------------------------------

const GROUPS = [['error', 'Problems we dealt with'], ['gap', 'Not in the file'], ['unusual', 'Unusual, but may be fine']];

function changeRow(c) {
  return el('tr', {}, el('th', { scope: 'row' }, ...rich(c.label), c.sourceId && el('small', { text: c.sourceId })), el('td', { rich: c.original }), el('td', { class: 'used', rich: c.used }));
}
function issueItem(i) {
  const body = el('tbody');
  if (i.changes.length) {
    body.append(...i.changes.slice(0, FIRST_CHANGES).map(changeRow));
    if (i.changes.length > FIRST_CHANGES) {
      const cell = el('td', { colspan: '3' }); const row = el('tr', { class: 'more-row' }, cell);
      const shown = i.changes.slice(FIRST_CHANGES, FIRST_CHANGES + 200);
      const b = el('button', { type: 'button', class: 'more', text: `Show ${shown.length} more` });
      b.addEventListener('click', () => { const rest = shown.map(changeRow); row.replaceWith(...rest); rest[0].tabIndex = -1; rest[0].focus(); });
      cell.append(b); body.append(row);
    }
  }
  const done = [el('p', {}, el('strong', { text: 'What we did: ' }), ...rich(i.action)),
    el('p', { class: 'meta' }, chips(i.sources), el('span', { text: `How sure we are: ${i.confidence}` }))];
  const has = i.changes.length > 0;
  return el('li', { class: 'issue' },
    el('div', { class: 'issue-text' }, el('h4', { rich: i.title }), el('p', { rich: i.problem }), ...(has ? done : [])),
    has ? el('table', { class: 'changes' }, el('caption', { class: 'visually-hidden', text: `Original and used values: ${i.title}` }),
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, el('span', { class: 'visually-hidden', text: 'Value' })), el('th', { scope: 'col', text: 'In the file' }), el('th', { scope: 'col', text: 'We used' }))), body) : el('div', { class: 'issue-text' }, ...done));
}

function issuesSection(issues) {
  const sec = el('section', { class: 'wrap', 'aria-labelledby': 'h-found' }, el('h2', { id: 'h-found', text: 'What we found in the data' }));
  if (!issues.length) {
    sec.append(el('p', { class: 'empty', text: 'Our checks found no problems. That does not prove the filings are right, only that they agree with each other.' }));
    return sec;
  }
  sec.append(el('p', { class: 'intro', text: 'The original file is never changed. Where we used a different value, both are shown.' }));
  for (const [key, title] of GROUPS) {
    const some = issues.filter((i) => i.group === key);
    if (some.length) sec.append(el('h3', { class: 'group', text: title }), shortList(el('ul', { class: 'issues' }), some, issueItem, FIRST_ISSUES, 'findings'));
  }
  return sec;
}

// ---- Page --------------------------------------------------------------------------------------

export function showStory(story, cleaned, model) {
  book = new Map();
  for (const r of cleaned) { if (!book.has(r.id)) book.set(r.id, []); book.get(r.id).push(r); }
  usedYears = new Map(model.years.filter((y) => y.record).map((y) => [y.record.index, y]));
  document.title = `${safeText(story.name, 70)}: company story from filings`;
  main().replaceChildren(storySection(story), chartSection(story.chart), timelineSection(story.timeline), issuesSection(story.issues));
  return `Showing ${story.name}: ${story.counts.records} records read, ${story.counts.issues} findings.`;
}

export function showProblem({ title, message }) {
  document.title = `${title}: company story from filings`;
  main().replaceChildren(el('div', { class: 'wrap state' }, el('h1', { text: title }), el('p', { text: message }),
    el('p', {}, 'Use “Open another file” at the top to try a different one.'),
    el('details', {}, el('summary', { text: 'What the file should look like' }),
      el('pre', { tabindex: '0', role: 'region', 'aria-label': 'Example file' }, '{\n  "company": "Name of the company",\n  "filings": [\n    {\n      "id": "S1",\n      "form": "Accounts",\n      "filed": "2024-10-30",\n      "financial_year": "2023-24",\n      "unit": "lakhs",\n      "revenue": 120.5,\n      "profit": 8.2\n    }\n  ]\n}'))));
  return `${title}. ${message}`;
}
