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
const L = require('./lib/lines');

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
  readChat: true,         // the quizmaster reads lobby messages out (one at a time, never a queue)
  design: 'classic',      // how the TV looks: 'classic' or 'village' (the snowy village)
  hallOfFame: true,       // show the podium of most wins this Christmas in the lobby
  pals: true,             // Christmas characters pop up on the phones, and an elf runs from phone to phone
  palsReset: 0,           // when everyone's albums of friends were last emptied (each phone empties its own when this changes)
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
  answerDuringReading: true,
  selectedPacks: ['pub-quiz-local', 'pub-quiz-warmup', 'pub-quiz-tough', 'christmas-crackers'],
  ukMix: true,            // the easier, more British mix of 1.9.4 has been offered (see below)
  christmasPacks: true,   // the three packs new in 1.9.0 have been offered (see below)
  toughPack: true,        // the harder pub quiz has been offered (see below)
  lanHost: '',
};

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
const saved = readJson(SETTINGS_FILE, {});
let settings = { ...DEFAULT_SETTINGS, ...saved };
const saveSettings = () => fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
// Once only: anyone playing with the classics gets the harder pub quiz instead. The classics can be ticked again in Settings.
if (Array.isArray(saved.selectedPacks) && !saved.toughPack && saved.selectedPacks.includes('pub-quiz-classics')) {
  settings.selectedPacks = [...new Set(saved.selectedPacks.map((id) => (id === 'pub-quiz-classics' ? 'pub-quiz-tough' : id)))];
  settings.toughPack = true;
  saveSettings();
}
// Once only: 1.9.0's new packs are ticked, and phones can answer as soon as the question appears. Both can be changed in Settings.
if (Array.isArray(saved.selectedPacks) && !saved.christmasPacks) {
  settings.selectedPacks = [...new Set([...settings.selectedPacks, 'pub-quiz-brainteasers', 'pub-quiz-warmup', 'christmas-hard'])];
  settings.answerDuringReading = settings.christmasPacks = true;
  saveSettings();
}
// Once only: the hardest two packs are unticked and the British pub quiz pack ticked. They can be ticked again in Settings.
if (Array.isArray(saved.selectedPacks) && !saved.ukMix) {
  const had = settings.selectedPacks;
  settings.selectedPacks = [...new Set([...(had.some((id) => id.startsWith('pub-quiz-')) ? ['pub-quiz-local'] : []),
    ...had.map((id) => (id === 'christmas-hard' ? 'christmas-crackers' : id)).filter((id) => id !== 'pub-quiz-brainteasers')])];
  settings.ukMix = true;
  saveSettings();
}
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
  lineSeed: Math.floor(Math.random() * 1000),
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
// A new game starts without anyone who left a while ago (a phone that has only gone to sleep keeps its place).
const GONE_MS = 10 * 60000;
function dropGone() {
  for (const [token, p] of players) if (!p.connected && Date.now() - (p.leftAt || 0) > GONE_MS) removePlayer(token);
}
// However somebody goes (leaving, kicked, long gone), their post is sorted out too.
function removePlayer(token) { players.delete(token); socketsByToken.delete(token); postGone(token); }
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
  prefetchSpeech(text);
}

function prefetchSpeech(text) {
  if (text && settings.voiceEnabled) for (const x of L.pieces(text, settings.voiceRate)) tts.prefetch(x.text, settings.voice, x.rate);
}
// Which line of each set comes next: moves on every question, and starts somewhere new each game. With jokes off it's always the plain one.
const turn = (i = game.qIndex) => (settings.banter ? (game.lineSeed || 0) + i : 0);
// For remarks that can't be made ahead: works through the whole list before any comes round again, even over several games.
const said = {};
function quip(key, vars) {
  if (!settings.banter) return L.say(key, 0, vars);
  said[key] = (said[key] ?? Math.floor(Math.random() * 1000)) + 1;
  return L.say(key, said[key], vars);
}
// The openers of the scoreboard and the finale have no names in them, so they can be made ahead after all.
function prefetchQuip(key) {
  said[key] ??= Math.floor(Math.random() * 1000);
  prefetchSpeech(L.say(key, settings.banter ? said[key] + 1 : 0));
}

function questionSpeech(q, i, total) {
  const at = i === 0 ? 'first' : i + 1 === total ? 'last' : 'next';
  if (q.song) return L.say(at + 'Song', turn(i));
  // The category is only mentioned when it changes, sometimes with a remark.
  const before = game.questions[i - 1];
  const fresh = !before || before.category !== q.category;
  const again = game.questions.slice(0, i).filter((x) => x.category === q.category).length; // a different remark each time it comes round
  const joke = fresh && settings.banter && turn(i) % 3 !== 2 ? L.topic(q.category, (game.lineSeed || 0) + again) : '';
  const cat = !fresh ? '' : joke ? '~' + joke : L.plain(q.category) + '.';
  const opts = !settings.readOptions ? '' : q.options.length === 2 ? `${L.plain(L.options(q.options))}?` : L.say('options', turn(i), { opts: L.options(q.options) });
  return L.join(L.say(at, turn(i), { n: i + 1 }), cat, L.plain(q.question), opts);
}
// The first thing said at the reveal. Known in advance, so it's made early and starts straight away.
const answerSpeech = (q, i) => (q.song ? L.say('song', turn(i), q.song) : L.say('answer', turn(i), { a: String(q.picture ? q.picture.name : q.options[q.answer]).replace(/[.!]+$/, '') }));

