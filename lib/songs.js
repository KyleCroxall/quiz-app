// Finds a free 30-second preview clip for a song, using Apple's iTunes Search API (no account needed).
// Results are remembered in data/song-cache.json, so each song is only looked up once.
// Apple allows roughly 20 look-ups a minute, so look-ups queue up and go out one every few seconds.
const fs = require('fs');
const path = require('path');

const GAP_MS = 3200;            // time between look-ups (about 19 a minute)
const RETRY_MISS_MS = 7 * 864e5; // look again for a song with no clip after a week
const COUNTRY = 'GB';

let cacheFile = null, cache = {}, saveTimer = null;
const queue = [];               // [{ key, song, resolvers: [] }]
const inflight = new Map();     // key -> promise
let running = false, lastAt = 0;

function init(dataDir) {
  cacheFile = path.join(dataDir, 'song-cache.json');
  try { cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch (_) { cache = {}; }
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { fs.writeFileSync(cacheFile, JSON.stringify(cache)); } catch (_) {} }, 500);
}

const keyOf = (s) => `${s.artist}|${s.title}`.toLowerCase();

// Simplifies a title or name so "Smooth Criminal (2012 Remaster)" matches "Smooth Criminal".
function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\((?:feat|ft|with)[^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\s+-\s+.*(remaster|version|mix|edit|mono|stereo).*$/, ' ')
    .replace(/\((?:[^)]*(remaster|version|mix|edit|mono|stereo|live|single)[^)]*)\)/g, ' ')
    .replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\bthe\b/g, ' ').replace(/\s+/g, ' ').trim();
}
const REMIX = /remix|\bmix\b|club|extended|alt\.|dub\b|edit\s*'?\d\d|'\d\d|video edit|revisited/i;
const BAD = /\b(live|karaoke|instrumental|cover|tribute|acoustic|re-?recorded|demo|made famous|in the style|lullaby|piano version|orchestral)\b/i;

function score(c, song) {
  const wantA = norm(song.artist), gotA = norm(c.artistName);
  const wantT = norm(song.title), gotT = norm(c.trackName);
  if (!wantA || !wantT || !gotA || !gotT) return -1;
  let s = 0;
  if (gotA === wantA) s += 6;
  else if (gotA.includes(wantA) || wantA.includes(gotA)) s += 4;
  else return -1; // wrong artist
  if (gotT === wantT) s += 6;
  else if (gotT.startsWith(wantT) || wantT.startsWith(gotT)) s += 3;
  else return -1; // wrong song
  if (BAD.test(c.trackName) && !BAD.test(song.title)) s -= 8;   // live, acoustic, karaoke… versions
  if (BAD.test(c.collectionName || '') && !BAD.test(song.title)) s -= 3;
  if (REMIX.test(c.trackName) && !REMIX.test(song.title) && !/mix|edit/i.test(song.title)) s -= 4; // remixes and odd edits
  if (/remix/i.test(c.collectionName || '')) s -= 4;                  // remix albums
  const y = Number(String(c.releaseDate || '').slice(0, 4));
  if (song.year && y && Math.abs(y - song.year) <= 1) s += 2;
  return s;
}

async function lookup(song) {
  const term = `${song.artist} ${song.title}`.replace(/[()]/g, ' ');
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=25&country=${COUNTRY}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'ChristmasQuiz/1.0' } });
  if (res.status === 403 || res.status === 429) throw Object.assign(new Error('Apple asked us to slow down'), { retry: true });
  if (!res.ok) throw new Error(`Apple answered with error ${res.status}`);
  const data = await res.json();
  let best = null, bestScore = 4;
  for (const c of data.results || []) {
    if (!c.previewUrl) continue;
    const s = score(c, song);
    if (s > bestScore) { best = c; bestScore = s; }
  }
  return best
    ? { url: best.previewUrl, track: best.trackName, artist: best.artistName, album: best.collectionName,
        art: best.artworkUrl100 ? best.artworkUrl100.replace(/\/\d+x\d+bb\./, '/600x600bb.') : null, at: Date.now() }
    : { none: true, at: Date.now() };
}

async function pump() {
  if (running) return;
  running = true;
  while (queue.length) {
    const wait = lastAt + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    const job = queue.shift();
    lastAt = Date.now();
    let result;
    try {
      result = await lookup(job.song);
      cache[job.key] = result;
      save();
    } catch (e) {
      if (e.retry) { lastAt = Date.now() + 30000; queue.unshift(job); continue; } // back off, then try again
      result = { error: e.message };
    }
    inflight.delete(job.key);
    job.resolvers.forEach((r) => r(result));
  }
  running = false;
}

function cached(song) {
  const hit = cache[keyOf(song)];
  if (!hit) return null;
  if (hit.none && Date.now() - hit.at > RETRY_MISS_MS) return null;
  return hit;
}

// Resolves to { url, ... } when a clip was found, { none: true } when the song has no clip,
// or { error } when Apple couldn't be reached. `urgent` jumps the queue.
function resolve(song, urgent = false) {
  const hit = cached(song);
  if (hit) return Promise.resolve(hit);
  const key = keyOf(song);
  if (inflight.has(key)) {
    if (urgent) { const i = queue.findIndex((j) => j.key === key); if (i > 0) queue.unshift(...queue.splice(i, 1)); }
    return inflight.get(key);
  }
  const p = new Promise((r) => { const job = { key, song, resolvers: [r] }; urgent ? queue.unshift(job) : queue.push(job); });
  inflight.set(key, p);
  pump();
  return p;
}

// The clip URL if it's already known (no waiting), otherwise null.
function known(song) {
  const hit = cached(song);
  return hit && hit.url ? hit.url : null;
}
// How many of these songs have been looked up, and how many have a clip.
function progress(songs) {
  let checked = 0, ready = 0;
  for (const s of songs) { const h = cached(s); if (h) { checked++; if (h.url) ready++; } }
  return { checked, ready, total: songs.length, busy: queue.length };
}
// Looks up every song in the background (used by "Get the song clips ready").
function prepare(songs) { for (const s of songs) if (!cached(s)) resolve(s); return progress(songs); }

module.exports = { init, resolve, known, progress, prepare, norm, peek: cached, _score: score };
