// Finds a free photo for a picture-quiz item (a famous person, a character…) from its Wikipedia page.
// Only freely licensed images are used (Creative Commons or public domain), with the photographer's credit.
// If a page has no free photo the item is skipped. Results are remembered in data/picture-cache.json and
// re-checked every week, so if a photo is taken off a page, that item drops out of the quiz.
// Wikipedia answers up to 50 pages per request, so look-ups are batched.
const fs = require('fs');
const path = require('path');

const API = 'https://en.wikipedia.org/w/api.php';
const UA = { 'User-Agent': 'ChristmasQuiz/1.0 (family quiz app)', Accept: 'application/json' };
const BATCH = 50;
const GAP_MS = 1500;               // between requests
const MAX_AGE = 7 * 864e5;         // re-check every photo after a week
const WIDTH = 800;                 // photo size to download

let cacheFile = null, cache = {}, saveTimer = null;
const waiting = new Map();         // key -> { item, resolvers: [], urgent }
let running = false, lastAt = 0;

function init(dataDir) {
  cacheFile = path.join(dataDir, 'picture-cache.json');
  try { cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch (_) { cache = {}; }
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { fs.writeFileSync(cacheFile, JSON.stringify(cache)); } catch (_) {} }, 500);
}

const titleOf = (item) => String(item.wiki || item.name).trim();
const keyOf = (item) => titleOf(item).toLowerCase();
const strip = (h) => String(h || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

async function getJson(params) {
  const url = API + '?' + new URLSearchParams({ format: 'json', formatversion: '2', ...params });
  const res = await fetch(url, { headers: UA });
  if (res.status === 429) throw Object.assign(new Error('Wikipedia asked us to slow down'), { retry: true });
  const text = await res.text();
  try { return JSON.parse(text); } catch (_) { throw Object.assign(new Error('Wikipedia: ' + text.slice(0, 60)), { retry: /too many|slow down/i.test(text) }); }
}

// Looks up to 50 items in two requests: their pages' free main image, then each image's credit and licence.
async function lookupBatch(items) {
  const titles = items.map(titleOf);
  const a = await getJson({ action: 'query', redirects: '1', prop: 'pageimages|description', piprop: 'name', pilicense: 'free', titles: titles.join('|') });
  const q = a.query || {};
  const follow = {};
  for (const n of q.normalized || []) follow[n.from] = n.to;
  for (const n of q.redirects || []) follow[n.from] = n.to;
  const pages = Object.fromEntries((q.pages || []).map((p) => [p.title, p]));
  const pageFor = (t) => { let x = t; for (let i = 0; i < 3 && follow[x]; i++) x = follow[x]; return pages[x]; };

  const files = [...new Set(titles.map((t) => pageFor(t)?.pageimage).filter(Boolean))];
  const info = {};
  if (files.length) {
    const b = await getJson({ action: 'query', prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: String(WIDTH), titles: files.map((f) => 'File:' + f).join('|') });
    const bf = {};
    for (const n of b.query?.normalized || []) bf[n.to] = n.from;
    for (const p of b.query?.pages || []) {
      if (!p.imageinfo) continue;
      const name = (bf[p.title] || p.title).replace(/^File:/, '').replace(/ /g, '_');
      info[name] = p.imageinfo[0];
    }
  }
  const now = Date.now();
  const out = {};
  for (const item of items) {
    const page = pageFor(titleOf(item));
    const ii = page?.pageimage && info[page.pageimage.replace(/ /g, '_')];
    const m = ii?.extmetadata || {};
    const licence = strip(m.LicenseShortName?.value);
    if (!page || page.missing || !ii || /fair use|non-free/i.test(licence)) { out[keyOf(item)] = { none: true, at: now }; continue; }
    out[keyOf(item)] = {
      url: ii.thumburl || ii.url, page: page.title, desc: page.description || '',
      credit: [strip(m.Artist?.value).slice(0, 60), licence].filter(Boolean).join(' · '), at: now,
    };
  }
  return out;
}

async function pump() {
  if (running) return;
  running = true;
  while (waiting.size) {
    const wait = lastAt + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    // Urgent ones (needed for the game being played) go first.
    const jobs = [...waiting.values()].sort((x, y) => (y.urgent ? 1 : 0) - (x.urgent ? 1 : 0)).slice(0, BATCH);
    lastAt = Date.now();
    let results;
    try {
      results = await lookupBatch(jobs.map((j) => j.item));
    } catch (e) {
      if (e.retry) { lastAt = Date.now() + 20000; continue; } // back off, then try again
      results = Object.fromEntries(jobs.map((j) => [keyOf(j.item), { error: e.message }]));
    }
    for (const j of jobs) {
      const k = keyOf(j.item), r = results[k];
      if (r && !r.error) cache[k] = r;
      waiting.delete(k);
      j.resolvers.forEach((fn) => fn(r || { error: 'no answer' }));
    }
    save();
  }
  running = false;
}

function cached(item) {
  const hit = cache[keyOf(item)];
  if (!hit || Date.now() - hit.at > MAX_AGE) return null;
  return hit;
}
// The stale entry is still used while it's being re-checked, so a game never waits for that.
function usable(item) { const hit = cache[keyOf(item)]; return hit && hit.url ? hit : null; }

// Resolves to { url, credit, desc } or { none: true } (no free photo) or { error }.
function resolve(item, urgent = false) {
  const hit = cached(item);
  if (hit) return Promise.resolve(hit);
  const k = keyOf(item);
  return new Promise((r) => {
    const job = waiting.get(k);
    if (job) { job.resolvers.push(r); job.urgent = job.urgent || urgent; }
    else waiting.set(k, { item, resolvers: [r], urgent });
    pump();
  });
}

const known = (item) => usable(item);
const missing = (item) => { const h = cached(item); return !!(h && h.none); };
function progress(items) {
  let checked = 0, ready = 0;
  for (const i of items) { const h = cached(i); if (h) { checked++; if (h.url) ready++; } }
  return { checked, ready, total: items.length, busy: waiting.size };
}
function prepare(items) { for (const i of items) if (!cached(i)) resolve(i); return progress(items); }

module.exports = { init, resolve, known, missing, progress, prepare, keyOf };