function prefetchQuestion(i) {
  const q = game.questions[i];
  if (!q || !settings.voiceEnabled) return;
  prefetchSpeech(L.join(questionSpeech(q, i, game.questions.length), answerSpeech(q, i), settings.readFacts && q.tell ? L.plain(q.fact) : ''));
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
  const key = { music: 'welcomeMusic', pictures: 'welcomePictures', logos: 'welcomeLogos', mix: 'welcomeMix' }[mode] || 'welcomeQuiz';
  return '~' + L.say(key, turn(0), { n, title: settings.title }).replace(/\b1 (question|song|picture|logo)s\b/, '1 $1');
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
    const pool = packs.getQuestions(idsFor(mode)).length;
    const n = Math.max(1, Math.min(Number(settings[M.count]) || 20, pool));
    const text = introText(mode, n), sig = `${text}|${settings.voice}|${settings.voiceRate}`;
    if (!pool || introsMade.includes(sig)) continue;
    introsMade = (introsMade + '\n' + sig).slice(-3000);
    prefetchSpeech(text);
  }
}

// mode: 'quiz' (the question packs), 'music' ("Name that tune" with the music packs) or 'pictures' ("Who is this?").
const MODES = {
  quiz: { packs: 'selectedPacks', count: 'questionCount', type: 'questions', none: 'Pick at least one question pack first.' },
  music: { packs: 'musicPacks', count: 'musicQuestionCount', type: 'music', none: 'Tick at least one music pack in Settings → Music quiz first.' },
  pictures: { packs: 'picturePacks', count: 'pictureQuestionCount', type: 'pictures', none: 'Pick at least one picture category first.' },
  logos: { packs: 'logoPacks', count: 'logoQuestionCount', type: 'logos', none: 'Pick at least one logo category first.' },
  mix: { count: 'questionCount', none: 'Pick at least one question pack first.' }, // party mix: a bit of everything that's ticked
};
const ROUNDS = ['quiz', 'music', 'pictures', 'logos'];
const idsFor = (mode) => (mode === 'mix' ? ROUNDS.flatMap(idsFor) : (settings[MODES[mode].packs] || []).filter((id) => (packs.typeOf(id) || 'questions') === MODES[mode].type));
const kindOf = (q) => (q.song ? 'music' : q.picture ? (q.picture.domain ? 'logos' : 'pictures') : 'quiz');
// Party mix: take turns between the kinds (in a new random order each time round), so no kind crowds out the rest.
function mixUp(list) {
  const by = ROUNDS.map((k) => list.filter((q) => kindOf(q) === k)).filter((l) => l.length);
  const out = [];
  while (by.some((l) => l.length)) for (const l of shuffle(by.filter((x) => x.length))) out.push(l.shift());
  return out;
}
// A stand-in of the same kind, when a song or photo can't be found: one that's ready to show, if there is one.
function takeSpare(kind) {
  const ready = (q) => (q.song ? songs.known(q.song) : q.picture.domain || q.picture.file || pictures.known(q.picture));
  let i = (game.spares || []).findIndex((q) => kindOf(q) === kind && ready(q));
  if (i < 0) i = (game.spares || []).findIndex((q) => kindOf(q) === kind);
  if (i < 0) return null;
  game.standIns++; // so the TV asks the new question too
  return game.spares.splice(i, 1)[0];
}
function startGame(mode = 'quiz') {
  if (!MODES[mode]) mode = 'quiz';
  const M = MODES[mode];
  const pool = packs.getQuestions(idsFor(mode), { showArtist: !!settings.musicShowArtist });
  if (!pool.length) return { error: M.none };
  const seen = new Set();
  const keyOfQ = (q) => (q.song ? `${q.song.artist}|${q.song.title}` : q.picture ? 'pic|' + q.picture.name : q.question).toLowerCase();
  const unique = shuffle(pool).filter((q) => { const k = keyOfQ(q); if (seen.has(k)) return false; seen.add(k); return true; })
    .filter((q) => !q.song || songs.known(q.song) || !songsKnownMissing(q.song)) // skip songs we know have no clip
    .filter((q) => !q.picture || q.picture.domain || q.picture.file || !pictures.missing(q.picture)); // and pictures whose page has no free photo (any more)
  if (!unique.length) return { error: pool[0].song ? 'None of those songs has a clip. Check the internet connection.' : 'None of those has a photo. Check the internet connection.' };
  const fresh = unique.filter((q) => !usedIds.has(q.id));
  const old = unique.filter((q) => usedIds.has(q.id));
  const count = Math.max(1, Math.min(Number(settings[M.count]) || 20, unique.length));
  const ordered = mode === 'mix' ? mixUp([...fresh, ...old]) : [...fresh, ...old];
  const chosen = ordered.slice(0, count);
  game.spares = ordered.slice(count).filter((q) => q.song || q.picture); // stand-ins for songs/pictures that can't be found
  // Look this game's clips and photos up first, in playing order (ahead of any background look-ups).
  for (const q of [...chosen].reverse()) if (q.song) songs.resolve(q.song, true);
  for (const q of chosen) if (q.picture && !q.picture.domain && !q.picture.file) pictures.resolve(q.picture, true);
  game.questions = chosen.map(shuffleOptions);
  // Now and then the quizmaster reads out a good fact: one or two in a game of twenty, never close together.
  let next = 1 + Math.floor(Math.random() * 3);
  game.questions.forEach((q, i) => { q.tell = i >= next && q.gem && !q.song; if (q.tell) next = i + 5 + Math.floor(Math.random() * 3); });
  dropGone();
  lobbyOver();
  for (const p of players.values()) Object.assign(p, { score: 0, streak: 0, correctCount: 0, catches: 0, answer: null, lastGain: 0, lastCorrect: null });
  game.qIndex = -1;
  game.paused = false;
  game.speechDone = new Set();
  game.phase = 'intro';
  game.fameDone = false;
  game.standIns = 0;
  game.mode = mode;
  game.leaderId = null;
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
  game.askKey = `q${game.qIndex}${game.standIns ? `s${game.standIns}` : ''}`;
  setSpeech(game.askKey, questionSpeech(q, game.qIndex, game.questions.length));
  prefetchQuestion(game.qIndex + 1);
  if (players.size > 1 && game.qIndex === game.questions.length - 1) { prefetchQuip('end'); prefetchQuip('bye'); }
  else if (players.size > 1 && (game.qIndex + 1) % (Number(settings.scoreboardEvery) || Infinity) === 0) prefetchQuip('scores');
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
    const spare = takeSpare('music');
    if (spare) { game.questions[game.qIndex] = shuffleOptions(spare); songs.resolve(spare.song, true); game.qIndex--; return nextQuestion(); }
    // No stand-in left: play it without a clip rather than stall the game.
  }
  if (q.picture && !q.picture.domain && !q.picture.file && !pictures.known(q.picture)) {
    if (!q.picWaitUntil) { q.picWaitUntil = Date.now() + 15000; pictures.resolve(q.picture, true).then(() => broadcast()); }
    const failed = pictures.missing(q.picture) || Date.now() > q.picWaitUntil;
    if (!failed) return schedule(openAnswers, 400); // still looking it up
    // No photo after all: swap in another one and ask that instead (the question number stays the same).
    const spare = takeSpare('pictures');
    if (spare) { game.questions[game.qIndex] = shuffleOptions(spare); if (!spare.picture.file) pictures.resolve(spare.picture, true); game.qIndex--; return nextQuestion(); }
  }
  game.phase = 'answering';
  game.openAt = Date.now();
  game.deadline = game.openAt + game.timeLimit * 1000;
  schedule(revealAnswer, game.timeLimit * 1000 + 300);
  revealIfAllIn(); // everyone may have answered while it was being read out
  broadcast();
  clearTimeout(game.nudge);
  if (settings.banter && !q.song) nudge(game.qIndex);
}
// Something to say while people dither: teases the last one or two to answer.
function nudge(at) {
  if (game.phase !== 'answering' || game.qIndex !== at) return;
  const wait = game.openAt + Math.max(6000, game.timeLimit * 550) - Date.now(); // (a pause moves openAt on)
  if (game.paused || wait > 0) { game.nudge = setTimeout(() => nudge(at), Math.max(300, wait)); return; }
  if (game.deadline - Date.now() < 3500) return;
  const live = connectedPlayers(), left = live.filter((p) => p.answer == null);
  let text = '';
  if (live.length > 2 && left.length === 1) text = quip('waiting', { name: left[0].name });
  else if (live.length > 3 && left.length === 2) text = quip('waitingTwo', { names: nameList(left.map((p) => p.name)) });
  else if (live.length > 1 && left.length === live.length) text = quip('quiet');
  if (!text) return;
  setSpeech(`n${at}`, '~' + text);
  broadcast();
}

