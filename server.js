// The Great Christmas Quiz – game server.
// TV (laptop) opens /host, phones scan the QR code and open /play.
const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { Server } = require('socket.io');
const QRCode = require('qrcode');
const tts = require('./lib/tts');
const packs = require('./lib/packs');
const songs = require('./lib/songs');
const pictures = require('./lib/pictures');
const weather = require('./lib/weather');
const makeFame = require('./lib/fame');

const PORT = Number(process.env.PORT) || 3000;
// Brandfetch logo service (free, for showing logos in the logo quiz). A client ID is public by design: it goes in image links.
const BRANDFETCH_CLIENT_ID = process.env.BRANDFETCH_CLIENT_ID || '1bxaogb2767dhfna26kc6r13h33178_QCpO';
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const MUSIC_DIR = path.join(ROOT, 'music');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const USED_FILE = path.join(DATA_DIR, 'used-questions.json');
const fame = makeFame(DATA_DIR);
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(MUSIC_DIR, { recursive: true });
songs.init(DATA_DIR);
pictures.init(DATA_DIR);

// ---------------------------------------------------------------- settings
// Settings the phone admin page can't change while a game is running.
// Settings anyone can change from the phone join screen, and the values allowed.
const QUICK_SETTINGS = {
  scoring: ['speed', 'simple'],
  questionCount: [5, 10, 15, 20, 25, 30, 40, 50, 75, 100],
  timeLimit: [10, 15, 20, 25, 30, 45, 60],
};
const LOCKED_IN_GAME = ['selectedPacks', 'questionCount', 'lanHost', 'adminPassword', 'musicPacks', 'musicQuestionCount', 'picturePacks', 'pictureQuestionCount', 'logoPacks', 'logoQuestionCount'];

const DEFAULT_SETTINGS = {
  title: 'The Great Christmas Quiz',
  hallOfFame: true,       // show the podium of most wins this Christmas in the lobby
  chat: true,             // phones can send messages and stickers to the TV between questions
  weatherPlace: 'Scunthorpe', // town for the weather in the lobby ('' = don't show the weather)
  theme: 'classic',
  headingFont: 'Mountains of Christmas',
  bodyFont: 'Nunito',
  tvScale: 1,
  phoneScale: 1,
  menuScale: 1,
  controlsScale: 1,
  adminPassword: 'santa', // soft gate for /admin (change settings from a phone)
  snow: true,
  lights: true,
  music: 'carols',
  musicVolume: 0.35,
  voiceEnabled: true,
  voice: 'en-GB-RyanNeural',
  voiceRate: '-5%',
  readOptions: true,
  readFacts: true,
  banter: true,
  timeLimit: 20,
  questionCount: 20,
  scoreboardEvery: 5,
  autoAdvance: true,
  scoring: 'speed', // 'speed': 500–1000 by speed + streak bonus; 'simple': 1 point per right answer
  speedBonus: true,
  musicPacks: ['80s-music', '90s-music'], // the music quiz (its own Start button in the lobby)
  musicQuestionCount: 15,
  clipSeconds: 5,         // music rounds: how much of each song is played
  musicShowArtist: false, // music rounds: show the artist next to each song title
  picturePacks: ['actors-actresses', 'musicians-singers', 'sportspeople', 'tv-personalities-presenters'], // the picture quiz
  pictureQuestionCount: 15,
  logoPacks: ['food-drink', 'shops-supermarkets', 'tv-film-entertainment', 'tech-apps', 'cars-travel', 'fashion-sport', 'money-phones-services', 'famous-brands'], // the logo quiz
  logoQuestionCount: 15,
  answerDuringReading: false,
  selectedPacks: ['pub-quiz-classics', 'christmas-crackers'],
  lanHost: '',
};

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
let settings = { ...DEFAULT_SETTINGS, ...readJson(SETTINGS_FILE, {}) };
const saveSettings = () => fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
let usedIds = new Set(readJson(USED_FILE, []));
const saveUsed = () => fs.writeFileSync(USED_FILE, JSON.stringify([...usedIds]));

packs.reload();

// ---------------------------------------------------------------- network
function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      const virtual = /vEthernet|VirtualBox|VMware|WSL|Hyper-V|Loopback|Docker|vbox|Tailscale|ZeroTier/i.test(name);
      const privateNet = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address);
      out.push({ name, address: a.address, score: (virtual ? 0 : 2) + (privateNet ? 1 : 0) + (/wi-?fi|wlan|wireless/i.test(name) ? 1 : 0) });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}
function joinUrl() {
  const host = settings.lanHost || lanAddresses()[0]?.address || 'localhost';
  return `http://${host}${PORT === 80 ? '' : ':' + PORT}/play`;
}
let qrCache = { url: '', data: '' };
// The Wi-Fi network this computer is on (shown on the join screen, as homes often have several). Windows, macOS and Linux; "" if unknown.
let wifiName = '';
function checkWifi() {
  const { execFile } = require('child_process');
  const cmd = process.platform === 'win32' ? ['netsh', ['wlan', 'show', 'interfaces']]
    : process.platform === 'darwin' ? ['/usr/sbin/networksetup', ['-getairportnetwork', 'en0']] : ['iwgetid', ['-r']];
  execFile(cmd[0], cmd[1], { timeout: 4000, windowsHide: true }, (err, out) => {
    if (err) { wifiName = ''; return; }
    const m = process.platform === 'win32' ? /^\s*SSID\s*:\s*(.+)$/m.exec(out) : process.platform === 'darwin' ? /Network:\s*(.+)$/m.exec(out) : [null, out];
    wifiName = (m && m[1] || '').trim();
  });
}
checkWifi();
setInterval(checkWifi, 30000).unref();

