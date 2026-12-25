// Sketchy Santa: the paints (shared by the phones and the TV) and the phone's screens.
window.Sketch = (() => {
  const COLOURS = ['#2b2140', '#d8362f', '#f08a24', '#ffcc33', '#2f9e57', '#3a86e0', '#8a4fc7', '#8a5a3c', '#f6bfa4', '#fffdf6'];
  const NAMES = ['Black', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Brown', 'Skin', 'Rubber'];
  const BRUSH = [7, 16, 36, 90], PAPER = COLOURS[9];
  // One stroke (its points from a to b) on a canvas `size` pixels square.
  function stroke(c, size, s, from = 0, to = s.p.length / 2) {
    const k = size / 1000, p = s.p;
    c.strokeStyle = c.fillStyle = COLOURS[s.c]; c.lineWidth = BRUSH[s.w] * k; c.lineCap = c.lineJoin = 'round';
    if (p.length === 2) { c.beginPath(); c.arc(p[0] * k, p[1] * k, BRUSH[s.w] * k / 2, 0, 7); c.fill(); return; }
    const mid = (i) => [(p[i * 2] + p[i * 2 + 2]) / 2 * k, (p[i * 2 + 1] + p[i * 2 + 3]) / 2 * k], n = p.length / 2;
    c.beginPath();
    if (from < 1) c.moveTo(p[0] * k, p[1] * k); else c.moveTo(...mid(from - 1));
    for (let i = Math.max(1, from); i < to; i++) { if (i === n - 1) c.lineTo(p[i * 2] * k, p[i * 2 + 1] * k); else c.quadraticCurveTo(p[i * 2] * k, p[i * 2 + 1] * k, ...mid(i)); }
    c.stroke();
  }
  function paint(c, size, art) { c.fillStyle = PAPER; c.fillRect(0, 0, size, size); for (const s of art) stroke(c, size, s); }

  // ---------------------------------------------------------------- phone
  const esc = (t) => Look.esc(t);
  let api = null, live = null, S = null, raf = 0;
  const left = () => Math.max(0, S.deadline - (S.paused ? S.serverNow : api.now()));
  const key = (s) => { const k = s.sketch; return ['sketch', k.step, k.turn, k.done, k.mine, k.vote, k.prompt, k.watching].join('|'); };

  function render(view, state, a) {
    S = state; api = a; stop();
    const k = S.sketch;
    if (k.step === 'draw') return k.watching ? say(view, '🖼️', 'Nearly ready', 'Everyone’s drawing. You’ll be guessing in a minute!') : k.done ? done(view) : pad(view);
    if (k.mine && k.step !== 'truth') return say(view, '🤫', 'This one’s yours!', k.step === 'title' ? 'Everyone’s making up a title for it. Keep a straight face.' : 'They’re trying to spot the real title. Say nothing!');
    if (k.step === 'title') return k.done ? say(view, '😏', 'Sneaky!', 'Waiting for the others’ titles…') : title(view);
    if (k.step === 'vote' || k.step === 'fibs') return vote(view);
    truth(view);
  }
  const update = (state) => { S = state; };
  function stop() { cancelAnimationFrame(raf); live = null; document.body.classList.remove('sketching'); }
  const say = (view, icon, h, p) => { view.innerHTML = `<div class="center view-in"><div class="huge">${icon}</div><h1 class="ph">${h}</h1><p class="muted">${p}</p></div>`; };
  const clock = '<div class="ptimer" id="skt"><div></div></div>';
  // Keeps the time bar moving, and hands in whatever's there when the time runs out.
  function tick(late) {
    const t = document.getElementById('skt'); if (!t) return;
    const ms = left();
    t.firstElementChild.style.transform = `scaleX(${Math.min(1, ms / (S.timeLimit * 1000))})`;
    t.classList.toggle('low', ms < 10000);
    if (ms < 500 && !S.paused && late) { const f = late; late = null; f(); }
    raf = requestAnimationFrame(() => tick(late));
  }
  const send = (d, then) => api.socket.emit('player:sketch', d, (r) => { if (!r || !r.ok) { if (r && r.error) Look.toast(r.error, 2600); } if (then) then(r || {}); });

  function pad(view) {
    const k = S.sketch, saved = api.store.get('sketch', null);
    const art = saved && saved.prompt === k.prompt ? saved.art : [];
    let colour = 0, brush = 1, cur = null, sentAt = 0, busy = false;
    document.body.classList.add('sketching');
    view.innerHTML = `<div class="skp view-in">
      <div class="skp-top"><small>Draw this. Keep it secret!</small><b>${esc(k.prompt)}</b></div>${clock}
      <div class="skp-paper"><canvas></canvas></div>
      <div class="skp-paints">${COLOURS.map((c, i) => `<button type="button" data-c="${i}" aria-label="${NAMES[i]}" style="--c:${c}" class="${i ? '' : 'sel'}">${i === 9 ? '🧽' : ''}</button>`).join('')}</div>
      <div class="skp-tools">${BRUSH.map((b, i) => `<button type="button" data-w="${i}" aria-label="Brush ${i + 1}" class="${i === 1 ? 'sel' : ''}"><i style="--b:${[5, 10, 17, 26][i]}px"></i></button>`).join('')}
        <button type="button" data-undo aria-label="Undo">↩️</button><button type="button" data-bin aria-label="Start again">🗑️</button>${k.rerolls ? `<button type="button" class="wide" data-roll>🎲 Swap (${k.rerolls})</button>` : ''}</div>
      <button class="btn skp-done" type="button" data-done>Finished! 🖼️</button></div>`;
    const cv = view.querySelector('canvas'), c = cv.getContext('2d');
    const fit = () => { const w = Math.round(cv.clientWidth * Math.min(2, devicePixelRatio || 1)); if (w && cv.width !== w) { cv.width = cv.height = w; } paint(c, cv.width, art); };
    fit(); live = { fit };
    const keep = (force) => {
      api.store.set('sketch', { prompt: k.prompt, art });
      if (force || Date.now() - sentAt > 4000) { sentAt = Date.now(); send({ do: 'draw', art }); }
    };
    const at = (e) => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 1000), Math.round((e.clientY - r.top) / r.height * 1000)].map((n) => Math.max(0, Math.min(1000, n))); };
    const total = () => art.reduce((n, s) => n + s.p.length, 0);
    cv.onpointerdown = (e) => {
      e.preventDefault(); if (cur || S.paused) return;
      if (total() > 7400 || art.length >= 590) return Look.toast('That’s all the paint there is!');
      try { cv.setPointerCapture(e.pointerId); } catch {}
      cur = { id: e.pointerId, s: { c: colour, w: brush, p: at(e) } }; art.push(cur.s);
      stroke(c, cv.width, cur.s);
    };
    cv.onpointermove = (e) => {
      if (!cur || e.pointerId !== cur.id) return;
      const p = cur.s.p, n0 = p.length / 2;
      for (const x of e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]) {
        const [X, Y] = at(x); if (Math.hypot(X - p[p.length - 2], Y - p[p.length - 1]) >= 7 && p.length < 2400) p.push(X, Y);
      }
      if (p.length / 2 > n0) { // straight to the newest point: the smooth version is drawn when the finger lifts
        const z = cv.width / 1000; c.strokeStyle = COLOURS[cur.s.c]; c.lineWidth = BRUSH[cur.s.w] * z; c.lineCap = c.lineJoin = 'round';
        c.beginPath(); c.moveTo(p[n0 * 2 - 2] * z, p[n0 * 2 - 1] * z); for (let i = n0; i < p.length / 2; i++) c.lineTo(p[i * 2] * z, p[i * 2 + 1] * z); c.stroke();
      }
    };
    cv.onpointerup = cv.onpointercancel = (e) => { if (!cur || e.pointerId !== cur.id) return; cur = null; paint(c, cv.width, art); keep(); };
    view.querySelector('.skp').onclick = (e) => {
      const b = e.target.closest('button'); if (!b || busy) return;
      const only = (sel) => view.querySelectorAll(sel).forEach((x) => x.classList.toggle('sel', x === b));
      if (b.dataset.c) { colour = +b.dataset.c; only('[data-c]'); api.buzz(8); }
      if (b.dataset.w) { brush = +b.dataset.w; only('[data-w]'); api.buzz(8); }
      if ('undo' in b.dataset && art.length) { art.pop(); paint(c, cv.width, art); keep(); }
      if ('bin' in b.dataset && art.length && confirm('Rub it all out and start again?')) { art.length = 0; paint(c, cv.width, art); keep(true); }
      if ('roll' in b.dataset && (!art.length || confirm('Swap for something else to draw? You’ll lose this picture.'))) { busy = true; send({ do: 'reroll' }, () => { busy = false; }); }
      if ('done' in b.dataset) hand();
    };
    const hand = () => { if (busy) return; busy = true; send({ do: 'draw', art, done: true }, (r) => { busy = false; if (r.ok) api.buzz([30, 50, 30]); }); };
    tick(() => { if (art.length) hand(); });
  }
  function done(view) {
    const saved = api.store.get('sketch', null);
    view.innerHTML = `<div class="center view-in"><h1 class="ph">Beautiful. Probably.</h1><div class="skp-paper small"><canvas width="560" height="560"></canvas></div><p class="muted">Off to the gallery! Waiting for the other artists…</p></div>`;
    if (saved) paint(view.querySelector('canvas').getContext('2d'), 560, saved.art);
  }
  function title(view) {
    view.innerHTML = `<div class="center view-in skq"><div class="huge">🖼️</div><h1 class="ph">What’s ${esc(S.sketch.artist)} drawn?</h1><p class="muted">Look at the TV, then make up a title that sounds real. You score for everybody you fool.</p>${clock}
      <form><input type="text" maxlength="60" placeholder="A penguin at the bank" autocomplete="off" enterkeyhint="send"><button class="btn">Hang it up 🔨</button></form></div>`;
    const inp = view.querySelector('input'), go = (quiet) => { const t = inp.value.trim(); if (!t) { if (!quiet) Look.toast('Type a title first!'); return; } send({ do: 'title', text: t }, (r) => { if (r.ok) api.buzz([20, 40, 20]); else if (!quiet) inp.select(); }); };
    view.querySelector('form').onsubmit = (e) => { e.preventDefault(); go(); };
    tick(() => go(true));
  }
  function vote(view) {
    const k = S.sketch, open = k.step === 'vote' && k.vote == null;
    view.innerHTML = `<div class="view-in skq"><h1 class="ph center">${open ? 'Which title is real?' : k.vote == null ? 'Time’s up!' : 'Locked in!'}</h1>${k.step === 'vote' ? clock : ''}
      <div class="skq-list">${k.options.map((o, i) => `<button type="button" data-i="${i}" class="${k.vote === i ? 'mine' : ''}" ${open && !o.own ? '' : 'disabled'}><b>${esc(o.text)}</b>${o.own ? '<small>You wrote this one</small>' : ''}</button>`).join('')}</div></div>`;
    let sent = false;
    view.querySelector('.skq-list').onclick = (e) => {
      const b = e.target.closest('button[data-i]'); if (!b || b.disabled || sent) return;
      sent = true; b.classList.add('mine'); api.buzz(40);
      send({ do: 'vote', choice: +b.dataset.i }, (r) => { if (!r.ok) { sent = false; b.classList.remove('mine'); } });
    };
    if (k.step === 'vote') tick();
  }
  function truth(view) {
    const k = S.sketch, n = (x, one) => `${x} ${x === 1 ? one : one === 'person' ? 'people' : one + 's'}`;
    const lines = [];
    if (k.mine) lines.push(k.got ? `${n(k.got, 'person')} knew what it was!` : 'Nobody knew what it was. True art is never understood.');
    else { if (k.right) lines.push('You spotted the real one!'); else if (k.right === false) lines.push('You fell for a fib!'); if (k.fooled) lines.push(`Your title fooled ${n(k.fooled, 'person')}!`); }
    view.innerHTML = `<div class="center view-in"><div class="huge">${k.mine ? (k.got ? '🎨' : '🙈') : k.right ? '🎯' : k.fooled ? '😈' : '🤦'}</div>
      ${k.gain ? `<div class="gainbig">+${k.gain.toLocaleString()}</div>` : ''}<p style="font-weight:800;font-size:1.15em">${lines.join('<br>')}</p>
      <div class="panel card"><p class="muted" style="margin:0">The real title</p><h1 class="ph" style="margin:.1em 0">${esc(k.title)}</h1></div><p class="muted">${S.you.score.toLocaleString()} points so far</p></div>`;
    if (k.gain) { api.buzz([50, 60, 50, 60, 120]); Look.Confetti.burst({ x: .5, y: .3, count: 90 }); }
  }
  addEventListener('resize', () => { if (live) live.fit(); });
  return { COLOURS, BRUSH, PAPER, stroke, paint, key, render, update, stop };
})();
