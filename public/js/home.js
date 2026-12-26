// The village on your phone: your own house in the lobby (and everything you can do to it), mischief for the TV, the magic bell and the post.
// Only for the Christmas village design; the Classic lobby never comes here. house.js draws the houses, the server decides what's allowed.
// Home.lobby(view) builds it once; after that Home.state(s) only changes what's different, so nobody loses their place when a cousin joins.
window.Home = (() => {
  const { esc } = Look;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pick = (a) => a[Math.floor(Math.random() * a.length)], rand = (a, b) => a + Math.random() * (b - a);
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const make = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const toast = (m, ms) => { document.querySelectorAll('.toast').forEach((x) => x.remove()); Look.toast(m, ms); }; // (one at a time)
  const POSTS = ['lobby', 'scores', 'final'];
  let api = null, S = null, root = null, bar = null, clock = 0;
  let design = '', undo = [], room = 'house', part = House.PARTS[0].k;
  const $ = (q) => root && root.querySelector(q), $$ = (q) => (root ? [...root.querySelectorAll(q)] : []);
  const at = (k) => House.PARTS.findIndex((p) => p.k === k), val = (k, d = design) => House.parse(d)[at(k)];
  const others = () => (S && S.others) || [];
  const text = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };

  // ---------------------------------------------------------------- pictures
  const svg = (box, s, c = '') => `<svg class="${c}" viewBox="${box}" aria-hidden="true">${s}</svg>`;
  const SKY = svg('0 0 400 300', `<g fill="#fff4df">${[[22, 40, 1.6], [58, 92, 1.2], [96, 26, 1.8], [140, 64, 1.1], [176, 20, 1.4], [214, 80, 1.2], [246, 34, 1.7], [288, 96, 1.3], [372, 118, 1.5], [388, 40, 1.2], [34, 140, 1.1], [118, 122, 1.4], [330, 138, 1.1], [268, 146, 1]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
    <circle cx="312" cy="56" r="40" fill="#ffe9b0" opacity=".14"/><circle cx="312" cy="56" r="25" fill="#ffe9b0"/><g fill="#ecd08c"><circle cx="304" cy="50" r="5"/><circle cx="320" cy="64" r="3.500"/><circle cx="319" cy="46" r="2.500"/></g>
    <path d="M0 224q70-52 150-22t120-18 130 12v104H0z" fill="#3d3a86"/><path d="M0 252q90-38 190-14t210-16v78H0z" fill="#4c4899"/>
    ${[[16, 232, 1], [44, 240, .8], [86, 226, .7], [304, 226, .9], [340, 234, 1.1], [382, 226, .9], [262, 232, .6]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0-58l13 20h-6l11 17h-8l12 21h-44l12-21h-8l11-17h-6z" fill="#232a63"/><path d="M0-58l9 14q-9 5-18 0z" fill="#dfe3fa"/></g>`).join('')}`, 'hm-sky').replace('viewBox', 'preserveAspectRatio="xMidYMax slice" viewBox');
  const ENVELOPE = `<rect x="4" y="12" width="92" height="60" rx="6" fill="#fff4df"/><path d="M4 66L40 40h20l36 26v2q0 4-4 4H8q-4 0-4-4z" fill="#f3e2c0"/>`;
  const FLAP = '<path d="M4 16q0-4 5-4h82q5 0 5 4L54 47q-4 3-8 0z" fill="#ffe9c7" stroke="#d9c199" stroke-width="1.500"/>', SEAL = '<circle cx="50" cy="44" r="10" fill="#d8443f"/><path d="M50 37l2 5 5 .4-4 3.300 1.300 5-4.300-2.800-4.300 2.800 1.300-5-4-3.300 5-.4z" fill="#ffcf6b"/>';
  const envelope = (c = '') => `<div class="hm-env ${c}">${svg('0 0 100 76', ENVELOPE)}${svg('0 0 100 76', FLAP, 'flap')}${svg('0 0 100 76', SEAL, 'seal')}</div>`;
  const PILLAR = svg('0 0 60 92', '<path d="M8 88V26q0-14 22-14t22 14v62z" fill="#d8443f"/><path d="M36 12q16 2 16 14v62H40z" fill="#a8323a"/><rect x="4" y="84" width="52" height="8" rx="3" fill="#2b2140"/><rect x="15" y="30" width="30" height="7" rx="3" fill="#2b2140"/><rect x="17" y="44" width="26" height="20" rx="2" fill="#fff4df"/><path d="M21 50h18M21 55h18M21 60h11" stroke="#a8323a" stroke-width="2"/><path d="M4 24Q6 2 30 2t26 22q-8 6-14 0-8 7-14 0-10 7-24 0z" fill="#fff"/>');
  const BELL = svg('0 0 200 190', `<path d="M100 8q-9 0-9 10v12h18V18q0-10-9-10z" fill="#d99a2b"/><path d="M52 46Q60 24 100 24t48 22z" fill="#2f7a55"/><path d="M60 22Q80 12 100 32 120 12 140 22 150 40 134 48 114 50 100 34 86 50 66 48 50 40 60 22z" fill="#d8443f"/><circle cx="100" cy="34" r="9" fill="#a8323a"/>
    <circle cx="100" cy="166" r="17" fill="#d99a2b"/><path d="M100 40c42 0 52 34 54 66 1 22 8 30 20 40 6 6 4 14-6 14H32c-10 0-12-8-6-14 12-10 19-18 20-40 2-32 12-66 54-66z" fill="#ffcf6b"/><path d="M118 42c28 6 35 36 36 64 1 22 8 30 20 40 6 6 4 14-6 14h-42q26-50-8-118z" fill="#eeb04a"/><path d="M66 74q6-16 18-20" stroke="#fff4df" stroke-width="8" stroke-linecap="round" fill="none"/><path d="M36 146h128" stroke="#d99a2b" stroke-width="5" stroke-linecap="round"/>
    <g class="up"><circle cx="82" cy="98" r="6" fill="#2b2140"/><circle cx="118" cy="98" r="6" fill="#2b2140"/><circle cx="84" cy="96" r="2" fill="#fff"/><circle cx="120" cy="96" r="2" fill="#fff"/><path d="M84 114q16 18 32 0z" fill="#a8323a"/></g><g class="down"><path d="M75 98q7 7 14 0M111 98q7 7 14 0M93 114q7 6 14 0" stroke="#2b2140" stroke-width="4" stroke-linecap="round" fill="none"/></g><circle cx="68" cy="112" r="8" fill="#ff7d6e" opacity=".5"/><circle cx="132" cy="112" r="8" fill="#ff7d6e" opacity=".5"/>`);
  // the handy elf who puts things up for you
  const ELF = '<path d="M-7 0v-14h6V0zM2 0v-14h6V0z" fill="#fff4df"/><path d="M-9 1q0-5 6-4h3v4zM1 1q0-5 6-4h5v4z" fill="#a8323a"/><path d="M-11-12q0-22 11-22t12 22z" fill="#2f7a55"/><path d="M-11-17h23v4h-23z" fill="#2b2140"/><circle cx="1" cy="-41" r="11" fill="#f6cba6"/><path d="M-10-44l-7-4 6 9zM12-44l7-4-6 9z" fill="#f6cba6"/><path d="M-12-45Q0-52 14-45 12-64-4-72-2-58-12-45z" fill="#d8443f"/><circle cx="-4" cy="-72" r="4" fill="#fff"/><circle cx="-3" cy="-41" r="1.700" fill="#2b2140"/><circle cx="5" cy="-41" r="1.700" fill="#2b2140"/><path d="M-3-36q4 4 8 0" stroke="#2b2140" stroke-width="1.600" fill="none"/>', HAMMER = '<path d="M0 2L14-14" stroke="#2f7a55" stroke-width="6" stroke-linecap="round"/><path d="M14-14L20-30" stroke="#a8714e" stroke-width="4"/><path d="M12-34l16 6-3 8-16-6z" fill="#9298bd"/>';
  const SPLAT = svg('0 0 300 300', `<path d="M150 22c30-14 44 18 66 20 26 4 46 14 40 42-4 22 26 30 26 60s-32 30-34 56c-2 30-30 40-54 32-20-8-26 30-50 28-30-2-24-34-50-36-32-2-60-6-58-40 2-22-26-32-18-60 6-22 30-20 34-46 4-30 26-42 50-34 20 6 26-12 48-22z" fill="#f4f4fd"/><path d="M96 208c40 34 118 24 148-36 12 20-4 30-6 48-4 26-28 32-46 26-22-8-26 28-50 26-28-2-22-32-46-34-30-2-54-4-54-32 14 12 34 10 54 2z" fill="#cfd0ee"/><circle cx="108" cy="96" r="16" fill="#fff"/><circle cx="196" cy="112" r="11" fill="#fff"/><circle cx="24" cy="66" r="11" fill="#f4f4fd"/><circle cx="276" cy="44" r="8" fill="#f4f4fd"/><circle cx="40" cy="262" r="9" fill="#f4f4fd"/><circle cx="268" cy="250" r="13" fill="#f4f4fd"/>`);

  // ---------------------------------------------------------------- bits that fly about (all in one layer on top, removed when they land)
  let fxBox = null, live = 0;
  function layer() { if (!fxBox || !fxBox.isConnected) { fxBox = document.createElement('div'); fxBox.className = 'hm-fx'; document.body.append(fxBox); live = 0; } return fxBox; }
  function fly(el, frames, o, then) {
    layer().append(el); live++;
    let over = false; const done = () => { if (over) return; over = true; live--; el.remove(); if (then) then(); };
    if (!el.animate) return done();
    el.animate(frames, { fill: 'both', ...o }).onfinish = done;
    setTimeout(done, (o.duration || 0) + (o.delay || 0) + 600); // (a phone that dozed off must not leave bits behind)
  }
  function sparks(x, y, n = 12, cols = ['#fff', '#ffcf6b', '#bfe6ff'], far = 90) {
    if (calm) return;
    for (let i = 0; i < n && live < 90; i++) {
      const f = document.createElement('i'), a = i / n * 6.28 + Math.random() * .5, d = rand(.5, 1) * far; f.className = Math.random() < .35 ? 'hm-star' : 'hm-dot'; f.style.cssText = `left:${x}px;top:${y}px;color:${pick(cols)}`; if (f.className === 'hm-star') f.textContent = '✦';
      fly(f, [{ transform: 'translate(0,0) scale(1.1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d - 14}px) scale(1)`, opacity: 1, offset: .55 }, { transform: `translate(${Math.cos(a) * d * 1.15}px,${Math.sin(a) * d + 26}px) scale(.2)`, opacity: 0 }], { duration: rand(520, 860), easing: 'cubic-bezier(.2,.7,.4,1)' });
    }
  }
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

  // ---------------------------------------------------------------- your house
  let dirty = false, sendT = 0, sentAt = 0, K = 1, landing = 0, elfOut = false, settleT = 0, timers = new Set();
  const later = (ms, f) => { const t = setTimeout(() => { timers.delete(t); if (root && root.isConnected) f(); }, ms); timers.add(t); return t; }; // (dies with the lobby)
  function save() {
    api.store.set('house', design); dirty = true;
    if (sendT) return;
    const wait = Math.max(0, sentAt + 350 - Date.now()); sendT = setTimeout(send, wait);
  }
  function send() {
    sendT = 0; sentAt = Date.now();
    const d = design; api.emit('player:house', { house: d }, (r) => { if (r && r.ok && d === design) dirty = false; });
  }
  const who = () => ({ n: esc(S ? S.you.name : ''), a: esc(S ? S.you.avatar : '') });
  const hand = (d, o) => House.draw(d, { ...who(), ...o });
  function setHouse(html) { const h = $('.hm-house'); if (h) h.innerHTML = html; }
  function settle() { clearTimeout(settleT); settleT = 0; setHouse(hand(design)); }
  // Stand well back when there's a lot on the roof, come closer when there isn't.
  function fit() {
    const sc = $('.hm-scene'); if (!sc) return;
    const o = House.look(design), W = sc.clientWidth, H = sc.clientHeight, up = Math.min(o.roofTop - (o.top ? 26 : 12), o.aerial ? o.Y(o.t.a[1]) - 96 * o.s : 300, o.left || o.right ? 60 : 300);
    K = Math.max(.3, Math.min(1.3, (H - 44) / (356 - up), W / (o.left && o.right ? 262 : o.left || o.right ? 250 : 224)));
    const y = H - 6 - 348 * K; $('.hm-lot').style.transform = `translate(${W / 2 - 100 * K}px,${y}px) scale(${K})`;
    $('.hm-ground').style.transform = `translateY(${y + 296 * K}px)`;
    windows(); stick();
  }
  function stick() { // the house stays in view while you scroll through the bits, unless that would leave no room for them
    const sc = $('.hm-scene'), b = document.getElementById('bar').offsetHeight; if (!sc) return;
    root.style.setProperty('--bar', b + 'px'); root.classList.toggle('stick', b + sc.offsetHeight < innerHeight * .56); root.style.setProperty('--nav', $('.hm-nav').offsetHeight + 'px');
  }
  // Which windows are whose: "upstairs left" and so on.
  function windowNames(o) {
    const ys = [...new Set(o.t.w.map((w) => w[1]))].sort((a, b) => a - b);
    return o.t.w.map(([x, y]) => {
      const row = o.t.w.filter((w) => w[1] === y).map((w) => w[0]).sort((a, b) => a - b), f = ys.length < 2 ? '' : y === ys[0] ? 'Upstairs' : y === ys[ys.length - 1] ? 'Downstairs' : 'Middle';
      const s = row.length < 2 ? '' : x === row[0] ? 'left' : x === row[row.length - 1] ? 'right' : 'middle', n = [f, s].filter(Boolean).join(' ') || 'The window'; return n[0].toUpperCase() + n.slice(1);
    });
  }
  // An invisible button over every window: tap it and the light goes on or off.
  function windows() {
    const box = $('.hm-wins'), i = at('windows'); if (!box) return; if (i < 0) { box.innerHTML = ''; return; }
    const o = House.look(design), n = windowNames(o), c = o.t.w.map(([x, y, w, h]) => [o.X(x + w / 2), o.Y(y + h / 2), w * o.s, h * o.s]);
    const gap = (j, a) => Math.min(999, ...c.map((q, m) => (m === j || Math.abs(q[1 - a] - c[j][1 - a]) > 30 ? 999 : Math.abs(q[a] - c[j][a])))); // (never overlapping the one next door)
    box.innerHTML = c.map(([x, y, w, h], j) => { const bw = Math.min(gap(j, 0), Math.max(w + 10, 46 / K)), bh = Math.min(gap(j, 1), Math.max(h + 10, 46 / K)), off = o.windows >> j & 1; return `<button type="button" data-w="${j}" aria-pressed="${!off}" aria-label="${n[j]} light: ${off ? 'off' : 'on'}" style="left:${(x - bw / 2).toFixed(1)}px;top:${(y - bh / 2).toFixed(1)}px;width:${bw.toFixed(1)}px;height:${bh.toFixed(1)}px"></button>`; }).join('');
  }
  // Where on the house (in its own 200x360) something is happening.
  function spot(k, d = design) {
    const o = House.look(d), t = o.t, c = 100 + o.dx;
    return { roof: [c, o.Y(t.t + 34)], door: [c, 268], glow: [c, o.Y(t.w[0][1] + 20)], windows: [c, o.Y(t.w[0][1] + 20)], lights: [c, o.Y((t.e[0][1] + t.t) / 2 + 20)], top: [c, o.Y(t.t) - 34 * o.s], aerial: [o.X(t.a[0]), o.Y(t.a[1] - 40)], left: [o.X(t.l) - 17, 236], right: [o.X(200 - t.l) + 17, 236], garden: [o.right ? 150 : 162, 280], decor: [c, o.Y(t.d[1] - 40)] }[k] || [c, 215];
  }
  // ...or for something that's a picture of its own, the middle of that picture.
  function middle(k, d) {
    const h = $('.hm-house'), e = h && make(`<div class="hm-new" style="visibility:hidden">${House.draw(d, { only: k })}</div>`); if (!e) return null; h.append(e);
    const r = [...e.querySelectorAll('svg > g > *, svg > g')].filter((x) => x.tagName !== 'clipPath' && !(x.parentNode.tagName === 'svg' && x.querySelector('clipPath'))).map((x) => x.getBoundingClientRect()).filter((x) => x.width && x.height), l = $('.hm-lot').getBoundingClientRect(); e.remove(); if (!r.length) return null;
    const a = Math.min(...r.map((x) => x.left)), b = Math.max(...r.map((x) => x.right)), c = Math.min(...r.map((x) => x.top)), z = Math.max(...r.map((x) => x.bottom)); return [((a + b) / 2 - l.left) / K, ((c + z) / 2 - l.top) / K];
  }
  const onScreen = ([x, y]) => { const r = $('.hm-lot').getBoundingClientRect(); return [r.left + x * K, r.top + y * K]; }; // (the lot has no size of its own: its corner is the house's corner)
  const bounce = (big) => { const h = $('.hm-house'); if (h && h.animate && !calm) h.animate([{ transform: 'scale(1.08,.86)' }, { transform: `scale(.94,${big ? 1.12 : 1.07})`, offset: .35 }, { transform: 'scale(1.03,.97)', offset: .65 }, { transform: 'none' }], { duration: big ? 620 : 480, easing: 'ease-out' }); };

  // Everything that changes the house comes through here. `from` is the button tapped: the new bit flies from it to the house.
  function change(next, k, from) {
    if (!House.clean(next) || next === design) return;
    const was = design; undo.push(was); if (undo.length > 40) undo.shift();
    design = next; save(); options(); buttons(); api.buzz(12);
    if (!root) return;
    if (calm) { settle(); fit(); return; }
    if (!k) return rebuild();
    if (k === 'windows') return lights(was);
    const p = House.PARTS[at(k)], v = val(k), off = p.bits ? v < val(k, was) : p.of && !v, to = onScreen(spot(k)); landing++;
    const blob = from && make(p.col ? `<i class="hm-blob" style="background:${p.col[v]}"></i>` : '<i class="hm-blob pic"></i>');
    if (!blob || off) { land(k, was, off); return; }
    if (!p.col) { const s = from.querySelector('svg'); if (s) blob.append(s.cloneNode(true)); }
    const [x, y] = mid(from); blob.style.left = x + 'px'; blob.style.top = y + 'px';
    const dx = to[0] - x, dy = to[1] - y;
    fly(blob, [{ transform: 'translate(0,0) scale(.7)' }, { transform: `translate(${dx * .5}px,${dy * .5 - 70}px) scale(1.25) rotate(20deg)`, offset: .5, easing: 'ease-in' }, { transform: `translate(${dx}px,${dy}px) scale(.8) rotate(-8deg)` }], { duration: 340, easing: 'ease-out' }, () => { if (root && root.isConnected) land(k, was, false); });
  }
  function land(k, was, off) {
    landing = Math.max(0, landing - 1); clearTimeout(settleT); settleT = 0;
    const p = House.PARTS[at(k)], c = spot(k), v = val(k), old = val(k, was); let [x, y] = onScreen(c);
    fit();
    if (off) { settle(); bounce(); sparks(x, y, 12, ['#fff', '#dfe3fa'], 70); return; }
    if (['wall', 'pattern', 'roof', 'door'].includes(k)) return paint(k, was, x, y);
    if (k === 'glow' || k === 'lights') { settle(); bounce(); return flicker(k === 'lights' ? '.fairy' : '.rise > svg > g > .lit'); }
    if (k === 'shape' || !['top', 'aerial', 'left', 'right', 'garden', 'decor'].includes(k)) return rebuild();
    // the new bit on its own, bouncing into place on a house without it
    const back = ['left', 'right', 'aerial'].includes(k), bit = p.bits ? v & ~old : 0, one = House.parse(design), rest = House.parse(design);
    if (p.bits) { one[at(k)] = bit || v; rest[at(k)] = v & ~(bit || v); }
    if (p.bits) { const m = middle(k, one.join('.')); if (m) { c[0] = m[0]; c[1] = m[1]; [x, y] = onScreen(c); } }
    const put = () => {
      if (!root) return;
      clearTimeout(settleT);
      const over = `<div class="hm-new" style="transform-origin:${c[0]}px ${k === 'garden' || back ? (k === 'aerial' ? c[1] + 40 : 300) : c[1] + (k === 'top' ? 30 : 0)}px">${House.draw(one.join('.'), { only: k })}</div>`, base = p.bits ? hand(rest.join('.')) : hand(design, { omit: k });
      setHouse(back ? over + base : base + over); bounce(); api.buzz(20);
      const n = $('.hm-new'); if (n.animate) n.animate([{ transform: `translateY(${k === 'top' || k === 'decor' ? -46 : 0}px) scale(.05)`, opacity: 0 }, { opacity: 1, offset: .2 }, { transform: 'translateY(0) scale(1.22,1.3)', offset: .45 }, { transform: 'scale(1.08,.86)', offset: .66 }, { transform: 'scale(.97,1.05)', offset: .83 }, { transform: 'none', opacity: 1 }], { duration: 640, easing: 'ease-out' });
      sparks(x, y, 16); settleT = later(700, settle);
    };
    if (['top', 'aerial', 'decor'].includes(k) && !elfOut && !landing) {
      if (p.bits) setHouse(hand(rest.join('.'))); else setHouse(hand(design, { omit: k }));
      const mine = design; elf(c, k !== 'decor', () => { if (mine === design) put(); else settle(); }); return;
    }
    put();
  }
  // A brush runs down the house: what it's passed is the new colour.
  function paint(k, was, x, y) {
    settle();
    const h = $('.hm-house'), w = make(`<div class="hm-wipe"><div>${hand(was)}</div></div>`), b = make('<div class="hm-brush">🖌️</div>'); h.append(w, b);
    if (!w.animate) { w.remove(); b.remove(); return; }
    const o = { duration: 520, easing: 'linear', fill: 'both' }, top = 90 + (k === 'door' ? 225 : k === 'roof' ? 20 : 60), end = k === 'roof' ? 320 : 400; // (the box is the house and a bit all round: 320 x 450)
    w.animate([{ transform: `translateY(${top}px)` }, { transform: `translateY(${end}px)` }], o); w.firstElementChild.animate([{ transform: `translateY(${-top}px)` }, { transform: `translateY(${-end}px)` }], o);
    b.animate([0, 1, 2, 3, 4, 5].map((i) => ({ transform: `translate(${i % 2 ? 150 : 40}px,${top - 120 + (end - top) * i / 5}px) rotate(${i % 2 ? 18 : -18}deg)` })), o).onfinish = () => { w.remove(); b.remove(); bounce(); };
    later(700, () => { w.remove(); b.remove(); });
    const p = House.PARTS[at(k)]; sparks(x, y, 14, p.col ? [p.col[val(k)], '#fff'] : ['#fff', '#ffcf6b', '#ff7d6e']);
  }
  // bulbs come on one after another, and not all at the first try
  function flicker(q) {
    const g = $('.hm-house ' + q); if (!g) return; const l = [...g.children], gap = Math.min(26, 700 / l.length); g.classList.add('hm-flick'); l.forEach((e, i) => { e.style.animationDelay = Math.floor(i / 2) * 2 * gap + 'ms'; });
  }
  function lights(was) {
    const a = val('windows', was), b = val('windows'), q = '.hm-house .rise > svg > g > .lit', n = (el) => el.outerHTML;
    if (b & ~a) { // some went off
      const off = House.parse(design); off[at('windows')] = a | b; const h = document.createElement('div'); h.innerHTML = hand(off.join('.')); const keep = new Set([...h.querySelectorAll('.rise > svg > g > .lit > *')].map(n));
      settle0(was); $$(q + ' > *').forEach((e) => { if (!keep.has(n(e))) e.classList.add('hm-off'); }); settleT = later(230, settle);
    } else { const g = $(q), had = new Set(g ? [...g.children].map(n) : []); settle(); $$(q + ' > *').forEach((e) => { if (!had.has(n(e))) e.classList.add('hm-on'); }); }
    windows();
    const o = House.look(design); o.t.w.forEach(([x, y, w, h], j) => { if ((a ^ b) >> j & 1 && !(b >> j & 1)) sparks(...onScreen([o.X(x + w / 2), o.Y(y + h / 2)]), 5, ['#ffe9a8', '#fff'], 34); });
  }
  const settle0 = (d) => { clearTimeout(settleT); setHouse(hand(d)); };
  // the whole house again: down it goes, up comes the new one
  function rebuild() {
    clearTimeout(settleT); const h = $('.hm-house'); if (!h || !h.animate) { settle(); return fit(); }
    landing = 0; const [x, y] = onScreen([100, 280]); sparks(x, y, 18, ['#fff', '#dfe3fa', '#ffcf6b'], 120);
    h.animate([{ transform: 'none' }, { transform: 'scale(1.15,.04)' }], { duration: 150, easing: 'ease-in' }).onfinish = () => { if (!root) return; settle(); fit(); h.animate([{ transform: 'scale(1.2,.04)' }, { transform: 'scale(.92,1.14)', offset: .45 }, { transform: 'scale(1.05,.94)', offset: .72 }, { transform: 'none' }], { duration: 620, easing: 'ease-out' }); flicker('.fairy'); const c = onScreen(spot('top')); sparks(c[0], c[1] + 20, 14); };
  }
  // Out he comes, up his ladder, three good taps, and down again.
  function elf(c, high, then) {
    elfOut = true;
    const x = c[0] + (c[0] > 100 ? 26 : -26), up = Math.max(110, Math.min(262, c[1] + 44)), e = make(`<div class="hm-elf"><svg viewBox="0 0 1 1"><g>${ELF}<g class="arm" transform="translate(9 -26)"><g>${HAMMER}</g></g></g></svg></div>`), tall = 300 - up;
    const l = make(`<div class="hm-ladder" style="left:${x - 12}px;top:${up}px;height:${tall}px"></div>`), lot = $('.hm-lot'); lot.append(l, e);
    const p = (X, Y, s = 1) => `translate(${X}px,${Y}px) scale(${s})`, end = () => { elfOut = false; e.remove(); l.remove(); };
    if (!e.animate) { end(); return then(); }
    l.animate([{ transform: 'translateY(30px) scaleY(.05)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, delay: 160, fill: 'both', easing: 'cubic-bezier(.3,1.4,.5,1)' });
    e.animate([{ transform: p(100, 302, .3), opacity: 0 }, { transform: p(100 + (x - 100) * .4, 288, 1), opacity: 1, offset: .22 }, { transform: p(x, 302), offset: .42 }, { transform: p(x, up + 10) }], { duration: 760, fill: 'both' });
    later(780, () => { const a = e.querySelector('.arm > g'); e.classList.add('bang'); if (a) a.setAttribute('class', 'tap'); });
    later(1180, then);
    later(1650, () => { e.classList.remove('bang'); e.animate([{ transform: p(x, up + 10) }, { transform: p(x, 302), offset: .45, easing: 'ease-out' }, { transform: p(100 + (x - 100) * .4, 290), offset: .72 }, { transform: p(100, 302, .3), opacity: 0 }], { duration: 640, fill: 'both' }); l.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(30px) scaleY(.05)', opacity: 0 }], { duration: 240, delay: 260, fill: 'both' }); });
    later(2320, end);
  }

  // ---------------------------------------------------------------- the builder
  function tabs() {
    $('.hm-tabs').innerHTML = House.PARTS.map((p) => `<button type="button" role="tab" data-p="${p.k}" class="${p.k === part ? 'sel' : ''}" aria-selected="${p.k === part}"><i>${p.e}</i>${esc(p.n)}</button>`).join('');
    const s = $('.hm-tabs .sel'), t = $('.hm-tabs'); if (s) t.scrollLeft = s.offsetLeft - t.offsetLeft - 12;
  }
  function panel() {
    const p = House.PARTS[at(part)], box = $('.hm-opts'), col = !!p.col; box.className = 'hm-opts' + (col ? ' cols' : p.k === 'windows' ? ' lamps' : ''); box.dataset.p = part;
    const head = $('.hm-hint'); text(head, p.k === 'windows' ? 'Tap a window on your house to switch its light on or off.' : p.bits ? 'Have as many as you like. Tap again to take one down.' : ''); head.classList.toggle('hidden', !head.textContent);
    if (p.k === 'windows') {
      box.innerHTML = '<button type="button" class="hm-all" data-all></button>' + windowNames(House.look(design)).map((n, i) => `<button type="button" class="hm-lamp" data-b="${i}"><i>💡</i><span>${esc(n)}</span></button>`).join('');
    } else if (p.bits) box.innerHTML = p.bits.map((n, i) => `<button type="button" class="hm-opt" data-b="${i}"><span class="pic">${House.thumb(p.k, i, design)}</span><b>${esc(n)}</b></button>`).join('');
    else if (col) box.innerHTML = p.col.map((c, i) => `<button type="button" class="hm-col" data-o="${i}" aria-label="${esc(p.n)} colour ${i + 1}" style="background:${c}"></button>`).join('');
    else box.innerHTML = p.of.map((n, i) => `<button type="button" class="hm-opt" data-o="${i}"><span class="pic">${House.thumb(p.k, i, design)}</span><b>${esc(n)}</b></button>`).join('');
    options();
  }
  // which ones are chosen (the pictures stay as they are)
  function options() {
    const box = $('.hm-opts'); if (!box) return; const p = House.PARTS[at(part)], v = val(part);
    if (p.k === 'windows' && box.querySelectorAll('[data-b]').length !== House.look(design).t.w.length) return panel(); // (a different house has different windows)
    box.querySelectorAll('[data-o],[data-b]').forEach((b) => { const on = b.dataset.o ? +b.dataset.o === v : p.k === 'windows' ? !(v >> b.dataset.b & 1) : !!(v >> b.dataset.b & 1); b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); });
    const all = box.querySelector('[data-all]'); if (all) text(all, dark() ? '💡 Lights on!' : '🌙 Lights out');
  }
  const allBits = () => (1 << Math.min(House.PARTS[at('windows')].bits.length, House.look(design).t.w.length)) - 1, dark = () => (val('windows') & allBits()) === allBits();
  const buttons = () => { const u = $('[data-act=undo]'); if (u) u.disabled = !undo.length; };
  function choose(k, v, from) { const d = House.parse(design); d[at(k)] = v; change(d.join('.'), k, from); }
  function option(b) {
    const p = House.PARTS[at(part)], v = val(part);
    if (b.dataset.all !== undefined) return choose('windows', dark() ? 0 : allBits());
    if (b.dataset.b) return choose(part, v ^ (1 << b.dataset.b), b);
    if (+b.dataset.o === v) { // tapping the one you've got takes it away again
      if (p.of && v && p.of[0] && /^(nothing|off|plain)$/i.test(p.of[0])) return choose(part, 0, b);
      bounce(); return;
    }
    choose(part, +b.dataset.o, b);
  }

  // ---------------------------------------------------------------- the lobby itself
  const ROOMS = [['house', '🏠', 'My house'], ['fun', '🎉', 'Fun'], ['post', '✉️', 'Messages'], ['me', '🙂', 'Me']];
  function lobby(view, s) {
    leave(); S = s;
    view.innerHTML = `
      <div class="hm" data-room="${room}">
        <section class="hm-scene" aria-label="Your house">
          ${SKY}
          <div class="hm-flakes${api.snow() && !calm ? '' : ' hidden'}">${Array.from({ length: 12 }, (_, i) => `<i style="left:${(i * 8.3 + 3).toFixed(0)}%;animation-duration:${(6 + (i * 7) % 5).toFixed(0)}s;animation-delay:-${(i * 1.7).toFixed(1)}s;--z:${[1, .6, .8][i % 3]}"></i>`).join('')}</div>
          <div class="hm-ground"></div>
          <p class="hm-tag"></p>
          <div class="hm-lot"><div class="hm-house"></div><div class="hm-wins"></div></div>
          <button type="button" class="hm-box" data-act="box">${PILLAR}<b class="hm-badge hidden"></b></button>
          <button type="button" class="hm-join hidden" data-room="fun">🔔 They’re ringing the magic bell! Help them</button>
        </section>
        <section class="hm-r" data-r="house">
          <div class="hm-tools"><button type="button" class="hm-btn gold" data-act="random">🎲 Surprise me</button><button type="button" class="hm-btn" data-act="undo">↩️ Undo</button></div>
          <div class="hm-tabs" role="tablist"></div>
          <p class="hm-hint"></p>
          <div class="hm-opts"></div>
        </section>
        <section class="hm-r" data-r="fun">
          <div class="hm-card hm-ringer"><h3>The magic bell</h3><button type="button" class="hm-bell" aria-label="Ring the magic bell">${BELL}</button><div class="hm-meter" role="img"><i></i><span></span></div><p class="hm-bellsay"></p></div>
          <div class="hm-card"><h3>Liven up the TV</h3><div class="hm-acts">
            <button type="button" data-do="dance"><i>🕺</i>Make it dance</button><button type="button" data-do="firework"><i>🎆</i>Firework</button><button type="button" data-do="snowball"><i>❄️</i><span class="hm-at">Snowball</span></button><button type="button" data-do="snow"><i>🌨️</i>Make it snow</button></div>
            <p class="hm-shake hidden">Or give your phone a good shake!</p></div>
          <div class="hm-card hm-aim"><h3>Snowballs! Whose house?</h3><div class="hm-street"></div></div>
        </section>
        <section class="hm-r" data-r="post"><div class="hm-mailbar"></div><div class="hm-chat"></div></section>
        <section class="hm-r" data-r="me">
          <div class="hm-card"><h3>Your festive face</h3><div class="avatars" id="avs">${Look.AVATARS.map((a) => `<button type="button" data-av="${a}">${a}</button>`).join('')}</div></div>
          <div class="panel card album hidden" id="album"></div>
          <p class="muted hm-tip">Tip: tap ⚙️ to make the text bigger</p>
        </section>
        <nav class="hm-nav">${ROOMS.map(([k, e, n]) => `<button type="button" data-room="${k}"><i>${e}</i><span>${n}</span>${k === 'post' ? '<b class="hm-badge hidden"></b>' : ''}</button>`).join('')}</nav>
      </div>`;
    document.body.classList.add('hm-on'); root = view.querySelector('.hm'); aim = street(root.querySelector('.hm-street'), (id, el) => snowball(id, el)); bar = root.querySelector('.hm-mailbar');
    settle(); tabs(); panel(); buttons(); go(room, true);
    root.addEventListener('click', click); ['focusin', 'focusout'].forEach((k) => root.addEventListener(k, (e) => root.classList.toggle('typing', k === 'focusin' && /INPUT|TEXTAREA/.test(e.target.tagName)))); // (the keyboard needs the room)
    const bell = $('.hm-bell'); bell.addEventListener('pointerdown', (e) => { e.preventDefault(); ring(e.clientX, e.clientY); }); bell.addEventListener('keydown', (e) => { if (/^(Enter| )$/.test(e.key) && !e.repeat) { e.preventDefault(); ring(...mid(bell)); } });
    if (S.magic != null) meter(S.magic); start(); shaker(true); show(); if (dirty) save();
    requestAnimationFrame(() => { if (root) { fit(); const h = $('.hm-house'); if (h.animate && !calm) { h.animate([{ transform: 'scale(1.2,.05)' }, { transform: 'scale(.93,1.12)', offset: .5 }, { transform: 'scale(1.04,.95)', offset: .75 }, { transform: 'none' }], { duration: 700, easing: 'ease-out' }); flicker('.fairy'); } } });
  }
  function go(r, quiet) {
    if (!root) return; room = r; root.dataset.room = r; $$('.hm-nav button').forEach((b) => { b.classList.toggle('sel', b.dataset.room === r); b.setAttribute('aria-current', b.dataset.room === r); });
    fit(); if (!quiet) { api.buzz(8); document.body.scrollTop = document.documentElement.scrollTop = 0; } if (r === 'me') api.album(root.querySelector('#album')); ringing();
  }
  function click(e) {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.room) go(d.room);
    else if (d.p) { part = d.p; tabs(); panel(); api.buzz(8); }
    else if (d.w) { const v = val('windows'); choose('windows', v ^ (1 << d.w)); }
    else if (d.o || d.b || d.all !== undefined) option(b);
    else if (d.do) act(d.do, b);
    else if (d.av) { api.face(d.av); api.buzz(10); }
    else if (d.act === 'random') { let n = House.random(), i = 0; while (n === design && i++ < 5) n = House.random(); change(n); panel(); }
    else if (d.act === 'undo' && undo.length) { const n = undo.pop(), back = undo.slice(); change(n); undo = back; buttons(); panel(); }
    else mailClick(d);
  }

  // Something's changed somewhere: put right only what's different here.
  let seen = '';
  function state(s) {
    const was = S; S = s;
    if (s.look.design !== 'village') { stop(true); return; }
    if (!POSTS.includes(s.phase)) { if (root || bar || over) stop(true); return; }
    if (root && s.phase !== 'lobby') leave();
    const h = House.clean(s.you.house); if (h && h !== design && !dirty && !sendT) { design = h; api.store.set('house', h); if (root) { settle(); fit(); panel(); } } // (changed on another phone of yours)
    else if (!h && root && !dirty) save();
    if (root) {
      const me = s.you.name + '|' + s.you.avatar; if (seen && me !== seen && !settleT) { settle(); bounce(); } seen = me;
      if (s.magic != null && (!was || was.magic !== s.magic)) meter(s.magic);
      show();
    } else mailbar();
    pump();
  }
  function show() {
    const n = S.playerCount, l = others(); text($('.hm-tag'), `📺 ${n < 2 ? 'You’re on the TV!' : `${n} houses on the TV`}`);
    $$('#avs button').forEach((b) => b.classList.toggle('sel', b.dataset.av === S.you.avatar));
    aim(l, last); text($('.hm-at'), l.some((p) => p.id === last && p.connected) ? `Snowball ${l.find((p) => p.id === last).name}` : 'Snowball');
    api.chat($('.hm-chat')); mailbar();
  }

  // Everybody else's houses, small, to choose from. Only the ones that have changed are drawn again.
  function street(el, choose) {
    const cards = new Map();
    el.addEventListener('click', (e) => { const b = e.target.closest('.hm-nb'); if (b) { e.stopPropagation(); choose(b.dataset.id, b); } });
    return (list, sel) => {
      for (const [id, c] of cards) if (!list.some((p) => p.id === id)) { c.el.remove(); cards.delete(id); }
      list.forEach((p, i) => {
        let c = cards.get(p.id); if (!c) { c = { el: make('<button type="button" class="hm-nb"><span class="hm-mini"><span class="hm-house"></span></span><b></b></button>'), sig: '' }; c.el.dataset.id = p.id; cards.set(p.id, c); el.append(c.el); }
        const sig = p.house + '|' + p.avatar; if (sig !== c.sig) { c.sig = sig; c.el.querySelector('.hm-house').innerHTML = House.draw(p.house || '', { a: esc(p.avatar) }, i); }
        text(c.el.querySelector('b'), p.name); c.el.classList.toggle('away', !p.connected); c.el.classList.toggle('sel', p.id === sel);
      });
      let none = el.querySelector('.hm-none'); if (list.length) { if (none) none.remove(); } else if (!none) el.append(make('<p class="hm-none">Nobody else is here yet. Get them to scan the code on the TV!</p>'));
    };
  }

  // ---------------------------------------------------------------- mischief
  let aim = () => {}, last = null, lastDo = 0;
  const oops = (r, or) => toast((r && r.error) || or);
  function act(what, b) {
    if (what === 'snowball') { const l = others().filter((p) => p.connected), t = l.find((p) => p.id === last) || (l.length === 1 && l[0]); if (t) return snowball(t.id, b); const a = $('.hm-aim'); a.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }); if (a.animate && !calm) a.animate([{ transform: 'none' }, { transform: 'scale(1.04)' }, { transform: 'none' }], { duration: 500 }); return; }
    if (what === 'snow') askMotion();
    if (Date.now() - lastDo < 600) return; lastDo = Date.now();
    api.emit('player:do', { what }, (r) => { if (!r || !r.ok) return oops(r, 'Couldn’t do that just now'); api.buzz([20, 30, 40]); if (b) rest(b, 2500); ({ dance, firework, snow })[what](); toast({ dance: 'Look at it go! 🕺', firework: 'Whoosh! Watch the TV 🎆', snow: 'Here it comes! 🌨️' }[what], 1600); });
  }
  function rest(b, ms) { b.classList.add('rest'); setTimeout(() => b.classList.remove('rest'), ms); }
  function dance() { const h = $('.hm-house'); if (h && h.animate && !calm) h.animate([{ transform: 'none' }, { transform: 'translateY(-14px) rotate(-7deg) scale(.96,1.06)' }, { transform: 'scale(1.08,.9)' }, { transform: 'translateY(-14px) rotate(7deg) scale(.96,1.06)' }, { transform: 'none' }], { duration: 560, iterations: 4, easing: 'ease-in-out' }); }
  function firework() {
    const sc = $('.hm-scene'); if (!sc || calm) return; const r = sc.getBoundingClientRect();
    [0, 420, 800].forEach((d, i) => later(d, () => { const x = r.left + r.width * [.3, .7, .5][i], y = Math.max(60, r.top + r.height * [.3, .2, .34][i]), s = document.createElement('i'); s.className = 'hm-dot'; s.style.cssText = `left:${x}px;top:${y}px;color:#ffe9a8`; fly(s, [{ transform: `translateY(${r.height * .6}px)` }, { transform: 'none' }], { duration: 340, easing: 'ease-out' }, () => sparks(x, y, 22, [['#ff7d6e', '#ffcf6b'], ['#8fd6ff', '#fff'], ['#8fe0b0', '#ffcf6b', '#ff8fc4']][i], 90)); }));
  }
  function snow() { if (calm) return; for (let i = 0; i < 34; i++) { const f = document.createElement('i'); f.className = 'hm-dot'; f.style.cssText = `left:${rand(0, innerWidth)}px;top:-12px;color:#fff`; const z = rand(.5, 1.6); fly(f, [{ transform: `scale(${z})`, opacity: 1 }, { transform: `translate(${rand(-60, 60)}px,${innerHeight + 30}px) scale(${z})`, opacity: .8 }], { duration: rand(1500, 3000), delay: rand(0, 700), easing: 'linear' }); } }
  function snowball(id, el) {
    const p = others().find((x) => x.id === id); if (!p) return; if (!p.connected) return toast(`${p.name} isn’t here just now`);
    api.emit('player:throw', { to: id }, (r) => {
      if (!r || !r.ok) return oops(r, 'Couldn’t throw that one');
      last = id; if (root && S) show(); api.buzz([15, 40, 60]); if (root) $$('[data-do=snowball]').forEach((b) => rest(b, 2000));
      const c = root && $(`.hm-street [data-id="${id}"]`), on = c && c.getBoundingClientRect(), seeIt = on && on.top < innerHeight - 40 && on.bottom > 60, [x, y] = seeIt ? mid(c) : [innerWidth / 2, innerHeight * .2], b = document.createElement('i'); b.className = 'hm-ball'; b.style.cssText = `left:${x}px;top:${y}px`;
      if (!calm) fly(b, [{ transform: `translate(${innerWidth / 2 - x}px,${innerHeight - y + 40}px) scale(2.4)` }, { transform: `translate(${(innerWidth / 2 - x) * .4}px,${(innerHeight - y) * .2 - 120}px) scale(1.7)`, offset: .55, easing: 'ease-in' }, { transform: 'scale(.8)' }], { duration: 460, easing: 'ease-out' }, () => { sparks(x, y, 14, ['#fff', '#dfe3fa'], 60); if (seeIt && c.animate) c.animate([{ transform: 'rotate(-7deg)' }, { transform: 'rotate(6deg)' }, { transform: 'none' }], { duration: 320 }); });
      toast(`Splat! Got ${p.name} ❄️`, 1500);
    });
  }
  // Shaking the phone makes it snow too, where the browser lets us feel it (often not, over plain http: the button always works).
  let shaking = false, feltIt = false, hits = [], asked = false;
  function motion(e) {
    const a = e.accelerationIncludingGravity || e.acceleration; if (!a || a.x == null) return;
    if (!feltIt) { feltIt = true; const t = $('.hm-shake'); if (t) t.classList.remove('hidden'); }
    const f = Math.abs(Math.hypot(a.x, a.y, a.z) - (e.accelerationIncludingGravity ? 9.8 : 0)), now = Date.now(); if (f < 11) return;
    hits = hits.filter((t) => now - t < 900); if (!hits.length || now - hits[hits.length - 1] > 90) hits.push(now);
    if (hits.length >= 4 && root && !over) { hits = []; act('snow', $('[data-do=snow]')); }
  }
  function shaker(on) {
    const M = window.DeviceMotionEvent; if (!M || on === shaking) return; if (on && typeof M.requestPermission === 'function' && asked !== 'yes') return;
    shaking = on; window[on ? 'addEventListener' : 'removeEventListener']('devicemotion', motion); hits = [];
  }
  function askMotion() { const M = window.DeviceMotionEvent; if (asked || !M || typeof M.requestPermission !== 'function') return; asked = 'once'; try { M.requestPermission().then((r) => { if (r === 'granted') { asked = 'yes'; if (root) shaker(true); } }, () => {}); } catch {} }

  // Somebody's got you.
  function splat(fx) {
    if (!S || S.phase !== 'lobby') return;
    document.querySelectorAll('.hm-splat').forEach((x) => x.remove());
    const el = make(`<div class="hm-splat" role="alert" style="--x:${rand(-12, 12).toFixed(0)}vw">${SPLAT}<div><h2></h2><button type="button" class="hm-btn gold">❄️ Throw one back</button></div></div>`);
    el.querySelector('h2').textContent = `${fx.name} got you!`; document.body.append(el); api.buzz([90, 40, 60]); bounce();
    const gone = () => { if (el.isConnected) { el.classList.add('off'); setTimeout(() => el.remove(), 350); } };
    el.querySelector('button').onclick = () => { snowball(fx.id, null); gone(); }; setTimeout(gone, 5200);
  }

  // ---------------------------------------------------------------- the magic bell
  let taps = 0, tapT = 0, rings = 0, sleepTill = 0, V = 0, swing = null;
  const resting = () => Date.now() < sleepTill;
  function ring(x, y) {
    const b = $('.hm-bell'); if (!b) return;
    if (resting()) { api.buzz(6); if (b.animate) b.firstElementChild.animate([{ transform: 'rotate(-2deg)' }, { transform: 'rotate(2deg)' }, { transform: 'none' }], { duration: 200 }); return; }
    taps++; rings++; api.buzz(9); if (swing) swing.cancel(); const d = rings % 2 ? 1 : -1;
    if (b.animate && !calm) swing = b.firstElementChild.animate([{ transform: 'none' }, { transform: `rotate(${d * 17}deg) scale(1.07)` }, { transform: `rotate(${-d * 9}deg)` }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
    sparks(x, y, 5, ['#ffcf6b', '#fff4df', '#ffe9a8', '#ff7d6e'], 100); bellSay();
    if (!tapT) tapT = setTimeout(() => { tapT = 0; const n = taps; taps = 0; if (!S || S.phase !== 'lobby') return; api.emit('player:magic', { n }, (r) => { if (r && r.ok) { if (r.v) meter(r.v); } else if (r && r.wait) { sleepTill = Date.now() + r.wait; bellSay(); } }); }, 450);
  }
  function meter(v) {
    V = Math.max(0, Math.min(1, +v || 0)); if (!root) return;
    $('.hm-meter i').style.transform = `scaleX(${V})`; text($('.hm-meter span'), Math.round(V * 100) + '%'); $('.hm-meter').setAttribute('aria-label', `Magic meter: ${Math.round(V * 100)} per cent`); ringing(); bellSay();
  }
  let heard = 0; // when the meter last went up: the others are at it!
  const ringing = () => { const j = $('.hm-join'); if (j) j.classList.toggle('hidden', !(room !== 'fun' && V > .03 && Date.now() - heard < 6000)); };
  function bellSay() {
    if (!root) return; const z = resting(), left = Math.ceil((sleepTill - Date.now()) / 1000); $('.hm-ringer').classList.toggle('zzz', z);
    text($('.hm-bellsay'), z ? `Shh… the bell is having a nap. Ready in ${left}` : V > .75 ? 'Nearly there! Everybody ring!' : rings ? (S && S.playerCount > 1 ? `You’ve rung it ${rings} times. Get everyone ringing!` : `You’ve rung it ${rings} ${rings === 1 ? 'time' : 'times'}. Keep going!`) : 'Tap it as fast as you can. Fill it up together and something magic happens on the TV.');
  }
  function magic(fx) {
    sleepTill = Date.now() + 30000; rings = 0; taps = 0; meter(0); if (!S || S.phase !== 'lobby') return;
    const el = make('<div class="hm-magic" role="alert"><div><i>✨</i><h2>Look at the TV! ✨</h2><p></p></div></div>'); el.querySelector('p').textContent = fx.name === S.you.name ? 'You rang the last bell!' : `${fx.name} rang the last bell!`;
    document.body.append(el); api.buzz([60, 40, 60, 40, 60, 40, 200]); sparks(innerWidth / 2, innerHeight / 2, 30, ['#ffcf6b', '#fff', '#ff7d6e', '#8fd6ff'], Math.min(innerWidth, 420) * .6); setTimeout(() => el.remove(), 3000);
  }

  // ---------------------------------------------------------------- the post: who's written, and where your letters have got to
  const PLACES = ['Held at customs (Norman’s shed)', 'Sat on by Mittens', 'Redirected via Hull', 'Left with a neighbour. The neighbour is a snowman', 'Paula has stopped for a mince pie', 'Paula has stopped for another mince pie', 'Mistaken for a napkin', 'Being sniffed by Scout', 'Fell off the sledge. Found the sledge', 'At the sorting office: sorted', 'At the sorting office: unsorted again', 'Travelling by penguin', 'Dropped in the pond. Fished out of the pond', 'Drying on a radiator', 'Stuck behind a tractor', 'Asking a robin for directions', 'Waiting for the kettle to boil', 'Put in the wrong stocking', 'Used as a bookmark', 'Weighed. It is light but emotional', 'Briefly in Belgium', 'Stamped. Then stamped on', 'Wedged in the letterbox of a gingerbread house', 'Overtaken by a Christmas card from 1987', 'Lent to an elf, who swears he gave it back', 'Up a tree. Ladder requested', 'Delayed: carol singers on the line', 'Paula is having a quick sit down', 'Slipped down the back of a sofa in Leeds', 'Held to the light. No money inside', 'Chased by three French hens', 'Awaiting a signature from a goose', 'Left out for Santa by mistake', 'Now 40% sprout', 'Passed around the pub', 'Being ironed'];
  const trips = new Map(); // letter id → its silly journey so far
  const mail = () => (S && S.post) || { out: [], in: [] };
  function trip(l) {
    let t = trips.get(l.id); if (!t) trips.set(l.id, t = { list: shuffle(PLACES), log: ['Dropped in the postbox'], next: Date.now() + rand(1500, 2500), code: 'XMAS-' + String(l.id).slice(0, 4).toUpperCase() });
    if (l.state === 'waiting' && S.phase === 'lobby' && Date.now() > t.next) { t.log.unshift(t.log.length === 1 ? 'Collected by Postie Paula' : t.list[(t.log.length - 2) % t.list.length]); t.next = Date.now() + rand(3000, 6000); t.log.length = Math.min(t.log.length, 40); }
    return t;
  }
  const TITLE = { waiting: 'On its way… sort of', out: 'Out for delivery by sledge: watch the TV!', delivered: 'Delivered!', returned: 'Return to sender' };
  function tracks() {
    if (!bar || !S) return; const box = bar.querySelector('.hm-tracks'); if (!box) return; const out = mail().out, small = !root;
    box.querySelectorAll('.hm-track').forEach((el) => { if (!out.some((l) => l.id === el.dataset.id)) el.remove(); });
    out.forEach((l) => {
      const t = trip(l), log = [...(l.state === 'out' ? ['Paula has it under her arm'] : l.state === 'delivered' ? ['Through the letterbox. Paula is very pleased'] : l.state === 'returned' ? ['Nobody home. Sorry! It’s coming back to you'] : S.phase !== 'lobby' ? ['Paula is watching the quiz. She’ll go when it’s over'] : []), ...t.log].slice(0, small ? 1 : 3), sig = l.state + log.join('|');
      let el = box.querySelector(`[data-id="${l.id}"]`); if (el && el.sig === sig) return;
      if (!el) { el = make('<article class="hm-track"><header><b></b><small></small></header><h4></h4><div class="hm-route"><i>🛷</i></div><ol></ol><em class="hm-stamp">Delivered</em></article>'); el.dataset.id = l.id; el.querySelector('b').textContent = `To ${l.name}`; el.querySelector('small').textContent = t.code; box.prepend(el); }
      el.sig = sig; const landed = el.dataset.s && el.dataset.s !== l.state; el.dataset.s = l.state; text(el.querySelector('h4'), TITLE[l.state] || ''); el.querySelector('ol').innerHTML = log.map((x) => `<li>${esc(x)}</li>`).join('');
      el.querySelector('.hm-route i').style.transform = `translateX(${{ waiting: Math.min(68, t.log.length * 9), out: 82, delivered: 100, returned: 0 }[l.state]}%)`;
      if (landed && l.state === 'delivered') { api.buzz([30, 40, 80]); if (root && room !== 'post') toast(`📬 Your letter to ${l.name} has been delivered!`); }
    });
    for (const id of trips.keys()) if (!out.some((l) => l.id === id)) trips.delete(id);
  }
  const unread = () => mail().in.filter((l) => !l.read && !opened.has(l.id));
  function mailbar() {
    if (!bar || !S) return; const n = unread().length, chat = S.chat, list = mail().in;
    if (!bar.firstChild) bar.innerHTML = `<button type="button" class="hm-write" data-act="write">${envelope()}<span>Post a letter<small>Paula takes it to their house on the TV</small></span></button><p class="hm-shutpost hidden">Letters are switched off just now.</p><div class="hm-tracks"></div><div class="hm-card hm-letters hidden"><h3>Your letterbox</h3><div></div></div>`;
    bar.querySelector('.hm-write').classList.toggle('hidden', !chat); bar.querySelector('.hm-shutpost').classList.toggle('hidden', !!chat);
    const box = bar.querySelector('.hm-letters'), shown = root ? list : unread(), sig = shown.map((l) => l.id + (l.read || opened.has(l.id))).join(); box.classList.toggle('hidden', !shown.length);
    if (box.sig !== sig) { box.sig = sig; const l = box.lastElementChild; l.innerHTML = ''; shown.forEach((m) => { const isNew = !m.read && !opened.has(m.id), b = make(`<button type="button" class="hm-post${isNew ? ' new' : ''}" data-l="${esc(m.id)}">${envelope(isNew ? '' : 'open')}<span></span></button>`); b.lastElementChild.textContent = (isNew ? 'New! ' : '') + from(m); l.append(b); }); }
    $$('.hm-badge').forEach((b) => { text(b, String(n)); b.classList.toggle('hidden', !n); }); const pb = $('.hm-box'); if (pb) { pb.classList.toggle('full', n > 0); pb.setAttribute('aria-label', n ? `Your letterbox: ${n} new` : 'Your letterbox'); }
    tracks();
  }
  const from = (l) => (l.from ? `From ${l.from}` : 'From… who knows? 🕵️');
  // The same post things on the scores and at the end, only smaller.
  function compact(into, s) { S = s; if (s.look.design !== 'village') return; leave(); bar = document.createElement('div'); bar.className = 'hm hm-mailbar small'; into.append(bar); bar.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) mailClick(b.dataset); }); mailbar(); start(); }
  function mailClick(d) {
    if (d.act === 'write') compose();
    else if (d.act === 'box') { const l = unread()[0]; if (l) arrive(l); else { go('post'); if (!mail().in.length) toast('Nothing yet. Send somebody a letter!'); } }
    else if (d.l) { const l = mail().in.find((x) => x.id === d.l); if (l) letter(l); }
  }

  // ---------------------------------------------------------------- things that fill the screen (one at a time)
  let over = null, shown = null; const opened = new Set(), waiting = []; // waiting: letters delivered but not yet shown
  function open(cls, html) { shut(true); over = make(`<div class="hm-over ${cls}" role="dialog" aria-modal="true"><div class="hm-sheet">${html}</div></div>`); document.body.append(over); over.addEventListener('click', (e) => { if (e.target.closest('[data-x]')) shut(); }); return over; }
  function shut(quiet) { if (!quiet) shown = null; if (over) { over.remove(); over = null; aimAt = null; } if (!quiet) setTimeout(pump, 500); }
  const typing = () => { const a = document.activeElement; return a && /INPUT|TEXTAREA|SELECT/.test(a.tagName); };
  // A letter that's landed waits until nobody would be interrupted.
  function pump() {
    if (!S || !waiting.length || over || typing() || S.paused || document.querySelector('.modal-back') || !['lobby', 'scores'].includes(S.phase)) return;
    const l = waiting.shift(); if (opened.has(l.id)) return pump(); arrive(l);
  }
  function arrive(l) {
    shown = null; const o = open('hm-got', `<h2>You’ve got mail!</h2><div class="hm-door"><div class="hm-house">${hand(design)}</div><div class="hm-slot"><div>${envelope()}</div></div><div class="hm-flap"></div></div><p class="hm-from"></p><button type="button" class="hm-btn gold big" data-open>Open it</button><button type="button" class="hm-link" data-x>Save it for later</button>`);
    shown = l; o.querySelector('.hm-from').textContent = from(l); api.buzz([50, 60, 50, 60, 120]); setTimeout(() => { if (over === o) { const s = o.querySelector('.hm-slot'); sparks(...mid(s), 16, ['#ffcf6b', '#fff']); } }, 1250);
    o.querySelectorAll('[data-open],.hm-slot').forEach((b) => (b.onclick = () => letter(l)));
  }
  function letter(l) {
    shown = null;
    if (!l.read && !opened.has(l.id)) { opened.add(l.id); api.emit('player:mailRead', { id: l.id }, () => {}); }
    const i = waiting.findIndex((x) => x.id === l.id); if (i >= 0) waiting.splice(i, 1);
    const back = l.fromId && S && S.chat && others().some((p) => p.id === l.fromId);
    const o = open('hm-read', `<div class="hm-paper"><span class="hm-pm" aria-hidden="true">🎄</span><p class="hm-words"></p><p class="hm-sign"></p></div><div class="hm-two">${back ? '<button type="button" class="hm-btn gold" data-reply>✍️ Write back</button>' : ''}<button type="button" class="hm-btn" data-x>${back ? 'Close' : 'Lovely!'}</button></div>`);
    o.querySelector('.hm-words').textContent = l.text; o.querySelector('.hm-sign').textContent = from(l); mailbar(); api.buzz(20);
    const r = o.querySelector('[data-reply]'); if (r) r.onclick = () => compose(l.fromId);
  }

  // Writing one. What you've typed is kept if the quiz starts, or if you go back to choose somebody else.
  const draft = { to: null, text: '', anon: false }; let aimAt = null;
  function compose(to) {
    if (!S || !S.chat) return; if (to) draft.to = to; const p = others().find((x) => x.id === draft.to); if (!p || !to) return whom(); write(p);
  }
  function whom() {
    const o = open('hm-who', '<header><h2>Whose house?</h2><button type="button" class="hm-x" data-x aria-label="Close">✕</button></header><div class="hm-street wrap"></div>'); aimAt = street(o.querySelector('.hm-street'), (id) => { draft.to = id; const p = others().find((x) => x.id === id); if (p) write(p); }); aimAt(others(), draft.to);
  }
  function write(p) {
    const o = open('hm-pen', `<header><button type="button" class="hm-x" data-back aria-label="Choose somebody else">←</button><h2></h2><button type="button" class="hm-x" data-x aria-label="Close">✕</button></header><form><div class="hm-paper"><textarea maxlength="80" rows="3" placeholder="Dear…" enterkeyhint="done" aria-label="Your letter"></textarea><small class="hm-count"></small></div><label class="hm-anon"><span>Don’t say it’s from me 🕵️</span><span class="switch"><input type="checkbox"><span></span></span></label><p class="hm-err" role="alert"></p><button class="hm-btn gold big">Post it ✉️</button></form>`);
    const t = o.querySelector('textarea'), c = o.querySelector('.hm-count'), a = o.querySelector('input'), b = o.querySelector('form .hm-btn'), err = o.querySelector('.hm-err'); o.querySelector('h2').textContent = `To ${p.name}`; t.value = draft.text; a.checked = draft.anon;
    const count = () => { const v = t.value.replace(/\n/g, ' '); if (v !== t.value) t.value = v; draft.text = v; c.textContent = `${80 - v.length} left`; c.classList.toggle('few', v.length > 65); b.disabled = !v.trim(); }; t.oninput = count; count(); a.onchange = () => { draft.anon = a.checked; api.buzz(8); };
    t.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); t.blur(); } }; o.querySelector('[data-back]').onclick = whom; if (!('ontouchstart' in window)) t.focus();
    o.querySelector('form').onsubmit = (e) => {
      e.preventDefault(); if (b.disabled) return; b.disabled = true; text(err, ''); t.blur();
      let heard = false; const back = (r) => { if (heard) return; heard = true; if (over !== o) { if (r && r.ok) draft.text = ''; return; } if (!r || !r.ok) { b.disabled = false; text(err, (r && r.error) || 'That didn’t post. Try again in a moment.'); return; } draft.text = ''; draft.anon = false; away(o, p); };
      api.emit('player:mail', { to: p.id, text: t.value.trim(), anon: a.checked }, back); setTimeout(back, 6000);
    };
  }
  // folded, in the envelope, and off it goes
  function away(o, p) {
    api.buzz([20, 60, 20, 60, 60]); const sheet = o.querySelector('.hm-sheet'), done = () => { if (over === o) { shut(); if (root) go('post'); mailbar(); toast(`In the postbox! Paula will take it to ${p.name}’s house.`); } };
    if (calm || !sheet.animate) return done();
    const paper = o.querySelector('.hm-paper'), r = paper.getBoundingClientRect(), e = make(`<div class="hm-post-off" style="left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px">${envelope('open')}</div>`), env = e.firstElementChild; o.append(e); o.classList.add('gone');
    paper.animate([{ transform: 'none' }, { transform: 'scale(.9,.5)', offset: .4 }, { transform: 'scale(.55,.2)', offset: .75 }, { transform: 'translateY(16px) scale(.5,.16)', opacity: 0 }], { duration: 620, easing: 'ease-in-out', fill: 'both' });
    e.animate([{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 300, delay: 260, fill: 'both', easing: 'cubic-bezier(.3,1.5,.5,1)' }); setTimeout(() => env.classList.remove('open'), 700); setTimeout(() => { api.buzz(30); sparks(...mid(e), 12); }, 1000);
    setTimeout(() => { e.animate([{ transform: 'none' }, { transform: 'translate(-30px,34px) rotate(-12deg) scale(1.05)', offset: .25, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: `translate(${innerWidth * .7}px,${-innerHeight * .8}px) rotate(28deg) scale(.4)` }], { duration: 640, fill: 'both' }); }, 1200); setTimeout(done, 1860);
  }

  // ---------------------------------------------------------------- comings and goings
  function start() { if (!clock) clock = setInterval(tick, 1000); }
  function tick() { if (document.hidden || !S) return; tracks(); if (root) { if (sleepTill && !resting()) { sleepTill = 0; } bellSay(); ringing(); } if (aimAt) aimAt(others(), draft.to); pump(); }
  // The lobby's being taken off the screen (its bits go with it; the letters and drafts stay).
  function leave() {
    clearInterval(clock); clock = 0; timers.forEach(clearTimeout); timers.clear(); clearTimeout(settleT); settleT = 0; landing = 0; elfOut = false; shaker(false); if (tapT) { clearTimeout(tapT); tapT = 0; taps = 0; } heard = 0; seen = '';
    if (sendT) { clearTimeout(sendT); send(); } // (the last change still goes)
    document.body.classList.remove('hm-on'); root = null; bar = null; aim = () => {};
  }
  function stop(keep) {
    if (shown && keep) waiting.unshift(shown); shown = null; // (the quiz carried on before they'd opened it: it comes round again)
    leave(); shut(true); document.querySelectorAll('.hm-splat,.hm-magic').forEach((x) => x.remove()); if (fxBox) { fxBox.remove(); fxBox = null; live = 0; }
    if (!keep) { S = null; undo = []; waiting.length = 0; opened.clear(); trips.clear(); draft.to = null; draft.text = ''; last = null; dirty = false; V = 0; sleepTill = 0; }
  }
  function fx(f) {
    if (!S || S.look.design !== 'village') return;
    if (f.type === 'splat') splat(f);
    else if (f.type === 'meter') { if (f.v > V) heard = Date.now(); meter(f.v); }
    else if (f.type === 'magic') magic(f);
    else if (f.type === 'mail') { waiting.push({ id: f.id, text: f.text, from: f.from, fromId: f.fromId }); setTimeout(pump, 60); }
  }
  addEventListener('resize', () => { if (root) fit(); });

  return {
    // a: { store, emit, buzz, snow(): wanted?, face(avatar), album(el), chat(el) }
    init(a) { api = a; design = House.clean(api.store.get('house', '')); if (!design) { design = House.random(); api.store.set('house', design); } },
    house: () => design, lobby, state, compact, fx, stop, fit: () => { if (root) { fit(); $('.hm-flakes').classList.toggle('hidden', !api.snow() || calm); } }, resend: () => { if (dirty && root) save(); }, busy: () => !!over,
  };
})();
