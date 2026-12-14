// Relaxing background music for the TV. Everything is synthesised live with Web Audio
// (public-domain carols on a music box, ambient snowfall, fireside), or plays your own
// files from the /music folder. Music ducks automatically while the quizmaster speaks.
window.Music = (() => {
  // Each track plays through its own bus (+ reverb) so switching off can silence notes that
  // were already scheduled seconds ahead, instead of letting them ring on.
  let ctx, out, sfxOut, duck, reverbBuf, bus, busRev, current = null, volume = 0.35, ducked = false, fileAudio = null;

  // Fewer oscillators per note on slow devices (Fire TV); sounds nearly the same.
  const LITE = !!(window.QuizEnv && window.QuizEnv.liteSynth);

  const TRACKS = [
    { id: 'off', name: 'Off' },
    { id: 'carols', name: '🎵 Music-box carols' },
    { id: 'snowfall', name: '❄️ Ambient snowfall' },
    { id: 'fireside', name: '🔥 Fireside (crackling fire + piano)' },
    { id: 'myfiles', name: '📁 My music folder (shuffle)' },
  ];

  function ensure() {
    if (ctx) return;
    const ENV = window.QuizEnv || {};
    // Background music needs no low latency; a bigger buffer stops glitches on slow devices.
    const AC = window.AudioContext || window.webkitAudioContext;
    try { ctx = new AC({ latencyHint: ENV.audioLatency || 'interactive' }); } catch (_) { ctx = new AC(); }
    out = ctx.createGain(); out.gain.value = volume;
    duck = ctx.createGain(); duck.gain.value = 1;
    const comp = ctx.createDynamicsCompressor();
    out.connect(duck).connect(comp).connect(ctx.destination);
    sfxOut = ctx.createGain(); sfxOut.gain.value = 0.6; sfxOut.connect(comp);
    // Simple algorithmic reverb impulse, shared by every track's bus.
    const len = Math.round(ctx.sampleRate * (ENV.reverbSeconds || 3.5)), chans = ENV.reverbSeconds ? 1 : 2, buf = ctx.createBuffer(chans, len, ctx.sampleRate);
    for (let ch = 0; ch < chans; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    reverbBuf = buf;
  }

  function newBus() {
    const b = { bus: ctx.createGain(), rev: ctx.createGain() };
    const cv = ctx.createConvolver();
    cv.buffer = reverbBuf;
    b.rev.gain.value = 0.45;
    b.rev.connect(cv).connect(b.bus);
    b.bus.connect(out);
    bus = b.bus; busRev = b.rev;
    return b;
  }
  function silence(b) {
    if (!b) return;
    b.bus.gain.cancelScheduledValues(ctx.currentTime);
    b.bus.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
    setTimeout(() => { try { b.bus.disconnect(); } catch (_) {} }, 700);
  }

  const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function noteToMidi(n) {
    const m = /^([A-G])(#|b)?(-?\d)$/.exec(n);
    return 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }
  function chordNotes(name, octave = 3) {
    const m = /^([A-G])(#|b)?(m)?(7|maj7|6)?$/.exec(name);
    if (!m) return [];
    const root = 12 * (octave + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    const third = m[3] ? 3 : 4;
    const ext = m[4] === '7' ? [10] : m[4] === 'maj7' ? [11] : m[4] === '6' ? [9] : [];
    return [root, root + third, root + 7, ...ext.map((e) => root + e)];
  }

  // ---------- instruments
  function musicBox(midi, t, vel = 0.22, dest = bus) {
    const f = midiToHz(midi);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.004);
    const ring = LITE ? 1.6 : 2.4;
    g.gain.exponentialRampToValueAtTime(0.0008, t + ring);
    (LITE ? [[1, 1], [2, 0.36]] : [[1, 1], [2, 0.32], [3.01, 0.12], [5.4, 0.05]]).forEach(([mult, amp]) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * mult; og.gain.value = amp;
      o.connect(og).connect(g); o.start(t); o.stop(t + ring + 0.1);
    });
    g.connect(dest); if (dest !== sfxOut) g.connect(busRev);
  }
  function bell(midi, t, vel = 0.12, dest = bus) {
    const f = midiToHz(midi);
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    car.frequency.value = f; mod.frequency.value = f * 3.5; mg.gain.setValueAtTime(f * 2, t); mg.gain.exponentialRampToValueAtTime(1, t + 3);
    mod.connect(mg).connect(car.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + 4.5);
    car.connect(g); if (dest !== sfxOut) g.connect(busRev); g.connect(dest);
    car.start(t); mod.start(t); car.stop(t + 4.6); mod.stop(t + 4.6);
  }
  function piano(midi, t, vel = 0.14, len = 3) {
    const f = midiToHz(midi);
    const g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(500, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0005, t + len);
    [['triangle', 1, 1], ['sine', 2, 0.25], ['sine', 0.5, 0.2]].forEach(([type, m, a]) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = type; o.frequency.value = f * m; o.detune.value = (Math.random() - .5) * 6; og.gain.value = a;
      o.connect(og).connect(lp); o.start(t); o.stop(t + len + .1);
    });
    lp.connect(g); g.connect(bus); g.connect(busRev);
  }
  function pad(midis, t, dur, vel = 0.035, cutoff = 900) {
    const g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = cutoff; lp.Q.value = 0.4;
    const att = Math.min(1.5, dur * .35), rel = 1.8;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + att);
    g.gain.setValueAtTime(vel, t + dur); g.gain.linearRampToValueAtTime(0, t + dur + rel);
    for (const m of midis) for (const det of (LITE ? [0] : [-7, 7])) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = midiToHz(m); o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + rel + .1);
    }
    lp.connect(g); g.connect(bus); g.connect(busRev);
  }
  function softBass(midi, t, dur, vel = 0.09) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = midiToHz(midi);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + .05); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(bus); o.start(t); o.stop(t + dur + .05);
  }

  // ---------- public-domain carols. Each bar: "notes | chords" (durations in beats).
  const SONGS = [
    { name: 'Silent Night', beat: 0.34, bar: 6, bars: [
      'G4:1.5 A4:.5 G4:1 E4:3 | C', 'G4:1.5 A4:.5 G4:1 E4:3 | C', 'D5:2 D5:1 B4:3 | G7', 'C5:2 C5:1 G4:3 | C',
      'A4:2 A4:1 C5:1.5 B4:.5 A4:1 | F', 'G4:1.5 A4:.5 G4:1 E4:3 | C', 'A4:2 A4:1 C5:1.5 B4:.5 A4:1 | F', 'G4:1.5 A4:.5 G4:1 E4:3 | C',
      'D5:2 D5:1 F5:1.5 D5:.5 B4:1 | G7', 'C5:3 E5:3 | C', 'C5:1 G4:1 E4:1 G4:1.5 F4:.5 D4:1 | C G7', 'C4:6 | C'], transpose: 12 },
    { name: 'Jingle Bells (lullaby)', beat: 0.46, bar: 4, bars: [
      'E4:1 E4:1 E4:2 | C', 'E4:1 E4:1 E4:2 | C', 'E4:1 G4:1 C4:1.5 D4:.5 | C', 'E4:4 | C',
      'F4:1 F4:1 F4:1.5 F4:.5 | F', 'F4:1 E4:1 E4:1 E4:.5 E4:.5 | C', 'E4:1 D4:1 D4:1 E4:1 | D7', 'D4:2 G4:2 | G7',
      'E4:1 E4:1 E4:2 | C', 'E4:1 E4:1 E4:2 | C', 'E4:1 G4:1 C4:1.5 D4:.5 | C', 'E4:4 | C',
      'F4:1 F4:1 F4:1.5 F4:.5 | F', 'F4:1 E4:1 E4:1 E4:.5 E4:.5 | C', 'G4:1 G4:1 F4:1 D4:1 | G7', 'C4:4 | C'], transpose: 12 },
    { name: 'We Wish You a Merry Christmas', beat: 0.5, bar: 3, bars: [
      'R:2 G4:1 | -', 'C5:1 C5:.5 D5:.5 C5:.5 B4:.5 | C', 'A4:1 A4:1 A4:1 | F', 'D5:1 D5:.5 E5:.5 D5:.5 C5:.5 | D7', 'B4:1 G4:1 G4:1 | G',
      'E5:1 E5:.5 F5:.5 E5:.5 D5:.5 | E7', 'C5:1 A4:1 G4:.5 G4:.5 | Am', 'A4:1 D5:1 B4:1 | F G7', 'C5:3 | C'], transpose: 0 },
    { name: 'Deck the Halls', beat: 0.42, bar: 4, bars: [
      'G5:1.5 F5:.5 E5:1 D5:1 | C', 'C5:1 D5:1 E5:1 C5:1 | C', 'D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 | G C', 'C5:1 B4:1 C5:2 | G C',
      'G5:1.5 F5:.5 E5:1 D5:1 | C', 'C5:1 D5:1 E5:1 C5:1 | C', 'D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 | G C', 'C5:1 B4:1 C5:2 | G C',
      'D5:1.5 E5:.5 F5:1 D5:1 | G', 'E5:1.5 F5:.5 G5:1 D5:1 | C G', 'E5:.5 F5:.5 G5:1 A5:.5 B5:.5 C6:1 | C', 'B5:1 A5:1 G5:2 | D7 G',
      'G5:1.5 F5:.5 E5:1 D5:1 | C', 'C5:1 D5:1 E5:1 C5:1 | C', 'A5:.5 A5:.5 A5:.5 A5:.5 G5:1.5 F5:.5 | F C', 'E5:1 D5:1 C5:2 | G C'], transpose: -12 },
  ];
  function parseSong(s) {
    return s.bars.map((b) => {
      const [notes, chords] = b.split('|').map((x) => x.trim());
      return {
        notes: notes.split(/\s+/).map((n) => { const [p, d] = n.split(':'); return { midi: p === 'R' ? null : noteToMidi(p) + (s.transpose || 0), dur: Number(d) }; }),
        chords: chords === '-' ? [] : chords.split(/\s+/),
      };
    });
  }

  // ---------- players (each returns a stop function)
  function scheduler(step) {
    // step(t) schedules audio starting at time t and returns seconds consumed.
    // Schedules further ahead on slow devices, so a busy moment on screen can't starve the music.
    const ahead = (window.QuizEnv && QuizEnv.musicAhead) || 1.2;
    let next = ctx.currentTime + 0.3, alive = true;
    const id = setInterval(() => {
      if (!alive) return;
      if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
      while (next < ctx.currentTime + ahead) next += step(next);
    }, 250);
    return () => { alive = false; clearInterval(id); };
  }

  function playCarols() {
    let order = SONGS.map((_, i) => i).sort(() => Math.random() - .5), si = 0, bars = null, bi = 0, song;
    return scheduler((t) => {
      if (!bars || bi >= bars.length) {
        if (bars) { bars = null; return 4; } // gap between carols
        song = SONGS[order[si++ % order.length]];
        bars = parseSong(song); bi = 0;
      }
      const bar = bars[bi++], barLen = song.bar * song.beat;
      let tt = t;
      for (const n of bar.notes) { if (n.midi != null) musicBox(n.midi, tt, 0.2); tt += n.dur * song.beat; }
      bar.chords.forEach((c, i) => {
        const len = barLen / bar.chords.length, start = t + i * len, notes = chordNotes(c, 3);
        pad(notes, start, len, 0.022, 800);
        softBass(notes[0] - 12, start, len * .95, 0.08);
      });
      return barLen;
    });
  }

  const PROG = [['Cmaj7', 'C'], ['Am7', 'A'], ['Fmaj7', 'F'], ['G6', 'G']];
  function playSnowfall() {
    const scale = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84];
    let ci = 0;
    return scheduler((t) => {
      const [name] = PROG[ci++ % PROG.length];
      const dur = 8;
      pad(chordNotes(name, 3), t, dur, 0.03, 700);
      softBass(chordNotes(name, 2)[0], t, dur, 0.06);
      let tt = t + Math.random() * 1.2;
      while (tt < t + dur) {
        bell(scale[Math.floor(Math.random() * scale.length)] + 12 * (Math.random() < .3 ? 0 : 0), tt, 0.06 + Math.random() * .05);
        tt += 0.7 + Math.random() * 1.8;
      }
      return dur;
    });
  }

  function playFireside() {
    // Crackling fire: filtered noise bed + random pops.
    const nb = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = nb.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    const src = ctx.createBufferSource(); src.buffer = nb; src.loop = true;
    const fg = ctx.createGain(); fg.gain.value = 0.18; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
    src.connect(lp).connect(fg).connect(bus); src.start();
    const popTimer = setInterval(() => {
      const n = Math.random() < .5 ? 1 : 2 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n; k++) {
        const t = ctx.currentTime + Math.random() * .3, len = 0.01 + Math.random() * .03;
        const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), bd = b.getChannelData(0);
        for (let i = 0; i < bd.length; i++) bd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bd.length, 3);
        const s = ctx.createBufferSource(), g = ctx.createGain(), bp = ctx.createBiquadFilter();
        s.buffer = b; bp.type = 'bandpass'; bp.frequency.value = 1500 + Math.random() * 3000; g.gain.value = 0.08 + Math.random() * .12;
        s.connect(bp).connect(g).connect(bus); s.start(t);
      }
    }, 260);
    const melody = [72, 71, 69, 67, 64, 67, 69, 72, 74, 72, 71, 67];
    let ci = 0, mi = 0;
    const stopMusic = scheduler((t) => {
      const [name] = PROG[ci++ % PROG.length];
      const dur = 9;
      const notes = chordNotes(name, 3);
      pad(notes, t, dur, 0.018, 600);
      notes.forEach((m, i) => piano(m, t + i * 0.18, 0.07, 5));
      piano(notes[0] - 12, t, 0.09, 6);
      for (let k = 0; k < 3; k++) if (Math.random() < .75) piano(melody[mi++ % melody.length], t + 2 + k * 2.2 + Math.random() * .3, 0.08, 4);
      return dur;
    });
    return () => { stopMusic(); clearInterval(popTimer); try { src.stop(); } catch (_) {} };
  }

  function playFiles(single) {
    let stopped = false, list = [], i = 0;
    fileAudio = new Audio();
    fileAudio.volume = volume * level();
    const next = () => {
      if (stopped || !list.length) return;
      fileAudio.src = '/music/' + encodeURIComponent(list[i++ % list.length]);
      fileAudio.play().catch(() => {});
    };
    fileAudio.addEventListener('ended', next);
    fetch('/api/music').then((r) => r.json()).then((files) => {
      list = single ? files.filter((f) => f === single) : files.sort(() => Math.random() - .5);
      if (!list.length) window.Look?.toast('No music files yet – drop MP3s into the "music" folder');
      next();
    });
    return () => { stopped = true; fileAudio.pause(); fileAudio = null; };
  }

  function setTrack(id) {
    if (current?.id === id) return;
    if (current) { current.stop(); silence(current.b); }
    current = null;
    if (!id || id === 'off') return;
    ensure();
    if (ctx.state === 'suspended') ctx.resume();
    if (id.startsWith('file:')) { current = { id, stop: playFiles(id.slice(5)) }; return; }
    const fn = { carols: playCarols, snowfall: playSnowfall, fireside: playFireside, myfiles: () => playFiles() }[id];
    if (fn) { const b = newBus(); current = { id, b, stop: fn() }; }
  }

  function setVolume(v) {
    volume = Math.max(0, Math.min(1, Number(v)));
    if (out) out.gain.setTargetAtTime(volume, ctx.currentTime, 0.2);
    if (fileAudio) fileAudio.volume = volume * level();
  }

  // hushed: silent while a song clip plays in a music round.
  let hushed = false;
  function level() { return hushed ? 0 : ducked ? 0.3 : 1; }
  function duckFor(on) {
    ducked = on;
    if (duck) duck.gain.setTargetAtTime(level(), ctx.currentTime, on || hushed ? 0.15 : 0.8);
    if (fileAudio) fileAudio.volume = volume * level();
  }
  function hush(on) {
    if (hushed === !!on) return;
    hushed = !!on;
    if (duck) duck.gain.setTargetAtTime(level(), ctx.currentTime, on ? 0.2 : 1);
    if (fileAudio) fileAudio.volume = volume * level();
  }

  // Little sound effects for the TV.
  function sfx(type) {
    ensure();
    const t = ctx.currentTime + 0.02;
    if (type === 'join') [76, 81, 88].forEach((m, i) => musicBox(m, t + i * 0.08, 0.15, sfxOut));
    else if (type === 'tick') musicBox(96, t, 0.05, sfxOut);
    else if (type === 'reveal') [72, 76, 79, 84].forEach((m, i) => bell(m, t + i * 0.09, 0.09, sfxOut));
    else if (type === 'whoosh') { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(300, t); o.frequency.exponentialRampToValueAtTime(1200, t + .3); g.gain.setValueAtTime(.05, t); g.gain.exponentialRampToValueAtTime(.001, t + .35); o.connect(g).connect(sfxOut); o.start(t); o.stop(t + .4); }
    else if (type === 'fanfare') [[60, 0], [64, .15], [67, .3], [72, .45], [76, .75], [79, .75], [84, .75]].forEach(([m, d]) => { musicBox(m + 12, t + d, 0.18, sfxOut); bell(m, t + d, 0.06, sfxOut); });
    else if (type === 'answered') musicBox(88, t, 0.07, sfxOut);
  }

  function unlock() { ensure(); if (ctx.state === 'suspended') ctx.resume(); }

  return { TRACKS, setTrack, setVolume, duck: duckFor, hush, sfx, unlock };
})();
