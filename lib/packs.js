// Question packs: loading, validation and importing (JSON or CSV).
const fs = require('fs');
const path = require('path');

const PACK_DIR = path.join(__dirname, '..', 'packs');
const IMPORT_DIR = path.join(PACK_DIR, 'imported');
fs.mkdirSync(IMPORT_DIR, { recursive: true });

let packs = new Map(); // id -> pack

function slug(s) {
  return String(s || 'pack').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'pack';
}

// Accepts many shapes so hand-written packs "just work".
function normaliseQuestion(raw, i) {
  if (!raw || typeof raw !== 'object') throw new Error(`Question ${i + 1}: not an object`);
  const question = String(raw.question ?? raw.q ?? raw.text ?? '').trim();
  if (!question) throw new Error(`Question ${i + 1}: missing "question"`);
  let options = raw.options ?? raw.choices ?? raw.answers;
  let answer = raw.answer ?? raw.correct ?? raw.correctAnswer;

  // Alternative shape: { correct: "x", wrong: ["a","b","c"] }
  if (!Array.isArray(options) && raw.wrong) {
    options = [String(answer), ...[].concat(raw.wrong)];
    answer = 0;
  }
  if (!Array.isArray(options)) throw new Error(`Question ${i + 1}: "options" must be a list`);
  options = options.map((o) => String(o).trim()).filter(Boolean);
  if (options.length < 2 || options.length > 6) throw new Error(`Question ${i + 1}: needs 2–6 options`);

  let idx = -1;
  if (typeof answer === 'number') idx = answer;
  else if (typeof answer === 'string') {
    const a = answer.trim();
    if (/^[A-Fa-f]$/.test(a) && !options.some((o) => o.toLowerCase() === a.toLowerCase())) idx = a.toUpperCase().charCodeAt(0) - 65;
    else if (/^\d+$/.test(a) && !options.includes(a)) idx = Number(a);
    else idx = options.findIndex((o) => o.toLowerCase() === a.toLowerCase());
  }
  if (idx < 0 || idx >= options.length) throw new Error(`Question ${i + 1}: "answer" doesn't match any option`);

  return {
    category: String(raw.category ?? raw.round ?? 'General Knowledge').trim() || 'General Knowledge',
    question,
    options,
    answer: idx,
    fact: raw.fact ? String(raw.fact).trim() : '',
    difficulty: raw.difficulty ? String(raw.difficulty).toLowerCase() : '',
  };
}

function normalisePack(raw, fallbackName) {
  if (Array.isArray(raw)) raw = { name: fallbackName, questions: raw };
  if (!raw || !Array.isArray(raw.questions)) throw new Error('Pack must contain a "questions" list');
  const name = String(raw.name || fallbackName || 'Imported pack').trim();
  const questions = raw.questions.map(normaliseQuestion);
  if (!questions.length) throw new Error('Pack has no questions');
  return {
    id: slug(raw.id || name),
    name,
    description: String(raw.description || '').trim(),
    author: String(raw.author || '').trim(),
    emoji: raw.emoji ? String(raw.emoji) : '📦',
    questions,
  };
}

// --- CSV -------------------------------------------------------------
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((f) => f.trim())) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim())) rows.push(row);
  return rows;
}

// CSV columns: category, question, correct, wrong1, wrong2, wrong3[, fact]
function csvToPack(text, name) {
  const rows = parseCsv(text);
  if (!rows.length) throw new Error('CSV is empty');
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const hasHeader = header.includes('question');
  const col = (n, d) => (hasHeader && header.indexOf(n) >= 0 ? header.indexOf(n) : d);
  const ci = col('category', 0), qi = col('question', 1), ai = col('correct', 2), fi = col('fact', 6);
  const wrongCols = hasHeader
    ? header.map((h, i) => (h.startsWith('wrong') ? i : -1)).filter((i) => i >= 0)
    : [3, 4, 5];
  const questions = rows.slice(hasHeader ? 1 : 0).map((r) => ({
    category: r[ci],
    question: r[qi],
    options: [r[ai], ...wrongCols.map((i) => r[i])].filter((x) => x && x.trim()),
    answer: 0,
    fact: r[fi] || '',
  }));
  return { name, questions };
}

// --- Loading ---------------------------------------------------------
function loadFile(file, builtIn) {
  const raw = fs.readFileSync(file, 'utf8');
  const base = path.basename(file).replace(/\.(json|csv)$/i, '');
  const data = file.toLowerCase().endsWith('.csv') ? csvToPack(raw, base) : JSON.parse(raw);
  const pack = normalisePack(data, base);
  pack.file = file;
  pack.builtIn = builtIn;
  return pack;
}

function reload() {
  const next = new Map();
  const scan = (dir, builtIn) => {
    for (const f of fs.readdirSync(dir)) {
      if (!/\.(json|csv)$/i.test(f)) continue;
      try {
        const p = loadFile(path.join(dir, f), builtIn);
        let id = p.id, n = 2;
        while (next.has(id)) id = `${p.id}-${n++}`;
        p.id = id;
        next.set(id, p);
      } catch (e) {
        console.warn(`  ! Skipping pack ${f}: ${e.message}`);
      }
    }
  };
  scan(PACK_DIR, true);
  scan(IMPORT_DIR, false);
  packs = next;
  return packs;
}

function summaries() {
  return [...packs.values()].map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    author: p.author,
    emoji: p.emoji,
    count: p.questions.length,
    categories: [...new Set(p.questions.map((q) => q.category))],
    builtIn: p.builtIn,
  }));
}

function getQuestions(ids) {
  const out = [];
  for (const id of ids) {
    const p = packs.get(id);
    if (!p) continue;
    p.questions.forEach((q, i) => out.push({ ...q, id: `${p.id}#${i}`, pack: p.name }));
  }
  return out;
}

function importText(filename, content) {
  const base = String(filename || 'imported').replace(/\.(json|csv|txt)$/i, '');
  let data;
  const trimmed = String(content || '').trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try { data = JSON.parse(trimmed); } catch (e) { throw new Error('That JSON file has a syntax error: ' + e.message); }
  } else data = csvToPack(trimmed, base);
  const pack = normalisePack(data, base);
  const out = { id: pack.id, name: pack.name, description: pack.description, author: pack.author, emoji: pack.emoji, questions: pack.questions.map((q) => ({ category: q.category, question: q.question, options: q.options, answer: q.answer, ...(q.fact ? { fact: q.fact } : {}) })) };
  let fname = slug(pack.name), n = 2;
  while (fs.existsSync(path.join(IMPORT_DIR, fname + '.json'))) fname = `${slug(pack.name)}-${n++}`;
  fs.writeFileSync(path.join(IMPORT_DIR, fname + '.json'), JSON.stringify(out, null, 2));
  reload();
  return { name: pack.name, count: pack.questions.length };
}

function remove(id) {
  const p = packs.get(id);
  if (!p) throw new Error('Pack not found');
  if (p.builtIn) throw new Error('Built-in packs can’t be deleted (untick them instead)');
  fs.unlinkSync(p.file);
  reload();
}

module.exports = { reload, summaries, getQuestions, importText, remove, has: (id) => packs.has(id) };