const acceptingAnswers = () => game.phase === 'answering' || (game.phase === 'reading' && settings.answerDuringReading);
// Nobody left to wait for: on to the answer.
function revealIfAllIn() {
  if (game.phase === 'sketch') return sketch.check();
  if (!acceptingAnswers()) return;
  const live = connectedPlayers();
  if (live.length && live.every((x) => x.answer != null)) schedule(revealAnswer, 500);
}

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
  const leader = sortedPlayers()[0]; // before this question's points
  const runs = new Map([...players.values()].map((p) => [p, p.streak]));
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

  let text = answerSpeech(q, game.qIndex);
  if (settings.banter) text = L.join(text, ...remarks(q, right, wrong, counts, leader, runs).map((x) => '~' + x));
  if (settings.readFacts && q.tell) text = L.join(text, L.plain(q.fact));
  setSpeech(`r${game.qIndex}`, text);
  if (settings.autoAdvance) schedule(afterReveal, settings.voiceEnabled ? 40000 : 9000);
  if (Math.random() < .5) elfLoose(1500);
  broadcast();
}

// One remark about how the room did, and sometimes a second about somebody in particular.
function remarks(q, right, wrong, counts, leader, runs) {
  const total = right.length + wrong.length, out = [];
  if (!total) return out;
  const room = Math.max(total, connectedPlayers().length); // counts anyone who didn't answer in time
  if (room === 1) return [quip(right.length ? 'soloRight' : 'soloWrong')];
  const topWrong = counts.map((n, i) => ({ n, i })).filter((x) => x.i !== q.answer).sort((a, b) => b.n - a.n)[0];
  if (right.length === room) out.push(quip('everyone'));
  else if (!right.length) out.push(quip('nobody'));
  else if (right.length === 1 && room > 2) out.push(quip('only', { name: right[0].name }));
  else if (topWrong && topWrong.n >= 2 && topWrong.n >= right.length) out.push(quip('fooled', { k: topWrong.n, a: q.options[topWrong.i] }));
  else if (room > 2 && turn() % 3 === 0) out.push(quip('split'));
  else out.push(quip('fastest', { name: right[0].name }));
  const hot = right.filter((p) => p.streak >= 3).sort((a, b) => b.streak - a.streak)[0];
  const fell = wrong.filter((p) => runs.get(p) >= 3).sort((a, b) => runs.get(b) - runs.get(a))[0];
  const late = right.find((p) => game.openAt && p.answeredAt > game.deadline - 2000);
  if (fell) out.push(quip('broken', { name: fell.name, k: runs.get(fell) }));
  else if (hot && (hot.streak === 3 || hot.streak % 2)) out.push(quip('streak', { name: hot.name, k: hot.streak }));
  else if (late) out.push(quip('close', { name: late.name }));
  else if (leader && leader.score > 0 && right.length > 1 && wrong.includes(leader)) out.push(quip('leaderSlip', { name: leader.name }));
  return out;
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
  let text = list.length === 1 ? quip('soloScores', { name: list[0].name, pts: pts(list[0].score) }) : quip('scores');
  if (list.length > 1 && list[0].score > 0) {
    const leaders = list.filter((p) => p.score === list[0].score);
    const changed = game.leaderId && leaders.length === 1 && leaders[0].id !== game.leaderId;
    text = L.join(text, leaders.length > 1 ? '~' + quip('tie', { names: nameList(leaders.map((p) => p.name)) })
      : '~' + quip(changed ? 'newLead' : 'lead', { name: leaders[0].name, pts: pts(leaders[0].score) }));
    game.leaderId = leaders.length === 1 ? leaders[0].id : null;
    const tail = list[list.length - 1];
    if (settings.banter && list.length > 2 && tail.connected && tail.score < list[list.length - 2].score) text = L.join(text, '~' + quip('tail', { name: tail.name }));
  }
  setSpeech(`s${game.qIndex}`, text);
  if (settings.autoAdvance) schedule(nextQuestion, settings.voiceEnabled ? 30000 : 9000);
  elfLoose(1200);
  broadcast();
}

