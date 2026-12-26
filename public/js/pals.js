// Characters on the phones: the villagers pop up now and then, say something, and jump when they're tapped.
// Everyone tapped goes in this phone's album. An elf also runs from phone to phone (the server decides whose): catch him quickly!
// They're quick, and they cheat: they peek, duck, turn up on the other side and hop out of the way. But whoever it is, they always stay put
// long enough for a fair try (STAY). Now and then there's a golden one. They keep out of the way while someone is choosing an answer.
window.Pals = (() => {
  const FILES = ['village-folk', 'village-town', 'village-cast', 'village-crowd'];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let api = null, box = null, ready = false, loading = false, S = null, timer = null, now = null, elf = null, key = '', lastWho = '', saidHint = false, busyPainting = 0;
  const pick = (a) => a[Math.floor(Math.random() * a.length)], rand = (a, b) => a + Math.random() * (b - a);
  const met = () => api.store.get('met', []), golds = () => api.store.get('golds', []);
  const STAY = 540; // nobody's ever fully in view for less than this (ms)
  const names = () => Crowd.cast.map((c) => c.n);
  const allowed = () => ready && api.on() && S && S.look.pals !== false && !document.hidden && !document.querySelector('.modal-back,.hm-over,.hm-splat,.hm-magic') && !S.paused;
  const choosing = () => S && ['reading', 'answering'].includes(S.phase) && !S.you.answered && S.canAnswer;
  const typing = () => document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);

  function load() {
    if (loading || calm) return;
    loading = true;
    for (const f of ['village-crowd', 'pals']) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `/css/${f}.css`; document.head.append(l); }
    box = document.createElement('div'); box.id = 'pals'; document.body.append(box);
    let left = FILES.length;
    for (const f of FILES) {
      const s = document.createElement('script'); s.src = `/js/${f}.js`; s.async = false;
      s.onload = () => {
        if (--left) return;
        Crowd.init({ front: box }, { tv: false, ctx: () => ({ names: S ? [S.you.name] : [] }) }).then(() => { Crowd.size(1); ready = true; album(); plan(); setTimeout(() => { const e = elfName(); if (e && !now) Crowd.actor(e, size(), box, (b) => b.end()); }, 2500); }); // (the elf's painted ready: he can't wait)
      };
      document.head.append(s);
    }
  }

  // What they say depends on how it's going. Never anything that gives the answer away.
  function line(p) {
    const y = S.you, n = y.name;
    const own = () => { const l = pick(p.say); return typeof l === 'function' ? l() : l; };
    if (S.phase === 'reading' || S.phase === 'answering') return y.answered ? pick(['Locked in!', "No going back now.", 'Ooh, are you sure?', 'Very confident.', 'I had no idea either.', `Steady hands, ${n}.`, own()]) : pick(['Listen carefully…', 'Oh, I love this one.', 'Ready, thumbs?', own()]);
    if (S.phase === 'reveal') {
      if (y.answer == null) return pick(['Wakey wakey!', 'Did you nod off?', 'Too many mince pies?', 'Quicker next time!']);
      if (y.correct) return y.streak >= 3 ? pick([`${y.streak} in a row! Stop showing off.`, `You're on fire, ${n}!`, 'Is there anything you don’t know?']) : pick(['Get in!', `Clever clogs, ${n}!`, 'I knew you knew.', 'High five!', "That's how it's done."]);
      return pick(['Unlucky!', 'I thought it was that too.', 'Blame the sherry.', "We'll say no more about it.", 'So close. Sort of.', `Chin up, ${n}.`]);
    }
    if (S.phase === 'scores' || S.phase === 'final') {
      if (S.playerCount > 1 && y.rank === 1) return S.phase === 'final' ? pick(['Champion!', `Three cheers for ${n}!`]) : pick(["Top of the table! Don't look down.", `${n} is winning! Who knew?`]);
      if (S.playerCount > 2 && y.rank === S.playerCount) return S.phase === 'final' ? pick(['It’s the taking part, honestly.', 'Best loser in the village!']) : pick(['Plenty of time yet!', 'Saving yourself for the end?', 'I still believe in you.']);
      return S.phase === 'final' ? pick(['Well played!', 'Again! Again!', `Good game, ${n}!`]) : own();
    }
    return own();
  }

  // ---------------------------------------------------------------- ways to arrive
  const size = () => Math.min(2, Math.max(1.35, W() / 235)), elfName = () => names().find((n) => n === 'Pip the elf') || names().find((n) => / the elf$/.test(n));
  const W = () => innerWidth, H = () => innerHeight;
  // Where they can stand: up from the bottom, or leaning in from an edge. a: hidden, p: just a hat showing, z: there they are.
  function spot(b, how, near) {
    const big = b.s.ch;
    if (how === 'side') {
      const d = near || pick([1, -1]), r = d * 42, y = rand(.6, .8) * H(), at = (k, up) => [d > 0 ? -big * k : W() + big * k, y + big * up, r];
      return { how, d, face: d, a: at(.75, .3), p: at(.42, .14), z: at(.12, 0) };
    }
    const x = (S.phase === 'reveal' ? rand(.76, .86) : near ? (near > 0 ? rand(.16, .36) : rand(.64, .84)) : rand(.2, .8)) * W();
    return { how, d: x < W() / 2 ? 1 : -1, face: pick([1, -1]), a: [x, H() + big + 10, 0], p: [x, H() + big * .66, 0], z: [x, H() + big * .22, 0] };
  }
  const css = ([x, y, r]) => `translate(${x}px,${y}px) rotate(${r}deg)`;
  // Every move belongs to a turn: a tap that makes them hop off starts a new turn, and whatever they'd planned before is forgotten.
  function glide(b, from, to, ms, easing, then) { const n = b.turn; b.x = to[0]; b.y = to[1]; b.move([{ transform: css(from) }, { transform: css(to) }], ms, { easing }).onfinish = () => { if (!b.gone && b.turn === n) then(); }; }
  const after = (b, ms, f) => { const n = b.turn; b.wait(ms, () => { if (b.turn === n && !b.tapped && !b.going) f(); }); };
  const OUT = 'cubic-bezier(.2,1.5,.4,1)', IN = 'cubic-bezier(.6,-.3,.8,.5)';
  function stand(b, s) { // up they pop: fair game from here
    b.spot = s; b.lean = s.a[2]; b.face(s.face); b.clip('stand');
    b.leave = () => glide(b, s.z, s.a, 200, IN, () => b.end());
    glide(b, s.a, s.z, 230, OUT, () => hello(b));
  }
  function peek(b, s, then) { // only a hat... and gone again
    b.spot = s; b.face(s.face); b.clip('stand'); b.leave = () => glide(b, s.p, s.a, 140, 'ease-in', () => b.end());
    glide(b, s.a, s.p, 190, 'ease-out', () => after(b, rand(170, 420), () => glide(b, s.p, s.a, 150, 'ease-in', () => after(b, rand(120, 380), then))));
  }
  function sprint(b, d, x) { // the length of the screen, flat out (slow enough on a narrow one to be in full view a good second)
    const w = b.s.cw, v = Math.min(x == null ? 1e4 : (d > 0 ? W() - x : x) / 1.05, Math.max(60, (W() - w * .7) / rand(.85, 1.2))), k = Math.max(.3, v / (b.s.loops.walk && b.s.loops.walk.v || v)); b.spot = null;
    b.at(x == null ? (d > 0 ? -w / 2 : W() + w / 2) : x, H() + 2); b.dash = d; b.leave = () => {}; // (they're leaving as it is)
    b.to(d > 0 ? W() + w * .6 : -w * .6, b.end, k); if (b.flick) b.flick.playbackRate = Math.min(2.4, k); if (b.text && x == null) b.wait(350, () => { if (!b.tapped) speak(b, b.text); });
  }
  function arrive(b, how) {
    if (how === 'walk') return sprint(b, pick([1, -1]));
    const s = spot(b, how);
    if (how === 'peek') return peek(b, spot(b, 'pop'), () => stand(b, spot(b, 'pop')));
    if (how === 'fake') { const e = pick([1, -1]); return peek(b, spot(b, pick(['side', 'pop']), e), () => stand(b, spot(b, typing() ? 'side' : pick(['side', 'pop']), -e))); }
    stand(b, s);
  }
  function hello(b) {
    if (b.gone) return;
    b.clip(S.phase === 'reveal' && S.you.correct ? 'cheer' : 'wave');
    if (b.text && !(['reading', 'answering'].includes(S.phase) && !S.you.answered)) { speak(b, b.text); b.text = ''; } // (just a wave while people are reading the answers)
    after(b, b.stay, () => go(b));
  }
  // The bubble stays upright and on the screen, whichever way they're leaning.
  function speak(b, text) {
    if (b.note) b.note.remove();
    const d = b.note = document.createElement('div'); d.className = 'cw-say'; d.textContent = text; box.append(d);
    const r = b.win.getBoundingClientRect(), half = d.offsetWidth / 2 + 8, mid = r.left + r.width / 2, x = Math.max(half, Math.min(W() - half, mid));
    let y = r.top - d.offsetHeight + 4; const good = S.phase === 'reveal' && document.querySelector('.answers.result .right'), g = good && good.getBoundingClientRect();
    if (g && y < g.bottom && y + d.offsetHeight > g.top) y = g.top - d.offsetHeight - 14; // (not on top of the right answer)
    d.style.left = x + 'px'; d.style.top = Math.max(60, y) + 'px'; d.style.setProperty('--tail', `clamp(18px, calc(50% + ${mid - x}px), calc(100% - 18px))`);
    d.animate([{ opacity: 0, transform: 'translateX(-50%) scale(.6)' }, { opacity: 1, transform: 'translateX(-50%) scale(1)' }], { duration: 180, easing: 'ease-out' });
  }
  // Off they go; what they were saying hangs about a moment longer, so it can be read.
  function go(b) { if (b.going || b.gone) return; b.going = true; const n = b.note; b.note = null; if (n) { if (b.tapped) n.remove(); else setTimeout(() => n.remove(), 1100); } if (b.dash && b.tapped) sprint2(b); else b.leave(); }
  const sprint2 = (b) => b.to(b.dash > 0 ? W() + b.s.cw : -b.s.cw, b.end, 1.6);
  function away(b) { if (b && !b.gone) { if (b.note) b.note.remove(); b.end(); } }

  function show(name, o = {}) {
    if (busyPainting && Date.now() - busyPainting < 4000) return;
    busyPainting = Date.now();
    const at = key, k = size();
    Crowd.actor(name, k, box, (b, p) => {
      busyPainting = 0;
      if (at !== key || !allowed() || choosing() || (elf && !o.elf) || now) return b.end();
      now = b; const end = b.end; b.end = function () { if (b.note) b.note.remove(); if (now === b) now = null; if (elf === b) elf = null; end.call(b); };
      const deal = o.elf ? {} : luck(name);
      b.name = name; b.p = p; b.turn = 0; b.gold = deal.gold; b.dodges = o.dodges ?? (o.elf ? 0 : deal.dodges); b.stay = o.stay || deal.stay; b.text = o.text ?? deal.text;
      // a bigger target than the picture, for small thumbs
      const w = b.s, m = 26, half = Math.max(-w.x, w.cw + w.x) * b.r + m, pad = document.createElement('div'); pad.className = 'pal-pad'; pad.style.cssText = `left:${-half}px;top:${w.y * b.r - m}px;width:${half * 2}px;height:${w.ch * b.r + m * 2}px`; b.el.append(pad);
      b.el.addEventListener('pointerdown', (e) => { e.preventDefault(); o.tap ? o.tap(b) : tap(b); });
      if (o.elf) { elf = b; b.el.classList.add('pal-elf'); }
      if (b.gold) { b.el.classList.add('pal-gold'); b.win.insertAdjacentHTML('afterend', [[-.25, .9], [.2, .72], [-.05, .45], [.28, .3], [-.3, .5]].map(([x, y], i) => `<i style="left:${(x * w.cw).toFixed(0)}px;top:${(-y * w.ch).toFixed(0)}px;animation-delay:-${i * .23}s">✦</i>`).join('')); }
      if (o.enter) o.enter(b); else arrive(b, o.how || pick(typing() ? ['side'] : b.gold ? ['pop', 'side', 'fake'] : ['pop', 'side', 'peek', 'peek', 'fake', 'fake', 'walk']));
    });
  }

  // How hard this one is. Most are common; some are rare, and hop off twice; about 1 in 25 is golden, and gone in a flash.
  function luck(name) {
    const r = Math.random(), gold = ['lobby', 'scores', 'reveal'].includes(S.phase) && r < .04, rare = !gold && r > .82;
    return { gold, dodges: calm || gold ? 0 : rare ? 2 : Math.random() < .45 ? 1 : 0, stay: gold ? STAY : rand(STAY, 960), text: S.phase === 'lobby' ? pick(['', '', '', 'Can’t catch me!', 'Coo-ee!', 'Too quick for you!', 'Over here!']) : S.phase === 'reveal' || S.phase === 'final' || S.phase === 'scores' ? line(Crowd.cast.find((c) => c.n === name)) : '' };
  }

  // ---------------------------------------------------------------- tapping them
  function sparkle(b, n = 14) {
    const r = b.win.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height * .45;
    for (let i = 0; i < n; i++) {
      const f = document.createElement('i'), a = i / n * 6.28 + Math.random() * .4, d = rand(60, 130); f.className = 'pal-flake'; f.style.cssText = `left:${x}px;top:${y}px;background:${pick(['#fff', '#ffcf6b', '#bfe6ff'])}`; box.append(f);
      f.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 40}px) scale(.3)`, opacity: 0 }], { duration: rand(500, 800), easing: 'ease-out' }).onfinish = () => f.remove();
    }
  }
  const YELP = ['Oi! That tickles!', 'Hee hee!', 'Mind the hair!', 'Do that again!', 'Boop yourself!', 'Watch it, butterfingers!'];
  const MISSED = ['Too slow!', 'Nice try!', 'Missed me!', 'Over here now!', 'Nearly!', 'Butterfingers!'];
  // Not so fast: they hop away and pop up somewhere else, a little longer each time so it's still a fair catch.
  function dodge(b) {
    b.dodges--; b.turn++; b.hopped = Date.now(); api.buzz(12); if (b.note) { b.note.remove(); b.note = null; }
    const s = b.spot, r = b.win.getBoundingClientRect(); shout(pick(MISSED), r.left + r.width / 2, Math.min(r.top + r.height * .3, H() - 90));
    if (b.travel) { b.travel.onfinish = null; }
    if (b.dash) { const e = b.el.getBoundingClientRect(), x = e.left; b.travel.cancel(); return sprint(b, x < W() / 2 ? 1 : -1, x); } // off again, whichever way is longer (so there's still time to catch them)
    b.stay = Math.max(b.stay, 1000); const e = getComputedStyle(b.el).transform, n = b.turn; b.move([{ transform: e }, { transform: css(s.a) }], 150, { easing: 'ease-in' }).onfinish = () => { if (b.gone || b.turn !== n) return; after(b, rand(160, 420), () => stand(b, spot(b, typing() ? 'side' : pick(['pop', 'side']), -s.d))); };
  }
  function shout(text, x, y) {
    const d = document.createElement('div'); d.className = 'pal-miss'; d.textContent = text; box.append(d); d.style.left = Math.max(104, Math.min(W() - 104, x)) + 'px'; d.style.top = Math.max(80, y) + 'px';
    d.animate([{ opacity: 0, transform: 'translate(-50%,0) scale(.5) rotate(-6deg)' }, { opacity: 1, transform: 'translate(-50%,-20px) scale(1.1) rotate(-6deg)', offset: .2 }, { opacity: 1, transform: 'translate(-50%,-34px) scale(1) rotate(-6deg)', offset: .75 }, { opacity: 0, transform: 'translate(-50%,-60px) scale(.9) rotate(-6deg)' }], { duration: 1100, fill: 'both' }).onfinish = () => d.remove();
  }
  const nameOf = (n) => (/^The /.test(n) ? "We're the" + n.slice(3) : / and /.test(n) ? `We're ${n}` : `I'm ${n}`);
  function tap(b) {
    if (b.gone) return;
    if (b.tapped) { if (!b.going) { api.buzz(15); sparkle(b, 6); speak(b, pick(YELP)); } return; }
    if ((b.going && !b.spot) || Date.now() - (b.hopped || 0) < 280) return; // (one quick double tap isn't two tries)
    if (b.dodges > 0 && !b.going) return dodge(b);
    b.tapped = true; b.turn++; b.going = false; api.buzz(25); sparkle(b);
    if (b.travel) { b.travel.onfinish = null; if (b.dash) { const r = b.el.getBoundingClientRect(); b.at(r.left, r.top); b.travel.cancel(); } else { const z = b.spot.z, e = getComputedStyle(b.el).transform; b.move([{ transform: e }, { transform: css(z) }], 160, { easing: 'ease-out' }); b.leave = () => glide(b, z, b.spot.a, 260, IN, () => b.end()); } }
    b.clip('cheer'); if (b.gold) return caughtGold(b);
    const have = met(), isNew = !have.includes(b.name), own = line(b.p);
    if (isNew) { have.push(b.name); api.store.set('met', have); album(); const all = names(); speak(b, `${nameOf(b.name)}! Friend ${have.filter((n) => all.includes(n)).length} of ${all.length}`); b.wait(1900, () => speak(b, own)); } else speak(b, own);
    b.wait(isNew ? 4300 : 2600, () => go(b));
  }
  function caughtGold(b) {
    const have = met(), g = golds(); if (!have.includes(b.name)) { have.push(b.name); api.store.set('met', have); } if (!g.includes(b.name)) { g.push(b.name); api.store.set('golds', g); } album();
    api.emit('player:gold', { who: b.name }, () => {}); api.buzz([40, 40, 40, 40, 160]); sparkle(b, 26); Look.Confetti.burst({ x: .5, y: .6, count: 130 });
    speak(b, `Golden ${b.name}! You found me! ⭐`); shout('GOLDEN! ⭐', W() / 2, H() * .3); b.wait(3400, () => go(b));
  }

  // ---------------------------------------------------------------- the runaway elf
  function chase(fx) {
    if (!allowed() || choosing()) return;
    if (now) away(now); busyPainting = 0;
    let done = false;
    const t0 = Date.now(), e = elfName(); if (!e) return;
    show(e, { elf: true, text: pick(["Can't catch me!", 'Quick, tap me!', 'Catch me if you can!']), stay: 1, enter: (b) => {
      // One feint (a hat on the wrong side), then he's there for as long as the server allows. If painting him took a while, no feint.
      const e = pick([1, -1]), real = () => { b.stay = Math.max(STAY, fx.ms - (Date.now() - t0) - 230); stand(b, spot(b, typing() ? 'side' : pick(['pop', 'side']), -e)); };
      if (Date.now() - t0 > 500 || typing()) return real();
      const s = spot(b, 'side', e); b.spot = s; b.face(s.face); b.clip('stand'); b.leave = () => b.end(); glide(b, s.a, s.p, 150, 'ease-out', () => after(b, 160, () => glide(b, s.p, s.a, 120, 'ease-in', real)));
    }, tap: (b) => {
      if (done || b.gone) return; done = true;
      b.tapped = true; b.turn++; b.going = false; if (b.travel) { b.travel.onfinish = null; const z = b.spot.z; b.move([{ transform: getComputedStyle(b.el).transform }, { transform: css(z) }], 140, { easing: 'ease-out' }); b.leave = () => glide(b, z, b.spot.a, 260, IN, () => b.end()); }
      b.clip('cheer'); sparkle(b, 24); api.buzz([40, 40, 80]);
      const have = met(); if (!have.includes(b.name)) { have.push(b.name); api.store.set('met', have); album(); }
      api.emit('player:elf', { id: fx.id }, (r) => {
        speak(b, r && r.ok ? (r.catches > 1 ? `Got me again! That's ${r.catches}!` : 'You caught me!') : 'Too late! Nearly!');
        b.wait(1700, () => go(b));
      });
    } });
    if (!saidHint) { saidHint = true; const h = document.createElement('div'); h.className = 'pal-hint'; h.textContent = '🧝 Catch the elf!'; document.body.append(h); setTimeout(() => h.remove(), 2200); }
    api.buzz([20, 60, 20]);
  }

  // ---------------------------------------------------------------- when they come
  function someone() {
    const l = names().filter((n) => n !== lastWho && n !== elfName()), fresh = l.filter((n) => !met().includes(n));
    return (lastWho = pick(fresh.length && Math.random() < .85 ? fresh : l));
  }
  function plan() {
    clearTimeout(timer);
    if (!ready || !S) return;
    const y = S.you, open = choosing(); let wait = 0, odds = 1;
    if (S.phase === 'lobby') wait = rand(14000, 30000);
    else if (S.phase === 'reading' || S.phase === 'answering') { if (y.answered) { wait = 700; odds = .28; } else if (!open) { wait = 500; odds = .16; } else return; }
    else if (S.phase === 'reveal') { wait = 900; odds = .28; }
    else if (S.phase === 'scores') { wait = 1800; odds = .5; }
    else if (S.phase === 'final') wait = rand(14000, 24000);
    else return;
    const again = ['lobby', 'final'].includes(S.phase);
    if (Math.random() > odds) return;
    timer = setTimeout(() => {
      if (allowed() && !choosing() && !now && !elf) show(someone());
      if (again) { clearTimeout(timer); timer = setTimeout(plan, 4000); }
    }, wait);
  }
  // "Reset everyone's friends" on the TV: every phone empties its own album, even one that was away at the time.
  function fresh(when) {
    if (!when || api.store.get('metReset', 0) === when) return;
    api.store.set('metReset', when); api.store.set('met', []); api.store.set('golds', []); album();
  }
  function state(s) {
    fresh(s.look.palsReset);
    S = s;
    if (!loading) { if (api.on() && s.look.pals !== false) setTimeout(load, 1200); return; }
    const k = [s.phase, s.question && s.question.index, s.you.answered].join(':');
    if (choosing() || s.paused || s.look.pals === false || !api.on()) { away(now); }
    if (k === key) return;
    const was = key; key = k;
    if (now && !(elf && ['lobby', 'reveal', 'scores'].includes(s.phase))) { if (choosing()) away(now); else if (!now.tapped) go(now); }
    plan();
  }

  // ---------------------------------------------------------------- the album
  function album(into) {
    if (into) album.el = into;
    const el = album.el; if (!el || !el.isConnected || !ready || !api.on() || !S || S.look.pals === false) return;
    const have = met(), all = names(), gold = golds().filter((x) => all.includes(x)); let n = have.filter((x) => all.includes(x)).length;
    el.innerHTML = `<h3>📖 Friends you've met: ${n} of ${all.length}</h3><p class="muted">${n === all.length ? 'You know the whole village!' : `${all.length - n} still hiding. They’re quick: tap one when they pop up!`}${gold.length ? `<br>⭐ ${gold.length} golden ${gold.length === 1 ? 'one' : 'ones'} caught` : n ? '<br>Once in a while there’s a golden one…' : ''}</p><div class="faces">${all.map((x) => `<div class="${have.includes(x) ? '' : 'no'}${gold.includes(x) ? ' gold' : ''}"><img alt="" data-n="${x}"><small>${have.includes(x) ? x : '?'}</small></div>`).join('')}</div>`;
    el.classList.remove('hidden');
    // Seventy portraits at once is a lot for an old phone, so each is drawn as it's about to be scrolled into view.
    if (eyes) eyes.disconnect();
    const imgs = [...el.querySelectorAll('img')], fill = (i) => { i.src = pic(i.dataset.n); };
    if (!window.IntersectionObserver) return imgs.forEach((i, k) => setTimeout(fill, k * 40, i));
    eyes = new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) { eyes.unobserve(e.target); fill(e.target); } }), { rootMargin: '200px' }); imgs.forEach((i) => eyes.observe(i));
  }
  let eyes = null; const pics = {}; const pic = (n) => pics[n] || (pics[n] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(Crowd.portrait(n).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')));

  return { init: (a) => { api = a; }, state, album, fx: (f) => { if (f.type === 'elf') chase(f); }, stop: () => { clearTimeout(timer); away(now); S = null; key = ''; }, now: (n, o) => show(n || someone(), o) };
})();
