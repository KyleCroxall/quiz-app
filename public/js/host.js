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
    applyDesign();
    applyLook();
    applyMusic();
    scoresReset();
    trackStats();
    render();
    handleSpeech();
    Settings.update(s);
    if (s.phase !== 'lobby' && window.MusicPicker) MusicPicker.close();
    document.getElementById('paused').classList.toggle('hidden', !s.paused);
  });
  socket.on('fx', (fx) => {
    if (fx.type === 'answered' && !firstIn) firstIn = fx.id;
    if (fx.type === 'join') {
      Music.sfx('join');
      lobbyQuietSince = Date.now();
      if (V) { if (S?.phase === 'lobby' && S.settings.voiceEnabled && unlocked) greet(fx.name); return; } // a house goes up instead
      const d = document.createElement('div');
      d.className = 'join-pop';
      d.textContent = `${fx.avatar || '🎅'} ${fx.name} joined!`;
      document.body.appendChild(d);
      setTimeout(() => d.remove(), 2300);
      Look.Confetti.burst({ x: .5, y: .45, count: 50, spread: .6 });
      if (S?.phase === 'lobby' && S.settings.voiceEnabled && unlocked) greet(fx.name);
    }
    if (fx.type === 'answered') Music.sfx('answered');
    if (fx.type === 'chat') showChat(fx);
    if (fx.type === 'elf') elfNews(fx);
    if (V && ['throw', 'do', 'meter', 'magic', 'gold'].includes(fx.type)) V.news(fx);
    if (fx.type === 'post') { // a letter: it only counts as delivered once it's been seen going through the door
      const posted = () => emit('host:posted', { id: fx.id });
      let tries = 0; (function go() { if (S?.phase !== 'lobby' || tries++ > 12) return; if (V) { if (!V.post(fx, posted)) setTimeout(go, 3000); } else { Look.toast(`📮 A letter for ${fx.name}!`); posted(); } })();
    }
  });

  // Messages and stickers sent from phones: bubbles at the bottom right (a few at a time), stickers float up the screen.
  // Reads a lobby message out, but never lets them pile up: it only speaks if it's quiet, waits between messages,
  // and skips repeats, shouting, keyboard-mashing and very long ones. Everything still shows on screen.
  let chatSaidAt = 0;
  const chatSaid = new Map(); // name -> { text, at }
  function readChat(fx) {
    const st = S?.settings, t = Date.now();
    if (!S || !fx.text || S.phase !== 'lobby' || !unlocked || !st.voiceEnabled || st.readChat === false || talking || t - chatSaidAt < 6000) return;
    const words = fx.text.replace(/https?:\S+/gi, '').replace(/[^\p{L}\p{N}\s'’.,!?£%-]/gu, ' ').replace(/(.)\1{2,}/gu, '$1$1').replace(/([!?.,])\1+/g, '$1').replace(/\s+/g, ' ').trim();
    const last = chatSaid.get(fx.name), key = words.toLowerCase();
    if (words.length < 2 || words.length > 80 || !/[aeiouy0-9]/i.test(words) || /[^\s]{16,}/.test(words) || /(\b\S+\b)(\s+\1){2,}/i.test(words)) return;
    if (last && (last.text === key || t - last.at < 20000)) return; // nobody gets to hog the microphone
    chatSaidAt = t; chatSaid.set(fx.name, { text: key, at: t });
    if (chatSaid.size > 60) chatSaid.clear();
    greetChain = speak('~' + `${fx.name} says, ${words}`.replace(/\|/g, ' ')).then(() => { chatSaidAt = Date.now(); }); // a greeting waits its turn instead of cutting it off
  }
  // The elf who runs from phone to phone: somebody caught him, or he got away.
  function elfNews(fx) {
    if (fx.got) Music.sfx('answered');
    if (V && Village.elf(fx)) return;
    if (!fx.got) return;
    const d = document.createElement('div');
    d.className = 'join-pop elf-pop'; d.textContent = `🧝 ${fx.name} caught the elf!`;
    document.body.appendChild(d); setTimeout(() => d.remove(), 2300);
  }
  function showChat(fx) {
    readChat(fx);
    if (V && Village.chat(fx)) { if (fx.text) Music.sfx('answered'); return; }
    let feed = document.querySelector('.chat-feed');
    if (!feed) { feed = document.createElement('div'); feed.className = 'chat-feed'; document.body.appendChild(feed); }
    if (fx.text) {
      const b = document.createElement('div');
      b.className = 'chat-msg';
      b.innerHTML = `<span class="ca">${esc(fx.avatar || '🎅')}</span><span><b>${esc(fx.name)}</b>${esc(fx.text)}</span>`;
      feed.appendChild(b);
      while (feed.children.length > 4) feed.firstChild.remove();
      setTimeout(() => { b.classList.add('out'); setTimeout(() => b.remove(), 600); }, 9000);
      Music.sfx('answered');
    }
    if (fx.sticker) {
      const s = document.createElement('div');
      s.className = 'chat-sticker st-' + Math.floor(Math.random() * 3);
      s.style.left = (8 + Math.random() * 70) + 'vw';
      s.innerHTML = `<span>${esc(fx.sticker)}</span><small>${esc(fx.name)}</small>`;
      document.body.appendChild(s);
      setTimeout(() => s.remove(), 4200);
    }
  }

  // The village design (js/village.js) is only loaded when it's switched on in Settings.
  let V = null, villageLoading = false, villageReady = false;
  function applyDesign() {
    const want = S.settings.design === 'village';
    if (want && !villageReady) {
      if (villageLoading) return;
      villageLoading = true;
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/css/village.css';
      const js = document.createElement('script'); js.src = '/js/village.js'; js.async = false;
      const hs = document.createElement('script'); hs.src = '/js/house.js'; hs.async = false; // (the houses: the phones use this file too)
      const ready = () => { if (villageReady || !window.Village || !window.House || !css.sheet) return; villageReady = true; Village.init({ emit, start, openPicker, openSettings, sfx: (n) => Music.sfx(n), state: () => S, now }); applyDesign(); applyLook(); render(); };
      js.onload = hs.onload = css.onload = ready;
      js.onerror = hs.onerror = css.onerror = () => { css.remove(); js.remove(); hs.remove(); setTimeout(() => { villageLoading = false; }, 5000); }; // Classic carries on; it tries again later
      document.head.append(css, hs, js);
      return;
    }
    const next = want ? window.Village : null; // (only set up once it has fully loaded)
    if (next === V) return;
    V = next;
    document.body.classList.toggle('village', want);
    if (villageReady) Village.on(want);
    app.innerHTML = '';
    screenKey = ''; // draw the current screen again in the new design
  }
  // Somebody pressed "Reset everyone's scores": forget the old ones, and draw the leaderboard again if it's up.
  function scoresReset() {
    if (!prev || prev.phase !== S.phase || !prev.players.some((p) => p.score) || !S.players.length || S.players.some((p) => p.score)) return;
    boardScores = new Map(); boardOrder = []; stats = new Map();
    if (S.phase === 'scores') screenKey = '';
  }
  // Counts for the awards at the end (village design).
  let stats = new Map(), firstIn = null;
  const stat = (id) => { if (!stats.has(id)) stats.set(id, { first: 0, wrong: 0, best: 0, low: 0 }); return stats.get(id); };
  function trackStats() {
    if (S.phase === 'intro' && prev?.phase !== 'intro') { stats = new Map(); firstIn = null; }
    if (S.phase === 'reading' && prev?.phase !== 'reading') firstIn = null;
    if (S.phase === 'sketch') {
      if (prev?.phase !== 'sketch') stats = new Map();
      if (S.sketch.step !== 'truth' || prev?.sketch?.step === 'truth') return;
      for (const o of S.sketch.options) {
        const by = S.players.find((p) => p.name === o.by);
        if (o.real) stat(S.sketch.artist.id).art = (stat(S.sketch.artist.id).art || 0) + o.voters.length;
        else { if (by) stat(by.id).fibs = (stat(by.id).fibs || 0) + o.voters.length; for (const id of o.voters) stat(id).had = (stat(id).had || 0) + 1; }
      }
      return;
    }
    if (S.phase !== 'reveal' || prev?.phase === 'reveal') return;
    for (const p of S.players) {
      const x = stat(p.id);
      if (p.answer != null && !p.correct) x.wrong++;
      if (p.id === firstIn && p.correct) x.first++;
      x.best = Math.max(x.best, p.streak);
      x.low = Math.max(x.low, p.rank);
    }
  }

  function applyLook() {
    const st = S.settings;
    Look.apply({ theme: st.theme, headingFont: st.headingFont, bodyFont: st.bodyFont, snow: st.snow && !V, lights: st.lights && !V }, { scale: st.tvScale });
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
  let clips = [], speechSeq = 0, spokenKey = null, greetChain = Promise.resolve(), talking = false, hush = null;
  const setTalking = (on) => { talking = on; if (window.Tune) Tune.speaking(on); };

  function stopSpeech() {
    speechSeq++;
    if (hush) hush();
    for (const c of clips) { c.pause(); c.src = ''; }
    clips = [];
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

  // A speech is a few short pieces with | between them (see lib/lines.js). Each has its own recording, played back to back:
  // the next one is loading while this one plays. The server trims them, so playing one after the other leaves about a third of a second between words.
  const BEAT = 250; // a little longer after a question (the options are next) and before each place on the podium
  const lively = (rate) => { const n = (parseInt(rate, 10) || 0) + 7; return `${n < 0 ? '' : '+'}${n}%`; };
  let onCue = null; // the finale listens for "p3", "p2", "p1"
  function speak(text) {
    stopSpeech();
    const seq = speechSeq, st = S?.settings || {};
    Music.duck(true);
    setTalking(true);
    const parts = String(text).split('|').map((t) => {
      const [, cue, rest] = t.trim().match(/^(?:@(\w+) )?([^]*)$/);
      const live = rest[0] === '~', words = live ? rest.slice(1) : rest;
      return { cue, words, url: `/api/tts?text=${encodeURIComponent(words)}&voice=${encodeURIComponent(st.voice || '')}&rate=${encodeURIComponent(live ? lively(st.voiceRate) : st.voiceRate || '+0%')}` };
    }).filter((x) => x.words);
    const clip = (i) => { const p = parts[i]; if (p && !p.audio) { p.audio = new Audio(); p.audio.preload = 'auto'; p.audio.src = p.url; clips.push(p.audio); } return p && p.audio; };
    let patience = 6000; // how long a piece may take to start (or stall) before moving on; much less once one has failed
    const playPiece = (i) => new Promise((resolve) => {
      const a = clip(i), words = parts[i].words;
      let over = false, backup = false, started = false, watch = 0;
      const watchFor = (fn, ms) => { clearTimeout(watch); watch = setTimeout(fn, ms); };
      const finish = () => {
        if (over) return;
        over = true; hush = null;
        clearTimeout(watch);
        a.onended = a.onerror = a.onplaying = a.ontimeupdate = null;
        a.pause();
        if (backup && 'speechSynthesis' in window) speechSynthesis.cancel();
        resolve();
      };
      hush = finish; // a speech that's cut off ends there and then
      // No recording: the browser's own voice reads it. If it had already started, carry on with the next piece instead of saying it twice.
      const fallback = () => {
        if (over || backup) return;
        patience = 1500;
        if (started) return finish();
        backup = true;
        a.pause();
        clip(i + 1);
        watchFor(finish, Math.max(10000, words.length * 140));
        browserSpeak(words).then(finish);
      };
      a.onended = finish;
      a.onerror = fallback;
      a.onplaying = () => clip(i + 1);
      a.ontimeupdate = () => { if (backup || !a.currentTime) return; started = true; watchFor(finish, 6000); };
      watchFor(fallback, patience);
      if (parts[i].cue && onCue) onCue(parts[i].cue);
      a.play().catch(fallback);
    });
    return (async () => {
      for (let i = 0; i < parts.length && seq === speechSeq; i++) {
        if (i && (parts[i].cue || /\?\W*$/.test(parts[i - 1].words))) await new Promise((r) => setTimeout(r, BEAT));
        if (seq === speechSeq) await playPiece(i);
      }
      if (seq !== speechSeq) return false;
      Music.duck(false);
      setTalking(false);
      return true;
    })();
  }

  function handleSpeech() {
    const sp = S.speech;
    if (!sp) { if (S.phase === 'lobby' && spokenKey) { spokenKey = null; stopSpeech(); } return; }
    if (sp.key === spokenKey || !unlocked) return;
    spokenKey = sp.key;
    const done = () => emit('host:speechDone', { key: sp.key });
    if (!sp.voice) {
      stopSpeech();
      const ms = sp.key.startsWith('q') ? Math.min(9000, Math.max(3000, sp.text.length * 40)) : sp.key === 'intro' ? 3000 : sp.key.startsWith('sk-r') ? 4500 : 2500;
      setTimeout(done, ms);
      return;
    }
    speak(sp.text).then((completed) => { if (completed) done(); });
  }

  // One at a time, but if a few people arrive while it's talking they're welcomed together, so it never falls behind.
  let arrivals = [];
  function greet(name) {
    arrivals.push(name.replace(/\|/g, ' '));
    if (arrivals.length > 1) return; // already waiting to be said
    greetChain = greetChain.then(async () => {
      while (arrivals.length && S.phase === 'lobby') {
        const names = arrivals.splice(0, arrivals.length > 2 ? 6 : 1);
        await speak('~' + (names.length > 1 ? `Welcome, ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}!` : Lines.greet[S.settings.banter ? greeted++ % Lines.greet.length : 0].replace('{name}', () => names[0])));
      }
      arrivals = [];
    });
  }
  let Lines = { greet: ['Welcome, {name}!'], idle: [] }, greeted = Math.floor(Math.random() * 50), idled = Math.floor(Math.random() * 1000);
  fetch('/lines.json').then((r) => r.json()).then((l) => { Lines = l; }).catch(() => {});
  // While everyone's waiting in the lobby, the quizmaster pipes up now and then.
  let lobbyQuietSince = Date.now();
  setInterval(() => {
    if (!S || S.phase !== 'lobby' || talking || !unlocked || !S.players.length || Settings.isOpen() || picker) { lobbyQuietSince = Date.now(); return; }
    if (!S.settings.voiceEnabled || !S.settings.banter || !Lines.idle.length || Date.now() - lobbyQuietSince < 80000) return;
    lobbyQuietSince = Date.now();
    greetChain = speak('~' + Lines.idle[idled++ % Lines.idle.length]);
  }, 5000);

  // ---------------------------------------------------------------- rendering
  function render() {
    const q = S.question;
    const key = ['reading', 'answering', 'reveal'].includes(S.phase) ? `q${q.index}` : S.phase;
    const fresh = key !== screenKey;
    screenKey = key;
    document.body.dataset.screen = key.startsWith('q') ? 'q' : key;
    if (Music.mood) Music.mood(V && key.startsWith('q') ? 'question' : null);
    if (fresh && window.Tune) Tune.unmount();
    if (V) { if (fresh) app.innerHTML = ''; V.screen(S, fresh); }
    if (S.phase === 'sketch') { if (fresh) app.innerHTML = ''; return SketchTV.show(S, now); }
    SketchTV.hide();
    if (S.phase === 'lobby') return V ? (app.innerHTML = '') : fresh ? buildLobby() : updateLobby();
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
          <div class="weather hidden" data-weather></div>
          <div class="panel join">
            <div class="qr"><img data-qr alt="QR code"><span class="qr-santa" aria-hidden="true">🎅</span><span class="qr-corner c1" aria-hidden="true">🎄</span><span class="qr-corner c2" aria-hidden="true">⭐</span><span class="qr-corner c3" aria-hidden="true">🎁</span><span class="qr-corner c4" aria-hidden="true">❄️</span></div>
            <div>
              <h2>Join on your phone</h2>
              <p data-wifi>📶 Connect to the home Wi-Fi</p>
              <p>📷 Scan the code with your camera, or visit</p>
              <span class="url" data-url></span>
            </div>
          </div>
          <div class="panel setup">
            <div class="chips" data-chips></div>
            <div class="start-row">
              <button class="btn" data-start>▶ Start the quiz</button>
              <button class="btn music-start" data-start-music>🎵 Start music quiz</button>
              <button class="btn picture-start" data-start-pictures>📸 Start picture quiz</button>
              <button class="btn logo-start" data-start-logos>🏷️ Start logo quiz</button>
              <button class="btn sketch-start" data-start-sketch>🎨 Play Sketchy Santa</button>
              <button class="btn settings-start" data-open-settings>⚙️ Settings</button>
              <span class="hint">or press <kbd>Space</kbd></span>
            </div>
          </div>
        </div>
        <div class="panel players-panel">
          <h2>🎁 Players <span class="count" data-count>0</span></h2>
          <div class="players-grid" data-players></div>
          <div class="hof hidden" data-hof></div>
        </div>
      </section>`;
    app.querySelector('[data-start]').onclick = () => start();
    app.querySelector('[data-start-music]').onclick = () => openPicker('music');
    app.querySelector('[data-start-pictures]').onclick = () => openPicker('pictures');
    app.querySelector('[data-start-logos]').onclick = () => openPicker('logos');
    app.querySelector('[data-start-sketch]').onclick = () => start('sketch');
    app.querySelector('[data-open-settings]').onclick = openSettings;
    app.querySelector('[data-players]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-kick]');
      if (b && confirm(`Remove ${b.dataset.name} from the game?`)) emit('host:kick', { id: b.dataset.kick });
    });
    updateLobby();
    fitLobby();
    document.fonts?.ready.then(fitLobby);
  }
  // Keep everything in the lobby's left column on screen (title, QR, all the buttons), on any TV and any text size:
  // shrink the column a step at a time until it fits.
  function fitLobby() {
    const el = app.querySelector('.lobby-left');
    if (!el) return;
    let f = 1;
    el.style.setProperty('--fit', f);
    while (f > 0.45 && el.scrollHeight > el.clientHeight + 1) { f -= 0.04; el.style.setProperty('--fit', f.toFixed(2)); }
  }
  addEventListener('resize', () => { if (S && S.phase === 'lobby') fitLobby(); });
  // Hall of fame: a podium of the most wins this Christmas (2nd, 1st, 3rd).
  function updateFame() {
    const el = app.querySelector('[data-hof]'), f = S.fame;
    let html = '';
    if (f && f.top.length) {
      const place = ['first', 'second', 'third'];
      const step = (p, i) => p ? `<div class="hof-step ${place[i]}">${i === 0 ? '<div class="hof-crown">👑</div>' : ''}<div class="hof-av">${esc(p.avatar || '🎅')}</div><div class="hof-name">${esc(p.name)}</div><div class="hof-block">${p.wins} ${p.wins === 1 ? 'win' : 'wins'}</div></div>` : '';
      const t = f.top;
      const best = f.best ? ` · best score ${Number(f.best.score).toLocaleString('en-GB')} by ${esc(f.best.name)}` : '';
      html = `<div class="hof-title">🏆 Christmas champions ${f.season}</div><div class="hof-podium">${step(t[1], 1)}${step(t[0], 0)}${step(t[2], 2)}</div><div class="hof-foot">${f.games} ${f.games === 1 ? 'game' : 'games'} played${best}</div>`;
    }
    if (el.innerHTML !== html) { el.innerHTML = html; el.classList.toggle('hidden', !html); }
  }
  function updateLobby() {
    const st = S.settings;
    app.querySelector('[data-title]').textContent = st.title;
    const img = app.querySelector('[data-qr]');
    if (img.src !== S.qr) img.src = S.qr;
    app.querySelector('[data-url]').textContent = S.joinUrl.replace(/^http:\/\//, '');
    const wx = app.querySelector('[data-weather]'), w = S.weather;
    const wxHtml = w && w.icon ? `<span class="wi">${w.icon}</span><b>${w.temp}°C</b> ${esc(w.text)} <span class="wp">in ${esc(w.place)}</span>`
      : w && w.error ? `<span class="wi">🌡️</span><span class="wp">${esc(w.error)}</span>` : '';
    if (wx.innerHTML !== wxHtml) { wx.innerHTML = wxHtml; wx.classList.toggle('hidden', !wxHtml); fitLobby(); }
    const wifi = app.querySelector('[data-wifi]');
    const wifiHtml = S.wifi ? `📶 Connect to the Wi-Fi called <b class="wifi-name">${esc(S.wifi)}</b>` : '📶 Connect to the home Wi-Fi';
    if (wifi.innerHTML !== wifiHtml) wifi.innerHTML = wifiHtml;
    const chosen = S.packs.filter((p) => st.selectedPacks.includes(p.id));
    const chipsEl = app.querySelector('[data-chips]');
    const chipsHtml = [
      ...chosen.map((p) => `${esc(p.emoji)} ${esc(p.name)}`),
      `❓ ${st.questionCount} questions`, `⏱ ${st.timeLimit}s each`,
      st.scoring === 'simple' ? '✅ 1 point per right answer' : '⚡ Speed scoring',
      `${Music.TRACKS.find((t) => t.id === st.music)?.name || '🎧 ' + esc(st.music.replace(/^file:/, ''))}`,
    ].map((c) => `<span class="chip">${c}</span>`).join('') || '<span class="chip">⚠️ No packs selected</span>';
    if (chipsEl.innerHTML !== chipsHtml) { chipsEl.innerHTML = chipsHtml; fitLobby(); }
    updateFame();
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
    if (V) return V.intro(S);
    app.innerHTML = `
      <section class="screen intro">
        <h1>Get ready!</h1>
        <p>${S.total} ${{ music: 'songs', pictures: 'pictures', logos: 'logos' }[S.mode] || 'questions'} · phones at the ready 📱</p>
        <div class="countdown" data-cd></div>
        <div class="avatars">${S.players.map((p, i) => `<span style="animation-delay:${i * .12}s, ${i * .3}s" title="${esc(p.name)}">${esc(p.avatar)}</span>`).join('')}</div>
      </section>`;
    Look.Confetti.burst({ x: .5, y: .3, count: 120 });
    // Count down to the first question: the rest of the welcome speech, plus the short gap after it.
    const cd = app.querySelector('[data-cd]');
    let shown = 99;
    const tick = () => {
      if (!S || S.phase !== 'intro' || !cd.isConnected) return;
      // Only ever counts down (if the speech runs long, the number waits rather than jumping back up).
      // No timing from the voice yet after a moment (slow to load, or no length given): estimate from the words.
      // A fixed 7-second count to the moment the server shows the first question (holds at 1 if the welcome runs over).
      const n = Math.max(1, Math.min(shown, Math.ceil((S.deadline - now()) / 1000)));
      if (S.deadline && n !== shown) {
        shown = n;
        cd.innerHTML = `<small>Starting in</small><b>${n}</b>`;
        cd.querySelector('b').classList.toggle('final', n <= 3);
        if (n <= 3) Music.sfx('tick');
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ---- question / reveal
  const ENV = window.QuizEnv || {};
  let timerRaf = null, timerNap = 0, lastTick = null;
  function buildQuestion() {
    const q = S.question;
    app.innerHTML = `
      <section class="screen question">
        <div class="qtop">
          <span class="qnum">${q.music ? "Song" : q.picture ? (q.picture.logo ? "Logo" : q.picture.flag ? "Flag" : "Picture") : "Question"} ${q.index + 1} <small style="opacity:.7">/ ${q.total}</small></span>
          <span class="qcat">${esc(q.category)}</span>
          <div class="qprog"><div style="width:${(q.index / q.total) * 100}%"></div></div>
          <div class="timer" data-timer>
            <svg viewBox="0 0 100 100"><circle class="track" cx="50" cy="50" r="44"/><circle class="bar" cx="50" cy="50" r="44" stroke-dasharray="276.5" stroke-dashoffset="0"/></svg>
            <div class="num" data-num>🔊</div>
          </div>
        </div>
        ${q.music ? '<div class="tune-slot" data-tune></div>' : q.picture ? '' : `<div class="panel qtext">${esc(q.text)}</div>`}
        ${q.picture ? `<div class="pic-row"><div class="pic-frame" data-pic>
            <div class="pic-wait">🔎 Finding the ${q.picture.logo ? 'logo' : q.picture.flag ? 'flag' : 'picture'}…</div>${q.picture.logo ? '<div class="logo-stage" data-logo-stage><img alt="" data-pic-img></div>' : '<img alt="" data-pic-img>'}
            <div class="pic-q">${esc(q.text)}</div><div class="pic-cap" data-pic-cap></div></div>` : ''}
        <div class="options" data-options>
          ${q.options.map((o, i) => `<div class="option o${i}" style="animation-delay:${0.15 + i * 0.12}s" data-opt="${i}"><span class="letter">${LETTERS[i]}</span><span class="txt">${esc(o)}</span><span class="tally" data-tally></span></div>`).join('')}
        </div>${q.picture ? '</div>' : ''}
        <div data-fact></div>
        <div class="answer-strip" data-strip></div>
      </section>`;
    requestAnimationFrame(() => { const bar = app.querySelector('.qprog div'); if (bar) bar.style.width = `${((q.index + 1) / q.total) * 100}%`; });
    if (q.music) { app.querySelector('.question').classList.add('music-q'); Tune.mount(app.querySelector('[data-tune]')); }
    if (q.picture) app.querySelector('.question').classList.add('picture-q', ...(q.picture.logo ? ['logo-q'] : q.picture.flag ? ['flag-q'] : []));
    if (V) V.dress(app);
    Music.sfx('whoosh');
    lastTick = null;
    clearTimeout(timerNap);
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
    // Ten times a second is plenty on a Fire TV: every frame makes it go over the whole page again.
    if (ENV.tv) timerNap = setTimeout(() => { timerRaf = requestAnimationFrame(timerLoop); }, 85);
    else timerRaf = requestAnimationFrame(timerLoop);
  }

  function updateQuestion() {
    const opts = app.querySelector('[data-options]');
    const strip = app.querySelector('[data-strip]');
    const reveal = S.phase === 'reveal';
    app.querySelector('.question').classList.toggle('listening', S.phase === 'reading');
    if (S.question.music) Tune.update(S.phase, S.question.music, S.question.index, talking);
    if (S.upcomingClips && S.upcomingClips.length) Tune.preload(S.upcomingClips);
    if (S.question.picture) updatePicture(S.question.picture);
    (S.upcomingPictures || []).forEach(preloadPicture);

    if (V) V.strip(strip, reveal); else strip.innerHTML = S.players.filter((p) => p.connected || p.answered).map((p) => {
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
    if (V) { V.race(S, boardScores); boardScores = new Map(S.players.map((p) => [p.id, p.score])); return; }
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
    const spoken = S.settings.voiceEnabled && unlocked;
    if (V) { onCue = V.finale(S, stats, spoken); return; }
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
    const reveal = (place, big) => {
      const el = app.querySelector(`[data-place="${place}"]`);
      if (!el || S.phase !== 'final' || el.classList.contains('show')) return;
      el.classList.add('show');
      Music.sfx(big ? 'fanfare' : 'reveal');
      const r = el.getBoundingClientRect();
      Look.Confetti.burst({ x: (r.left + r.width / 2) / innerWidth, y: r.top / innerHeight, count: big ? 260 : 80, spread: big ? 1.2 : .7 });
      if (big) for (const [x, ms] of [[.2, 1500], [.8, 2100]]) setTimeout(() => S.phase === 'final' && Look.Confetti.burst({ x, y: .3, count: 150 }), ms);
    };
    // Each place appears as the quizmaster names it (or on a timer, if the voice is off or slow).
    onCue = (c) => { const n = Number(c[1]); if (n === 1) { reveal(3); reveal(2); } reveal(n, n === 1); };
    [[3, 3500], [2, 8000], [1, 13500]].forEach(([n, ms]) => setTimeout(() => reveal(n, n === 1), spoken ? ms + 14000 : ms));
  }

  // ---------------------------------------------------------------- picture quiz
  // The photo comes straight from Wikimedia Commons. The next two are downloaded ahead so there's no wait.
  const preloaded = new Map();
  function preloadPicture(url) {
    if (!url || preloaded.has(url)) return;
    const img = new Image();
    img.src = url;
    preloaded.set(url, img);
    if (preloaded.size > 6) preloaded.delete(preloaded.keys().next().value);
  }
  function updatePicture(pic) {
    const frame = app.querySelector('[data-pic]');
    if (!frame) return;
    const img = frame.querySelector('[data-pic-img]');
    if (pic.url && img.dataset.src !== pic.url) {
      img.dataset.src = pic.url;
      frame.classList.remove('ready', 'broken');
      // Decode the picture before showing it, so it doesn't stutter in (matters on the Fire TV).
      img.onload = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(() => frame.classList.add('ready'));
      img.onerror = () => { frame.classList.add('broken'); frame.querySelector('.pic-wait').textContent = '📸 The picture wouldn’t load'; };
      img.src = pic.url;
    }
    if (!pic.url && !pic.looking) { frame.classList.add('broken'); frame.querySelector('.pic-wait').textContent = '📸 No picture this time'; }
    if (pic.logo) zoomLogo(frame, pic);
    const cap = frame.querySelector('[data-pic-cap]');
    if (S.phase === 'reveal' && pic.name && !cap.innerHTML) {
      frame.classList.add('revealed');
      cap.innerHTML = `<b>${esc(pic.name)}</b>${pic.desc ? `<span>${esc(pic.desc.charAt(0).toUpperCase() + pic.desc.slice(1))}</span>` : ''}${pic.credit ? `<small>${pic.logo || pic.flag ? esc(pic.credit) : `📷 ${esc(pic.credit)} · Wikimedia Commons`}</small>` : ''}`;
    }
  }

  // Logos that spell out the brand start as a close-up of part of the logo, then slowly zoom out while
  // everyone answers (tighter for longer at first), and show whole at the reveal.
  function zoomLogo(frame, pic) {
    const stage = frame.querySelector('[data-logo-stage]');
    if (!stage) return;
    const set = (transform, ms, ease) => { stage.style.transition = ms ? `transform ${ms}ms ${ease}` : 'none'; stage.style.transform = transform; };
    if (!pic.crop || S.phase === 'reveal') {
      if (stage.dataset.zoom !== 'whole') { set('none', stage.dataset.zoom ? 700 : 0, 'ease-out'); stage.dataset.zoom = 'whole'; }
      return;
    }
    if (!stage.dataset.zoom) {
      const [x, y, w, h] = pic.crop, fw = frame.clientWidth, fh = frame.clientHeight, size = stage.clientHeight; // the logo is square, as tall as the stage
      const s = Math.min(fw / (w * size), fh / (h * size));
      set(`scale(${s.toFixed(3)}) translate(${((0.5 - x - w / 2) * size).toFixed(1)}px, ${((0.5 - y - h / 2) * size).toFixed(1)}px)`, 0);
      stage.dataset.zoom = 'crop';
    }
    if (S.phase === 'answering' && stage.dataset.zoom === 'crop' && !S.paused) {
      const left = Math.max(1000, S.deadline - now());
      void stage.offsetWidth; // start from the close-up
      set('none', Math.round(left * 0.8), 'cubic-bezier(.35, 0, .75, .9)');
      stage.dataset.zoom = 'out';
    }
  }

  // ---------------------------------------------------------------- music & picture quiz pickers
  // "🎵 Start music quiz" asks which decades to play, "📸 Start picture quiz" which categories (any mix), then starts.
  const PICKERS = {
    music: { type: 'music', key: 'musicPacks', countKey: 'musicQuestionCount', title: '🎵 Music quiz', unit: 'songs', all: 'All decades',
      blurb: 'Pick one or more decades. The songs are mixed together.', none: 'Pick at least one decade', label: (n) => n.replace(/ Music$/, '') },
    pictures: { type: 'pictures', key: 'picturePacks', countKey: 'pictureQuestionCount', title: '📸 Picture quiz', unit: 'pictures', all: 'All categories',
      blurb: 'Pick one or more categories. The pictures are mixed together.', none: 'Pick at least one category', label: (n) => n },
    logos: { type: 'logos', key: 'logoPacks', countKey: 'logoQuestionCount', title: '🏷️ Logo quiz', unit: 'logos', all: 'All categories',
      blurb: 'Pick one or more categories. The logos are mixed together.', none: 'Pick at least one category', label: (n) => n },
  };
  const isFlags = (id) => id.startsWith('flags-of-');
  PICKERS.flags = { ...PICKERS.pictures, mode: 'pictures', title: '🚩 Flag quiz', unit: 'flags', all: 'The whole world', only: isFlags, blurb: 'Pick one or more parts of the world.', none: 'Pick at least one part of the world', label: (n) => n.replace(/^Flags of (the )?/, '') };
  PICKERS.faces = { ...PICKERS.pictures, mode: 'pictures', only: (id) => !isFlags(id) };
  let picker = null, pickerMode = 'music';
  const pickable = (P) => S.packs.filter((p) => p.type === P.type && (!P.only || P.only(p.id)));
  function openPicker(mode) {
    if (picker) return;
    pickerMode = mode;
    const P = PICKERS[mode];
    if (P.only) { // keep this card's own choice, and leave the other kind out of this game
      let mine = (S.settings[P.key] || []).filter(P.only);
      try { if (!mine.length) mine = JSON.parse(localStorage.getItem('pick-' + mode) || '[]'); } catch { mine = []; }
      const known = pickable(P).map((p) => p.id);
      mine = mine.filter((id) => known.includes(id));
      const other = (S.settings[P.key] || []).filter((id) => !P.only(id));
      if (other.length) try { localStorage.setItem(mode === 'flags' ? 'pick-faces' : 'pick-flags', JSON.stringify(other)); } catch {}
      const patch = { [P.key]: mine.length ? mine : known };
      Object.assign(S.settings, patch); emit('host:settings', patch);
    }
    const set = (patch) => { Object.assign(S.settings, patch); emit('host:settings', patch); };
    picker = document.createElement('div');
    picker.className = `modal-back settings-modal music-picker ${P.mode || mode}-picker`;
    document.body.appendChild(picker);
    renderPicker();
    picker.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (e.target === picker) return closePicker();
      if (!b) return;
      if (b.dataset.mp) {
        const sel = new Set(S.settings[P.key] || []);
        sel.has(b.dataset.mp) ? sel.delete(b.dataset.mp) : sel.add(b.dataset.mp);
        set({ [P.key]: [...sel] });
        const keep = b.dataset.mp;
        renderPicker();
        picker.querySelector(`[data-mp="${keep}"]`)?.focus();
      } else if (b.dataset.mpAll !== undefined) {
        const all = pickable(P).map((p) => p.id);
        set({ [P.key]: (S.settings[P.key] || []).length === all.length ? [] : all });
        renderPicker();
      } else if (b.dataset.mpCount) {
        set({ [P.countKey]: Number(b.dataset.mpCount) });
        renderPicker();
      } else if (b.dataset.mpGo !== undefined) {
        if (!(S.settings[P.key] || []).length) return Look.toast(P.none, 2500);
        closePicker();
        start(P.mode || mode);
      } else if (b.dataset.mpClose !== undefined) closePicker();
    });
    setTimeout(() => picker?.querySelector('[data-mp-go]')?.focus(), 50);
  }
  function renderPicker() {
    if (!picker) return;
    const P = PICKERS[pickerMode];
    const list = pickable(P);
    const sel = new Set(S.settings[P.key] || []);
    const total = list.filter((p) => sel.has(p.id)).reduce((a, p) => a + p.count, 0);
    const n = S.settings[P.countKey] || 15;
    picker.innerHTML = `
      <div class="modal">
        <header><h2>${P.title}</h2><button class="btn ghost" data-mp-close>Cancel</button></header>
        <div class="body">
          <p style="margin-top:0">${P.blurb}</p>
          <div class="mp-grid">${list.map((p) => `
            <button class="mp ${sel.has(p.id) ? 'on' : ''}" data-mp="${esc(p.id)}"><span class="mp-em">${esc(p.emoji)}</span><b>${esc(P.label(p.name))}</b><small>${p.count} ${P.unit}</small></button>`).join('')}
          </div>
          <div class="mp-row"><button class="btn ghost" data-mp-all>${sel.size === list.length ? 'Clear all' : P.all}</button>
            <span class="mp-label">${P.unit.charAt(0).toUpperCase() + P.unit.slice(1)}:</span>${[10, 15, 20, 30].map((c) => `<button class="btn ${c === n ? '' : 'ghost'} mp-count" data-mp-count="${c}">${c}</button>`).join('')}</div>
          <div class="mp-row mp-go"><button class="btn" data-mp-go ${total ? '' : 'disabled'}>▶ Start · ${Math.min(n, total)} ${P.unit}</button>
            <small>${total} ${P.unit} to pick from</small></div>
        </div>
      </div>`;
  }
  function closePicker() { if (picker) picker.remove(); picker = null; }
  window.MusicPicker = { isOpen: () => !!picker, close: closePicker };

  // ---------------------------------------------------------------- controls
  function start(mode = 'quiz') {
    if (mode !== 'sketch' && !S.players.length && !confirm('Nobody has joined yet. Start anyway?')) return;
    Music.unlock();
    emit('host:start', { mode }, (r) => r?.error && Look.toast(r.error, 4000));
  }
  function next() { if (S.phase === 'lobby') return V ? V.press() : start(); emit('host:next'); }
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
    if (picker) { if (e.key === 'Escape') closePicker(); return; }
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
    if (!S || V || !['lobby', 'scores', 'intro'].includes(S.phase) || document.querySelector('.sleigh')) return;
    const s = document.createElement('div');
    s.className = 'sleigh';
    s.style.top = (8 + Math.random() * 18) + 'vh';
    s.innerHTML = '<span style="display:inline-block;transform:scaleX(-1)">🦌🦌🦌🛷🎅</span>';
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 14500);
  }, 30000);

  window.Host = { speak: (t) => { if (!unlocked) { unlocked = true; Music.unlock(); } return speak(t); }, emit };
})();