function finish() {
  clearTimer();
  game.phase = 'final';
  const list = sortedPlayers();
  const level = (p) => list.filter((x) => x.score === p.score); // everyone on the same score shares the place
  const winners = list.length ? level(list[0]) : [];
  const place = (key, p) => quip(key, { name: nameList(level(p).map((x) => x.name)), pts: pts(p.score) });
  // Count the game for the hall of fame (once), and cheer a winner who's won before.
  const wins = game.fameDone ? null : fame.record(list);
  game.fameDone = true;
  const n = wins && list.length && winners.length === 1 && wins[list[0].name];
  // The @ cues tell the TV when to show each place on the podium.
  const text = list.length === 1 ? `@p1 ~${place('soloEnd', list[0])}` : L.join(quip('end'),
    list[2] && list[2].score < list[1].score && `@p3 ${place('third', list[2])}`,
    list[1] && winners.length === 1 && `@p2 ${place('second', list[1])}`,
    winners.length > 1 ? `@p1 ~${quip('joint', { names: nameList(winners.map((p) => p.name)) })}` : list[0] && `@p1 ~${place('winner', list[0])}`,
    n > 1 && '~' + quip('again', { k: n }),
    '~' + quip('bye'));
  setSpeech('final', text);
  broadcast();
}

// ---------------------------------------------------------------- Sketchy Santa (lib/sketch.js)
const sketch = require('./lib/sketch')({
  game, players, dropGone: () => { dropGone(); lobbyOver(); }, connected: connectedPlayers, clearTimer, schedule, setSpeech, broadcast, finish, backToLobby,
  clean: (t) => cleanChat(t), join: L.join, plain: L.plain, prefetch: prefetchSpeech, auto: () => settings.autoAdvance,
  answered: (id) => io.to('hosts').emit('fx', { type: 'answered', id }),
});

