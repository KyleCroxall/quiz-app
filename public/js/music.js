// Background music and sound effects for the TV. The music is made here, not downloaded: music-tracks.js arranges
// public-domain carols in the background and hands over a few finished seconds at a time, so playing it costs next to
// nothing. "My music folder" plays your own files. Music ducks automatically while the quizmaster speaks.
window.Music = (() => {
  let ctx, out, sfxOut, duck, volume = 0.35, ducked = false, fileAudio = null;
  let current = null; // the chosen track: { id, deck } or, for your own files, { id, stop }
  let bed = null;     // the quiet music under questions, if Music.mood('question') is used
  let moodNow = null;

  const ENV = window.QuizEnv || {};
  const LITE = !!ENV.liteSynth; // slow devices (Fire TV)
  const BAND_JS = ((document.currentScript && document.currentScript.src) || '/js/music.js').replace(/music\.js/, 'music-tracks.js');
  const RATE = LITE ? 24000 : 32000;
  const AHEAD = LITE ? 10 : 7; // ask for more music when this many seconds are left

  const TRACKS = [
    { id: 'off', name: 'Off' },
    { id: 'mix', name: '✨ Christmas mix (a bit of everything)' },
    { id: 'carols', name: '🎵 Music-box carols' },
    { id: 'jazz', name: '🎷 Fireside jazz trio' },
    { id: 'sleigh', name: '🛷 Sleigh-bell orchestra' },
    { id: 'choir', name: '🕯️ Candlelight choir' },
    { id: 'brass', name: '🎺 Brass band in the square' },
    { id: 'lofi', name: '🎧 Lo-fi snow day' },
    { id: 'bells', name: '🔔 Carol of the Bells (celesta & strings)' },
    { id: 'folk', name: '🍻 Village folk band' },
    { id: 'harp', name: '🌙 Christmas Eve harp' },
    { id: 'snowfall', name: '❄️ Ambient snowfall' },
    { id: 'fireside', name: '🔥 Fireside (crackling fire + piano)' },
    { id: 'quiet', name: '🤫 Quiet & mysterious' },
    { id: 'myfiles', name: '📁 My music folder (shuffle)' },
  ];

  function ensure() {
    if (ctx) return;
    // Background music needs no low latency; a bigger buffer stops glitches on slow devices.
    const AC = window.AudioContext || window.webkitAudioContext;
    try { ctx = new AC({ latencyHint: ENV.audioLatency || 'interactive' }); } catch (_) { ctx = new AC(); }
    out = ctx.createGain(); out.gain.value = volume;
    duck = ctx.createGain(); duck.gain.value = level();
    const comp = ctx.createDynamicsCompressor();
    out.connect(duck).connect(comp).connect(ctx.destination);
    sfxOut = ctx.createGain(); sfxOut.gain.value = 0.6; sfxOut.connect(comp);
    setTimeout(recordSfx, 1500);
  }

  // ---------- the band: a background worker, or the page itself (a little at a time) if workers aren't available
  const decks = {};
  let nextId = 1, ask = null;
  function band() {
    if (ask) return;
    const heard = (m) => { if (decks[m.id]) decks[m.id].got(m); };
    const waiting = [];
    const onPage = () => {
      const jobs = [];
      let desk = null, busy = false;
      const work = () => {
        const until = performance.now() + 5;
        while (jobs.length && performance.now() < until) { const j = jobs[0], r = j.job.next(); if (r.done) { jobs.shift(); heard(Object.assign({ id: j.id }, r.value)); } }
        busy = jobs.length > 0;
        if (busy) setTimeout(work, 12);
      };
      ask = (m) => {
        if (!desk) return waiting.push(m);
        const job = desk.ask(m);
        if (job) { jobs.push({ id: m.id, job }); if (!busy) { busy = true; setTimeout(work, 0); } }
      };
      const s = document.createElement('script');
      s.src = BAND_JS;
      s.onload = () => { desk = window.MusicBand.Desk(() => {}); waiting.splice(0).forEach(ask); };
      document.head.appendChild(s);
    };
    try {
      const w = new Worker(BAND_JS), sent = [];
      let alive = false;
      w.onmessage = (e) => { alive = true; sent.length = 0; heard(e.data); };
      w.onerror = () => { if (alive) return; w.terminate(); onPage(); sent.splice(0).forEach((m) => ask(m)); };
      ask = (m) => { if (!alive) sent.push(m); w.postMessage(m); };
    } catch (_) { onPage(); }
  }

  // One track, playing or paused. Each stretch of music rings on over the start of the next, so there are no joins to hear.
  function deck(track) {
    band();
    const id = nextId++, g = ctx.createGain();
    let next = 0, asked = false, on = false, heldAt = 0, parts = [], timer = 0, cut = 0;
    g.gain.value = 0; g.connect(out);
    ask({ c: 'open', id, track, rate: RATE, lite: LITE, seed: Math.floor(Math.random() * 1e9) });
    const more = () => {
      parts = parts.filter((p) => p.at + p.buf.duration > (on ? ctx.currentTime : heldAt));
      if (!asked && (!next || next - (on ? ctx.currentTime : heldAt) < AHEAD)) { asked = true; ask({ c: 'next', id }); }
    };
    const cue = (p, offset) => { p.src = ctx.createBufferSource(); p.src.buffer = p.buf; p.src.connect(g); p.src.start(Math.max(0, p.at), offset || 0); };
    const quieten = () => { for (const p of parts) if (p.src) { try { p.src.stop(); } catch (_) {} p.src.disconnect(); p.src = null; } };
    const fadeTo = (v, secs) => { const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(v, t, Math.max(0.01, secs / 4)); };
    const me = decks[id] = {
      got(m) {
        asked = false;
        const buf = ctx.createBuffer(2, m.l.length, m.rate);
        buf.copyToChannel(m.l, 0); buf.copyToChannel(m.r, 1);
        const now = on ? ctx.currentTime : heldAt, p = { buf, at: Math.max(next, now + (next ? 0.05 : 0.1)) };
        next = p.at + m.dur; parts.push(p);
        if (on) cue(p);
        more();
      },
      play(secs) {
        if (on) return;
        clearTimeout(cut); quieten();
        const by = ctx.currentTime + 0.05 - heldAt, from = heldAt; // carry on from the same note
        on = true;
        for (const p of parts) { const late = from - p.at; p.at += by; if (late > 0) { const at = p.at; p.at = from + by; cue(p, late); p.at = at; } else cue(p); }
        if (next) next += by;
        fadeTo(1, secs); more();
        timer = setInterval(more, 500);
      },
      hold(secs) {
        if (!on) return;
        heldAt = ctx.currentTime; on = false;
        clearInterval(timer); fadeTo(0, secs);
        cut = setTimeout(quieten, secs * 1500);
      },
      stop(secs) {
        delete decks[id];
        clearInterval(timer); clearTimeout(cut); fadeTo(0, secs);
        ask({ c: 'close', id });
        setTimeout(() => { quieten(); parts = []; g.disconnect(); }, secs * 1500 + 100);
      },
    };
    return me;
  }

  // ---------- your own files
  function playFiles(single) {
    let stopped = false, list = [], i = 0;
    fileAudio = new Audio();
    fileAudio.volume = volume * level();
    const next = () => {
      if (stopped || !list.length) return;
      fileAudio.src = '/music/' + encodeURIComponent(list[i++ % list.length]);
      if (!hushed) fileAudio.play().catch(() => {});
    };
    fileAudio.addEventListener('ended', next);
    fetch('/api/music').then((r) => r.json()).then((files) => {
      list = single ? files.filter((f) => f === single) : files.sort(() => Math.random() - .5);
      if (!list.length) window.Look?.toast('No music files yet – drop MP3s into the "music" folder');
      next();
    });
    return () => { stopped = true; fileAudio.pause(); fileAudio = null; };
  }

  // Which deck should be heard: the chosen track, or the quiet bed while a question is up.
  function settle(secs) {
    if (hushed) { // nobody can hear it: stop altogether, so all the device's effort goes on the song clip
      if (current && current.deck) current.deck.hold(secs);
      if (bed) bed.hold(secs);
      return;
    }
    const hush2 = moodNow === 'question' && current && current.deck && current.id !== 'quiet';
    if (hush2) {
      current.deck.hold(secs);
      if (!bed) bed = deck('quiet');
      bed.play(secs * 1.5);
    } else {
      if (bed && !(current && current.deck)) { bed.stop(0.25); bed = null; } else if (bed) bed.hold(secs);
      if (current && current.deck) current.deck.play(secs);
    }
    if (fileAudio) fileAudio.volume = volume * level();
  }

  function setTrack(id) {
    if (current?.id === id) return;
    const was = current;
    current = null;
    if (was) { if (was.deck) was.deck.stop(0.25); else was.stop(); }
    if (id && id !== 'off') {
      ensure();
      if (ctx.state === 'suspended') ctx.resume();
      if (id.startsWith('file:')) current = { id, stop: playFiles(id.slice(5)) };
      else if (id === 'myfiles') current = { id, stop: playFiles() };
      else if (TRACKS.some((t) => t.id === id)) current = { id, deck: deck(id) };
    }
    if (ctx) settle(0.4);
  }

  // Optional. 'question' swaps the chosen track for a sparse, slightly suspenseful bed (your own files just get quieter);
  // anything else ('lobby', 'scores', 'final', null) brings the track back from where it left off. Never needed.
  function mood(name) {
    if (moodNow === name) return;
    moodNow = name || null;
    if (ctx) settle(1.6);
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, Number(v)));
    if (out) out.gain.setTargetAtTime(volume, ctx.currentTime, 0.2);
    if (fileAudio) fileAudio.volume = volume * level();
  }

  // hushed: stopped while a song clip plays in a music round, then carries on from the same note.
  let hushed = false;
  function level() { return (hushed ? 0 : ducked ? 0.3 : 1) * (fileAudio && moodNow === 'question' ? 0.55 : 1); }
  function duckFor(on) {
    ducked = on;
    if (duck) duck.gain.setTargetAtTime(level(), ctx.currentTime, on || hushed ? 0.15 : 0.8);
    if (fileAudio) fileAudio.volume = volume * level();
  }
  function hush(on) {
    if (hushed === !!on) return;
    hushed = !!on;
    if (duck) duck.gain.setTargetAtTime(level(), ctx.currentTime, on ? 0.2 : 1);
    if (fileAudio) { fileAudio.volume = volume * level(); if (on) fileAudio.pause(); else if (fileAudio.src) fileAudio.play().catch(() => {}); }
    if (ctx) settle(on ? 0.8 : 1);
  }

  // ---------- little sound effects. Each is recorded once in the background; until then it's played live.
  const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function musicBox(c, dest, midi, t, vel) {
    const f = midiToHz(midi), g = c.createGain(), ring = LITE ? 1.6 : 2.4;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t + ring);
    (LITE ? [[1, 1], [2, 0.36]] : [[1, 1], [2, 0.32], [3.01, 0.12], [5.4, 0.05]]).forEach(([mult, amp]) => {
      const o = c.createOscillator(), og = c.createGain();
      o.type = 'sine'; o.frequency.value = f * mult; og.gain.value = amp;
      o.connect(og).connect(g); o.start(t); o.stop(t + ring + 0.1);
    });
    g.connect(dest);
  }
  function bell(c, dest, midi, t, vel) {
    const f = midiToHz(midi);
    const car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
    car.frequency.value = f; mod.frequency.value = f * 3.5; mg.gain.setValueAtTime(f * 2, t); mg.gain.exponentialRampToValueAtTime(1, t + 3);
    mod.connect(mg).connect(car.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + 4.5);
    car.connect(g).connect(dest);
    car.start(t); mod.start(t); car.stop(t + 4.6); mod.stop(t + 4.6);
  }
  const SFX = { // seconds long, then what to play
    answered: [1.8, (c, d, t) => musicBox(c, d, 88, t, 0.07)],
    tick: [1.8, (c, d, t) => musicBox(c, d, 96, t, 0.05)],
    join: [2.8, (c, d, t) => [76, 81, 88].forEach((m, i) => musicBox(c, d, m, t + i * 0.08, 0.15))],
    whoosh: [0.5, (c, d, t) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(300, t); o.frequency.exponentialRampToValueAtTime(1200, t + .3); g.gain.setValueAtTime(.05, t); g.gain.exponentialRampToValueAtTime(.001, t + .35); o.connect(g).connect(d); o.start(t); o.stop(t + .4); }],
    reveal: [5, (c, d, t) => [72, 76, 79, 84].forEach((m, i) => bell(c, d, m, t + i * 0.09, 0.09))],
    fanfare: [5.4, (c, d, t) => [[60, 0], [64, .15], [67, .3], [72, .45], [76, .75], [79, .75], [84, .75]].forEach(([m, b]) => { musicBox(c, d, m + 12, t + b, 0.18); bell(c, d, m, t + b, 0.06); })],
  };
  const recorded = {};
  function recordSfx() {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, todo = Object.keys(SFX);
    const one = () => {
      const type = todo.shift();
      if (!type || !OAC) return;
      const [secs, play] = SFX[type];
      try {
        const c = new OAC(1, Math.round(secs * RATE), RATE);
        play(c, c.destination, 0.005);
        c.oncomplete = (e) => { recorded[type] = e.renderedBuffer; setTimeout(one, 120); };
        const r = c.startRendering(); if (r && r.catch) r.catch(() => {});
      } catch (_) {}
    };
    one();
  }
  function sfx(type) {
    if (!SFX[type]) return;
    ensure();
    const t = ctx.currentTime + 0.02;
    if (!recorded[type]) return SFX[type][1](ctx, sfxOut, t);
    const s = ctx.createBufferSource();
    s.buffer = recorded[type]; s.connect(sfxOut); s.start(t);
  }

  function unlock() { ensure(); band(); if (ctx.state === 'suspended') ctx.resume(); }

  return { TRACKS, setTrack, setVolume, duck: duckFor, hush, sfx, unlock, mood };
})();
