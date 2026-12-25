// Sketchy Santa on the TV: the art gallery.
window.SketchTV = (() => {
  const esc = (t) => Look.esc(t), $ = (q) => root.querySelector(q);
  let root = null, S = null, now = Date.now, at = '', timers = [], raf = 0, clock = 0;
  const later = (f, ms) => timers.push(setTimeout(f, ms));
  const SANTA = `<svg viewBox="0 0 420 520" class="sk-santa"><ellipse cx="210" cy="505" rx="150" ry="13" fill="#1c0f1f" opacity=".35"/><path d="M128 440h64v52q0 10-10 10h-62q-10 0-10-9 0-14 18-20zM228 440h64v33q18 6 18 20 0 9-10 9h-62q-10 0-10-10z" fill="#241a2b"/>
    <path d="M210 215c78 0 118 62 118 150 0 62-34 92-118 92s-118-30-118-92c0-88 40-150 118-150z" fill="#d8362f"/><path d="M191 230h38v226h-38z" fill="#fff4e2"/><path d="M98 372h224v34H98z" fill="#2b2140"/><rect x="180" y="365" width="60" height="48" rx="8" fill="none" stroke="#ffcb52" stroke-width="10"/>
    <path d="M150 262q60 38 120 0l24 48q-84 44-168 0z" fill="#f4e6cf"/><path d="M172 300l10 24M212 308v24M250 298l-8 26" stroke="#3a86e0" stroke-width="9" stroke-linecap="round"/>
    <circle cx="210" cy="150" r="76" fill="#f6c7a2"/><path d="M134 150c-14 92 24 146 76 146s90-54 76-146c-10 34-34 40-76 40s-66-6-76-40z" fill="#fffaf0"/><path d="M210 190c-16-16-52-14-60 10 18 14 46 10 60-4 14 14 42 18 60 4-8-24-44-26-60-10z" fill="#efe2cf"/><circle cx="210" cy="170" r="14" fill="#ee9079"/><circle cx="182" cy="146" r="7.500" fill="#2b2140"/><circle cx="238" cy="146" r="7.500" fill="#2b2140"/><path d="M166 124q14-12 28-3M226 121q14-9 28 3" stroke="#fffaf0" stroke-width="9" stroke-linecap="round" fill="none"/>
    <path d="M118 108c-16-52 52-92 116-76 58 14 84 48 66 78-44-16-126-20-182-2z" fill="#b3252b"/><path d="M118 108c52-18 138-16 182 2l-4 12c-48-14-126-16-172-2z" fill="#8f1b24"/><path d="M226 32q4-16 16-18" stroke="#8f1b24" stroke-width="9" stroke-linecap="round" fill="none"/>
    <path d="M108 262c-40 14-62 44-60 76l30 8c6-24 22-40 48-46z" fill="#c62d2b"/><path d="M20 322c40-26 98-14 104 16 4 22-24 20-34 32-10 14 8 24-8 34C46 420-24 352 20 322z" fill="#c98f58"/><circle cx="44" cy="344" r="11" fill="#d8362f"/><circle cx="76" cy="334" r="11" fill="#ffcc33"/><circle cx="104" cy="346" r="10" fill="#2f9e57"/><circle cx="50" cy="374" r="11" fill="#3a86e0"/>
    <g class="sk-arm"><path d="M306 258c36 2 62-20 72-58l-30-12c-8 24-24 36-52 34z" fill="#c62d2b"/><circle cx="366" cy="186" r="21" fill="#2f6b5b"/><path d="M362 196l22-94" stroke="#a8743c" stroke-width="10" stroke-linecap="round"/><path d="M378 108l12-4 6-44q-24 12-18 48z" fill="#3a86e0"/></g></svg>`;

  function build() {
    root = document.createElement('div'); root.id = 'sk';
    root.innerHTML = `<div class="sk-stage"><div class="sk-wall"></div><div class="sk-floor"></div><div class="sk-garland">${Array.from({ length: 25 }, (_, i) => `<i style="left:${i * 80 - 6}px;top:${[30, 52, 60, 52][i % 4]}px;--c:${['#ffd05a', '#ff7d6e', '#8fe0b0', '#8fd6ff'][i % 4]}"></i>`).join('')}</div><div class="sk-clock"><b></b></div><div class="sk-body"></div></div>`;
    document.body.insertBefore(root, document.getElementById('app'));
    addEventListener('resize', fit); fit();
  }
  function fit() { if (!root) return; const k = Math.min(innerWidth / 1920, innerHeight / 1080); root.firstElementChild.style.transform = `translate(${(innerWidth - 1920 * k) / 2}px,${(innerHeight - 1080 * k) / 2}px) scale(${k})`; }
  const who = (id) => S.players.find((p) => p.id === id);
  const chip = (p, extra = '') => `<span class="sk-chip ${extra}" data-id="${p.id}"><i>${esc(p.avatar)}</i>${esc(p.name)}</span>`;

  function show(state, clockNow) {
    S = state; now = clockNow;
    if (!root) build();
    if (root.hidden || !clock) { root.hidden = false; clearInterval(clock); clock = setInterval(tick, 250); fit(); }
    const k = S.sketch, key = `${k.step}|${k.turn}`;
    if (key !== at) {
      const newPicture = !at.endsWith('|' + k.turn);
      at = key; timers.forEach(clearTimeout); timers = [];
      if (k.step === 'draw') easels(); else { if (newPicture || !$('.sk-frame')) hang(); ({ title: titles, vote: options, fibs, truth })[k.step](); }
    }
    marks(); tick();
  }
  function hide() { if (!root || root.hidden) return; root.hidden = true; at = ''; clearInterval(clock); clock = 0; cancelAnimationFrame(raf); timers.forEach(clearTimeout); $('.sk-body').innerHTML = ''; }
  function tick() {
    const c = $('.sk-clock'), on = ['draw', 'title', 'vote'].includes(S.sketch.step); c.classList.toggle('on', on); if (!on) return;
    const s = Math.max(0, Math.ceil((S.deadline - (S.paused ? S.serverNow : now())) / 1000)), b = c.firstElementChild;
    if (b.textContent !== String(s)) { b.textContent = s; c.classList.toggle('low', s <= 10); }
  }
  // Ticks for everybody who's finished.
  function marks() { const d = new Set(S.sketch.done); root.querySelectorAll('[data-id]').forEach((e) => e.classList.toggle('done', d.has(e.dataset.id))); }

  function easels() {
    const list = S.players.filter((p) => p.connected), n = list.length, cols = n > 5 ? Math.ceil(n / 2) : n, size = Math.min(n > 5 ? 215 : 270, 1300 / cols - 30);
    $('.sk-body').innerHTML = `${SANTA}<h1 class="sk-title">Sketchy Santa</h1><p class="sk-sub">Draw the secret thing on your phone. No words, no peeking!</p>
      <div class="sk-easels ${cols === n ? 'one' : ''}" style="grid-template-columns:repeat(${cols},auto);--e:${size}px">${list.map((p, i) => `<div class="sk-easel" data-id="${p.id}"><svg viewBox="0 0 200 250"><path d="M100 6L36 244M100 6l64 238M100 20v200" stroke="#8a5a3c" stroke-width="9" stroke-linecap="round"/><rect x="18" y="28" width="164" height="142" rx="5" fill="#fffdf6"/><path d="M14 170h172v12H14z" fill="#a8743c"/>
        <path class="sk-squiggle" style="animation-delay:${-i * .37}s" d="M42 ${78 + i % 3 * 8}q14-34 28 0t28 0 28 0 28 0M48 ${124 + i % 2 * 8}q20 20 40 0t40 0" fill="none" stroke="${Sketch.COLOURS[1 + i % 8]}" stroke-width="8" stroke-linecap="round"/><g class="sk-tick"><circle cx="100" cy="99" r="42" fill="#2f9e57"/><path d="M80 100l14 15 27-31" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/></g></svg><b><i>${esc(p.avatar)}</i>${esc(p.name)}</b></div>`).join('')}</div>`;
  }
  // The frame, and the drawing appearing in it stroke by stroke.
  function hang() {
    const k = S.sketch;
    $('.sk-body').innerHTML = `<div class="sk-light"></div><div class="sk-frame"><canvas></canvas></div><div class="sk-plate"><i>${esc(k.artist.avatar)}</i>${esc(k.artist.name)}<small>Picture ${k.turn + 1} of ${k.total}</small></div><div class="sk-side"></div>`;
    const cv = $('.sk-frame canvas'), c = cv.getContext('2d'), size = cv.width = cv.height = Math.round(Math.min(760, 760 * Math.min(innerWidth / 1920, innerHeight / 1080) * (devicePixelRatio || 1)));
    Sketch.paint(c, size, []);
    const art = k.art, total = art.reduce((n, s) => n + s.p.length / 2, 0), ms = Math.min(5200, 1200 + total * 6);
    let i = 0, from = 0, drawn = 0, t0 = 0;
    cancelAnimationFrame(raf);
    const go = (t) => {
      if (!t0) t0 = t + 700;
      let want = Math.min(total, Math.max(0, (t - t0) / ms) * total);
      while (i < art.length && drawn < want) {
        const n = art[i].p.length / 2, to = Math.min(n, from + Math.max(1, Math.ceil(want - drawn)));
        Sketch.stroke(c, size, art[i], from, to); drawn += to - from; from = to;
        if (from >= n) { i++; from = 0; }
      }
      if (i < art.length) raf = requestAnimationFrame(go);
    };
    raf = requestAnimationFrame(go);
  }
  const others = () => S.players.filter((p) => p.connected && p.id !== S.sketch.artist.id);
  function titles() {
    $('.sk-side').innerHTML = `<h2>What on earth is it?</h2><p>Make up a title that sounds real.<br>Fool somebody and you score!</p><div class="sk-chips">${others().map((p) => chip(p)).join('')}</div>`;
  }
  function options() {
    const o = S.sketch.options, many = o.length > 5;
    $('.sk-side').innerHTML = `<h2>Which title is real?</h2><div class="sk-opts ${many ? 'many' : ''}">${o.map((x, i) => `<div class="sk-opt" data-o="${i}" style="animation-delay:${.15 + i * .12}s"><b>${esc(x.text)}</b><span></span></div>`).join('')}</div><div class="sk-chips small">${others().map((p) => chip(p)).join('')}</div>`;
    squeeze();
  }
  // Lots of players means lots of titles: make them just small enough to fit above the names.
  function squeeze() {
    const o = $('.sk-opts'); if (!o) return;
    const room = $('.sk-side').clientHeight - o.offsetTop - $('.sk-side .sk-chips').offsetHeight - 24;
    for (let f = parseFloat(getComputedStyle(o.firstElementChild).fontSize); f > 25 && o.offsetHeight > room;) o.style.setProperty('--f', --f + 'px');
  }
  const voters = (o) => { const l = o.voters.map(who).filter(Boolean), names = l.length < 3 && S.sketch.options.length < 6; return l.map((p) => `<i>${esc(p.avatar)}</i>`).join('') + (names ? esc(l.map((p) => p.name).join(' and ')) + ' ' : ''); };
  function expose(i, real) {
    const o = S.sketch.options[i], e = $(`[data-o="${i}"]`); if (!e || !o || e.classList.contains('out')) return;
    e.classList.add('out', real ? 'real' : 'fib');
    e.querySelector('span').innerHTML = `${o.voters.length ? voters(o) : ''}<em>${real ? (o.voters.length ? 'got it!' : 'Nobody got it') : `${o.voters.length ? 'fell for ' : ''}${esc(o.by === 'the elves' ? 'the elves' : o.by)}${o.voters.length ? '’s fib' : ''}`}</em>`; squeeze();
  }
  function fibs() {
    if (!$('.sk-opt')) options();
    $('.sk-side h2').textContent = 'Who fell for it?'; $('.sk-side .sk-chips').innerHTML = '';
    S.sketch.order.forEach((i, n) => later(() => expose(i, false), 500 + n * 2000));
  }
  function truth() {
    if (!$('.sk-opt')) options();
    const o = S.sketch.options, g = S.sketch.gains, at = o.findIndex((x) => x.real);
    $('.sk-side h2').textContent = 'The real title is…';
    o.forEach((x, i) => { if (i !== at && (x.voters.length || o.length < 6)) expose(i, false); }); squeeze();
    later(() => {
      expose(at, true); $('.sk-opts').classList.add('told'); $('.sk-frame').classList.add('told');
      Look.Confetti.burst({ x: .72, y: .4, count: innerWidth > 1000 && !document.body.classList.contains('tv') ? 120 : 50 });
      const won = S.players.filter((p) => g[p.id]).sort((a, b) => g[b.id] - g[a.id]).slice(0, 5);
      $('.sk-side .sk-chips').innerHTML = won.map((p) => `<span class="sk-chip gain"><i>${esc(p.avatar)}</i>${esc(p.name)} <b>+${g[p.id].toLocaleString()}</b></span>`).join(''); squeeze();
    }, 700);
  }
  return { show, hide };
})();