function backToLobby() {
  clearTimer();
  sketch.stop();
  game.phase = 'lobby';
  game.qIndex = -1;
  game.questions = [];
  game.paused = false;
  game.speech = null;
  for (const p of players.values()) { p.answer = null; }
  game.lineSeed = Math.floor(Math.random() * 1000);
  prefetchIntros();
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
    case 'sketch': return sketch.next();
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
  if (['answering', 'intro', 'sketch'].includes(game.phase)) { game.deadline += shift; game.openAt += shift; }
  if (game.phase === 'answering' || game.phase === 'reading') { game.shownAt += shift; for (const p of players.values()) if (p.answer != null) p.answeredAt += shift; }
  if (game.timerFn) schedule(game.timerFn, game.pausedRemaining);
  broadcast();
}

// Called when the TV finishes reading out something.
function speechFinished(key) {
  if (!game.speech || game.speech.key !== key || game.speechDone.has(key)) return;
  game.speechDone.add(key);
  if (game.phase === 'sketch') return sketch.speechDone(key);
  if (key === 'intro' && game.phase === 'intro') { if (game.introWaiting) schedule(nextQuestion, 300); }
  else if (key === game.askKey && game.phase === 'reading') schedule(openAnswers, 250);
  else if (key === `r${game.qIndex}` && game.phase === 'reveal' && settings.autoAdvance) schedule(afterReveal, currentQ()?.song ? 6500 : settings.voiceEnabled ? 1200 : 3000); // let the song play on a while
  else if (key === `s${game.qIndex}` && game.phase === 'scores' && settings.autoAdvance) schedule(nextQuestion, settings.voiceEnabled ? 1800 : 3500);
}

// ---------------------------------------------------------------- the runaway elf
// Between questions an elf hops from phone to phone until somebody taps him. The TV hears how it went.
// Catching him never changes the scores: there's a prize for it at the end instead.
const ELF_PHASES = ['lobby', 'reveal', 'scores'], ELF_STAYS = 2500;
let elf = null, elfTimer = null, elfRuns = 0;
function elfLoose(delay) {
  if (elf) return; // (already out: he carries on)
  clearTimeout(elfTimer);
  if (settings.pals !== false) elfTimer = setTimeout(() => elfHop(null, 0), delay);
}
function elfHop(from, hops) {
  elf = null;
  const live = connectedPlayers();
  if (!ELF_PHASES.includes(game.phase) || game.paused || settings.pals === false || !live.length) return;
  if (hops > Math.min(4, live.length)) return void io.to('hosts').emit('fx', { type: 'elf', got: false });
  const others = live.filter((p) => p.id !== from), p = (others.length ? others : live)[Math.floor(Math.random() * (others.length || live.length))];
  elf = { id: ++elfRuns, player: p.id };
  for (const s of socketsByToken.get(p.token) || []) s.emit('fx', { type: 'elf', id: elf.id, ms: ELF_STAYS });
  elfTimer = setTimeout(() => elfHop(p.id, hops + 1), ELF_STAYS + 500); // (a little grace for a slow phone)
}
setInterval(() => { if (game.phase === 'lobby' && !elf) elfLoose(0); }, 80000).unref();

// ---------------------------------------------------------------- the village: houses, snowballs, magic and the post
const HOUSE = /^\d{1,2}(\.\d{1,2}){13}$/; // (public/js/house.js knows what the numbers mean)
const cleanHouse = (h) => (typeof h === 'string' && HOUSE.test(h) ? h : '');
const GAME_ON = 'A game is on. Back in the lobby you can!';
const THROW_MS = 2000, DO_MS = 2500, SNOW_MS = 15000, GOLD_MS = 45000;
const DOINGS = ['dance', 'firework', 'snow'], GOLD_PHASES = ['lobby', 'scores', 'reveal'];
let lastSnow = 0;
const toPhones = (p, fx) => { for (const s of socketsByToken.get(p.token) || []) s.emit('fx', fx); };
function toEveryone(fx) { io.to('hosts').emit('fx', fx); for (const p of players.values()) toPhones(p, fx); }

