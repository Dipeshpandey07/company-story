// Connects the steps: load -> clean -> find issues -> write story -> display.

import { loadText, MAX_BYTES } from './load.js';
import { cleanAll } from './clean.js';
import { findIssues } from './issues.js';
import { writeStory } from './story.js';
import { showStory, showProblem } from './display.js';

const EXAMPLE = 'data/filings.json';
const $ = (id) => document.getElementById(id);
let turn = 0; // ignores a slow file if a newer one was chosen

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function run(text) {
  const loaded = loadText(text);
  if (!loaded.ok) return showProblem(loaded);
  const cleaned = cleanAll(loaded.records);
  const model = findIssues(cleaned, { company: loaded.company, skipped: loaded.skipped, today: localToday() });
  return showStory(writeStory(model, { note: loaded.note }), cleaned, model);
}

function finish(message, isExample) {
  $('back').hidden = isExample;
  $('status').textContent = message;
}

function guarded(text) {
  try { return run(text); } catch (e) {
    console.error(e);
    return showProblem({ title: 'We could not finish reading this file', message: 'Something in it is not what the page expects. Nothing was changed or sent. Try another file.' });
  }
}

async function openExample() {
  const mine = ++turn;
  let text;
  try {
    const res = await fetch(EXAMPLE);
    if (!res.ok) throw new Error(String(res.status));
    text = await res.text();
  } catch {
    if (mine === turn) finish(showProblem({ title: 'The example did not load', message: 'Check your connection and reload, or open a file of your own.' }), true);
    return;
  }
  if (mine === turn) finish(guarded(text), true);
}

async function openFile(file) {
  const mine = ++turn;
  let message;
  if (file.size > MAX_BYTES) {
    message = showProblem({ title: 'This file is too big', message: 'The page reads files up to 5 MB. Split the file and try one part.' });
  } else {
    let text;
    try { text = await file.text(); } catch { text = null; }
    if (mine !== turn) return;
    message = text === null
      ? showProblem({ title: 'We could not open this file', message: 'Your browser would not let us read it. Try choosing it again.' })
      : guarded(text);
  }
  finish(message, false);
  window.scrollTo(0, 0);
  $('main').focus({ preventScroll: true });
}

$('choose').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', (e) => { const [f] = e.target.files; e.target.value = ''; if (f) openFile(f); });
$('back').addEventListener('click', async () => { await openExample(); window.scrollTo(0, 0); $('main').focus({ preventScroll: true }); });
openExample();
