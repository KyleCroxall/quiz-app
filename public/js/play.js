// Phone controller. No music here – just the question, big answer buttons and your score.
(() => {
  const { esc } = Look;
  const LETTERS = 'ABCDEF';
  const socket = io();
  const view = document.getElementById('view');
  const store = {
    get: (k, d) => { try { const v = localStorage.getItem('xmasquiz.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem('xmasquiz.' + k, JSON.stringify(v)); } catch {} },
  };
  let token = store.get('token', null);
  let S = null, look = null, offset = 0, viewKey = '', joined = false, pending = null, raf = null;
  let avatar = store.get('avatar', Look.AVATARS[Math.floor(Math.random() * 8)]);
  const prefs = () => ({ scale: store.get('scale', null), font: store.get('font', ''), contrast: store.get('contrast', false), snow: store.get('snow', true), buzz: store.get('buzz', true), pals: store.get('pals', true) });

  function applyLook() {
    if (!look) return;
    const p = prefs();
    Look.Snow.setDensity(.5);
    Look.apply({ ...look, lights: false }, {
      scale: p.scale ?? look.phoneScale ?? 1,
      bodyFont: p.font || undefined,
      contrast: p.contrast ? 'high' : '',
      snow: look.snow && p.snow,
    });
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.body).getPropertyValue('--bg2').trim() || '#2b0609';
    document.body.classList.toggle('village', look.design === 'village');
    document.title = look.title;
    Home.fit();
  }
  const buzz = (pattern) => { if (prefs().buzz && navigator.vibrate) try { navigator.vibrate(pattern); } catch {} };

  Pals.init({ store, buzz, on: () => prefs().pals, emit: (...a) => socket.emit(...a) }); // characters that pop up now and then
  // Your own house in the lobby, mischief for the TV, and the post (the village design only)
  Home.init({ store, buzz, emit: (...a) => socket.emit(...a), snow: () => !!(look && look.snow && prefs().snow), face: setFace, album: (el) => Pals.album(el),
    chat: (el) => { if (!S.chat) { if (chatEl) chatEl.remove(); } else if (!el.firstChild) mountChat(el); } });
  function setFace(a) { avatar = a; store.set('avatar', a); socket.emit('player:update', { avatar: a }); }

  // ---------------------------------------------------------------- connection
  socket.on('connect', () => {
    document.getElementById('offline').classList.add('hidden');
    socket.emit('player:hello');
    if (token) socket.emit('player:resume', { token, house: Home.house() }, (r) => { if (r.ok) { joined = true; Home.resend(); } else { token = null; store.set('token', null); showJoin(); } });
    else showJoin();
  });
  socket.on('disconnect', () => document.getElementById('offline').classList.remove('hidden'));
  socket.on('look', (l) => { look = l; applyLook(); if (!joined && viewKey === 'join') renderQuick(); });
  socket.on('kicked', () => { token = null; store.set('token', null); joined = false; S = null; Pals.stop(); Home.stop(); Look.toast('You were removed from the game'); showJoin(); });
  socket.on('state', (s) => {
    offset = s.serverNow - Date.now();
    const old = S;
    S = s;
    joined = true;
    if (JSON.stringify(look) !== JSON.stringify(s.look)) { look = s.look; applyLook(); }
    document.getElementById('bar').classList.remove('hidden');
    document.getElementById('meAv').textContent = s.you.avatar;
    document.getElementById('meName').textContent = s.you.name;
    document.getElementById('meScore').textContent = s.you.score.toLocaleString();
    document.getElementById('pausedP').classList.toggle('hidden', !s.paused);
    render(old);
    Home.state(s);
    Pals.state(s);
  });
  socket.on('fx', (fx) => { Pals.fx(fx); Home.fx(fx); });

  // ---------------------------------------------------------------- join
  function showJoin() {
    if (viewKey === 'join') return;
    viewKey = 'join';
    document.getElementById('bar').classList.add('hidden');
    const lastName = store.get('name', '');
    view.innerHTML = `
      <div class="center view-in" style="margin-top:1em">
        <div class="huge">🎄</div>
        <h1 class="ph">${esc(look?.title || 'The Great Christmas Quiz')}</h1>
        <p class="muted" style="margin:0">Pick a name and a festive face</p>
      </div>
      <form class="join-form view-in" id="joinForm">
        <input type="text" id="name" maxlength="16" placeholder="Your name" value="${esc(lastName)}" autocomplete="nickname" enterkeyhint="go">
        <div class="avatars" id="avs">${Look.AVATARS.map((a) => `<button type="button" class="${a === avatar ? 'sel' : ''}" data-av="${a}">${a}</button>`).join('')}</div>
        <button class="btn" type="submit">Join the game 🎁</button>
      </form>
      <div class="quick view-in" id="quick"></div>`;
    renderQuick();
    view.querySelector('#avs').onclick = (e) => {
      const b = e.target.closest('[data-av]');
      if (!b) return;
      avatar = b.dataset.av;
      view.querySelectorAll('#avs button').forEach((x) => x.classList.toggle('sel', x === b));
      buzz(10);
    };
    view.querySelector('#joinForm').onsubmit = (e) => {
      e.preventDefault();
      const name = view.querySelector('#name').value.trim();
      if (!name) { view.querySelector('#name').focus(); return Look.toast('Pop your name in first 🙂'); }
      store.set('name', name);
      store.set('avatar', avatar);
      socket.emit('player:join', { name, avatar, house: Home.house() }, (r) => {
        if (!r.ok) return Look.toast(r.error || 'Could not join');
        token = r.token;
        store.set('token', token);
        joined = true;
        buzz([30, 50, 30]);
        Look.Confetti.burst({ x: .5, y: .5, count: 80 });
        keepAwake();
      });
    };
  }

  // Quick game settings under the join form. Anyone can change them, but only before the game starts.
  function renderQuick() {
    const box = view.querySelector('#quick');
    const q = look && look.quick;
    if (!box || !q) return;
    if (!q.open) { box.innerHTML = '<p class="muted">🎮 A game is running – join now and you’ll jump straight in.</p>'; return; }
    const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button type="button" class="${String(q[key]) === String(v) ? 'sel' : ''}" data-q="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
    const sel = (key, vals, unit) => `<select data-q="${key}">${vals.map((v) => `<option value="${v}" ${q[key] === v ? 'selected' : ''}>${v} ${unit}</option>`).join('')}</select>`;
    box.innerHTML = `
      <h3>⚙️ Game settings</h3>
      <div class="qrow"><span>Scoring</span>${seg('scoring', [['speed', '⚡ Speed &amp; streaks'], ['simple', '✅ 1 point each']])}</div>
      <p class="muted qhelp">${q.scoring === 'simple' ? 'Every right answer scores 1 point. Speed doesn’t matter.' : 'Right answers score 500–1000 points – faster answers score more, plus a bonus for 3 in a row.'}</p>
      <div class="qrow"><span>Questions</span>${sel('questionCount', [5, 10, 15, 20, 25, 30, 40, 50, 75, 100], 'questions')}</div>
      <div class="qrow"><span>Time to answer</span>${sel('timeLimit', [10, 15, 20, 25, 30, 45, 60], 'seconds')}</div>
      <p class="muted qhelp">These change the game for everyone.</p>`;
    const send = (k, v) => socket.emit('player:quickSettings', { [k]: v }, (r) => { if (r && !r.ok) Look.toast(r.error || 'Couldn’t change that'); else buzz(10); });
    box.querySelectorAll('button[data-q]').forEach((b) => (b.onclick = () => send(b.dataset.q, b.dataset.v)));
    box.querySelectorAll('select[data-q]').forEach((s) => (s.onchange = () => send(s.dataset.q, Number(s.value))));
  }

  // ---------------------------------------------------------------- views
  const village = () => S.look.design === 'village';
  function render(old) {
    const q = S.question;
    const you = S.you;
    let key = S.phase;
    if (q) key += ':' + q.index;
    if (S.phase === 'answering' || S.phase === 'reading') key += you.answered ? ':locked' : S.canAnswer ? ':open' : ':wait';
    if (S.phase === 'lobby') key += village() ? ':village' : ':' + you.avatar + you.name + S.playerCount; // (the village's lobby is never redrawn: Home keeps it up to date)
    if (S.phase === 'sketch') { key = Sketch.key(S); Sketch.update(S); } else if (viewKey.startsWith('sketch')) Sketch.stop();
    if (key === viewKey) return;
    const prevKey = viewKey;
    viewKey = key;
    cancelAnimationFrame(raf);
    chatFocused = !!(document.activeElement && document.activeElement.id === 'chatin'); // keep typing through a redraw
    switch (S.phase) {
      case 'lobby': return lobby();
      case 'intro': return center('🎉', 'Get ready!', 'The quiz is starting – eyes on the TV!');
      case 'reading':
      case 'answering': return question(!!S.canAnswer);
      case 'reveal': return reveal(prevKey);
      case 'scores': return scores();
      case 'final': return final();
      case 'sketch': return Sketch.render(view, S, { socket, buzz, store, now: () => Date.now() + offset });
    }
  }

  function center(icon, title, sub) {
    view.innerHTML = `<div class="center view-in"><div class="huge">${icon}</div><h1 class="ph">${title}</h1><p class="muted">${sub}</p></div>`;
  }

  // ---------------------------------------------------------------- chat to the TV (lobby and between rounds)
  const STICKERS = ['🎅', '🎄', '😂', '🔥', '👏', '❄️', '🎁', '🦌', '🥳', '😱', '❤️', '⛄'];
  let chatEl = null, chatFocused = false;
  function mountChat(container) {
    if (!S.chat || !container) return;
    if (!chatEl) {
      chatEl = document.createElement('div');
      chatEl.className = 'panel card chatbox';
      chatEl.innerHTML = `
        <p style="margin:.1em 0 .5em;font-weight:800">💬 Send to the TV</p>
        <form class="chat-row"><input id="chatin" maxlength="80" placeholder="Say something…" autocomplete="off" enterkeyhint="send"><button class="btn">Send</button></form>
        <div class="stickers">${STICKERS.map((s) => `<button type="button" data-st="${s}">${s}</button>`).join('')}</div>`;
      const input = chatEl.querySelector('#chatin');
      chatEl.querySelector('form').onsubmit = (e) => {
        e.preventDefault();
        const v = input.value.trim();
        if (v) sendChat({ text: v }, () => { input.value = ''; });
      };
      chatEl.addEventListener('click', (e) => { const b = e.target.closest('[data-st]'); if (b) sendChat({ sticker: b.dataset.st }); });
    }
    // In the village, some stickers do something to the houses on the TV.
    let tip = chatEl.querySelector('.chat-tip');
    if (S.look && S.look.design === 'village' && S.phase === 'lobby') {
      if (!tip) { tip = document.createElement('p'); tip.className = 'chat-tip'; chatEl.appendChild(tip); }
      tip.textContent = '❄️ throws a snowball, 🥳 sets off a firework, 🎁 drops a present. Watch the TV!';
    } else if (tip) tip.remove();
    container.appendChild(chatEl);
    if (chatFocused) chatEl.querySelector('#chatin').focus();
  }
  function sendChat(msg, done) {
    socket.emit('player:chat', msg, (r) => {
      if (r && r.ok) { buzz(10); if (done) done(); Look.toast('Sent to the TV 📺', 1200); }
      else Look.toast((r && r.error) || 'Couldn’t send that');
    });
  }

  function lobby() {
    if (village()) return Home.lobby(view, S);
    view.innerHTML = `
      <div class="center view-in">
        <div class="huge">${esc(S.you.avatar)}</div>
        <h1 class="ph">You're in, ${esc(S.you.name)}!</h1>
        <p class="muted">Keep an eye on the TV – the quiz will start soon.<br>${S.playerCount} player${S.playerCount === 1 ? '' : 's'} so far.</p>
        <div class="panel card" style="width:100%">
          <p style="margin:.1em 0 .6em;font-weight:800">Change your festive face</p>
          <div class="avatars" id="avs">${Look.AVATARS.map((a) => `<button type="button" class="${a === S.you.avatar ? 'sel' : ''}" data-av="${a}">${a}</button>`).join('')}</div>
        </div>
        <div class="panel card album hidden" id="album"></div>
        <p class="muted" style="font-size:.9em">Tip: tap ⚙️ to make the text bigger</p>
      </div>`;
    mountChat(view.querySelector('.center'));
    Pals.album(view.querySelector('#album'));
    view.querySelector('#avs').onclick = (e) => {
      const b = e.target.closest('[data-av]');
      if (!b) return;
      setFace(b.dataset.av);
      buzz(10);
    };
  }

  function question(open) {
    const q = S.question, you = S.you;
    const locked = you.answer != null;
    if (!locked) pending = null;
    const choice = locked ? you.answer : null;
    view.innerHTML = `
      <div class="qmeta view-in"><span>Q${q.index + 1} / ${q.total}</span><span class="cat">${esc(q.category)}</span></div>
      <div class="ptimer" id="pt"><div></div></div>
      <div class="panel pq view-in">${esc(q.text)}</div>
      ${S.phase !== 'reading' ? '' : open ? '<div class="listen">🔊 Being read out – answer whenever you’re ready!</div>' : '<div class="listen">🔊 Listen to the question…</div>'}
      ${locked ? `<div class="locked">🔒 Locked in! Waiting for everyone…</div>` : ''}
      <div class="answers ${open ? '' : 'wait'} ${locked ? 'chosen' : ''}" id="ans">
        ${q.options.map((o, i) => `<button class="cracker o${i} ${choice === i ? 'mine' : ''}" data-i="${i}" style="animation-delay:${i * 0.06}s" ${!open || locked ? 'disabled' : ''}><i class="ck l"></i><i class="ck r"></i><span class="letter">${LETTERS[i]}</span><span>${esc(o)}</span></button>`).join('')}
      </div>`;
    if (open && !locked) {
      view.querySelector('#ans').onclick = (e) => {
        const b = e.target.closest('button[data-i]');
        if (!b || pending != null) return;
        pending = Number(b.dataset.i);
        b.classList.add('mine');
        view.querySelector('#ans').classList.add('chosen');
        view.querySelectorAll('#ans button').forEach((x) => (x.disabled = true));
        buzz(40);
        socket.emit('player:answer', { qIndex: q.index, choice: pending }, (r) => {
          if (!r?.ok) { pending = null; viewKey = ''; render(); }
        });
      };
    }
    timerLoop();
  }

  function timerLoop() {
    const pt = document.getElementById('pt');
    if (!pt || !S) return;
    const bar = pt.firstElementChild;
    if (S.phase === 'answering') {
      const left = Math.max(0, S.deadline - (S.paused ? S.serverNow : Date.now() + offset));
      const frac = left / (S.timeLimit * 1000);
      bar.style.transform = `scaleX(${frac})`;
      pt.classList.toggle('low', left < 5000);
    } else bar.style.transform = 'scaleX(1)';
    raf = requestAnimationFrame(timerLoop);
  }

  function reveal() {
    const q = S.question, you = S.you;
    const right = `${LETTERS[S.correct]}: ${esc(q.options[S.correct])}`;
    let icon, title, extra = '';
    if (you.answer == null) { icon = '⏰'; title = 'Too slow!'; buzz(200); }
    else if (you.correct) {
      icon = ['🎉', '🌟', '🥳', '🎯', '🎁'][Math.floor(Math.random() * 5)]; title = ['Correct!', 'Spot on!', 'Brilliant!', 'Nailed it!', 'Cracking!'][Math.floor(Math.random() * 5)];
      extra = `<div class="gainbig">+${you.gain}</div>${you.streak >= 2 ? `<div class="streak">🔥 ${you.streak} in a row!</div>` : ''}`;
      buzz([50, 60, 50, 60, 120]);
      setTimeout(() => Look.Confetti.burst({ x: .5, y: .3, count: 120 }), 150);
    } else { icon = ['😬', '🙈', '🥶', '😅'][Math.floor(Math.random() * 4)]; title = 'Not quite…'; buzz(300); }
    view.innerHTML = `
      <div class="center view-in">
        <div class="result-big">${icon}</div>
        <h1 class="ph result-title">${title}</h1>
        ${extra}
        ${you.correct ? '' : `<p class="answer-was">The answer was <b>${right}</b></p>`}
        <p class="muted">You're <b>${ordinal(you.rank)}</b> of ${S.playerCount} · ${you.score.toLocaleString()} pts</p>
        ${S.fact ? `<div class="panel card fact-p">💡 ${esc(S.fact)}</div>` : ''}
      </div>
      <div class="answers result chosen">
        ${q.options.map((o, i) => `<button disabled class="cracker o${i} ${i === S.correct ? 'right pulled' : ''} ${you.answer === i ? 'mine' + (i !== S.correct ? ' wrongpick' : '') : ''}"><i class="ck l"></i><i class="ck r"></i><span class="letter">${LETTERS[i]}</span><span>${esc(o)}</span></button>`).join('')}
      </div>`;
  }

  function board() {
    return `<div class="lb">${(S.leaderboard || []).map((p, i) => `<div class="${p.id === S.you.id ? 'me' : ''}" style="animation-delay:${i * .07}s"><span class="r">${p.rank}</span><span>${esc(p.avatar)}</span><span class="n">${esc(p.name)}</span><span>${p.score.toLocaleString()}</span></div>`).join('')}</div>`;
  }
  function scores() {
    view.innerHTML = `<div class="center view-in"><div class="huge">🏆</div><h1 class="ph">You're ${ordinal(S.you.rank)}</h1><p class="muted">${S.you.score.toLocaleString()} ${S.you.score === 1 ? 'point' : 'points'} · ${S.you.correctCount} ${S.mode === 'sketch' ? 'spotted' : 'correct'}</p>${board()}</div>`;
    Home.compact(view.querySelector('.center'), S);
    mountChat(view.querySelector('.center'));
  }
  function final() {
    const r = S.you.rank;
    const medal = r === 1 ? '🥇' : r === 2 ? '🥈' : r === 3 ? '🥉' : '🎄';
    const msg = r === 1 ? 'You won! Merry Christmas, champ!' : r <= 3 ? 'On the podium – brilliant!' : 'Well played – Merry Christmas!';
    view.innerHTML = `<div class="center view-in"><div class="huge">${medal}</div><div class="place">${ordinal(r)}</div><h1 class="ph" style="font-size:1.6em">${msg}</h1><p class="muted">${S.you.score.toLocaleString()} ${S.you.score === 1 ? 'point' : 'points'} · ${S.you.correctCount} ${S.mode === 'sketch' ? 'spotted' : 'correct'}</p>${board()}</div>`;
    Home.compact(view.querySelector('.center'), S);
    mountChat(view.querySelector('.center'));
    if (r <= 3) { setTimeout(() => Look.Confetti.burst({ x: .5, y: .25, count: 200 }), 14000); setTimeout(() => buzz([100, 80, 100, 80, 300]), 14000); }
  }
  const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

  // ---------------------------------------------------------------- phone settings
  document.getElementById('gear').onclick = openSettings;
  function openSettings() {
    const p = prefs();
    const scale = p.scale ?? look?.phoneScale ?? 1;
    const el = document.createElement('div');
    el.className = 'modal-back psettings';
    el.innerHTML = `
      <div class="modal">
        <header><h2>⚙️ My phone</h2><button class="btn" data-close>Done</button></header>
        <div class="body">
          <div class="field"><label>Text size</label>
            <div class="row"><button class="btn ghost" data-sz="-1">A−</button><input type="range" id="sz" min="0.8" max="2" step="0.05" value="${scale}" style="flex:1"><button class="btn ghost" data-sz="1">A+</button></div>
            <small class="preview-text">What is the capital of Australia?</small></div>
          <div class="field"><label>Font</label>
            <select id="font"><option value="">Same as the TV</option>${Look.BODY_FONTS.map((f) => `<option ${p.font === f ? 'selected' : ''} value="${f}" style="font-family:${Look.fontStack(f)}">${f}</option>`).join('')}</select>
            <small>Lexend and Atkinson Hyperlegible are designed to be extra easy to read.</small></div>
          <div class="field"><label class="row" style="justify-content:space-between">High contrast <span class="switch"><input type="checkbox" id="contrast" ${p.contrast ? 'checked' : ''}><span></span></span></label></div>
          <div class="field"><label class="row" style="justify-content:space-between">Falling snow <span class="switch"><input type="checkbox" id="snowT" ${p.snow ? 'checked' : ''}><span></span></span></label></div>
          <div class="field"><label class="row" style="justify-content:space-between">Characters popping up <span class="switch"><input type="checkbox" id="palsT" ${p.pals ? 'checked' : ''}><span></span></span></label></div>
          <div class="field"><label class="row" style="justify-content:space-between">Vibrate <span class="switch"><input type="checkbox" id="buzzT" ${p.buzz ? 'checked' : ''}><span></span></span></label></div>
          <div class="field"><label>Name</label><div class="row"><input type="text" id="rename" maxlength="16" value="${esc(S?.you.name || store.get('name', ''))}" style="flex:1"><button class="btn ghost" data-rename>Save</button></div></div>
          <div class="field"><button class="btn ghost" data-reset>Reset to TV defaults</button> <button class="btn danger" data-leave>Leave game</button></div>
          <div class="field"><a class="btn ghost" href="/admin">🔐 Quiz settings (admin)</a><small>Change the TV's settings from this phone. Needs the admin password.</small></div>
        </div>
      </div>`;
    document.body.appendChild(el);
    const sz = el.querySelector('#sz');
    const setScale = (v) => { v = Math.max(.8, Math.min(2, Math.round(v * 20) / 20)); sz.value = v; store.set('scale', v); applyLook(); };
    sz.oninput = () => setScale(Number(sz.value));
    el.onclick = (e) => {
      if (e.target === el || e.target.closest('[data-close]')) return el.remove();
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.sz) setScale(Number(sz.value) + Number(b.dataset.sz) * 0.1);
      if (b.dataset.reset !== undefined) { ['scale', 'font', 'contrast'].forEach((k) => store.set(k, k === 'contrast' ? false : null)); store.set('snow', true); applyLook(); el.remove(); openSettings(); }
      if (b.dataset.rename !== undefined) { const n = el.querySelector('#rename').value.trim(); if (n) { store.set('name', n); socket.emit('player:update', { name: n }); Look.toast('Name updated'); } }
      if (b.dataset.leave !== undefined && confirm('Leave the game? Your score will be lost.')) {
        socket.emit('player:leave'); token = null; store.set('token', null); joined = false; S = null; Pals.stop(); Home.stop(); el.remove(); viewKey = ''; showJoin();
      }
    };
    el.querySelector('#font').onchange = (e) => { store.set('font', e.target.value); applyLook(); };
    el.querySelector('#contrast').onchange = (e) => { store.set('contrast', e.target.checked); applyLook(); };
    el.querySelector('#snowT').onchange = (e) => { store.set('snow', e.target.checked); applyLook(); };
    el.querySelector('#palsT').onchange = (e) => { store.set('pals', e.target.checked); if (S) Pals.state(S); };
    el.querySelector('#buzzT').onchange = (e) => store.set('buzz', e.target.checked);
  }

  // Keep the phone screen awake during the quiz (where supported).
  let lock = null;
  async function keepAwake() {
    try { if ('wakeLock' in navigator && !lock) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => (lock = null)); } } catch {}
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && joined) keepAwake(); });
  document.addEventListener('click', keepAwake, { once: true });
})();