// The magic meter: everybody taps together, and when it's full the whole village goes off.
const MAGIC_TAP_MS = 350, MAGIC_REST_MS = 30000, METER_MS = 400;
let magicCount = 0, magicTill = 0, meterAt = 0, meterTimer = null;
const magicTarget = () => 50 + 40 * connectedPlayers().length;
const magicV = () => Math.min(100, Math.floor(100 * magicCount / magicTarget())) / 100; // (rounded down: 1 really is full)
function sendMeter(now) {
  if (meterTimer && !now) return; // (one is already on its way, and it'll have the newest number)
  clearTimeout(meterTimer);
  const go = () => { meterTimer = null; meterAt = Date.now(); toEveryone({ type: 'meter', v: magicV() }); };
  const wait = now ? 0 : meterAt + METER_MS - Date.now();
  if (wait > 0) meterTimer = setTimeout(go, wait); else go();
}

// The post: a letter waits a while, then Postie Paula walks it to the house on the TV. Only when she's been does
// the text go to the other phone, and an unsigned letter never says who sent it. The TV is never told either.
const LETTER_WAIT_MS = 9000, POST_GAP_MS = 2500, POST_LOST_MS = 45000, POST_KEEP_MS = 60000, MAIL_MS = 5000, MAIL_BAG = 3, INBOX = 12;
let letters = [], lastPost = 0; // letters: oldest first. Once read out, a letter lives in the recipient's inbox
const undelivered = (l) => l.state === 'waiting' || l.state === 'out';
function postRound() {
  const now = Date.now();
  let news = false;
  for (const l of letters) if (l.state === 'out' && now - l.outAt >= POST_LOST_MS) { l.state = 'waiting'; news = true; } // (the TV was busy: try again)
  const kept = letters.filter((l) => undelivered(l) || now - l.doneAt < POST_KEEP_MS);
  if (kept.length !== letters.length) { letters = kept; news = true; }
  const tv = [...io.sockets.sockets.values()].some((s) => s.data.host && !s.data.admin); // (an admin phone has no street)
  if (game.phase === 'lobby' && !game.paused && tv && now - lastPost >= POST_GAP_MS && !letters.some((l) => l.state === 'out')) {
    const l = letters.find((x) => x.state === 'waiting' && now - x.at >= LETTER_WAIT_MS && players.has(x.to));
    if (l) { l.state = 'out'; l.outAt = now; io.to('hosts').emit('fx', { type: 'post', id: l.id, to: l.toId, name: l.toName }); news = true; }
  }
  if (news) broadcast();
}
setInterval(postRound, 1000).unref();
function posted(id) {
  const l = letters.find((x) => x.id === id && x.state === 'out'), p = l && players.get(l.to);
  if (!p) return;
  l.state = 'delivered'; l.doneAt = lastPost = Date.now();
  const mail = { id: l.id, from: l.anon ? '' : l.fromName, fromId: l.anon ? '' : l.fromId, text: l.text };
  p.inbox = [{ ...mail, read: false }, ...(p.inbox || [])].slice(0, INBOX);
  toPhones(p, { type: 'mail', ...mail });
  broadcast();
}
// Somebody left: their own letters go with them, and letters to them go back to the sender.
function postGone(token) {
  letters = letters.filter((l) => l.from !== token);
  for (const l of letters) if (l.to === token && undelivered(l)) { l.state = 'returned'; l.doneAt = Date.now(); }
}
// A game is starting: the meter empties, and a letter on its way goes back in the bag until the next lobby.
function lobbyOver() {
  magicCount = 0; clearTimeout(meterTimer); meterTimer = null;
  for (const l of letters) if (l.state === 'out') l.state = 'waiting';
}

