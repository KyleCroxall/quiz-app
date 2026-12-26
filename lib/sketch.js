// Sketchy Santa: everybody secretly draws something silly on their phone. One at a time the drawings go up on the TV,
// everyone else makes up a title for it, and then they all vote for the one they think is real.
// (firetv/src/core/.../Sketch.java is the same game for the Fire TV: keep the two in step.)
const { prompts, lines } = require('../public/sketch.json');
const DRAW_S = 80, TITLE_S = 45, VOTE_S = 30, GRACE = 1500, MIN_PLAYERS = 3, REROLLS = 2;
const FOUND = 1000, DRAWN = 500, FOOLED = 500; // for spotting the real title, for each person who understood your drawing, for each person your fib caught
const MAX_NUMBERS = 8000, MAX_STROKES = 600;

const tidy = (t) => { t = t.replace(/\|/g, ' ').replace(/\s+/g, ' ').replace(/[\s.]+$/, '').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
const norm = (t) => t.toLowerCase().replace(/^(the|a|an) /, '').replace(/[^\p{L}\p{N}]/gu, '');
// A drawing: a list of strokes { c: colour, w: brush, p: [x, y, x, y, …] }, with everything on a 0–1000 square.
function cleanArt(art) {
  const out = []; let left = MAX_NUMBERS;
  for (const s of Array.isArray(art) ? art.slice(0, MAX_STROKES) : []) {
    if (!s || !Array.isArray(s.p) || left < 2) continue;
    const p = s.p.slice(0, Math.min(left, s.p.length) & ~1).map((n) => Math.max(0, Math.min(1000, Math.round(Number(n)) || 0)));
    if (p.length < 2) continue;
    left -= p.length;
    out.push({ c: Math.max(0, Math.min(9, Number(s.c) | 0)), w: Math.max(0, Math.min(3, Number(s.w) | 0)), p });
  }
  return out;
}

module.exports = (G) => {
  const { game } = G;
  let sk = null, said = Math.floor(Math.random() * 100), used = [];
  const say = (key, vars = {}) => { const l = lines[key]; return l[said++ % l.length].replace(/\{(\w+)\}/g, (m, k) => G.plain(String(vars[k] ?? ''))); };
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const on = () => game.phase === 'sketch' && !!sk;
  const round = () => sk.rounds[sk.turn];
  const byId = (id) => [...G.players.values()].find((p) => p.id === id);
  // New prompts every game until they've all been used.
  function deal() {
    if (!sk.deck.length) { used = []; sk.deck = shuffle([...prompts]); }
    const p = sk.deck.pop(); used.push(p); return p;
  }
  function step(name, secs) {
    G.clearTimer();
    sk.step = name;
    game.timeLimit = secs; game.deadline = Date.now() + secs * 1000;
  }

  function start() {
    const live = G.connected();
    if (live.length < MIN_PLAYERS) return { error: lines.few[0] };
    sk = { deck: shuffle(prompts.filter((p) => !used.includes(p))), hands: new Map(), rounds: [], turn: -1 };
    G.dropGone();
    for (const p of G.players.values()) Object.assign(p, { score: 0, streak: 0, correctCount: 0, catches: 0, answer: null, lastGain: 0, lastCorrect: null });
    for (const p of live) sk.hands.set(p.id, { prompt: deal(), art: [], done: false, rerolls: REROLLS });
    Object.assign(game, { phase: 'sketch', mode: 'sketch', qIndex: -1, questions: [], paused: false, speechDone: new Set(), fameDone: false, leaderId: null, reveal: null });
    step('draw', DRAW_S);
    G.schedule(hang, DRAW_S * 1000 + GRACE);
    G.setSpeech('sk-start', '~' + say('start'));
    G.broadcast();
    return { ok: true };
  }
  // Time's up: every drawing with something on it goes on the wall, in a random order.
  function hang() {
    for (const [id, h] of sk.hands) {
      const p = byId(id);
      if (p && h.art.length) sk.rounds.push({ id, name: p.name, avatar: p.avatar, title: h.prompt, art: h.art, fibs: new Map(), votes: new Map(), options: [] });
    }
    shuffle(sk.rounds);
    if (!sk.rounds.length) return G.backToLobby();
    nextDrawing();
  }
  function nextDrawing() {
    G.clearTimer();
    if (++sk.turn >= sk.rounds.length) { sk = null; return G.finish(); }
    step('title', TITLE_S);
    G.schedule(openVote, TITLE_S * 1000 + GRACE);
    G.setSpeech(`sk-t${sk.turn}`, '~' + say('title', { name: round().name }));
    G.broadcast();
  }
  function openVote() {
    const r = round();
    r.options = [{ text: r.title, real: true }, ...[...r.fibs].map(([id, text]) => ({ text, by: id }))];
    // The elves make up a few more if there aren't enough to choose from.
    const taken = new Set([...r.options.map((o) => norm(o.text)), ...sk.rounds.map((x) => norm(x.title))]);
    for (const p of shuffle([...prompts])) { if (r.options.length >= 4) break; if (!taken.has(norm(p))) r.options.push({ text: p }); }
    shuffle(r.options);
    step('vote', VOTE_S);
    G.schedule(showFibs, VOTE_S * 1000 + GRACE);
    G.setSpeech(`sk-v${sk.turn}`, G.join('~' + say('vote'), ...r.options.map((o) => G.plain(o.text) + '.')));
    G.prefetch('~' + lines.truth[said % lines.truth.length].replace('{title}', r.title));
    G.broadcast();
  }
  const votersFor = (r, i) => [...r.votes].filter(([, v]) => v === i).map(([id]) => id);
  const caught = (r) => r.options.map((o, i) => ({ o, i, n: votersFor(r, i).length })).filter((x) => !x.o.real && x.n).sort((a, b) => a.n - b.n);
  // First the fibs that caught somebody, one at a time on the TV, then the truth.
  function showFibs() {
    const n = caught(round()).length;
    if (!n) return showTruth();
    step('fibs', 0);
    G.setSpeech(`sk-f${sk.turn}`, '');
    G.schedule(showTruth, 900 + n * 2000);
    G.broadcast();
  }
  function showTruth() {
    const r = round(), found = votersFor(r, r.options.findIndex((o) => o.real));
    step('truth', 0);
    r.gains = new Map();
    const give = (id, n) => { if (n && id) r.gains.set(id, (r.gains.get(id) || 0) + n); };
    for (const id of found) { give(id, FOUND); const p = byId(id); if (p) p.correctCount++; }
    give(r.id, found.length * DRAWN);
    r.options.forEach((o, i) => { if (o.by) give(o.by, votersFor(r, i).length * FOOLED); });
    for (const p of G.players.values()) { p.lastGain = r.gains.get(p.id) || 0; p.score += p.lastGain; }
    const best = caught(r).filter((x) => x.o.by).pop(), who = best && byId(best.o.by);
    const text = ['~' + say('truth', { title: r.title })];
    if (r.votes.size && found.length === r.votes.size) text.push('~' + say('all', { name: r.name }));
    else if (best && who && best.n > 1) text.push('~' + say('fooled', { who: who.name, k: best.n }));
    else if (r.votes.size && !found.length) text.push('~' + say('none', { name: r.name }));
    else text.push('~' + say('some', { name: r.name }));
    G.setSpeech(`sk-r${sk.turn}`, G.join(...text));
    if (G.auto()) G.schedule(nextDrawing, 30000);
    G.broadcast();
  }

  // Everybody's in? Then there's no need to wait for the clock.
  const waitingFor = () => sk.step === 'draw' ? G.connected().filter((p) => sk.hands.has(p.id) && !sk.hands.get(p.id).done)
    : sk.step === 'title' ? G.connected().filter((p) => p.id !== round().id && !round().fibs.has(p.id))
      : sk.step === 'vote' ? G.connected().filter((p) => p.id !== round().id && !round().votes.has(p.id)) : [];
  function check() {
    if (!on() || game.paused || !G.connected().length || waitingFor().length) return;
    if (sk.step === 'draw') G.schedule(hang, 900);
    if (sk.step === 'title') G.schedule(openVote, 700);
    if (sk.step === 'vote') G.schedule(showFibs, 900);
  }
  // The skip button.
  function next() {
    if (!on()) return;
    ({ draw: hang, title: openVote, vote: showFibs, fibs: showTruth, truth: nextDrawing })[sk.step]();
  }
  function speechDone(key) {
    if (on() && sk.step === 'truth' && key === `sk-r${sk.turn}` && G.auto()) G.schedule(nextDrawing, 3500);
  }

  // What a phone sends: { do: 'draw' | 'reroll' | 'title' | 'vote', … }
  function act(p, d, ack) {
    const no = (error) => ack({ ok: false, error });
    if (!on() || game.paused) return no();
    if (sk.step === 'draw') {
      const h = sk.hands.get(p.id);
      if (!h || h.done) return no();
      if (d.do === 'reroll') { if (h.rerolls < 1) return no(); h.rerolls--; h.prompt = deal(); h.art = []; ack({ ok: true }); return G.broadcast(); }
      if (d.do !== 'draw') return no();
      h.art = cleanArt(d.art);
      if (!d.done) return ack({ ok: true }); // (saved as they go along, in case their phone drops out)
      if (!h.art.length) return no('Draw something first!');
      h.done = true;
    } else if (sk.step === 'title' && d.do === 'title') {
      const r = round();
      if (p.id === r.id || r.fibs.has(p.id)) return no();
      const text = tidy([...G.clean(d.text)].slice(0, 60).join('').replace(/\p{Cs}/gu, ''));
      if (!norm(text)) return no('Type a title first!');
      if (norm(text) === norm(r.title)) return no('Ooh, too close to the real one! Try something else.');
      if ([...r.fibs.values()].some((t) => norm(t) === norm(text))) return no('Somebody beat you to that one! Try another.');
      r.fibs.set(p.id, text);
    } else if (sk.step === 'vote' && d.do === 'vote') {
      const r = round(), o = r.options[d.choice];
      if (p.id === r.id || r.votes.has(p.id) || !Number.isInteger(d.choice) || !o || o.by === p.id) return no();
      r.votes.set(p.id, d.choice);
    } else return no();
    ack({ ok: true });
    G.answered(p.id);
    check();
    G.broadcast();
  }

  const shown = () => (sk.step === 'truth' ? () => true : sk.step === 'fibs' ? (o) => !o.real : () => false);
  function hostView() {
    if (!on()) return null;
    const r = sk.turn >= 0 ? round() : null, open = shown();
    const busy = new Set(waitingFor().map((p) => p.id));
    return {
      step: sk.step, turn: sk.turn, total: sk.rounds.length,
      done: sk.step === 'draw' ? [...sk.hands].filter(([, h]) => h.done).map(([id]) => id) : G.connected().filter((p) => (!r || p.id !== r.id) && !busy.has(p.id)).map((p) => p.id),
      ...(r ? { artist: { id: r.id, name: r.name, avatar: r.avatar }, art: r.art } : {}),
      ...(r && r.options.length ? { options: r.options.map((o, i) => ({ text: o.text,
        ...(open(o) ? { real: !!o.real, by: o.real ? null : (o.by && byId(o.by)?.name) || 'the elves', voters: votersFor(r, i) } : {}) })) } : {}),
      ...(sk.step === 'truth' ? { gains: Object.fromEntries(r.gains) } : {}),
      ...(sk.step === 'fibs' ? { order: caught(r).map((x) => x.i) } : {}),
    };
  }
  function playerView(p) {
    if (!on()) return null;
    const v = { step: sk.step, turn: sk.turn, total: sk.rounds.length };
    if (sk.step === 'draw') {
      const h = sk.hands.get(p.id);
      return { ...v, ...(h ? { prompt: h.prompt, done: h.done, rerolls: h.rerolls } : { watching: true }) };
    }
    const r = round();
    Object.assign(v, { artist: r.name, mine: p.id === r.id });
    if (sk.step === 'title') v.done = r.fibs.has(p.id);
    if (sk.step === 'vote' || sk.step === 'fibs') { v.options = r.options.map((o) => ({ text: o.text, own: o.by === p.id })); v.vote = r.votes.get(p.id) ?? null; }
    if (sk.step === 'truth') {
      const mineAt = r.options.findIndex((o) => o.by === p.id), vote = r.votes.get(p.id);
      Object.assign(v, { title: r.title, gain: r.gains.get(p.id) || 0, right: vote == null ? null : !!r.options[vote].real,
        fooled: mineAt < 0 ? 0 : votersFor(r, mineAt).length, got: r.options.reduce((n, o, i) => n + (o.real ? votersFor(r, i).length : 0), 0) });
    }
    return v;
  }
  return { start, act, next, check, speechDone, hostView, playerView, stop: () => { sk = null; } };
};
