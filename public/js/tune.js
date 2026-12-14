// "Name that tune" on the TV: plays a few seconds of a song's preview clip while a Christmassy
// synthesizer reacts to it, then at the reveal plays the song on with its album art.
window.Tune = (() => {
  const ENV = window.QuizEnv || {};
  const LITE = !!ENV.liteSynth;      // Fire TV: no glow, fewer bars
  const BARS = LITE ? 28 : 44;
  const COLORS = ['#ff4d5e', '#4ee07a', '#ffd36b', '#e8f4ff']; // red, green, gold, snow
  // Song volume after the answer: low under the quizmaster's voice, up again once they finish.
  const UNDER_VOICE = 0.14, PLAY_ON = 0.7;

  let el = null, canvas, g2, raf = 0;
  let audio = null, ctx = null, analyser = null, timeData, freqData, routed = false;
  let state = 'idle';                // idle | clip | waiting | reveal
  let clipKey = null, clipUrl = null, startAt = 0, stopTimer = 0, fadeRaf = 0;
  let level = 0, smooth = new Float32Array(BARS), t0 = performance.now();
  const flakes = [];

  // ---------------------------------------------------------------- markup
  function mount(container) {
    unmount();
    el = document.createElement('div');
    el.className = 'tune panel';
    el.innerHTML = `
      <div class="synth-top">
        <span class="synth-name">🎹 Santa-Synth <b>3000</b></span>
        <span class="synth-leds">${COLORS.concat(COLORS).map((c, i) => `<i style="--c:${c};--d:${i * .17}s"></i>`).join('')}</span>
        <span class="synth-knobs">${['TUNE', 'JINGLE', 'SNOW'].map((n) => `<span class="knob"><i></i><small>${n}</small></span>`).join('')}</span>
      </div>
      <div class="synth-body">
        <div class="tune-art" data-art></div>
        <canvas></canvas>
      </div>
      <div class="tune-label" data-label>🎧 Get ready to listen…</div>`;
    container.appendChild(el);
    canvas = el.querySelector('canvas');
    g2 = canvas.getContext('2d');
    t0 = performance.now();
    loop();
  }

  function unmount() {
    stop();
    cancelAnimationFrame(raf);
    raf = 0;
    if (el) el.remove();
    el = null;
    state = 'idle';
    clipKey = null;
  }

  const label = (html) => { const l = el && el.querySelector('[data-label]'); if (l && l.innerHTML !== html) l.innerHTML = html; };

  // ---------------------------------------------------------------- audio
  function ensureCtx() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC({ latencyHint: ENV.audioLatency || 'interactive' }); } catch (_) { ctx = new AC(); }
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.78;
    analyser.connect(ctx.destination);
    timeData = new Uint8Array(analyser.fftSize);
    freqData = new Uint8Array(analyser.frequencyBinCount);
  }

  // Clips downloaded ahead of time (the next couple of songs), so they start without a pause.
  const ahead = new Map(); // url -> Audio
  function fresh(url) {
    const a = new Audio();
    a.preload = 'auto';
    // Apple's clips allow cross-origin reading, so the synthesizer can react to the real sound.
    a.crossOrigin = 'anonymous';
    a.src = url;
    return a;
  }
  function preload(urls) {
    for (const u of urls || []) if (u && u !== clipUrl && !ahead.has(u)) { const a = fresh(u); a.load(); ahead.set(u, a); }
    // Keep only a few: drop the oldest.
    while (ahead.size > 3) { const [u, a] = ahead.entries().next().value; a.removeAttribute('src'); a.load(); ahead.delete(u); }
  }

  function load(url) {
    if (audio && clipUrl === url) return audio;
    stop();
    clipUrl = url;
    ensureCtx();
    audio = ahead.get(url) || fresh(url);
    ahead.delete(url);
    routed = false;
    audio.onerror = () => {
      // If the clip can't be read cross-origin, play it plainly (the synth then fakes its waves).
      if (audio && audio.crossOrigin) { audio.removeAttribute('crossorigin'); audio.crossOrigin = null; audio.src = url; noRoute = true; }
    };
    return audio;
  }
  let noRoute = false;

  function route() {
    if (routed || !ctx || noRoute || !audio) return;
    try { ctx.createMediaElementSource(audio).connect(analyser); routed = true; } catch (_) { noRoute = true; }
  }

  function fadeTo(target, ms, then) {
    cancelAnimationFrame(fadeRaf);
    if (!audio) return;
    const a = audio, from = a.volume, s = performance.now();
    const step = (t) => {
      const k = Math.max(0, Math.min(1, (t - s) / ms));
      a.volume = Math.max(0, Math.min(1, from + (target - from) * k));
      if (k < 1) fadeRaf = requestAnimationFrame(step); else if (then) then();
    };
    fadeRaf = requestAnimationFrame(step);
  }

  function playFrom(at, vol) {
    if (!audio) return;
    route();
    if (ctx && ctx.state === 'suspended') ctx.resume();
    const go = () => {
      try { audio.currentTime = at; } catch (_) {}
      audio.volume = 0;
      audio.play().catch(() => {});
      fadeTo(vol, 250);
    };
    if (audio.readyState >= 1) go(); else audio.addEventListener('loadedmetadata', go, { once: true });
  }

  function stop() {
    clearTimeout(stopTimer);
    cancelAnimationFrame(fadeRaf);
    if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); }
    audio = null;
    clipUrl = null;
    routed = false;
    noRoute = false;
    if (window.Music) Music.hush(false);
  }

  // ---------------------------------------------------------------- game hooks
  // Called on every update of a music question. phase: reading | answering | reveal.
  function update(phase, music, index, speaking) {
    if (!el || !music) return;
    const key = `q${index}`;
    if (clipKey !== key) { clipKey = key; state = 'idle'; stop(); el.querySelector('[data-art]').innerHTML = ''; el.classList.remove('revealed'); }
    if (music.clip) load(music.clip);

    if (phase === 'reading') {
      label(music.looking ? '🔎 Finding the song…' : '🎧 Get ready to listen…');
    } else if (phase === 'answering' && state === 'idle') {
      if (!music.clip) { label('🙈 This song’s clip couldn’t be found. Have a guess!'); state = 'waiting'; return; }
      // Start a few seconds in, where previews usually get going.
      startAt = 2 + Math.floor(Math.random() * 5);
      state = 'clip';
      if (window.Music) Music.hush(true);
      playFrom(startAt, 1);
      label(`🎵 Listen! <b>${music.seconds}</b> seconds…`);
      stopTimer = setTimeout(() => {
        state = 'waiting';
        fadeTo(0, 350, () => { if (audio && state === 'waiting') audio.pause(); if (window.Music) Music.hush(false); });
        label('📱 Pick the song on your phone!');
      }, music.seconds * 1000);
    } else if (phase === 'reveal' && state !== 'reveal') {
      clearTimeout(stopTimer);
      const wasPlaying = state === 'clip';
      state = 'reveal';
      el.classList.add('revealed');
      const art = el.querySelector('[data-art]');
      art.innerHTML = music.art ? `<img src="${music.art}" alt="">` : '<div class="noart">🎵</div>';
      label(`<b>${esc(music.title || '')}</b> <span>by ${esc(music.artist || '')}${music.year ? ` · ${music.year}` : ''}</span>`);
      if (audio) {
        if (window.Music) Music.hush(true);
        // Play on from where the clip stopped (quieter while the quizmaster talks).
        const from = Math.min((startAt || 3) + (music.seconds || 5), 24);
        // Start low: the quizmaster is about to announce the answer.
        playFrom(wasPlaying ? audio.currentTime : from, UNDER_VOICE);
        // With the voice switched off nobody will speak, so bring the song up after a moment.
        setTimeout(() => { if (!voice && state === 'reveal' && audio && !audio.paused) fadeTo(PLAY_ON, 1200); }, 2500);
        audio.onended = () => { if (window.Music) Music.hush(false); };
      }
    }
  }
  // Called when the quizmaster starts/stops speaking, to dip the song under the voice.
  let voice = false;
  function speaking(on) {
    voice = on;
    if (state === 'reveal' && audio && !audio.paused) fadeTo(on ? UNDER_VOICE : PLAY_ON, on ? 300 : 1200);
  }

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------------------------------------------------------------- the synthesizer
  function size() {
    const dpr = Math.min(window.devicePixelRatio || 1, ENV.maxDpr || 2);
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return { w, h, dpr };
  }

  function loop() {
    raf = requestAnimationFrame(loop);
    if (!el || !canvas.clientWidth) return;
    const { w, h, dpr } = size();
    const t = (performance.now() - t0) / 1000;
    const live = routed && audio && !audio.paused;
    if (live) { analyser.getByteTimeDomainData(timeData); analyser.getByteFrequencyData(freqData); }
    const playing = audio && !audio.paused;

    // Loudness drives the knobs, the lights and how big the waves are.
    let target = 0.12;
    if (live) { let sum = 0; for (let i = 0; i < 64; i++) sum += freqData[i]; target = Math.min(1, sum / 64 / 230); }
    else if (playing) target = 0.55 + 0.25 * Math.sin(t * 7) * Math.sin(t * 2.3);
    level += (target - level) * 0.2;
    el.style.setProperty('--lvl', level.toFixed(3));

    g2.clearRect(0, 0, w, h);
    const mid = h * 0.46;

    // Frequency bars along the bottom, red → gold → green, with a snowflake cap on tall bars.
    const bw = w / BARS;
    for (let i = 0; i < BARS; i++) {
      let v;
      if (live) { const bin = Math.floor(Math.pow(i / BARS, 1.7) * freqData.length * 0.7) + 1; v = freqData[bin] / 255; }
      else v = (playing ? 0.35 : 0.07) * (0.6 + 0.4 * Math.sin(t * 3 + i * 0.6)) * (1 + Math.sin(t * 1.3 + i));
      smooth[i] += (v - smooth[i]) * 0.35;
      const bh = Math.max(2 * dpr, smooth[i] * h * 0.42);
      const col = COLORS[i % 3];
      g2.fillStyle = col;
      g2.globalAlpha = 0.85;
      const x = i * bw + bw * 0.18, y = h - bh;
      g2.fillRect(x, y, bw * 0.64, bh);
      // candy-cane stripes on the bars
      g2.globalAlpha = 0.35;
      g2.fillStyle = '#fff';
      for (let sy = h - 6 * dpr; sy > y; sy -= 14 * dpr) g2.fillRect(x, sy, bw * 0.64, 3 * dpr);
      g2.globalAlpha = 1;
      if (smooth[i] > 0.55 && Math.random() < (LITE ? 0.05 : 0.12)) flakes.push({ x: x + bw * 0.32, y, vy: -(1 + Math.random() * 2) * dpr, life: 1, c: COLORS[(i + 1) % 4] });
    }

    // Three glowing waveforms: the song's own wave in three colours, each a little behind the other.
    const N = LITE ? 96 : 180;
    const amp = h * (0.1 + level * 0.32);
    for (let k = 0; k < 3; k++) {
      g2.beginPath();
      for (let i = 0; i <= N; i++) {
        const x = (i / N) * w;
        let v;
        if (live) { const j = Math.floor((i / N) * (timeData.length - 1)); v = (timeData[(j + k * 37) % timeData.length] - 128) / 128 * (2.2 - k * 0.45); }
        else v = Math.sin(i / N * Math.PI * (3 + k) + t * (2 + k * 0.7)) * 0.5 + Math.sin(i / N * Math.PI * 11 - t * 3) * 0.15;
        // taper the ends so the waves look like they come out of the synth
        const taper = Math.sin((i / N) * Math.PI);
        const y = mid + v * amp * taper + (k - 1) * h * 0.05;
        i ? g2.lineTo(x, y) : g2.moveTo(x, y);
      }
      g2.strokeStyle = COLORS[k];
      g2.lineWidth = (k === 0 ? 4 : 3) * dpr;
      g2.globalAlpha = 0.95 - k * 0.15;
      if (!LITE) { g2.shadowColor = COLORS[k]; g2.shadowBlur = 14 * dpr; }
      g2.stroke();
    }
    g2.shadowBlur = 0;
    g2.globalAlpha = 1;

    // Little snowflakes and stars float up off the loudest bars.
    for (let i = flakes.length - 1; i >= 0; i--) {
      const f = flakes[i];
      f.y += f.vy; f.x += Math.sin(t * 3 + i) * 0.4 * dpr; f.life -= 0.012;
      if (f.life <= 0 || f.y < 0) { flakes.splice(i, 1); continue; }
      g2.globalAlpha = f.life;
      g2.fillStyle = f.c;
      g2.font = `${Math.round(14 * dpr)}px sans-serif`;
      g2.fillText(i % 3 ? '❄' : '✦', f.x, f.y);
    }
    if (flakes.length > 60) flakes.splice(0, flakes.length - 60);
    g2.globalAlpha = 1;
  }

  return { mount, unmount, update, speaking, stop, preload };
})();