// ---------------------------------------------------------------- views
function publicPlayer(p, includeAnswer) {
  return {
    id: p.id, name: p.name, avatar: p.avatar, score: p.score, streak: p.streak, connected: p.connected,
    answered: p.answer != null, rank: rankOf(p), correctCount: p.correctCount, catches: p.catches || 0,
    house: p.house || '', golds: p.golds || 0,
    ...(includeAnswer ? { answer: p.answer, correct: p.lastCorrect, gain: p.lastGain } : {}),
  };
}
const showQuestion = () => ['reading', 'answering', 'reveal'].includes(game.phase);
const pts = (n) => (n === 1 ? '1 point' : `${n} points`);
const lookSettings = () => ({
  title: settings.title, theme: settings.theme, headingFont: settings.headingFont, bodyFont: settings.bodyFont,
  phoneScale: settings.phoneScale, snow: settings.snow, lights: settings.lights, design: settings.design, pals: settings.pals !== false, palsReset: settings.palsReset,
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
    question: questionView(), sketch: sketch.hostView(),
    magic: magicV(),
    correct: reveal && q ? q.answer : null,
    fact: reveal && q ? q.fact : '',
    reveal: reveal ? game.reveal : null,
    deadline: game.deadline, timeLimit: game.timeLimit,
    speech: game.speech,
    total: game.questions.length, mode: game.mode || 'quiz',
    // The next two songs' clips, so the TV can download them ahead and play without a pause.
    upcomingClips: ['music', 'mix'].includes(game.mode) ? game.questions.slice(game.qIndex + 1, game.qIndex + 3).map((x) => x.song && songs.known(x.song)).filter(Boolean) : [],
    // The next two photos, so the TV can download them ahead.
    upcomingPictures: ['pictures', 'logos', 'mix'].includes(game.mode) ? game.questions.slice(game.qIndex + 1, game.qIndex + 3)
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
const cleanChat = (text) => [...String(text || '').replace(/[\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim()].slice(0, 80).join('').replace(RUDE, (w) => (/scunthorpe/i.test(w) ? w : '🎄')); // (not the town!)

function playerView(p) {
  const reveal = game.phase === 'reveal';
  const q = currentQ();
  const list = sortedPlayers();
  return {
    phase: game.phase, mode: game.mode, paused: game.paused, serverNow: Date.now(),
    look: lookSettings(),
    canAnswer: acceptingAnswers() && !game.paused,
    you: { ...publicPlayer(p, true), answer: p.answer },
    playerCount: list.length,
    chat: settings.chat !== false && CHAT_PHASES.includes(game.phase),
    question: questionView(), sketch: sketch.playerView(p),
    magic: magicV(),
    // The rest of the street, to throw snowballs at and write to.
    others: CHAT_PHASES.includes(game.phase) ? [...players.values()].filter((x) => x !== p).map((x) => ({ id: x.id, name: x.name, avatar: x.avatar, house: x.house || '', connected: x.connected })) : null,
    post: { out: letters.filter((l) => l.from === p.token).map((l) => ({ id: l.id, to: l.toId, name: l.toName, state: l.state, at: l.at })), in: p.inbox || [] },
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

// Fit to show and to say: no control characters or |, and no emoji cut in half (which would stop the TV talking).
const cleanName = (s) => String(s || '').replace(/[|\s\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 16).replace(/[\ud800-\udfff]/gu, '').trim();

io.on('connection', (socket) => {
  socket.on('host:hello', () => { socket.join('hosts'); socket.data.host = true; broadcast(); });
  socket.on('player:hello', () => { socket.join('lobbyless'); socket.emit('look', lookSettings()); });

  socket.on('player:resume', ({ token, house } = {}, ack) => {
    if (token && players.has(token)) { attach(socket, token); players.get(token).house ||= cleanHouse(house); broadcast(); ack?.({ ok: true }); }
    else ack?.({ ok: false });
  });

  socket.on('player:join', ({ name, avatar, house } = {}, ack) => {
    name = cleanName(name);
    if (!name) return ack?.({ ok: false, error: 'Please enter a name' });
    const taken = new Set([...players.values()].map((p) => p.name.toLowerCase()));
    let finalName = name, n = 2;
    while (taken.has(finalName.toLowerCase())) finalName = `${name} ${n++}`;
    const token = crypto.randomBytes(16).toString('hex');
    players.set(token, {
      token, id: crypto.randomBytes(4).toString('hex'), name: finalName, avatar: String(avatar || '🎅').slice(0, 8),
      score: 0, streak: 0, correctCount: 0, answer: null, answeredAt: 0, lastGain: 0, lastCorrect: null,
      connected: true, joinedAt: Date.now(), house: cleanHouse(house), golds: 0,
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
    if (name) p.name = cleanName(name) || p.name;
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
    revealIfAllIn();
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

  socket.on('player:sketch', (d, ack) => {
    const p = players.get(socket.data.token);
    const reply = typeof ack === 'function' ? ack : () => {};
    if (p) sketch.act(p, d && typeof d === 'object' ? d : {}, reply); else reply({ ok: false });
  });

  socket.on('player:elf', ({ id } = {}, ack) => {
    const p = players.get(socket.data.token);
    if (!p || !elf || elf.id !== id || elf.player !== p.id) return ack?.({ ok: false });
    elf = null; clearTimeout(elfTimer);
    p.catches = (p.catches || 0) + 1;
    io.to('hosts').emit('fx', { type: 'elf', got: true, name: p.name, avatar: p.avatar, catches: p.catches });
    ack?.({ ok: true, catches: p.catches });
    broadcast();
  });

  // --- the village: things to do with the phone while the street is on the TV
  const villager = (fn) => (d, ack) => {
    const p = players.get(socket.data.token), reply = typeof ack === 'function' ? ack : () => {};
    if (p) fn(p, d && typeof d === 'object' ? d : {}, reply, (error) => reply(error ? { ok: false, error } : { ok: false })); else reply({ ok: false });
  };
  const inLobby = (fn) => villager((p, d, reply, no) => (game.phase === 'lobby' ? fn(p, d, reply, no) : no(GAME_ON)));
  const playerById = (id) => [...players.values()].find((x) => x.id === id);

  socket.on('player:house', inLobby((p, d, reply, no) => {
    const house = cleanHouse(d.house);
    if (!house) return no();
    p.house = house;
    reply({ ok: true });
    broadcast();
  }));

  // A snowball at somebody's house: the TV shows it fly, and it splats on their phone.
  socket.on('player:throw', inLobby((p, d, reply, no) => {
    const to = playerById(d.to), now = Date.now();
    if (!to || to === p) return no();
    if (!to.connected) return no(`${to.name} isn’t here just now.`);
    if (now - (p.lastThrow || 0) < THROW_MS) return no('Still making the next snowball…');
    p.lastThrow = now;
    io.to('hosts').emit('fx', { type: 'throw', from: p.id, to: to.id });
    toPhones(to, { type: 'splat', id: p.id, name: p.name });
    reply({ ok: true });
  }));

  socket.on('player:do', inLobby((p, d, reply, no) => {
    const now = Date.now();
    if (!DOINGS.includes(d.what)) return no();
    if (now - (p.lastDo || 0) < DO_MS) return no('Get your breath back first! 🎅');
    if (d.what === 'snow') { if (now - lastSnow < SNOW_MS) return no('It’s still settling!'); lastSnow = now; }
    p.lastDo = now;
    io.to('hosts').emit('fx', { type: 'do', id: p.id, name: p.name, what: d.what });
    reply({ ok: true });
  }));

  socket.on('player:magic', inLobby((p, d, reply, no) => {
    const now = Date.now();
    if (!Number.isInteger(d.n) || d.n < 1) return no();
    if (now < magicTill) return reply({ ok: false, wait: magicTill - now });
    if (now - (p.lastMagic || 0) < MAGIC_TAP_MS) return no();
    p.lastMagic = now;
    magicCount += Math.min(d.n, 6);
    const full = magicCount >= magicTarget();
    if (full) { magicCount = 0; magicTill = now + MAGIC_REST_MS; toEveryone({ type: 'magic', name: p.name }); }
    sendMeter(full);
    reply({ ok: true, v: magicV() });
  }));

  // A rare golden villager, caught on somebody's phone.
  socket.on('player:gold', villager((p, d, reply, no) => {
    const who = [...cleanChat(d.who)].slice(0, 40).join('').trim(), now = Date.now();
    if (!who || !GOLD_PHASES.includes(game.phase) || now - (p.lastGold || 0) < GOLD_MS) return no();
    p.lastGold = now;
    p.golds = (p.golds || 0) + 1;
    io.to('hosts').emit('fx', { type: 'gold', id: p.id, name: p.name, who });
    reply({ ok: true, golds: p.golds });
    broadcast();
  }));

  socket.on('player:mail', villager((p, d, reply, no) => {
    if (settings.chat === false) return no('Messages are turned off.');
    if (!CHAT_PHASES.includes(game.phase)) return no('You can post letters between questions.');
    const to = playerById(d.to), text = cleanChat(d.text), now = Date.now();
    if (!to || to === p || !text) return no();
    if (now - (p.lastMail || 0) < MAIL_MS) return no('Let the ink dry first! 🎅');
    if (letters.filter((l) => l.from === p.token && undelivered(l)).length >= MAIL_BAG) return no('Postie Paula’s bag is full! Wait for one to arrive.');
    p.lastMail = now;
    letters.push({ id: crypto.randomBytes(6).toString('hex'), from: p.token, fromId: p.id, fromName: p.name, to: to.token, toId: to.id, toName: to.name, text, anon: !!d.anon, state: 'waiting', at: now });
    reply({ ok: true });
    broadcast();
  }));

  socket.on('player:mailRead', villager((p, d, reply, no) => {
    const l = (p.inbox || []).find((x) => x.id === d.id);
    if (!l) return no();
    l.read = true;
    reply({ ok: true });
    broadcast();
  }));

  socket.on('player:leave', () => {
    const token = socket.data.token;
    if (token) { removePlayer(token); revealIfAllIn(); broadcast(); }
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
  socket.on('host:start', hostOnly((o, ack) => { const r = o && o.mode === 'sketch' ? sketch.start() : startGame(o && MODES[o.mode] ? o.mode : 'quiz'); ack?.(r); }));
  socket.on('host:next', hostOnly(() => hostNext()));
  socket.on('host:pause', hostOnly(() => (game.paused ? resume() : pause())));
  socket.on('host:end', hostOnly(() => backToLobby()));
  socket.on('host:speechDone', hostOnly(({ key } = {}) => speechFinished(key)));
  socket.on('host:posted', hostOnly((d) => posted(d?.id))); // the postman on the TV has been
  socket.on('host:kick', hostOnly(({ id } = {}) => {
    for (const [token, p] of players) {
      if (p.id === id) {
        for (const s of socketsByToken.get(token) || []) s.emit('kicked');
        removePlayer(token);
      }
    }
    revealIfAllIn();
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
      if (p) { p.connected = false; p.leftAt = Date.now(); }
      // Last remaining answer may now complete the round.
      revealIfAllIn();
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