async function qrFor(url) {
  if (qrCache.url !== url) qrCache = { url, data: await QRCode.toDataURL(url, { margin: 1, width: 480, errorCorrectionLevel: 'H' }) }; // H: still scans with Santa sat in the middle
  return qrCache.data;
}

// ---------------------------------------------------------------- http
const app = express();
const server = http.createServer(app);
const io = new Server(server, { pingInterval: 10000, pingTimeout: 8000 });

app.use(express.json({ limit: '10mb' }));
app.get('/', (req, res) => {
  const ip = req.socket.remoteAddress || '';
  res.redirect(/^(::1|127\.|::ffff:127\.)/.test(ip) ? '/host' : '/play');
});
app.get('/host', (req, res) => res.sendFile(path.join(ROOT, 'public', 'host.html')));
app.get('/play', (req, res) => res.sendFile(path.join(ROOT, 'public', 'play.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(ROOT, 'public', 'admin.html')));
app.use(express.static(path.join(ROOT, 'public')));
app.use('/music', express.static(MUSIC_DIR));

app.get('/api/tts', async (req, res) => {
  try {
    const file = await tts.getSpeechFile(req.query.text, req.query.voice || settings.voice, req.query.rate || settings.voiceRate);
    res.set('Cache-Control', 'public, max-age=86400');
    res.sendFile(file);
  } catch (e) {
    res.status(503).json({ error: e.message });
  }
});
app.get('/api/voices', async (req, res) => res.json(await tts.listVoices()));
app.get('/api/music', (req, res) => {
  const files = fs.readdirSync(MUSIC_DIR).filter((f) => /\.(mp3|ogg|m4a|wav|aac|flac)$/i.test(f));
  res.json(files);
});
app.get('/api/packs', (req, res) => res.json(packs.summaries()));
app.post('/api/packs/import', (req, res) => {
  try {
    const r = packs.importText(req.body.filename, req.body.content);
    broadcast();
    res.json({ ok: true, ...r });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});
app.delete('/api/packs/:id', (req, res) => {
  try {
    packs.remove(req.params.id);
    settings.selectedPacks = settings.selectedPacks.filter((id) => id !== req.params.id);
    settings.musicPacks = (settings.musicPacks || []).filter((id) => id !== req.params.id);
    settings.picturePacks = (settings.picturePacks || []).filter((id) => id !== req.params.id);
    settings.logoPacks = (settings.logoPacks || []).filter((id) => id !== req.params.id);
    saveSettings();
    broadcast();
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});
app.post('/api/packs/reload', (req, res) => { packs.reload(); broadcast(); res.json({ ok: true }); });
// Look up the preview clip for every song in the music packs (in the background, a few seconds apart).
app.post('/api/songs/prepare', express.json(), (req, res) => {
  const ids = packs.summaries().filter((p) => p.type === 'music').map((p) => p.id);
  res.json({ ok: true, ...songs.prepare(packs.songsOf(ids)) });
  broadcast();
});
// Find the photo for every picture in the picture packs (in the background, 50 at a time).
app.post('/api/pictures/prepare', express.json(), (req, res) => {
  res.json({ ok: true, ...pictures.prepare(allPictureItems()) });
  broadcast();
});
app.post('/api/fame/reset', (req, res) => { fame.reset(); broadcast(); res.json({ ok: true }); });
app.post('/api/used/reset', (req, res) => { usedIds = new Set(); saveUsed(); broadcast(); res.json({ ok: true }); });
app.get('/api/network', (req, res) => res.json({ addresses: lanAddresses(), port: PORT, joinUrl: joinUrl() }));

// ---------------------------------------------------------------- game state
const players = new Map(); // token -> player
const socketsByToken = new Map(); // token -> Set(socket)
const game = {
  phase: 'lobby', // lobby | intro | reading | answering | reveal | scores | final
  questions: [],
  qIndex: -1,
  openAt: 0,
  shownAt: 0,
  deadline: 0,
  timeLimit: 20,
  paused: false,
  pausedAt: 0,
  pausedRemaining: 0,
  timer: null,
  timerFn: null,
  timerAt: 0,
  reveal: null,
  speech: null, // { key, text }
  speechDone: new Set(),
  podium: [],
};

const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const LETTERS = 'ABCDEF';

function clearTimer() {
  if (game.timer) clearTimeout(game.timer);
  game.timer = null;
  game.timerFn = null;
}
function schedule(fn, ms) {
  clearTimer();
  game.timerFn = fn;
  game.timerAt = Date.now() + ms;
  if (game.paused) { game.pausedRemaining = ms; return; }
  game.timer = setTimeout(() => {
    game.timer = null;
    const f = game.timerFn;
    game.timerFn = null;
    if (f) f();
  }, ms);
}

function sortedPlayers() {
  return [...players.values()].sort((a, b) => b.score - a.score || a.joinedAt - b.joinedAt);
}
function rankOf(p) {
  // Joint ranks for equal scores.
  const list = sortedPlayers();
  return list.findIndex((x) => x.score === p.score) + 1;
}
function connectedPlayers() {
  return [...players.values()].filter((p) => p.connected);
}
const currentQ = () => game.questions[game.qIndex];

function nameList(names) {
  if (names.length <= 1) return names[0] || '';
  return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
}

function setSpeech(key, text) {
  game.speech = text ? { key, text, voice: !!settings.voiceEnabled } : null;
  if (text && settings.voiceEnabled) tts.prefetch(text, settings.voice, settings.voiceRate);
}

function questionSpeech(q, i, total) {
  if (q.song) return `Song ${i + 1}${i + 1 === total ? ', the final song' : ''}. [pause] Name that tune!`;
  if (q.picture) {
    const word = q.picture.domain ? 'Logo' : q.picture.file ? 'Flag' : 'Picture';
    let p = `${word} ${i + 1}${i + 1 === total ? `, the final ${word.toLowerCase()}` : ''}. ${q.category}. [pause] ${q.question}`;
    if (settings.readOptions) p += ` [pause] Is it ${q.options.map((o, k) => `${k === q.options.length - 1 ? 'or ' : ''}${o}`).join(', ')}?`;
    return p;
  }
  let s = `Question ${i + 1}${i + 1 === total ? ', the final question' : ''}. ${q.category}. [pause] ${q.question}`;
  if (settings.readOptions) {
    const opts = q.options.map((o, k) => `${k === q.options.length - 1 ? 'or ' : ''}${LETTERS[k]}: ${o}`);
    s += ` [pause] Is it ${opts.join('. ')}?`;
  }
  return s;
}

function prefetchQuestion(i) {
  const q = game.questions[i];
  if (q && settings.voiceEnabled) tts.prefetch(questionSpeech(q, i, game.questions.length), settings.voice, settings.voiceRate);
}

// Keep True/False order and "All/None of the above" last; otherwise shuffle options.
function shuffleOptions(q) {
  const keepOrder = q.options.length === 2 || q.options.some((o) => /of the above/i.test(o));
  const order = keepOrder ? q.options.map((_, i) => i) : shuffle(q.options.map((_, i) => i));
  return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
}
// When a music pack is ticked, start finding its clips in the background so they're ready by game time.
// Ticked decades first, then the rest, so any mix is ready to play. Each song is only looked up once, ever.
function prepareSelectedSongs() {
  songs.prepare(packs.songsOf(settings.musicPacks || []));
  songs.prepare(packs.songsOf(packs.summaries().filter((p) => p.type === 'music').map((p) => p.id)));
}
// Picture packs: find every photo in the background so they're ready by game time (ticked packs first).
const allPictureItems = () => packs.itemsOf(packs.summaries().filter((p) => p.type === 'pictures').map((p) => p.id));
function prepareSelectedPictures() {
  pictures.prepare(packs.itemsOf(settings.picturePacks || []));
  pictures.prepare(allPictureItems());
}
// True when Apple has been asked and has no clip for this song.
function songsKnownMissing(song) { const h = songs.peek(song); return !!(h && !h.url); }

// ---- transitions
// The welcome speech. Kept short (the TV counts down to the first question while it's spoken), and made
// ahead of time in the lobby so it starts the moment Start is pressed.
function introText(mode, n) {
  if (mode === 'music') return `Welcome to the music quiz! ${n} songs. Good luck!`;
  if (mode === 'pictures') return `Welcome to the picture quiz! ${n} pictures. Good luck!`;
  if (mode === 'logos') return `Welcome to the logo quiz! ${n} logos. Good luck!`;
  return `Welcome to ${settings.title}! ${n} questions. Good luck!`;
}
// "Get ready": the TV counts down 7, 6, 5… and the first question comes at zero (or as soon as the welcome finishes, if it runs over).
const INTRO_MS = 7000;
function introOver() {
  if (game.phase !== 'intro') return;
  if (game.speechDone.has('intro')) return nextQuestion();
  game.introWaiting = true;
  schedule(nextQuestion, 1500); // never hold the count at 1 for long
}
let introsMade = '';
function prefetchIntros() {
  if (!settings.voiceEnabled) return;
  for (const [mode, M] of Object.entries(MODES)) {
    const pool = packs.getQuestions((settings[M.packs] || []).filter((id) => (packs.typeOf(id) || 'questions') === M.type)).length;
    const n = Math.max(1, Math.min(Number(settings[M.count]) || 20, pool));
    const text = introText(mode, n), sig = `${text}|${settings.voice}|${settings.voiceRate}`;
    if (!pool || introsMade.includes(sig)) continue;
    introsMade = (introsMade + '\n' + sig).slice(-3000);
    tts.prefetch(text, settings.voice, settings.voiceRate);
  }
}

// mode: 'quiz' (the question packs), 'music' ("Name that tune" with the music packs) or 'pictures' ("Who is this?").
const MODES = {
  quiz: { packs: 'selectedPacks', count: 'questionCount', type: 'questions', none: 'Pick at least one question pack first.' },
  music: { packs: 'musicPacks', count: 'musicQuestionCount', type: 'music', none: 'Tick at least one music pack in Settings → Music quiz first.' },
  pictures: { packs: 'picturePacks', count: 'pictureQuestionCount', type: 'pictures', none: 'Pick at least one picture category first.' },
  logos: { packs: 'logoPacks', count: 'logoQuestionCount', type: 'logos', none: 'Pick at least one logo category first.' },
};
function startGame(mode = 'quiz') {
  if (!MODES[mode]) mode = 'quiz';
  const M = MODES[mode];
  const music = mode === 'music';
  const ids = settings[M.packs] || [];
  const pool = packs.getQuestions(ids.filter((id) => (packs.typeOf(id) || 'questions') === M.type), { showArtist: !!settings.musicShowArtist });
  if (!pool.length) return { error: M.none };
  const seen = new Set();
  const keyOfQ = (q) => (q.song ? `${q.song.artist}|${q.song.title}` : q.picture ? 'pic|' + q.picture.name : q.question).toLowerCase();
  const unique = shuffle(pool).filter((q) => { const k = keyOfQ(q); if (seen.has(k)) return false; seen.add(k); return true; })
    .filter((q) => !q.song || songs.known(q.song) || !songsKnownMissing(q.song)) // skip songs we know have no clip
    .filter((q) => !q.picture || q.picture.domain || q.picture.file || !pictures.missing(q.picture)); // and pictures whose page has no free photo (any more)
  const fresh = unique.filter((q) => !usedIds.has(q.id));
  const old = unique.filter((q) => usedIds.has(q.id));
  const count = Math.max(1, Math.min(Number(settings[M.count]) || 20, unique.length));
  const ordered = [...fresh, ...old];
  const chosen = ordered.slice(0, count);
  game.spares = ordered.slice(count).filter((q) => q.song || q.picture); // stand-ins for songs/pictures that can't be found
  // Look this game's clips and photos up first, in playing order (ahead of any background look-ups).
  for (const q of [...chosen].reverse()) if (q.song) songs.resolve(q.song, true);
  for (const q of chosen) if (q.picture && !q.picture.domain && !q.picture.file) pictures.resolve(q.picture, true);
  game.questions = chosen.map(shuffleOptions);
  for (const p of players.values()) Object.assign(p, { score: 0, streak: 0, correctCount: 0, answer: null, lastGain: 0, lastCorrect: null });
  game.qIndex = -1;
  game.paused = false;
  game.speechDone = new Set();
  game.phase = 'intro';
  game.fameDone = false;
  game.mode = mode;
  setSpeech('intro', introText(mode, game.questions.length));
  prefetchQuestion(0);
  game.introWaiting = false;
  game.deadline = Date.now() + INTRO_MS; // the TV counts down to this
  schedule(introOver, INTRO_MS);
  broadcast();
  return { ok: true };
}

function nextQuestion() {
  clearTimer();
  game.qIndex++;
  if (game.qIndex >= game.questions.length) return finish();
  const q = currentQ();
  usedIds.add(q.id);
  saveUsed();
  for (const p of players.values()) { p.answer = null; p.answeredAt = 0; p.lastGain = 0; p.lastCorrect = null; }
  game.reveal = null;
  game.phase = 'reading';
  game.shownAt = Date.now();
  game.openAt = 0;
  game.timeLimit = Number(settings.timeLimit) || 20;
  setSpeech(`q${game.qIndex}`, questionSpeech(q, game.qIndex, game.questions.length));
  prefetchQuestion(game.qIndex + 1);
  const words = (q.question + ' ' + q.options.join(' ')).split(/\s+/).length;
  schedule(openAnswers, Math.min(60000, 8000 + words * 500)); // fallback
  broadcast();
}

function openAnswers() {
  clearTimer();
  if (game.phase !== 'reading') return;
  const q = currentQ();
  if (q.song && !songs.known(q.song)) {
    if (!q.clipWaitUntil) { q.clipWaitUntil = Date.now() + 15000; songs.resolve(q.song, true).then(() => broadcast()); }
    const failed = songsKnownMissing(q.song) || Date.now() > q.clipWaitUntil;
    if (!failed) return schedule(openAnswers, 400); // still looking it up
    const spare = (game.spares || []).shift();
    if (spare) { game.questions[game.qIndex] = shuffleOptions(spare); songs.resolve(spare.song, true); game.qIndex--; return nextQuestion(); }
    // No stand-in left: play it without a clip rather than stall the game.
  }
  if (q.picture && !q.picture.domain && !q.picture.file && !pictures.known(q.picture)) {
    if (!q.picWaitUntil) { q.picWaitUntil = Date.now() + 15000; pictures.resolve(q.picture, true).then(() => broadcast()); }
    const failed = pictures.missing(q.picture) || Date.now() > q.picWaitUntil;
    if (!failed) return schedule(openAnswers, 400); // still looking it up
    // No photo after all: swap in another one and ask that instead (the question number stays the same).
    const spare = (game.spares || []).shift();
    if (spare) { game.questions[game.qIndex] = shuffleOptions(spare); pictures.resolve(spare.picture, true); game.qIndex--; return nextQuestion(); }
  }
  game.phase = 'answering';
  game.openAt = Date.now();
  game.deadline = game.openAt + game.timeLimit * 1000;
  schedule(revealAnswer, game.timeLimit * 1000 + 300);
  broadcast();
}

const acceptingAnswers = () => game.phase === 'answering' || (game.phase === 'reading' && settings.answerDuringReading);

function revealAnswer() {
  clearTimer();
  if (game.phase !== 'answering' && game.phase !== 'reading') return;
  const q = currentQ();
  // Speed is judged from when the question appeared. With early answers allowed the
  // window is the reading time plus the answer time; otherwise just the answer time.
  const early = settings.answerDuringReading;
  const start = early ? game.shownAt : game.openAt;
  const windowMs = (game.openAt || Date.now()) - start + game.timeLimit * 1000;
  const counts = q.options.map(() => 0);
  const right = [], wrong = [];
  for (const p of players.values()) {
    if (p.answer == null) { p.streak = 0; p.lastCorrect = null; p.lastGain = 0; continue; }
    counts[p.answer]++;
    const ok = p.answer === q.answer;
    p.lastCorrect = ok;
    if (ok) {
      p.streak++;
      p.correctCount++;
      const remaining = Math.min(1, Math.max(0, 1 - (p.answeredAt - start) / windowMs));
      let gain = settings.speedBonus ? 500 + Math.round(500 * remaining) : 1000;
      if (p.streak >= 3) gain += Math.min(250, (p.streak - 2) * 50);
      if (settings.scoring === 'simple') gain = 1;
      p.lastGain = gain;
      p.score += gain;
      right.push(p);
    } else {
      p.streak = 0;
      p.lastGain = 0;
      wrong.push(p);
    }
  }
  right.sort((a, b) => a.answeredAt - b.answeredAt);
  game.reveal = { counts, fastest: right[0]?.id || null };
  game.phase = 'reveal';

  // Music: name the song and artist, and keep it short so the song can be heard playing on.
  let text = q.song ? `It's ${q.song.title}, by ${q.song.artist}!` : q.picture ? `It's ${q.picture.name}!` : `The answer is ${LETTERS[q.answer]}: ${q.options[q.answer]}.`;
  if (settings.banter) {
    const total = right.length + wrong.length;
    if (total > 1 && right.length === total) text += ' Everyone got that one, well done!';
    else if (total > 0 && right.length === 0) text += ' Nobody got that one!';
    else if (right.length === 1 && total > 2) text += ` Only ${right[0].name} got that right!`;
    else if (right.length > 1 && right[0]) text += ` Fastest finger was ${right[0].name}.`;
    const hot = right.filter((p) => p.streak >= 3).sort((a, b) => b.streak - a.streak)[0];
    if (hot) text += ` ${hot.name} is on fire, with ${hot.streak} in a row!`;
  }
  if (settings.readFacts && q.fact && !q.song) text += ` [pause] ${q.fact}`;
  setSpeech(`r${game.qIndex}`, text);
  if (settings.autoAdvance) schedule(afterReveal, settings.voiceEnabled ? 40000 : 9000);
  broadcast();
}

function afterReveal() {
  clearTimer();
  const last = game.qIndex >= game.questions.length - 1;
  const every = Number(settings.scoreboardEvery) || 0;
  if (last) return finish();
  if (every > 0 && (game.qIndex + 1) % every === 0) return showScores();
  nextQuestion();
}

function showScores() {
  clearTimer();
  game.phase = 'scores';
  const list = sortedPlayers();
  let text = `Let's take a look at the scores after ${game.qIndex + 1} ${{ music: 'songs', pictures: 'pictures', logos: 'logos' }[game.mode] || 'questions'}.`;
  if (list.length && list[0].score > 0) {
    const leaders = list.filter((p) => p.score === list[0].score);
    text += leaders.length > 1 ? ` It's neck and neck at the top between ${nameList(leaders.map((p) => p.name))}!` : ` ${leaders[0].name} is in the lead with ${pts(list[0].score)}.`;
  }
  setSpeech(`s${game.qIndex}`, text);
  if (settings.autoAdvance) schedule(nextQuestion, settings.voiceEnabled ? 30000 : 9000);
  broadcast();
}

function finish() {
  clearTimer();
  game.phase = 'final';
  const list = sortedPlayers();
  let text = `That's the end of the quiz!`;
  if (list.length >= 3) text += ` In third place, with ${pts(list[2].score)}, ${list[2].name}. [pause] In second place, with ${pts(list[1].score)}, ${list[1].name}.`;
  else if (list.length === 2) text += ` In second place, with ${pts(list[1].score)}, ${list[1].name}.`;
  if (list.length) {
    const winners = list.filter((p) => p.score === list[0].score);
    text += winners.length > 1
      ? ` [pause] And it's a tie! Our joint champions are ${nameList(winners.map((p) => p.name))}!`
      : ` [pause] And the winner of ${settings.title}, with ${pts(list[0].score)}, is ... ${list[0].name}!`;
  }
  // Count the game for the hall of fame (once), and cheer a winner who's won before.
  const wins = game.fameDone ? null : fame.record(list);
  game.fameDone = true;
  const n = wins && list.length && wins[list[0].name];
  if (n > 1 && list.filter((p) => p.score === list[0].score).length === 1) text += ` That's ${n === 2 ? 'two wins' : n + ' wins'} this Christmas!`;
  text += ' Merry Christmas everyone!';
  setSpeech('final', text);
  broadcast();
}

function backToLobby() {
  clearTimer();
  game.phase = 'lobby';
  game.qIndex = -1;
  game.questions = [];
  game.paused = false;
  game.speech = null;
  for (const p of players.values()) { p.answer = null; }
  broadcast();
}

function hostNext() {
  if (game.paused) resume();
  switch (game.phase) {
    case 'lobby': return startGame();
    case 'intro': return nextQuestion();
    case 'reading': return openAnswers();
    case 'answering': return revealAnswer();
    case 'reveal': return afterReveal();
    case 'scores': return nextQuestion();
    case 'final': return backToLobby();
  }
}

function pause() {
  if (game.paused || game.phase === 'lobby' || game.phase === 'final') return;
  game.paused = true;
  game.pausedAt = Date.now();
  if (game.timer) { clearTimeout(game.timer); game.timer = null; game.pausedRemaining = Math.max(0, game.timerAt - Date.now()); }
  broadcast();
}
function resume() {
  if (!game.paused) return;
  const shift = Date.now() - game.pausedAt;
  game.paused = false;
  if (game.phase === 'answering' || game.phase === 'intro') { game.deadline += shift; game.openAt += shift; }
  if (game.phase === 'answering' || game.phase === 'reading') game.shownAt += shift;
  if (game.timerFn) schedule(game.timerFn, game.pausedRemaining);
  broadcast();
}

// Called when the TV finishes reading out something.
function speechFinished(key) {
  if (!game.speech || game.speech.key !== key || game.speechDone.has(key)) return;
  game.speechDone.add(key);
  if (key === 'intro' && game.phase === 'intro') { if (game.introWaiting) schedule(nextQuestion, 300); }
  else if (key === `q${game.qIndex}` && game.phase === 'reading') schedule(openAnswers, 400);
  else if (key === `r${game.qIndex}` && game.phase === 'reveal' && settings.autoAdvance) schedule(afterReveal, currentQ()?.song ? 9000 : 3500); // let the song play on a while
  else if (key === `s${game.qIndex}` && game.phase === 'scores' && settings.autoAdvance) schedule(nextQuestion, 3500);
}

// ---------------------------------------------------------------- views
function publicPlayer(p, includeAnswer) {
  return {
    id: p.id, name: p.name, avatar: p.avatar, score: p.score, streak: p.streak, connected: p.connected,
    answered: p.answer != null, rank: rankOf(p), correctCount: p.correctCount,
    ...(includeAnswer ? { answer: p.answer, correct: p.lastCorrect, gain: p.lastGain } : {}),
  };
}
const showQuestion = () => ['reading', 'answering', 'reveal'].includes(game.phase);
const pts = (n) => (n === 1 ? '1 point' : `${n} points`);
const lookSettings = () => ({
  title: settings.title, theme: settings.theme, headingFont: settings.headingFont, bodyFont: settings.bodyFont,
  phoneScale: settings.phoneScale, snow: settings.snow, lights: settings.lights,
  // Quick game settings on the phone join screen (changeable only before a game starts).
  quick: { scoring: settings.scoring, questionCount: settings.questionCount, timeLimit: settings.timeLimit, open: game.phase === 'lobby' },
});

function questionView() {
  const q = currentQ();
  if (!q || !showQuestion()) return null;
  return { index: game.qIndex, total: game.questions.length, category: q.category, text: q.question, options: q.options, pack: q.pack,
    ...(q.song ? { music: { clip: songs.known(q.song), seconds: Number(settings.clipSeconds) || 5, looking: !songs.known(q.song) && !songsKnownMissing(q.song),
      ...(game.phase === 'reveal' ? { title: q.song.title, artist: q.song.artist, year: q.song.year, art: songs.peek(q.song)?.art || null } : {}) } } : {}),
    ...(q.picture ? { picture: pictureView(q) } : {}) };
}
// The photo, and once the answer is shown: who it is, a line about them from Wikipedia, and the photo's credit.
// Logos come straight from Brandfetch's logo service by web address (no look-up needed).
const logoUrl = (domain) => `https://cdn.brandfetch.io/domain/${encodeURIComponent(domain)}/w/400/h/400/icon/fallback/404?c=${BRANDFETCH_CLIENT_ID}`;
// Flags: the Commons image straight from Wikimedia, scaled for the TV (no look-up needed).
const fileUrl = (file) => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=960`;
function pictureView(q) {
  if (q.picture.file) return { url: fileUrl(q.picture.file), flag: true, ...(game.phase === 'reveal' ? { name: q.picture.name, credit: 'Flag via Wikimedia Commons' } : {}) };
  if (q.picture.domain) return { url: logoUrl(q.picture.domain), logo: true, ...(q.picture.crop ? { crop: q.picture.crop } : {}), ...(game.phase === 'reveal' ? { name: q.picture.name, credit: 'Logo via Brandfetch' } : {}) };
  const hit = pictures.known(q.picture);
  return { url: hit?.url || null, looking: !hit && !pictures.missing(q.picture),
    ...(game.phase === 'reveal' ? { name: q.picture.name, desc: hit?.desc || '', credit: hit?.credit || '', page: hit?.page || '' } : {}) };
}

async function hostView() {
  const url = joinUrl();
  const reveal = game.phase === 'reveal';
  const q = currentQ();
  return {
    phase: game.phase, paused: game.paused, serverNow: Date.now(),
    settings, joinUrl: url, qr: game.phase === 'lobby' ? await qrFor(url) : '', wifi: wifiName, weather: weather.current(), fame: settings.hallOfFame !== false && game.phase === 'lobby' ? fame.view() : null, // the QR picture only shows in the lobby
    players: sortedPlayers().map((p) => publicPlayer(p, reveal)),
    question: questionView(),
    correct: reveal && q ? q.answer : null,
    fact: reveal && q ? q.fact : '',
    reveal: reveal ? game.reveal : null,
    deadline: game.deadline, timeLimit: game.timeLimit,
    speech: game.speech,
    total: game.questions.length, mode: game.mode || 'quiz',
    // The next two songs' clips, so the TV can download them ahead and play without a pause.
    upcomingClips: game.mode === 'music' ? game.questions.slice(game.qIndex + 1, game.qIndex + 3).map((x) => x.song && songs.known(x.song)).filter(Boolean) : [],
    // The next two photos, so the TV can download them ahead.
    upcomingPictures: ['pictures', 'logos'].includes(game.mode) ? game.questions.slice(game.qIndex + 1, game.qIndex + 3)
      .map((x) => x.picture && (x.picture.domain ? logoUrl(x.picture.domain) : x.picture.file ? fileUrl(x.picture.file) : pictures.known(x.picture)?.url)).filter(Boolean) : [],
    usedCount: usedIds.size,
    packs: packs.summaries(),
    songClips: songs.progress(packs.songsOf(packs.summaries().filter((p) => p.type === 'music').map((p) => p.id))),
    picturesReady: pictures.progress(allPictureItems()),
  };
}

// ---------------------------------------------------------------- lobby chat
const CHAT_STICKERS = ['🎅', '🎄', '😂', '🔥', '👏', '❄️', '🎁', '🦌', '🥳', '😱', '❤️', '⛄'];
const CHAT_PHASES = ['lobby', 'scores', 'final'];
// A family quiz on the telly: the worst words become a little tree.
const RUDE = /[a-z]*(fuck|shit|cunt|bitch|bastard|wank|twat|bollock|whore|slag|nigg|fag)[a-z]*|\b(dick|prick|piss|pissed|arse|arsehole|cock|tits)\b/gi;
const cleanChat = (text) => String(text || '').replace(/[\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80).replace(RUDE, (w) => (/scunthorpe/i.test(w) ? w : '🎄')); // (not the town!)

function playerView(p) {
  const reveal = game.phase === 'reveal';
  const q = currentQ();
  const list = sortedPlayers();
  return {
    phase: game.phase, paused: game.paused, serverNow: Date.now(),
    look: lookSettings(),
    canAnswer: acceptingAnswers() && !game.paused,
    you: { ...publicPlayer(p, true), answer: p.answer },
    playerCount: list.length,
    chat: settings.chat !== false && CHAT_PHASES.includes(game.phase),
    question: questionView(),
    correct: reveal && q ? q.answer : null,
    fact: reveal && q ? q.fact : '',
    deadline: game.deadline, timeLimit: game.timeLimit,
    leaderboard: ['scores', 'final'].includes(game.phase) ? list.slice(0, 10).map((x) => publicPlayer(x)) : null,
  };
}

let broadcastQueued = false;
function broadcast() {
  if (broadcastQueued) return;
  broadcastQueued = true;
  setImmediate(async () => {
    broadcastQueued = false;
    const hv = await hostView();
    io.to('hosts').emit('state', hv);
    for (const [token, set] of socketsByToken) {
      const p = players.get(token);
      if (!p) continue;
      const pv = playerView(p);
      for (const s of set) s.emit('state', pv);
    }
    io.to('lobbyless').emit('look', lookSettings());
  });
}

// ---------------------------------------------------------------- sockets
function attach(socket, token) {
  socket.data.token = token;
  if (!socketsByToken.has(token)) socketsByToken.set(token, new Set());
  socketsByToken.get(token).add(socket);
  socket.leave('lobbyless');
  const p = players.get(token);
  p.connected = true;
}

io.on('connection', (socket) => {
  socket.on('host:hello', () => { socket.join('hosts'); socket.data.host = true; broadcast(); });
  socket.on('player:hello', () => { socket.join('lobbyless'); socket.emit('look', lookSettings()); });

  socket.on('player:resume', ({ token } = {}, ack) => {
    if (token && players.has(token)) { attach(socket, token); broadcast(); ack?.({ ok: true }); }
    else ack?.({ ok: false });
  });

  socket.on('player:join', ({ name, avatar } = {}, ack) => {
    name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 16);
    if (!name) return ack?.({ ok: false, error: 'Please enter a name' });
    const taken = new Set([...players.values()].map((p) => p.name.toLowerCase()));
    let finalName = name, n = 2;
    while (taken.has(finalName.toLowerCase())) finalName = `${name} ${n++}`;
    const token = crypto.randomBytes(16).toString('hex');
    players.set(token, {
      token, id: crypto.randomBytes(4).toString('hex'), name: finalName, avatar: String(avatar || '🎅').slice(0, 8),
      score: 0, streak: 0, correctCount: 0, answer: null, answeredAt: 0, lastGain: 0, lastCorrect: null,
      connected: true, joinedAt: Date.now(),
    });
    attach(socket, token);
    io.to('hosts').emit('fx', { type: 'join', name: finalName, avatar });
    broadcast();
    ack?.({ ok: true, token });
  });

  socket.on('player:update', ({ name, avatar } = {}) => {
    const p = players.get(socket.data.token);
    if (!p) return;
    if (avatar) p.avatar = String(avatar).slice(0, 8);
    if (name) p.name = String(name).replace(/\s+/g, ' ').trim().slice(0, 16) || p.name;
    broadcast();
  });

  socket.on('player:answer', ({ qIndex, choice } = {}, ack) => {
    const p = players.get(socket.data.token);
    const q = currentQ();
    if (!p || !q || !acceptingAnswers() || game.paused || qIndex !== game.qIndex) return ack?.({ ok: false });
    if (p.answer != null) return ack?.({ ok: false });
    if (!Number.isInteger(choice) || choice < 0 || choice >= q.options.length) return ack?.({ ok: false });
    p.answer = choice;
    p.answeredAt = Date.now();
    ack?.({ ok: true });
    io.to('hosts').emit('fx', { type: 'answered', id: p.id });
    const live = connectedPlayers();
    if (live.length && live.every((x) => x.answer != null)) schedule(revealAnswer, 900);
    broadcast();
  });

  // Lobby chat: a short message or a sticker from a phone, shown on the TV. Only between questions (no shouting answers).
  socket.on('player:chat', ({ text, sticker } = {}, ack) => {
    const p = players.get(socket.data.token);
    if (!p) return ack?.({ ok: false });
    if (settings.chat === false) return ack?.({ ok: false, error: 'Messages to the TV are turned off.' });
    if (!CHAT_PHASES.includes(game.phase)) return ack?.({ ok: false, error: 'You can send messages between questions.' });
    const now = Date.now();
    if (now - (p.lastChat || 0) < 2500) return ack?.({ ok: false, error: 'Slow down a little! 🎅' });
    const t = cleanChat(text), s = CHAT_STICKERS.includes(sticker) ? sticker : '';
    if (!t && !s) return ack?.({ ok: false });
    p.lastChat = now;
    io.to('hosts').emit('fx', { type: 'chat', name: p.name, avatar: p.avatar, text: t, sticker: s });
    ack?.({ ok: true });
  });

  socket.on('player:leave', () => {
    const token = socket.data.token;
    if (token) { players.delete(token); socketsByToken.delete(token); broadcast(); }
  });

  // --- host controls
  // Quick settings from the phone join screen: only these, only valid values, only before a game starts.
  socket.on('player:quickSettings', (patch = {}, ack) => {
    if (game.phase !== 'lobby') return ack?.({ ok: false, error: 'A game is running – change these once it finishes.' });
    for (const [k, v] of Object.entries(patch)) {
      const allowed = QUICK_SETTINGS[k];
      if (allowed && allowed.includes(v)) settings[k] = v;
    }
    saveSettings();
    broadcast();
    ack?.({ ok: true });
  });

  const hostOnly = (fn) => (...args) => { if (socket.data.host) fn(...args); };
  // Admin page on a phone: a simple password, then the same settings as the TV.
  socket.on('admin:login', ({ password } = {}, ack) => {
    const want = String(settings.adminPassword || '').trim().toLowerCase();
    if (want && String(password || '').trim().toLowerCase() !== want) return ack?.({ ok: false });
    socket.data.host = true; socket.data.admin = true; socket.join('hosts');
    ack?.({ ok: true });
    broadcast();
  });
  // Phones can change the look and music any time, but not what the game is made of while one is running.
  const adminLocked = () => socket.data.admin && game.phase !== 'lobby';
  socket.on('host:start', hostOnly((o, ack) => ack?.(startGame(o && MODES[o.mode] ? o.mode : 'quiz'))));
  socket.on('host:next', hostOnly(() => hostNext()));
  socket.on('host:pause', hostOnly(() => (game.paused ? resume() : pause())));
  socket.on('host:end', hostOnly(() => backToLobby()));
  socket.on('host:speechDone', hostOnly(({ key } = {}) => speechFinished(key)));
  socket.on('host:kick', hostOnly(({ id } = {}) => {
    for (const [token, p] of players) {
      if (p.id === id) {
        players.delete(token);
        for (const s of socketsByToken.get(token) || []) s.emit('kicked');
        socketsByToken.delete(token);
      }
    }
    broadcast();
  }));
  socket.on('host:resetScores', hostOnly(() => {
    if (adminLocked()) return; for (const p of players.values()) { p.score = 0; p.streak = 0; p.correctCount = 0; } broadcast(); }));
  socket.on('host:settings', hostOnly((patch = {}) => {
    for (const k of Object.keys(patch)) {
      if (!(k in DEFAULT_SETTINGS)) continue;
      if (adminLocked() && LOCKED_IN_GAME.includes(k)) continue;
      settings[k] = patch[k];
    }
    if ('musicPacks' in patch) prepareSelectedSongs();
    if ('picturePacks' in patch) prepareSelectedPictures();
    if ('weatherPlace' in patch) weather.setPlace(settings.weatherPlace);
    prefetchIntros();
    saveSettings();
    broadcast();
  }));

  socket.on('disconnect', () => {
    const token = socket.data.token;
    if (!token) return;
    const set = socketsByToken.get(token);
    set?.delete(socket);
    if (set && set.size === 0) {
      const p = players.get(token);
      if (p) p.connected = false;
      // Last remaining answer may now complete the round.
      if (acceptingAnswers()) {
        const live = connectedPlayers();
        if (live.length && live.every((x) => x.answer != null)) schedule(revealAnswer, 900);
      }
      broadcast();
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  prepareSelectedSongs();
  prepareSelectedPictures();
  weather.init(() => broadcast());
  weather.setPlace(settings.weatherPlace);
  prefetchIntros();
  const url = joinUrl();
  console.log('\n  🎄  The Great Christmas Quiz is running!\n');
  console.log(`  TV screen (this laptop):  http://localhost:${PORT}/host`);
  console.log(`  Phones join at:           ${url}\n`);
  console.log(`  Packs loaded: ${packs.summaries().map((p) => `${p.name} (${p.count})`).join(', ')}\n`);
});
