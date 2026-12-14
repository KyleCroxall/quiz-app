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

// Music packs: { type: "music", songs: [{ title, artist, year }] }. Played on their own ("Name that tune"),
// never mixed with ordinary questions. Each song becomes a question with 3 other songs from the pack as wrong answers.
function normaliseSong(raw, i) {
  const title = String(raw?.title ?? raw?.song ?? '').trim(), artist = String(raw?.artist ?? '').trim();
  if (!title || !artist) throw new Error(`Song ${i + 1}: needs a "title" and an "artist"`);
  const year = Number(raw.year) || null;
  return { title, artist, ...(year ? { year } : {}) };
}

function normalisePack(raw, fallbackName) {
  if (raw && !Array.isArray(raw) && (raw.type === 'music' || Array.isArray(raw.songs))) {
    const name = String(raw.name || fallbackName || 'Music pack').trim();
    const songs = (raw.songs || []).map(normaliseSong);
    if (songs.length < 4) throw new Error('A music pack needs at least 4 songs');
    return { id: slug(raw.id || name), name, type: 'music', description: String(raw.description || '').trim(),
      author: String(raw.author || '').trim(), emoji: raw.emoji ? String(raw.emoji) : '🎵', songs, questions: [] };
  }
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
    type: 'questions',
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
  if (header.includes('artist') && (header.includes('title') || header.includes('song'))) {
    const ai = header.indexOf('artist'), ti = header.includes('title') ? header.indexOf('title') : header.indexOf('song'), yi = header.indexOf('year');
    return { name, type: 'music', songs: rows.slice(1).map((r) => ({ artist: r[ai], title: r[ti], year: yi >= 0 ? r[yi] : null })) };
  }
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

// Music packs sort by era (60s before 00s); everything else keeps its file order.
const era = (p) => (p.type === 'music' ? Math.min(...p.songs.map((s) => s.year || 9999)) : 0);
function summaries() {
  return [...packs.values()].sort((a, b) => era(a) - era(b)).map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    author: p.author,
    emoji: p.emoji,
    type: p.type,
    count: p.type === 'music' ? p.songs.length : p.questions.length,
    categories: p.type === 'music' ? ['Name that tune'] : [...new Set(p.questions.map((q) => q.category))],
    builtIn: p.builtIn,
  }));
}

function getQuestions(ids, opts = {}) {
  const out = [];
  for (const id of ids) {
    const p = packs.get(id);
    if (!p) continue;
    if (p.type === 'music') p.songs.forEach((s, i) => out.push(musicQuestion(p, s, i, opts)));
    else p.questions.forEach((q, i) => out.push({ ...q, id: `${p.id}#${i}`, pack: p.name }));
  }
  return out;
}

// "Name that tune": the right song plus 3 others from the same pack, preferring different artists
// and songs from around the same year so the wrong answers are believable.
function musicQuestion(p, song, i, { showArtist = false } = {}) {
  const label = (s) => (showArtist ? `${s.title} – ${s.artist}` : s.title);
  const others = p.songs.filter((s) => s !== song && s.artist !== song.artist && label(s) !== label(song));
  const near = (s) => (song.year && s.year ? Math.abs(s.year - song.year) : 5) + Math.random() * 4;
  const wrong = [];
  for (const s of others.sort((a, b) => near(a) - near(b))) {
    if (wrong.length === 3) break;
    if (!wrong.some((w) => label(w) === label(s))) wrong.push(s);
  }
  return {
    id: `${p.id}#${i}`, pack: p.name, category: p.name, question: 'Name that tune!',
    options: [song, ...wrong].map(label), answer: 0, song: { title: song.title, artist: song.artist, year: song.year || null },
    fact: `That was ${song.title}, by ${song.artist}${song.year ? `, from ${song.year}` : ''}.`,
  };
}
const songsOf = (ids) => ids.map((id) => packs.get(id)).filter((p) => p && p.type === 'music').flatMap((p) => p.songs);
const typeOf = (id) => packs.get(id)?.type || null;

function importText(filename, content) {
  const base = String(filename || 'imported').replace(/\.(json|csv|txt)$/i, '');
  let data;
  const trimmed = String(content || '').trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try { data = JSON.parse(trimmed); } catch (e) { throw new Error('That JSON file has a syntax error: ' + e.message); }
  } else data = csvToPack(trimmed, base);
  const pack = normalisePack(data, base);
  const out = pack.type === 'music'
    ? { id: pack.id, name: pack.name, type: 'music', description: pack.description, author: pack.author, emoji: pack.emoji, songs: pack.songs }
    : { id: pack.id, name: pack.name, description: pack.description, author: pack.author, emoji: pack.emoji, questions: pack.questions.map((q) => ({ category: q.category, question: q.question, options: q.options, answer: q.answer, ...(q.fact ? { fact: q.fact } : {}) })) };
  let fname = slug(pack.name), n = 2;
  while (fs.existsSync(path.join(IMPORT_DIR, fname + '.json'))) fname = `${slug(pack.name)}-${n++}`;
  fs.writeFileSync(path.join(IMPORT_DIR, fname + '.json'), JSON.stringify(out, null, 2));
  reload();
  return { name: pack.name, count: pack.type === 'music' ? pack.songs.length : pack.questions.length };
}

function remove(id) {
  const p = packs.get(id);
  if (!p) throw new Error('Pack not found');
  if (p.builtIn) throw new Error('Built-in packs can’t be deleted (untick them instead)');
  fs.unlinkSync(p.file);
  reload();
}

module.exports = { reload, summaries, getQuestions, importText, remove, songsOf, typeOf, has: (id) => packs.has(id) };
