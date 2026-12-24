// Characters on the phones: the villagers pop up now and then, say something, and jump when they're tapped.
// Everyone tapped goes in this phone's album. An elf also runs from phone to phone (the server decides whose): catch him quickly!
// They keep out of the way while someone is choosing an answer.
window.Pals = (() => {
  const FILES = ['village-folk', 'village-town', 'village-cast', 'village-crowd'];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let api = null, box = null, ready = false, loading = false, S = null, timer = null, now = null, elf = null, key = '', lastWho = '', saidHint = false, busyPainting = 0;
  const pick = (a) => a[Math.floor(Math.random() * a.length)], rand = (a, b) => a + Math.random() * (b - a);
  const met = () => api.store.get('met', []);
  const names = () => Crowd.cast.map((c) => c.n);
  const allowed = () => ready && api.on() && S && S.look.pals !== false && !document.hidden && !document.querySelector('.modal-back') && !S.paused;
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
        Crowd.init({ front: box }, { tv: false, ctx: () => ({ names: S ? [S.you.name] : [] }) }).then(() => { Crowd.size(1); ready = true; album(); plan(); });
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
  const W = () => innerWidth, H = () => innerHeight;
  const place = (b, x, y, r = 0) => { b.x = x; b.y = y; return `translate(${x}px,${y}px) rotate(${r}deg)`; };
  function arrive(b, how) {
    const big = b.s.ch, w = b.s.cw;
    if (how === 'walk') { // strolls in along the bottom, has a word, strolls off
      const d = pick([1, -1]), x = rand(.3, .7) * W();
      b.at(d > 0 ? -w / 2 : W() + w / 2, H() + 2);
      b.leave = () => b.to(d > 0 ? W() + w : -w, b.end, 1.3);
      b.to(x, () => hello(b), 1.2);
      return;
    }
    let x, a, z, r = 0;
    if (how === 'side') { // leans in from the edge
      const d = pick([1, -1]); r = d * 42; const y = rand(.62, .8) * H(); b.face(d);
      a = place(b, d > 0 ? -big * .75 : W() + big * .75, y + big * .3, r); z = place(b, d > 0 ? -big * .12 : W() + big * .12, y, r);
    } else { // pops up from the bottom
      x = (S.phase === 'reveal' ? rand(.76, .86) : rand(.2, .8)) * W();  b.face(pick([1, -1])); a = place(b, x, H() + big + 10); z = place(b, x, H() + big * .22);
    }
    b.lean = r;
    b.clip('stand');
    b.move([{ transform: a }, { transform: z }], 420, { easing: 'cubic-bezier(.2,1.5,.4,1)' }).onfinish = () => hello(b);
    b.leave = () => { b.move([{ transform: z }, { transform: a }], 300, { easing: 'cubic-bezier(.6,-.3,.8,.5)' }).onfinish = () => b.end(); };
  }
  function hello(b) {
    if (b.gone) return;
    b.clip(S.phase === 'reveal' && S.you.correct ? 'cheer' : 'wave');
    if (b.text && !(['reading', 'answering'].includes(S.phase) && !S.you.answered)) speak(b, b.text); // (just a wave while people are reading the answers)
    b.wait(1500, function () { if (!b.tapped) b.clip('stand'); });
    b.wait(b.stay, function () { if (!b.tapped) go(b); });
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
  function go(b) { if (b.going || b.gone) return; b.going = true; if (b.note) { b.note.remove(); b.note = null; } b.leave(); }
  function away(b) { if (b && !b.gone) { if (b.note) b.note.remove(); b.end(); } }

  function show(name, o = {}) {
    if (busyPainting && Date.now() - busyPainting < 4000) return;
    busyPainting = Date.now();
    const at = key, k = Math.min(2, Math.max(1.35, W() / 235));
    Crowd.actor(name, k, box, (b, p) => {
      busyPainting = 0;
      if (at !== key || !allowed() || choosing() || (elf && !o.elf) || now) return b.end();
      now = b; const end = b.end; b.end = function () { if (b.note) b.note.remove(); if (now === b) now = null; if (elf === b) elf = null; end.call(b); };
      b.name = name; b.stay = o.stay || 3000; b.text = o.text || line(p);
      b.win.addEventListener('pointerdown', (e) => { e.preventDefault(); o.tap ? o.tap(b) : tap(b); });
      if (o.elf) { elf = b; b.el.classList.add('pal-elf'); }
      arrive(b, o.how || pick(typing() ? ['side'] : ['pop', 'pop', 'side', 'walk']));
    });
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
  function tap(b) {
    if (b.going || b.gone) return;
    api.buzz(25); sparkle(b);
    if (b.tapped) return speak(b, pick(YELP));
    b.tapped = true;
    if (b.travel && b.travel.playState === 'running') { const r = b.el.getBoundingClientRect(); b.at(r.left, r.top); b.travel.onfinish = null; b.travel.cancel(); }
    b.clip('cheer');
    const have = met(), isNew = !have.includes(b.name);
    if (isNew) { have.push(b.name); api.store.set('met', have); album(); }
    speak(b, isNew ? `${/^The /.test(b.name) ? "We're the" + b.name.slice(3) : / and /.test(b.name) ? `We're ${b.name}` : `I'm ${b.name}`}! Friend ${have.length} of ${names().length}` : pick(YELP));
    b.wait(1900, () => go(b));
  }

  // ---------------------------------------------------------------- the runaway elf
  function chase(fx) {
    if (!allowed() || choosing()) return;
    if (now) away(now); busyPainting = 0;
    let done = false;
    show('Pip the elf', { elf: true, how: pick(['pop', 'side']), stay: Math.max(1200, fx.ms - 700), text: pick(["Can't catch me!", 'Quick, tap me!', 'Catch me if you can!']), tap: (b) => {
      if (done || b.gone) return; done = true;
      b.tapped = true; b.clip('cheer'); sparkle(b, 24); api.buzz([40, 40, 80]);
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
    const l = names().filter((n) => n !== lastWho && n !== 'Pip the elf'), fresh = l.filter((n) => !met().includes(n));
    return (lastWho = pick(fresh.length && Math.random() < .65 ? fresh : l));
  }
  function plan() {
    clearTimeout(timer);
    if (!ready || !S) return;
    const y = S.you, open = choosing(); let wait = 0, odds = 1;
    if (S.phase === 'lobby') wait = rand(5000, 13000);
    else if (S.phase === 'reading' || S.phase === 'answering') { if (y.answered) { wait = 500; odds = .6; } else if (!open) { wait = 500; odds = .4; } else return; }
    else if (S.phase === 'reveal') { wait = 900; odds = .6; }
    else if (S.phase === 'scores') wait = 1800;
    else if (S.phase === 'final') wait = rand(6000, 9000);
    else return;
    const again = ['lobby', 'final'].includes(S.phase);
    if (Math.random() > odds) return;
    timer = setTimeout(() => {
      if (allowed() && !choosing() && !now && !elf) show(someone(), { stay: S.phase === 'reading' && !y.answered ? 2200 : 3000 });
      if (again) { clearTimeout(timer); timer = setTimeout(plan, 9000); }
    }, wait);
  }
  function state(s) {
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
    const have = met(), all = names(); let n = have.filter((x) => all.includes(x)).length;
    el.innerHTML = `<h3>📖 Friends you've met: ${n} of ${all.length}</h3><p class="muted">${n === all.length ? 'You know the whole village!' : 'Tap anyone who pops up to add them.'}</p><div class="faces">${all.map((x) => `<div class="${have.includes(x) ? '' : 'no'}"><img alt="" data-n="${x}"><small>${have.includes(x) ? x : '?'}</small></div>`).join('')}</div>`;
    el.classList.remove('hidden');
    // Seventy portraits at once is a lot for an old phone, so each is drawn as it's about to be scrolled into view.
    if (eyes) eyes.disconnect();
    const imgs = [...el.querySelectorAll('img')], fill = (i) => { i.src = pic(i.dataset.n); };
    if (!window.IntersectionObserver) return imgs.forEach((i, k) => setTimeout(fill, k * 40, i));
    eyes = new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) { eyes.unobserve(e.target); fill(e.target); } }), { rootMargin: '200px' }); imgs.forEach((i) => eyes.observe(i));
  }
  let eyes = null; const pics = {}; const pic = (n) => pics[n] || (pics[n] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(Crowd.portrait(n).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')));

  return { init: (a) => { api = a; }, state, album, fx: (f) => { if (f.type === 'elf') chase(f); }, stop: () => { clearTimeout(timer); away(now); S = null; key = ''; }, now: (n, o) => show(n, o) };
})();
