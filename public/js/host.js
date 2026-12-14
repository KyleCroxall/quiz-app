// TV / host screen.
(() => {
  const { esc } = Look;
  const socket = io();
  const app = document.getElementById('app');
  const LETTERS = 'ABCDEF';
  let S = null, prev = null, offset = 0, screenKey = '', unlocked = false, musicMuted = false;
  let boardScores = new Map(); // scores at the last leaderboard, for "+gain" and slide animations
  let boardOrder = [];

  const now = () => Date.now() + offset;
  const emit = (ev, data, ack) => socket.emit(ev, data, ack);
  // Opening settings mid-game pauses the quiz; closing it carries on.
  let pausedForSettings = false;
  Settings.init((patch) => emit('host:settings', patch), () => {
    if (pausedForSettings && S?.paused) emit('host:pause');
    pausedForSettings = false;
  });
  const openSettings = () => {
    if (S && !S.paused && !['lobby', 'final'].includes(S.phase)) { pausedForSettings = true; emit('host:pause'); }
    Settings.open();
  };
  Look.scenery(document.querySelector('.scenery'));

  socket.on('connect', () => emit('host:hello'));
  socket.on('state', (s) => {
    offset = s.serverNow - Date.now();
    prev = S;
    S = s;
    applyLook();
    applyMusic();
    render();
    handleSpeech();
    Settings.update(s);
    if (s.phase !== 'lobby' && window.MusicPicker) MusicPicker.close();
    document.getElementById('paused').classList.toggle('hidden', !s.paused);
  });
  socket.on('fx', (fx) => {
    if (fx.type === 'join') {
      Music.sfx('join');
      const d = document.createElement('div');
      d.className = 'join-pop';
      d.textContent = `${fx.avatar || '🎅'} ${fx.name} joined!`;
      document.body.appendChild(d);
      setTimeout(() => d.remove(), 2300);
      Look.Confetti.burst({ x: .5, y: .45, count: 50, spread: .6 });
      if (S?.phase === 'lobby' && S.settings.voiceEnabled && unlocked) greet(fx.name);
    }
    if (fx.type === 'answered') Music.sfx('answered');
  });

  function applyLook() {
    const st = S.settings;
    Look.apply({ theme: st.theme, headingFont: st.headingFont, bodyFont: st.bodyFont, snow: st.snow, lights: st.lights }, { scale: st.tvScale });
    document.body.style.setProperty('--menu-scale', st.menuScale ?? 1);
    document.body.style.setProperty('--controls-scale', st.controlsScale ?? 1);
    document.title = `${st.title} – TV`;
  }
  function applyMusic() {
    if (!unlocked) return;
    Music.setVolume(S.settings.musicVolume);
    Music.setTrack(musicMuted ? 'off' : S.settings.music);
  }

  // ---------------------------------------------------------------- speech
  let audio = null, speechSeq = 0, spokenKey = null, greetChain = Promise.resolve(), talking = false;
  const setTalking = (on) => { talking = on; if (window.Tune) Tune.speaking(on); };

  function stopSpeech() {
    speechSeq++;
    if (audio) { audio.pause(); audio.src = ''; audio = null; }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    Music.duck(false);
    setTalking(false);
  }

  function browserSpeak(text) {
    return new Promise((resolve) => {
      if (!('speechSynthesis' in window)) return resolve();
      const u = new SpeechSynthesisUtterance(text.replace(/\[pause\]/g, '...'));
      const vs = speechSynthesis.getVoices();
      u.voice = vs.find((v) => /en-GB/i.test(v.lang) && /natural|online/i.test(v.name)) || vs.find((v) => /en-GB/i.test(v.lang)) || vs.find((v) => /^en/i.test(v.lang)) || null;
      u.rate = 0.95;
      u.onend = u.onerror = () => resolve();
      speechSynthesis.speak(u);
    });
  }

  function speak(text) {
    stopSpeech();
    const seq = speechSeq;
    Music.duck(true);
    setTalking(true);
    const st = S?.settings || {};
    const url = `/api/tts?text=${encodeURIComponent(text)}&voice=${encodeURIComponent(st.voice || '')}&rate=${encodeURIComponent(st.voiceRate || '+0%')}`;
    return new Promise((resolve) => {
      let finished = false;
      const finish = () => { if (finished) return; finished = true; clearTimeout(safety); if (seq === speechSeq) { Music.duck(false); setTalking(false); } resolve(seq === speechSeq); };
      const safety = setTimeout(finish, Math.max(10000, text.length * 140));
      const fallback = () => { if (seq !== speechSeq || finished) return finish(); browserSpeak(text).then(finish); };
      audio = new Audio(url);
      audio.onended = finish;
      audio.onerror = fallback;
      audio.play().catch(fallback);
    });
  }

  function handleSpeech() {
    const sp = S.speech;
    if (!sp) { if (S.phase === 'lobby' && spokenKey) { spokenKey = null; stopSpeech(); } return; }
    if (sp.key === spokenKey || !unlocked) return;
    spokenKey = sp.key;
    const done = () => emit('host:speechDone', { key: sp.key });
    if (!sp.voice) {
      stopSpeech();
      const ms = sp.key.startsWith('q') ? Math.min(9000, Math.max(3000, sp.text.length * 40)) : 2500;
      setTimeout(done, ms);
      return;
    }
    speak(sp.text).then((completed) => { if (completed) done(); });
  }

  function greet(name) {
    const lines = [`Welcome, ${name}!`, `Hello ${name}, merry Christmas!`, `${name} has joined the party!`, `Ho ho ho, it's ${name}!`];
    greetChain = greetChain.then(() => (S.phase === 'lobby' ? speak(lines[Math.floor(Math.random() * lines.length)]) : null));
  }

  // ---------------------------------------------------------------- rendering
  function render() {
    const q = S.question;
    const key = ['reading', 'answering', 'reveal'].includes(S.phase) ? `q${q.index}` : S.phase;
    const fresh = key !== screenKey;
    screenKey = key;
    document.body.dataset.screen = key.startsWith('q') ? 'q' : key;
    if (fresh && window.Tune) Tune.unmount();
    if (S.phase === 'lobby') return fresh ? buildLobby() : updateLobby();
    if (S.phase === 'intro') return fresh && buildIntro();
    if (key.startsWith('q')) { if (fresh) buildQuestion(); return updateQuestion(); }
    if (S.phase === 'scores') return fresh && buildScores();
    if (S.phase === 'final') return fresh && buildFinal();
  }

  // ---- lobby
  function buildLobby() {
    app.innerHTML = `
      <section class="screen lobby">
        <div class="lobby-left">
          <h1 class="title"><span class="orn">🎄</span> <span data-title></span></h1>
          <div class="panel join">
            <div class="qr"><img data-qr alt="QR code"></div>
            <div>
              <h2>Join on your phone</h2>
              <p>📶 Connect to the home Wi-Fi</p>
              <p>📷 Scan the code with your camera, or visit</p>
              <span class="url" data-url></span>
            </div>
          </div>
          <div class="panel setup">
            <div class="chips" data-chips></div>
            <div class="start-row">
              <button class="btn" data-start>▶ Start the quiz</button>
              <button class="btn music-start" data-start-music>🎵 Start music quiz</button>
              <button class="btn ghost" data-open-settings>⚙️ Settings</button>
              <span class="hint">or press <kbd>Space</kbd></span>
            </div>
          </div>
        </div>
        <div class="panel players-panel">
          <h2>🎁 Players <span class="count" data-count>0</span></h2>
          <div class="players-grid" data-players></div>
        </div>
      </section>`;
    app.querySelector('[data-start]').onclick = () => start();
    app.querySelector('[data-start-music]').onclick = openMusicPicker;
    app.querySelector('[data-open-settings]').onclick = openSettings;
    app.querySelector('[data-players]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-kick]');
      if (b && confirm(`Remove ${b.dataset.name} from the game?`)) emit('host:kick', { id: b.dataset.kick });
    });
    updateLobby();
  }
  function updateLobby() {
    const st = S.settings;
    app.querySelector('[data-title]').textContent = st.title;
    const img = app.querySelector('[data-qr]');
    if (img.src !== S.qr) img.src = S.qr;
    app.querySelector('[data-url]').textContent = S.joinUrl.replace(/^http:\/\//, '');
    const chosen = S.packs.filter((p) => st.selectedPacks.includes(p.id));
    app.querySelector('[data-chips]').innerHTML = [
      ...chosen.map((p) => `${esc(p.emoji)} ${esc(p.name)}`),
      `❓ ${st.questionCount} questions`, `⏱ ${st.timeLimit}s each`,
      st.scoring === 'simple' ? '✅ 1 point per right answer' : '⚡ Speed scoring',
      `${Music.TRACKS.find((t) => t.id === st.music)?.name || '🎧 ' + esc(st.music.replace(/^file:/, ''))}`,
    ].map((c) => `<span class="chip">${c}</span>`).join('') || '<span class="chip">⚠️ No packs selected</span>';
    app.querySelector('[data-count]').textContent = S.players.length;
    const grid = app.querySelector('[data-players]');
    const have = new Set([...grid.children].map((c) => c.dataset.id));
    const ids = new Set(S.players.map((p) => p.id));
    if (!S.players.length) {
      grid.innerHTML = `<div class="empty-players" style="grid-column:1/-1"><span class="big">⛄</span>Waiting for players…<br>Scan the QR code to join!</div>`;
      return;
    }
    grid.querySelector('.empty-players')?.remove();
    [...grid.children].forEach((c) => { if (!ids.has(c.dataset.id)) c.remove(); });
    for (const p of S.players) {
      let card = grid.querySelector(`[data-id="${p.id}"]`);
      if (!have.has(p.id) || !card) {
        card = document.createElement('div');
        card.className = 'pcard';
        card.dataset.id = p.id;
        card.style.animationDelay = '0s';
        grid.appendChild(card);
      }
      card.classList.toggle('off', !p.connected);
      card.innerHTML = `<button class="kick" data-kick="${p.id}" data-name="${esc(p.name)}" title="Remove">✕</button><div class="av" style="animation-delay:${(p.id.charCodeAt(0) % 10) / 5}s">${esc(p.avatar)}</div><div class="nm">${esc(p.name)}</div>${p.connected ? '' : '<small>reconnecting…</small>'}`;
    }
  }

  // ---- intro
  function buildIntro() {
    boardScores = new Map();
    boardOrder = [];
    Music.sfx('fanfare');
    app.innerHTML = `
      <section class="screen intro">
        <h1>Get ready!</h1>
        <p>${S.total} ${S.mode === "music" ? "songs" : "questions"} · phones at the ready 📱</p>
        <div class="avatars">${S.players.map((p, i) => `<span style="animation-delay:${i * .12}s, ${i * .3}s" title="${esc(p.name)}">${esc(p.avatar)}</span>`).join('')}</div>
      </section>`;
    Look.Confetti.burst({ x: .5, y: .3, count: 120 });
  }

  // ---- question / reveal
  let timerRaf = null, lastTick = null;
  function buildQuestion() {
    const q = S.question;
    app.innerHTML = `
      <section class="screen question">
        <div class="qtop">
          <span class="qnum">${q.music ? "Song" : "Question"} ${q.index + 1} <small style="opacity:.7">/ ${q.total}</small></span>
          <span class="qcat">${esc(q.category)}</span>
          <div class="qprog"><div style="width:${(q.index / q.total) * 100}%"></div></div>
          <div class="timer" data-timer>
            <svg viewBox="0 0 100 100"><circle class="track" cx="50" cy="50" r="44"/><circle class="bar" cx="50" cy="50" r="44" stroke-dasharray="276.5" stroke-dashoffset="0"/></svg>
            <div class="num" data-num>🔊</div>
          </div>
        </div>
        ${q.music ? '<div class="tune-slot" data-tune></div>' : `<div class="panel qtext">${esc(q.text)}</div>`}
        <div class="options" data-options>
          ${q.options.map((o, i) => `<div class="option o${i}" style="animation-delay:${0.15 + i * 0.12}s" data-opt="${i}"><span class="letter">${LETTERS[i]}</span><span class="txt">${esc(o)}</span><span class="tally" data-tally></span></div>`).join('')}
        </div>
        <div data-fact></div>
        <div class="answer-strip" data-strip></div>
      </section>`;
    requestAnimationFrame(() => app.querySelector('.qprog div').style.width = `${((q.index + 1) / q.total) * 100}%`);
    if (q.music) { app.querySelector('.question').classList.add('music-q'); Tune.mount(app.querySelector('[data-tune]')); }
    Music.sfx('whoosh');
    lastTick = null;
    cancelAnimationFrame(timerRaf);
    timerLoop();
  }

  function timerLoop() {
    const el = app.querySelector('[data-timer]');
    if (!el || !S) return;
    const num = el.querySelector('[data-num]'), bar = el.querySelector('.bar');
    if (S.phase === 'answering') {
      const left = Math.max(0, S.deadline - (S.paused ? S.serverNow : now()));
      const frac = left / (S.timeLimit * 1000);
      bar.setAttribute('stroke-dashoffset', String(276.5 * (1 - frac)));
      const secs = Math.ceil(left / 1000);
      if (num.textContent !== String(secs)) num.textContent = secs;
      el.classList.toggle('low', secs <= 5);
      el.classList.remove('listen');
      if (secs <= 5 && secs > 0 && secs !== lastTick && !S.paused) { lastTick = secs; Music.sfx('tick'); }
    } else if (S.phase === 'reading') {
      el.classList.add('listen');
      if (num.textContent !== '🔊') { num.textContent = '🔊'; bar.setAttribute('stroke-dashoffset', '0'); }
    } else {
      el.classList.remove('low', 'listen');
      if (num.textContent !== '✓') { num.textContent = '✓'; bar.setAttribute('stroke-dashoffset', '276.5'); }
    }
    timerRaf = requestAnimationFrame(timerLoop);
  }

  function updateQuestion() {
    const opts = app.querySelector('[data-options]');
    const strip = app.querySelector('[data-strip]');
    const reveal = S.phase === 'reveal';
    app.querySelector('.question').classList.toggle('listening', S.phase === 'reading');
    if (S.question.music) Tune.update(S.phase, S.question.music, S.question.index, talking);
    if (S.upcomingClips && S.upcomingClips.length) Tune.preload(S.upcomingClips);

    strip.innerHTML = S.players.filter((p) => p.connected || p.answered).map((p) => {
      let cls = p.answered ? 'done' : '';
      if (reveal && p.answer != null && !p.correct) cls = 'wrong';
      if (reveal && p.answer == null) cls = '';
      return `<div class="astrip ${cls}">${reveal && p.gain ? `<span class="gain">+${p.gain}</span>` : ''}<span class="av">${esc(p.avatar)}</span><span class="nm">${esc(p.name)}</span></div>`;
    }).join('');

    if (reveal && !opts.classList.contains('revealed')) {
      opts.classList.add('revealed');
      const correctEl = opts.querySelector(`[data-opt="${S.correct}"]`);
      correctEl.classList.add('correct');
      S.question.options.forEach((_, i) => {
        const who = S.players.filter((p) => p.answer === i);
        opts.querySelector(`[data-opt="${i}"] [data-tally]`).innerHTML =
          who.map((p, k) => `<span class="who" style="animation-delay:${.3 + k * .08}s" title="${esc(p.name)}">${esc(p.avatar)}</span>`).join('') + `<span class="n">${S.reveal.counts[i]}</span>`;
      });
      if (S.fact) app.querySelector('[data-fact]').innerHTML = `<div class="panel fact">💡 <span><b>Did you know?</b> ${esc(S.fact)}</span></div>`;
      Music.sfx('reveal');
      if (S.players.some((p) => p.correct)) {
        const r = correctEl.getBoundingClientRect();
        Look.Confetti.burst({ x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight, count: 90, spread: .7 });
      }
    }
  }

  // ---- leaderboard
  function buildScores() {
    const list = S.players.slice(0, 10);
    const order = boardOrder.length ? [...list].sort((a, b) => (boardOrder.indexOf(a.id) + 1 || 99) - (boardOrder.indexOf(b.id) + 1 || 99)) : list;
    app.innerHTML = `<section class="screen scores"><h1>🏆 Leaderboard</h1><div class="board" data-board></div></section>`;
    const board = app.querySelector('[data-board]');
    const row = (p) => {
      const gain = p.score - (boardScores.get(p.id) || 0);
      return `<div class="brow ${p.rank === 1 ? 'first' : ''}" data-id="${p.id}"><span class="rk">${p.rank}</span><span class="av">${esc(p.avatar)}</span><span class="nm">${esc(p.name)}</span>
        <span class="streak">${p.streak >= 2 ? '🔥'.repeat(Math.min(3, p.streak - 1)) : ''}</span><span class="gain">${gain > 0 ? '+' + gain : ''}</span><span class="sc" data-sc="${p.score}">${boardScores.get(p.id) || 0}</span></div>`;
    };
    board.innerHTML = order.map(row).join('');
    // FLIP: rows start in the old order, then slide into the new one.
    const first = new Map([...board.children].map((el) => [el.dataset.id, el.getBoundingClientRect().top]));
    setTimeout(() => {
      list.forEach((p) => board.appendChild(board.querySelector(`[data-id="${p.id}"]`)));
      [...board.children].forEach((el, i) => {
        const dy = first.get(el.dataset.id) - el.getBoundingClientRect().top;
        el.style.transition = 'none';
        el.style.transform = `translateY(${dy}px)`;
        requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = ''; el.style.transform = ''; }));
        countUp(el.querySelector('[data-sc]'));
      });
      Music.sfx('reveal');
    }, 900);
    boardScores = new Map(S.players.map((p) => [p.id, p.score]));
    boardOrder = list.map((p) => p.id);
  }
  function countUp(el) {
    const from = Number(el.textContent) || 0, to = Number(el.dataset.sc), t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / 1200); el.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  // ---- final podium
  function buildFinal() {
    const list = S.players;
    const pod = (p, place) => p ? `<div class="pod p${place}" data-place="${place}"><div class="av">${esc(p.avatar)}</div><div class="nm">${esc(p.name)}</div><div class="sc">${p.score} pts</div><div class="block">${place}</div></div>` : '';
    app.innerHTML = `
      <section class="screen final">
        <h1>🎉 The results are in! 🎉</h1>
        <div class="podium">${pod(list[1], 2)}${pod(list[0], 1)}${pod(list[2], 3)}</div>
        <div class="rest">${list.slice(3).map((p) => `<span>${p.rank}. ${esc(p.avatar)} ${esc(p.name)} – ${p.score}</span>`).join('')}</div>
        <button class="btn again" data-again>🎄 Back to the lobby</button>
      </section>`;
    app.querySelector('[data-again]').onclick = () => emit('host:end');
    const show = (place, ms, big) => setTimeout(() => {
      const el = app.querySelector(`[data-place="${place}"]`);
      if (!el || S.phase !== 'final') return;
      el.classList.add('show');
      Music.sfx(big ? 'fanfare' : 'reveal');
      const r = el.getBoundingClientRect();
      Look.Confetti.burst({ x: (r.left + r.width / 2) / innerWidth, y: r.top / innerHeight, count: big ? 260 : 80, spread: big ? 1.2 : .7 });
    }, ms);
    show(3, 3500); show(2, 8000); show(1, 13500, true);
    setTimeout(() => S.phase === 'final' && Look.Confetti.burst({ x: .2, y: .3, count: 150 }), 15000);
    setTimeout(() => S.phase === 'final' && Look.Confetti.burst({ x: .8, y: .3, count: 150 }), 15600);
  }

  // ---------------------------------------------------------------- music quiz picker
  // "🎵 Start music quiz" asks which decades to play (any mix), then starts.
  let picker = null;
  function openMusicPicker() {
    if (picker) return;
    picker = document.createElement('div');
    picker.className = 'modal-back settings-modal music-picker';
    document.body.appendChild(picker);
    renderPicker();
    picker.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (e.target === picker) return closeMusicPicker();
      if (!b) return;
      if (b.dataset.mp) {
        const set = new Set(S.settings.musicPacks || []);
        set.has(b.dataset.mp) ? set.delete(b.dataset.mp) : set.add(b.dataset.mp);
        S.settings.musicPacks = [...set];
        emit('host:settings', { musicPacks: [...set] });
        const keep = b.dataset.mp;
        renderPicker();
        picker.querySelector(`[data-mp="${keep}"]`)?.focus();
      } else if (b.dataset.mpAll !== undefined) {
        const all = S.packs.filter((p) => p.type === 'music').map((p) => p.id);
        const on = (S.settings.musicPacks || []).length === all.length ? [] : all;
        S.settings.musicPacks = on;
        emit('host:settings', { musicPacks: on });
        renderPicker();
      } else if (b.dataset.mpCount) {
        S.settings.musicQuestionCount = Number(b.dataset.mpCount);
        emit('host:settings', { musicQuestionCount: Number(b.dataset.mpCount) });
        renderPicker();
      } else if (b.dataset.mpGo !== undefined) {
        if (!(S.settings.musicPacks || []).length) return Look.toast('Pick at least one decade', 2500);
        closeMusicPicker();
        start('music');
      } else if (b.dataset.mpClose !== undefined) closeMusicPicker();
    });
    setTimeout(() => picker?.querySelector('[data-mp-go]')?.focus(), 50);
  }
  function renderPicker() {
    if (!picker) return;
    const music = S.packs.filter((p) => p.type === 'music');
    const sel = new Set(S.settings.musicPacks || []);
    const total = music.filter((p) => sel.has(p.id)).reduce((a, p) => a + p.count, 0);
    const n = S.settings.musicQuestionCount || 15;
    picker.innerHTML = `
      <div class="modal">
        <header><h2>🎵 Music quiz</h2><button class="btn ghost" data-mp-close>Cancel</button></header>
        <div class="body">
          <p style="margin-top:0">Pick one or more decades. The songs are mixed together.</p>
          <div class="mp-grid">${music.map((p) => `
            <button class="mp ${sel.has(p.id) ? 'on' : ''}" data-mp="${esc(p.id)}"><span class="mp-em">${esc(p.emoji)}</span><b>${esc(p.name.replace(/ Music$/, ''))}</b><small>${p.count} songs</small></button>`).join('')}
          </div>
          <div class="mp-row"><button class="btn ghost" data-mp-all>${sel.size === music.length ? 'Clear all' : 'All decades'}</button>
            <span class="mp-label">Songs:</span>${[10, 15, 20, 30].map((c) => `<button class="btn ${c === n ? '' : 'ghost'} mp-count" data-mp-count="${c}">${c}</button>`).join('')}</div>
          <div class="mp-row mp-go"><button class="btn" data-mp-go ${total ? '' : 'disabled'}>▶ Start · ${Math.min(n, total)} songs</button>
            <small>${total} songs to pick from</small></div>
        </div>
      </div>`;
  }
  function closeMusicPicker() { if (picker) picker.remove(); picker = null; }
  window.MusicPicker = { isOpen: () => !!picker, close: closeMusicPicker };

  // ---------------------------------------------------------------- controls
  function start(mode = 'quiz') {
    if (!S.players.length && !confirm('Nobody has joined yet. Start anyway?')) return;
    Music.unlock();
    emit('host:start', { mode }, (r) => r?.error && Look.toast(r.error, 4000));
  }
  function next() { if (S.phase === 'lobby') return start(); emit('host:next'); }
  function toggleMusic() { musicMuted = !musicMuted; applyMusic(); Look.toast(musicMuted ? '🔇 Music off' : '🎵 Music on'); }
  function fullscreen() { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); }

  document.getElementById('controls').addEventListener('click', (e) => {
    const act = e.target.closest('button')?.dataset.act;
    if (act === 'next') next();
    if (act === 'pause') emit('host:pause');
    if (act === 'music') toggleMusic();
    if (act === 'settings') Settings.isOpen() ? Settings.close() : openSettings();
    if (act === 'fullscreen') fullscreen();
    if (act === 'end' && confirm('End the game and go back to the lobby?')) emit('host:end');
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.matches('input, select, textarea')) return;
    if (e.key === 'Escape' && Settings.isOpen()) return Settings.close();
    if (Settings.isOpen()) return;
    if (picker) { if (e.key === 'Escape') closeMusicPicker(); return; }
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); next(); }
    else if (e.key.toLowerCase() === 'p') emit('host:pause');
    else if (e.key.toLowerCase() === 's') openSettings();
    else if (e.key.toLowerCase() === 'f') fullscreen();
    else if (e.key.toLowerCase() === 'm') toggleMusic();
  });

  // Hide the control bar when the mouse is idle.
  const controls = document.getElementById('controls');
  let idleTimer;
  const wake = () => { controls.classList.remove('idle'); document.body.style.cursor = ''; clearTimeout(idleTimer); idleTimer = setTimeout(() => { controls.classList.add('idle'); document.body.style.cursor = 'none'; }, 3500); };
  addEventListener('mousemove', wake);
  wake();

  // Browsers need one click before they'll play sound.
  document.getElementById('start').addEventListener('click', () => {
    document.getElementById('start').remove();
    unlocked = true;
    Music.unlock();
    if (S) { applyMusic(); handleSpeech(); }
    if (!/[?&]nofs/.test(location.search)) document.documentElement.requestFullscreen?.().catch(() => {});
  });

  // Santa's sleigh flies past now and then.
  setInterval(() => {
    if (!S || !['lobby', 'scores', 'intro'].includes(S.phase) || document.querySelector('.sleigh')) return;
    const s = document.createElement('div');
    s.className = 'sleigh';
    s.style.top = (8 + Math.random() * 18) + 'vh';
    s.innerHTML = '<span style="display:inline-block;transform:scaleX(-1)">🦌🦌🦌🛷🎅</span>';
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 14500);
  }, 30000);

  window.Host = { speak: (t) => { if (!unlocked) { unlocked = true; Music.unlock(); } return speak(t); }, emit };
})();
