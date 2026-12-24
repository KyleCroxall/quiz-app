/* The village folk: elves, Santa, snowmen and friends who wander through the TV's village.
 *
 * How it works: a character is a few small drawings, each on a div at its joint (hip, shoulder, neck).
 * An act is written out in full before it starts: every part gets one track of poses, and each track
 * becomes ONE Web Animation on transform/opacity. So nothing runs in script while an act plays, the
 * compositor does it all, and when the act ends its elements are removed.
 * All art and all acts face and move left to right; the act's container mirrors them. */
window.Folk = (function () {
  'use strict';
  var INK = '#2b2140', CREAM = '#fff4df', GOLD = '#ffcf6b', SNOW = '#f7f8ff', SNOWD = '#cfd0ee', WOOD = '#6b4430',
    WOODD = '#4a2d22', RED = '#d8443f', REDD = '#a8323a', GREEN = '#2f6b5b', GREEND = '#255d4c', PURPLE = '#403463';
  var LIN = 'linear', IO = 'ease-in-out', IN = 'cubic-bezier(.55,.08,.68,.53)', OUT = 'cubic-bezier(.25,.46,.45,.94)',
    BACK = 'cubic-bezier(.3,1.7,.5,1)', SNAP = 'cubic-bezier(.2,.8,.3,1)';

  /* ---------- drawing helpers ---------- */
  function at(o) { return o ? ' opacity="' + o + '"' : ''; }
  function C(x, y, r, f, o) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + f + '"' + at(o) + '/>'; }
  function E(x, y, rx, ry, f, o) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + f + '"' + at(o) + '/>'; }
  function D(d, f, o) { return '<path d="' + d + '" fill="' + f + '"' + at(o) + '/>'; }
  function L(d, s, w, o) { return '<path d="' + d + '" fill="none" stroke="' + s + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + at(o) + '/>'; }
  function SH(d) { return D(d, '#231a48', .17); }
  function shadow(w, x) { return E(x || 0, 0, w, w * .16 + 2, '#5a5296', .32); }

  /* ---------- parts and tracks ---------- */
  function Part(par, x, y, art) {
    this.jx = x; this.jy = y; this.k = []; this.p = { x: 0, y: 0, r: 0, sx: 1, sy: 1, o: 1 };
    var e = this.el = document.createElement('div');
    e.className = 'fk-p'; e._p = this;
    e.style.left = (x - (par.jx || 0)) + 'px'; e.style.top = (y - (par.jy || 0)) + 'px';
    this.art = art || '';
    par.el.appendChild(e);
    par.act.parts.push(this); this.act = par.act;
  }
  /* give every drawing an svg exactly its own size: small layers, and nothing vanishes when the stage is scaled.
     Boxes are measured once per drawing, all in one go, and remembered */
  var boxes = {}, known = 0;
  function paint(parts, host) {
    var need = parts.filter(function (p) { return p.art && !boxes[p.art]; }), i;
    if (need.length) {
      if (known > 600) { boxes = {}; known = 0; need = parts.filter(function (p) { return p.art; }); }
      var d = document.createElement('div'); d.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden';
      d.innerHTML = '<svg width="10" height="10">' + need.map(function (p) { return '<g>' + p.art + '</g>'; }).join('') + '</svg>';
      host.appendChild(d);
      for (i = 0; i < need.length; i++) {
        var b = d.firstChild.childNodes[i].getBBox(), w = 0;
        (need[i].art.match(/stroke-width="[\d.]+/g) || []).forEach(function (m) { w = Math.max(w, +m.slice(14)); });
        w = Math.ceil(w / 2) + 2; known++;
        boxes[need[i].art] = [Math.floor(b.x) - w, Math.floor(b.y) - w, Math.ceil(b.width) + 2 * w + 1, Math.ceil(b.height) + 2 * w + 1];
      }
      host.removeChild(d);
    }
    parts.forEach(function (p) {
      if (!p.art) return;
      var b = boxes[p.art];
      p.el.insertAdjacentHTML('afterbegin', '<svg class="fk-s" style="left:' + r2(b[0] - p.jx) + 'px;top:' + r2(b[1] - p.jy) + 'px" width="' + b[2] + '" height="' + b[3] + '" viewBox="' + b.join(' ') + '">' + p.art + '</svg>');
      if (p.ghost) p.el.firstChild.style.display = 'none';
    });
  }
  function mix(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in b) o[k] = b[k]; return o; }
  Part.prototype = {
    set: function (p) { this.p = mix(this.p, p); return this; },
    /* from time t, take d ms to reach pose p (only what is named changes) */
    go: function (t, d, p, ease) {
      var k = this.k, n = k.length;
      if (!n) { k.push({ t: 0, p: this.p }); n = 1; }
      if (t < k[n - 1].t) { d = Math.max(1, d - (k[n - 1].t - t)); t = k[n - 1].t; }
      if (t > k[n - 1].t) { k.push({ t: t, p: this.p }); n++; }
      k[n - 1].e = ease || IO;
      this.p = mix(this.p, p);
      k.push({ t: t + d, p: this.p });
      return this;
    },
    /* swing between poses a and b, n times, d ms each way */
    wag: function (t, d, n, a, b, ease) { for (var i = 0; i < n; i++) this.go(t + i * d, d, i % 2 ? b : a, ease); return t + n * d; }
  };
  function css(p) { return 'translate(' + r2(p.x) + 'px,' + r2(p.y) + 'px) rotate(' + r2(p.r) + 'deg) scale(' + r2(p.sx) + ',' + r2(p.sy) + ')'; }
  function r2(n) { return Math.round(n * 1000) / 1000; }
  function P(par, x, y, art) { return new Part(par, x, y, art); }

  /* ---------- a character: root (travel) > hop (cheering) > bob (weight) > legs and torso ---------- */
  function Actor(par, x, o) {
    this.act = par.act; par.act.cast.push(this);
    this.root = P(par, 0, 0, shadow(o.sh || 26)); this.root.set({ x: x, y: this.act.hilly ? hillY(this.act, x) : 0 });
    this.x = x; this.f = 1; this.side = 0;
    this.hop = P(this.root, 0, 0);
    this.bob = P(this.hop, 0, 0);
    this.L = o.L; this.th = o.th; this.T = o.T; this.fly = o.fly || 0; this.gain = o.gain || 1; this.lift = o.lift || .8;
    this.toe = o.toe || 0; this.heel = o.heel || 0;
    this.legs = [[], []]; this.arms = []; this.loose = []; this.up = [];
  }
  Actor.prototype = {
    lean: function (r) { this.tor.set({ r: r }); return this; },
    half: function () { return 2 * this.L * Math.sin(this.th * Math.PI / 180) * this.gain; },
    /* number of half steps from here to world x */
    steps: function (x) { return Math.max(1, Math.round(Math.abs(x - this.x) / this.half())); },
    /* n half steps from passing pose to passing pose. The planted leg turns at a steady rate and the
       body rises and dips by exactly what a stiff leg needs, so feet stay put on the snow. */
    walk: function (t, n, o) {
      o = o || {};
      var s = this, d = o.back ? -1 : 1, th = this.th * d, T = o.T || this.T, q = T / 4, h = T / 2, i, k,
        sn = Math.sin(this.th * Math.PI / 180), cs = Math.cos(this.th * Math.PI / 180),
        /* the front heel strikes and the back toe pushes off, both exactly on the snow */
        drop = this.L - this.L * cs - this.heel * sn, tail = this.fly ? 1 : Math.min(1, (this.L - drop - this.toe * sn) / (this.L * cs));
      this.root.go(t, 0, {});
      if (this.act.hilly) for (i = 0; i < n; i++) { this.x += this.half() * this.f * d; this.root.go(t + i * h, h, { x: this.x, y: hillY(this.act, this.x) }, LIN); }
      else { this.x += n * this.half() * this.f * d; this.root.go(t, n * h, { x: this.x }, LIN); }
      function each(a, f) { a.forEach(f); }
      for (i = 0; i < n; i++) {
        var t0 = t + i * h, S = this.legs[this.side], O = this.legs[1 - this.side], sw = this.side ? 1 : -1;
        each(S, function (l) { l.go(t0, q, { r: th, sy: d > 0 ? tail : 1 }, LIN).go(t0 + q, q, { r: th * -.1, sy: s.lift }, IO); });
        each(O, function (l) { l.go(t0, q, { r: -th, sy: d > 0 ? 1 : tail }, IO).go(t0 + q, q, { r: 0, sy: 1 }, LIN); });
        if (this.fly) this.bob.go(t0, q, { y: -this.fly }, OUT).go(t0 + q, q, { y: 0 }, IN);
        else this.bob.go(t0, q, { y: drop }, IN).go(t0 + q, q, { y: 0 }, OUT);
        for (k = 0; k < this.arms.length; k++) { var a = this.arms[k]; if (!a.busy) a.p.go(t0 - (i ? h * .5 : 0) + h * .25, h, { r: a.b + a.a * sw * (a.far ? -1 : 1) }); }
        for (k = 0; k < this.loose.length; k++) {
          var z = this.loose[k];
          if (z.slow) z.p.go(t0 + z.lag * h, h, { r: z.b + z.a * (i % 2 ? 1 : -1) });
          else z.p.go(t0 + z.lag * h, q, { r: z.b + z.a }).go(t0 + z.lag * h + q, q, { r: z.b - z.a });
        }
        this.side = 1 - this.side;
      }
      return t + n * h;
    },
    /* walk to world x (rounded to whole steps) */
    to: function (t, x, o) { return this.walk(t, this.steps(x), o); },
    /* come to rest: the raised foot lands, the body sinks and recovers, loose things swing on */
    stop: function (t, keep) {
      var s = this;
      this.legs.forEach(function (g) { g.forEach(function (l) { l.go(t, 110, { r: 0, sy: 1 }, IN); }); });
      if (this.tor) this.tor.go(t, 130, { sy: .95 }, OUT).go(t + 130, 200, { sy: 1 }, BACK);
      this.arms.forEach(function (a) { if (!a.busy) a.p.go(t, 260, { r: a.b }, BACK); });
      this.loose.forEach(function (z) { z.p.go(t, 170, { r: z.b + z.a * 1.8 }, OUT).go(t + 170, 240, { r: z.b - z.a }).go(t + 410, 260, { r: z.b }); });
      return t + (keep || 330);
    },
    turn: function (t, d) {
      d = d || 240; this.f = -this.f;
      this.bob.go(t, d / 2, { y: -5 }, OUT).go(t + d / 2, d / 2, { y: 0 }, IN);
      this.root.go(t, d, { sx: this.f }, IO);
      return t + d;
    },
    jump: function (t, h, d) {
      this.bob.go(t, 110, { sy: .88, sx: 1.06 }, OUT).go(t + 110, d / 2, { y: -h, sy: 1.05, sx: .97 }, OUT)
        .go(t + 110 + d / 2, d / 2, { y: 0, sy: 1, sx: 1 }, IN).go(t + 110 + d, 80, { sy: .9, sx: 1.05 }, OUT).go(t + 190 + d, 150, { sy: 1, sx: 1 }, BACK);
      return t + d + 340;
    },
    blink: function (t0, t1) {
      if (!this.eyes) return;
      for (var t = t0 + 500 + Math.random() * 900; t < t1 - 300; t += 1700 + Math.random() * 2200)
        this.eyes.go(t, 70, { sy: .08 }, IN).go(t + 90, 90, { sy: 1 }, OUT);
    },
    look: function (t, x, d) { if (this.face) this.face.go(t, d || 200, { x: x }); return t; }
  };

  /* ---------- the cast ---------- */
  var ELVES = [
    { c: '#3f8a6d', d: '#2f6b5b', hat: '#d8443f', hd: '#a8323a', st: '#d8443f', skin: '#f6cba6', nose: '#e8a583', hair: '#c9713a' },
    { c: '#d2524a', d: '#a83c40', hat: '#3f8a6d', hd: '#2f6b5b', st: '#3f8a6d', skin: '#b9784f', nose: '#9c5f3d', hair: '#3a2430' },
    { c: '#7a6cc0', d: '#5b4f9c', hat: '#ffcf6b', hd: '#dba545', st: '#7a6cc0', skin: '#f9d6b8', nose: '#eeb091', hair: '#f3cf73' },
    { c: '#e0a043', d: '#b97c2f', hat: '#4f8a9b', hd: '#38677c', st: '#4f8a9b', skin: '#8a563a', nose: '#6f4230', hair: '#2b2140' }];
  var lastElf = 0;
  function elf(par, x, o) {
    o = o || {};
    var c = ELVES[o.k != null ? o.k : (lastElf = (lastElf + 1 + (Math.random() * 3 | 0)) % 4)], S = o.stilts || 0,
      a = new Actor(par, x, S ? { L: 36 + S, th: 15, T: 780, lift: .93, sh: 24, toe: 12, heel: 8 } : { L: 36, th: 33, T: o.T || 460, sh: 27, lift: .78, toe: 14, heel: 6 }), b = a.bob;
    a.c = c;
    function leg(h, dark) {
      var s = L('M' + h + ' -37V-10', CREAM, 10) + L('M' + (h - 5) + ' -29h10M' + (h - 5) + ' -19h10', c.st, 4.6).replace(/round/g, 'butt') +
        '<g transform="translate(' + h + ' 0)">' + D('M-8-14h13q2 7 10 7 8 0 8-8 7 12-4 15H-6q-4-6-2-14z', dark ? '#58352c' : '#6f4433') + C(24, -16, 3.6, GOLD) + '</g>';
      if (dark) s += SH('M' + (h - 6) + '-37h12v24h-12z');
      if (S) s += D('M' + (h - 4) + ' -6h9V' + S + 'h-9z', CREAM) + [0, 1, 2, 3].map(function (i) { return D('M' + (h - 4) + ' ' + (4 + i * 17) + 'l9-7v8l-9 7z', '#d8443f'); }).join('') + D('M' + (h - 9) + ' -3h22v6h-22z', WOOD);
      return s;
    }
    if (S) { b.el.style.top = -S + 'px'; }
    var lf = P(b, 6, -36, leg(6, 1)), ln = P(b, -5, -36, leg(-5));
    a.legs = [[ln], [lf]];
    var t = a.tor = P(b, 0, -38);
    function arm(x, far) {
      return L('M' + x + ' -69V-50', far ? c.d : c.c, 12) + (far ? '' : L('M' + (x - 5) + ' -66V-50', '#231a48', 2.5, .2)) + L('M' + (x - 5) + ' -46h10', CREAM, 6) + C(x, -39, 7, far ? c.hd : c.hat) + C(x + 6, -43, 3, far ? c.hd : c.hat);
    }
    var af = P(t, 7, -70, arm(7, 1));
    P(t, 0, -38, D('M-12-78Q0-84 13-78L21-40 15-31 9-39 3-30-3-39-9-30-15-39-20-32-20-41z', c.c) + SH('M-12-78l8-3Q-8-56-7-34l-2 4-6-9-5 7v-9z') +
      D('M-17-57Q0-52 18-57v8Q0-44-18-49z', WOODD) + '<rect x="0" y="-57" width="11" height="10" rx="2" fill="' + GOLD + '"/><rect x="3" y="-54" width="5" height="4" fill="' + WOODD + '"/>' +
      D('M-13-79l3 10 7-7 5 9 6-9 6 7 2-10Q2-87-13-79z', c.hat));
    var h = a.head = P(t, 1, -80, D('M20-104Q32-112 38-111 35-96 21-91z', c.nose) + D('M-13-105Q-28-116-36-114-32-96-14-90z', c.skin) + D('M-17-102q-8-6-13-7 3 8 13 14z', c.nose) + E(3, -98, 21, 20, c.skin) +
      D('M-18-104q-1 12 3 17 2-8 9-13 10-2 16-6 6 4 13 3-2-12-20-13t-21 12z', c.hair));
    a.face = P(h, 9, -97, C(-3, -90, 4.6, '#e8605c', .42) + C(20, -90, 4, '#e8605c', .42) + L('M4-87q5 6 11 .5', INK, 2.4) + E(11, -93, 4.4, 3.8, c.nose) + L('M-1-107q3-3 6-1M13-108q3-1 5 1', c.hair === INK ? '#1d1530' : c.hair, 2.4));
    a.eyes = P(a.face, 9, -99, E(2, -99, 3.1, 4.3, INK) + E(16, -99, 3, 4.3, INK) + C(3.2, -100.6, 1.2, '#fff') + C(17.2, -100.6, 1.2, '#fff'));
    a.tip = P(h, -7, -139, D('M-9 -137Q-2-151 6-143 0-138-10-134-24-134-27-126L-33-129Q-30-142-9-137z', c.hat) + SH('M-9 -137Q-20-140-27-134L-28-126-33-129Q-30-142-9-137z') + C(-31, -124, 7, CREAM));
    P(h, 0, -110, D('M-20-109Q-16-134-10-140-2-150 6-143 20-130 24-109z', c.hat) + SH('M-20-109Q-16-134-10-140l4-2Q-10-126-8-109z') + '<rect x="-23" y="-116" width="51" height="12" rx="6" fill="' + CREAM + '"/>');
    var an = P(t, -6, -70, arm(-6));
    a.af = af; a.an = an;
    a.arms = [{ p: an, b: 6, a: 34 }, { p: af, b: -6, a: 30, far: 1 }];
    a.loose = [{ p: a.tip, b: 0, a: 11, lag: .3 }, { p: h, b: 0, a: 2, lag: .15 }];
    a.up = [[an, 145], [af, -145]];
    return a;
  }
  /* both arms fixed in front, for carrying */
  function hold(a, r, r2) { a.arms.forEach(function (z) { z.busy = 1; }); a.an.set({ r: r }); a.af.set({ r: r2 == null ? r : r2 }); }

  function santa(par, x) {
    var a = new Actor(par, x, { L: 40, th: 30, T: 640, sh: 46, lift: .84, toe: 24, heel: 12 }), b = a.bob;
    function leg(h, k) { return L('M' + h + ' -42V-18', k ? REDD : '#c23b3a', 20) + D('M' + (h - 13) + '-22h25v9q14 0 15 13H' + (h - 13) + 'z', INK) + '<rect x="' + (h - 15) + '" y="-26" width="29" height="9" rx="4.5" fill="' + CREAM + '"/>'; }
    a.legs = [[P(b, -10, -40, leg(-10))], [P(b, 13, -40, leg(13, 1))]].reverse();
    var t = a.tor = P(b, 0, -40);
    a.sack = P(t, 2, -108, D('M4-112Q-16-122-34-118-72-108-78-76-82-42-52-36-26-34-20-60-14-86 6-100z', '#a8714e') + D('M4-112Q-16-122-34-118-50-114-60-104-30-108-24-86-22-66-34-38-26-42-20-60-14-86 6-100z', '#8d5a3d') +
      '<g transform="rotate(-12 -58 -70)"><rect x="-68" y="-80" width="19" height="18" rx="2" fill="#c4574f"/>' + L('M-68-76l-4 0M-68-67l-4 0M-49-76l4 0M-49-67l4 0', CREAM, 2) + '</g>');
    a.af = P(t, 22, -98, L('M22-98L23-70', REDD, 21) + L('M14-60h18', CREAM, 9) + C(23, -49, 10.5, GREEND) + C(33, -53, 4.6, GREEND));
    P(t, 0, -40, D('M-18-112Q-46-92-47-36 0-22 49-36 52-90 28-112z', RED) + SH('M-18-112Q-46-92-47-36q16 5 34 7Q-28-70-8-112z'));
    a.belly = P(t, 6, -62, D('M-34-60Q-34-98 8-98 50-98 50-60 50-32 8-32-34-32-34-60z', RED) + D('M4-108h11q3 40 1 74H6q3-34-2-74z', CREAM) + D('M-41-66Q4-54 51-66v12Q4-42-42-54z', INK) + '<rect x="0" y="-65" width="21" height="17" rx="4" fill="' + GOLD + '"/><rect x="5.500" y="-60.500" width="10" height="8" fill="' + INK + '"/>');
    P(t, 0, -40, D('M-50-42Q0-28 52-42q5 7 0 13Q0-14-50-29q-5-7 0-13z', CREAM) + SH('M-50-42q14 4 28 6v13q-14-2-28-6-5-7 0-13z'));
    var h = a.head = P(t, 6, -112, E(8, -127, 23, 21, '#f6cba6') + C(-13, -125, 5.5, '#e8a583'));
    a.face = P(h, 14, -125, C(0, -121, 5.6, '#e8605c', .5) + C(29, -121, 5, '#e8605c', .5) + L('M3-138q4-4 8-1M18-139q4-2 8 1', '#fffaf0', 4.2));
    a.eyes = P(a.face, 14, -129, E(7, -129, 3, 4, INK) + E(22, -129, 3, 4, INK) + C(8, -130.400, 1.100, '#fff') + C(23, -130.400, 1.100, '#fff'));
    P(h, 8, -110, D('M-15-126Q-19-92 6-84 34-86 35-120 32-114 24-117 14-122 6-116-6-112-15-126z', '#fffaf0') + SH('M-15-126Q-19-92 6-84-4-98-7-117-11-119-15-126z'));
    a.mouth = P(h, 15, -108, E(15, -107, 5.5, 4.2, '#7c2230')); a.mouth.set({ sy: .1 });
    P(a.face, 14, -118, D('M15-116Q6-122-2-113q-4 3-9 1 4 9 15 7 8-2 11-7 3 5 10 6 9 1 12-7-4 1-8-2-6-7-14-2z', CREAM) + E(15, -120, 6, 5, '#e58d78'));
    a.tip = P(h, -6, -158, D('M-12-154Q-2-170 8-160 0-154-12-152-26-150-30-140L-38-144Q-34-160-12-154z', REDD) + C(-34, -136, 8.500, CREAM));
    P(h, 0, -140, D('M-16-140Q-14-160-6-165 6-168 14-160 26-152 28-140z', RED) + SH('M-16-140Q-14-160-6-165l5-1Q-7-152-5-140z') + '<rect x="-20" y="-147" width="54" height="14" rx="7" fill="' + CREAM + '"/>');
    a.an = P(t, -12, -100, L('M-14-96L-8-74 8-76', '#231a48', 24, .13) + L('M-14-96L-8-76 8-78', '#c23b3a', 20) + L('M9-87l3 17', CREAM, 9) + C(21, -81, 10, GREEN) + C(17, -91, 4.600, GREEN));
    a.arms = [{ p: a.af, b: -30, a: 20, far: 1 }]; a.af.set({ r: -30 });
    a.loose = [{ p: a.sack, b: 0, a: 3, lag: .35 }, { p: a.tip, b: 0, a: 9, lag: .3 }, { p: h, b: 0, a: 1.5, lag: .1 }];
    a.up = [[a.af, -140]];
    return a;
  }

  function mrs(par, x) {
    var a = new Actor(par, x, { L: 36, th: 28, T: 560, sh: 38, lift: .84, toe: 15, heel: 7 }), b = a.bob;
    function leg(h, k) { return L('M' + h + ' -36V-14', k ? '#d9c8c4' : CREAM, 10) + D('M' + (h - 7) + '-16h13q2 7 11 8 6 2 5 8H' + (h - 7) + 'z', k ? WOODD : '#5a352c'); }
    a.legs = [[P(b, -8, -36, leg(-8))], [P(b, 10, -36, leg(10, 1))]];
    var t = a.tor = P(b, 0, -36), RD = '#b93d46', RDD = '#8d2d3d';
    a.skirt = P(t, 0, -70, D('M-17-74Q-34-48-40-18-20-10 0-11 22-10 42-18 34-50 17-74z', RD) + SH('M-17-74Q-34-48-40-18q10 4 20 6Q-18-48-6-74z') +
      D('M-1-74Q-4-46-8-14q18 4 36-2Q24-50 15-74z', CREAM) + L('M-7-20q4 5 8 1 4 5 9 1 4 5 9 0 4 3 8-1', CREAM, 5) + L('M-39-19Q0-8 41-19', CREAM, 5));
    a.af = P(t, 12, -98, L('M12-96L20-80 40-76', RDD, 14) + C(44, -76, 7, '#f6cba6'));
    P(t, 0, -72, D('M-15-108Q-22-90-17-70 0-64 18-70 22-92 15-108z', RD) + D('M-3-100h17l3 32q-10 3-20 0z', CREAM) + D('M-16-108Q0-114 17-108 24-96 21-88 8-96 2-88-10-96-23-88-24-98-16-108z', GREEN) + SH('M-16-108l7-3Q-15-100-12-92l-11 4q-1-10 7-20z') + C(3, -94, 4, GOLD));
    var h = a.head = P(t, 3, -106, C(-15, -140, 12, '#f1ecf6') + SH('M-26-136q6 9 16 6l-3-6q-8 3-13 0z') + E(4, -124, 21, 20, '#f9d6b8') + D('M-19-122Q-20-146 4-147 28-146 26-122 22-134 10-137-6-136-10-118-14-112-17-114z', '#fbf8ff') + C(-13, -119, 4.500, '#eeb091') + C(-13, -112, 2.600, GOLD));
    a.face = P(h, 12, -122, C(1, -115, 5, '#e8605c', .45) + C(22, -115, 4.600, '#e8605c', .45) + L('M6-112q6 7 12 .5', INK, 2.400) + E(13, -118, 3.800, 3.300, '#eeb091'));
    a.eyes = P(a.face, 12, -124, E(6, -124, 2.800, 3.800, INK) + E(19, -124, 2.800, 3.800, INK));
    P(a.face, 12, -124, '<g fill="none" stroke="' + GOLD + '" stroke-width="2.200"><circle cx="6" cy="-123.500" r="7.500"/><circle cx="20" cy="-123.500" r="7"/></g>');
    a.hat = P(h, 6, -144, L('M-3-149q8-3 18 1', RED, 6) + C(6, -151, 3.500, GREEN) + C(12, -150, 3, GREEN));
    var tr = a.tray = P(t, 4, -94);
    a.steam = [0, 1, 2].map(function (i) { return P(tr, 38 + i * 16, -92, L('M' + (38 + i * 16) + '-92q-7-8 0-15t0-15', '#fff', 5, .8)).set({ o: 0 }); });
    function pie(x) { return D('M' + (x - 9) + '-85h18l-3 9h-12z', '#d3924f') + E(x, -85, 10, 4, '#eec07f') + D('M' + x + '-90l1.300 3 3.200.2-2.500 2 .9 3.100-2.900-1.700-2.900 1.700.9-3.100-2.500-2 3.200-.2z', '#fff8ea'); }
    P(tr, 4, -94, pie(34) + pie(51) + pie(68) + '<rect x="21" y="-77" width="60" height="6" rx="3" fill="#c9c6e4"/><rect x="21" y="-73" width="60" height="2.500" rx="1" fill="#8f8bc0"/>' + L('M-8-96L-1-79 22-73', RD, 14) + L('M20-79v11', CREAM, 6) + E(29, -72, 7.500, 6, '#f9d6b8'));
    a.loose = [{ p: a.skirt, b: 0, a: 2.500, lag: .1, slow: 1 }, { p: tr, b: 0, a: 1.500, lag: .3 }, { p: h, b: 0, a: 2, lag: .15 }];
    a.up = [];
    return a;
  }

  function snowman(par, x, o) {
    o = o || {};
    var a = new Actor(par, x, { L: 30, th: 25, T: 600, sh: 42 }), b = a.bob;
    P(b, 0, 0, D('M-40-30Q-40-64 0-64 40-64 40-30 40-2 0-2-40-2-40-30z', SNOW) + D('M-40-30Q-40-55-20-61-36-20 4-11 20-8 33-12 22-2 0-2-40-2-40-30z', SNOWD));
    var t = a.tor = P(b, 0, -58);
    a.af = P(t, 22, -84, L('M20-83L50-90M40-88l9-11M50-90l10-6M50-90l9 5', WOOD, 4.600));
    P(t, 0, -58, C(0, -80, 28, SNOW) + D('M-28-80Q-28-100-10-106-24-72 8-60 16-58 22-62 12-52 0-52-28-52-28-80z', SNOWD) + C(9, -84, 3.400, INK) + C(9, -71, 3.400, INK));
    var h = a.head = P(t, 0, -102);
    a.bird = o.bird ? P(h, 0, -142, C(0, -150, 9.500, '#8a6248') + D('M-7-152q7-5 15 0 2 12-7 12-9-1-8-12z', RED) + D('M8-153l7 2-7 3z', GOLD) + C(3, -154, 1.700, INK) + C(-3, -154, 1.700, INK)) : null;
    if (a.bird) a.bird.set({ sy: 0, sx: 0 });
    P(h, 0, -102, C(1, -122, 23, SNOW) + D('M-22-122Q-22-138-7-144-18-114 6-104 14-102 18-105 10-99 1-99-22-99-22-122z', SNOWD));
    a.face = P(h, 8, -121, L('M-2-111q8 7 17 0', INK, 2.800) + C(-4, -115, 4, '#e8605c', .3) + D('M8-125Q28-121 36-116 22-113 8-115-1-120 8-125z', '#f08a3c') + L('M17-121l-1 4M24-119l-1 3', '#c9642a', 1.500));
    a.eyes = P(a.face, 7, -129, C(0, -129, 3.600, INK) + C(16, -129, 3.500, INK) + C(1.200, -130.300, 1.100, '#fff') + C(17.200, -130.300, 1.100, '#fff'));
    a.hat = P(h, -10, -139, '<g transform="rotate(-6 2 -140)">' + D('M-15-141L-18-176Q0-182 20-176L18-141z', INK) + D('M-16-152h34v-8H-17z', RED) + E(1, -141, 28, 5.500, INK) + D('M-15-141L-18-176l8-2 2 37z', '#fff', .08) + '</g>');
    a.tail = P(t, -12, -100, D('M-17-101q-9 13-8 32l13 1q-1-18 8-30z', '#2f7a68') + D('M-25-76l13 1v7l-13-1z', GOLD));
    P(t, 0, -100, D('M-23-108Q0-96 25-108q4 6 1 13Q0-82-24-95q-4-7 1-13z', '#3f8a6d') + D('M-10-102l8 2-1 12-9-2zM8-99l8-1.500 1 12-8 1z', GOLD));
    a.an = P(t, -20, -84, L('M-20-84L-48-78M-39-80l-9-10M-48-78l-10-4M-48-78l-7 7', WOOD, 4.600));
    a.up = [[a.an, 70], [a.af, -60]];
    return a;
  }
  /* a snowman has no legs: he gathers himself, leaps, lands and wobbles */
  function bound(a, t, dx, h) {
    h = h || 34;
    a.bob.go(t, 150, { sy: .84, sx: 1.08 }, OUT).go(t + 150, 90, { sy: 1.06, sx: .96 }, IN).go(t + 240, 190, { y: -h, sy: 1.04, r: 4 }, OUT)
      .go(t + 430, 170, { y: 0, sy: 1.04, r: 0 }, IN).go(t + 600, 80, { sy: .82, sx: 1.1 }, OUT).go(t + 680, 170, { sy: 1, sx: 1 }, BACK);
    a.x += dx * a.f; a.root.go(t + 210, 400, { x: a.x, y: a.act.hilly ? hillY(a.act, a.x) : 0 }, LIN);
    a.tor.go(t + 80, 170, { r: 3 }).go(t + 250, 200, { r: -5, y: 0 }).go(t + 560, 130, { r: 4, y: 3 }, OUT).go(t + 700, 180, { r: 0, y: 0 });
    a.head.go(t + 120, 170, { r: 4 }).go(t + 300, 220, { r: -7, y: -2 }).go(t + 600, 130, { r: 6, y: 3 }, OUT).go(t + 740, 180, { r: 0, y: 0 }, BACK);
    a.tail.go(t + 200, 200, { r: -12 }).go(t + 420, 200, { r: 42 }).go(t + 660, 200, { r: -8 }).go(t + 860, 100, { r: 0 });
    a.an.go(t + 150, 130, { r: 14 }).go(t + 300, 220, { r: -26 }).go(t + 600, 160, { r: 16 }).go(t + 780, 140, { r: 0 });
    a.af.go(t + 150, 130, { r: -14 }).go(t + 300, 220, { r: 26 }).go(t + 600, 160, { r: -16 }).go(t + 780, 140, { r: 0 });
    return t + 850;
  }

  function ginger(par, x) {
    var a = new Actor(par, x, { L: 36, th: 44, T: 380, fly: 9, gain: 1.150, sh: 24, lift: .72 }), b = a.bob, B = '#c67d44', K = '#9c5c2f';
    function leg(h, k) { return L('M' + h + ' -36V-10', k ? '#ad6a38' : B, 19) + L('M' + (h - 7) + '-16l4 4 4-4 4 4 3-3', CREAM, 2.800); }
    a.legs = [[P(b, -8, -36, leg(-8))], [P(b, 9, -36, leg(9, 1))]];
    var t = a.tor = P(b, 0, -36);
    function arm(x, k) { return (k ? '' : L('M' + x + '-70V-46', K, 18.500)) + L('M' + x + '-70V-46', k ? '#ad6a38' : B, k ? 16 : 14.500) + L('M' + (x - 6) + '-50l4 4 4-4 4 4', CREAM, 2.600); }
    a.af = P(t, 15, -70, arm(15, 1));
    P(t, 0, -36, D('M-19-78Q0-84 19-78 25-52 18-28 0-20-18-28-25-52-19-78z', B) + SH('M-19-78l9-2Q-14-52-8-25q-6-1-10-3-7-24-1-50z') + C(3, -64, 4, RED) + C(3, -51, 4, '#3f8a6d') + C(3, -38, 4, GOLD));
    var h = a.head = P(t, 0, -78, C(1, -97, 25, K) + C(2, -97, 22.500, B) + L('M-14-111q3-6 7-2t7-3 7 1 8 2', CREAM, 3.400));
    a.face = P(h, 6, -96, C(-6, -92, 4.400, '#e8605c', .45) + C(18, -92, 4.400, '#e8605c', .45));
    a.eyes = P(a.face, 6, -101, E(-1, -101, 3.600, 4.800, INK) + E(13, -101, 3.600, 4.800, INK) + C(.4, -102.800, 1.300, '#fff') + C(14.400, -102.800, 1.300, '#fff'));
    a.smile = P(a.face, 5, -88, L('M-4-90q9 10 19 0', CREAM, 3.600)); a.gasp = P(a.face, 5, -86, E(6, -86, 5, 6.500, CREAM) + E(6, -86, 3, 4.300, '#5b2f1c')).set({ o: 0 });
    a.an = P(t, -15, -70, arm(-15));
    a.arms = [{ p: a.an, b: 40, a: 60 }, { p: a.af, b: -40, a: 60, far: 1 }];
    a.loose = [{ p: h, b: 0, a: 4, lag: .2, slow: 1 }];
    a.up = [[a.an, 150], [a.af, -150]];
    return a;
  }

  function dog(par, x) {
    var a = new Actor(par, x, { L: 27, th: 50, T: 340, fly: 9, gain: 1.040, sh: 36, lift: .7 }), b = a.bob, W = '#f3e3cb', B = '#9a6240';
    function leg(h, y, k) { return L('M' + h + ' ' + y + 'V-6', k ? '#cbb59d' : W, 9) + L('M' + (h - 1) + '-4h5', k ? '#cbb59d' : W, 8); }
    a.tor = P(b, 0, -36);
    var t = a.tor;
    a.legs = [[P(t, 16, -27, leg(16, -27)), P(t, 22, -27, leg(22, -27, 1))], [P(t, -24, -27, leg(-24, -27)), P(t, -18, -27, leg(-18, -27, 1))]];
    a.tail = P(t, -33, -44, L('M-32-42Q-46-48-45-62', B, 8));
    P(t, 0, -36, L('M-22-36H16', W, 27) + D('M-20-49.500Q4-52 6-47-2-33-18-34-34-36-35-42-30-49-20-49.500z', B) + SH('M-35-32Q-10-22 28-30 24-22 16-22.500H-22Q-34-23-35-32z'));
    a.head = P(t, 18, -46, L('M16-40L24-54', W, 20) + L('M10-45Q20-38 29-41', RED, 7) + C(24, -34, 4, GOLD) + E(28, -62, 17, 15.500, W) + E(43, -57, 11, 8.500, W) + D('M20-76q14-4 21 7-4 12-14 10-12-4-7-17z', B) + E(52, -61, 4.800, 4, INK) + L('M50-53q-6 5-13 2', INK, 2.200) + D('M41-51q6 1 6-1 1 10-3 10t-3-9z', '#ee7a7c') + E(33, -65, 2.800, 3.800, INK) + C(34, -66.500, 1.100, '#fff'));
    a.ear = P(a.head, 19, -73, D('M14-74q9-5 12 3 0 17-9 19-10-5-3-22z', '#7d4c30'));
    a.loose = [{ p: a.ear, b: 10, a: 24, lag: .2 }, { p: a.tail, b: 0, a: 22, lag: 0 }, { p: a.head, b: 0, a: 5, lag: .2 }];
    a.up = [];
    return a;
  }

  function penguin(par, x) {
    var a = new Actor(par, x, { L: 34, th: 20, T: 430, sh: 27, lift: .86, toe: 14, heel: 8 }), b = a.bob, K = '#38326b';
    function foot(h, k) { return D('M' + (h - 9) + ' 0q-2-9 9-9 13 1 15 9z', k ? '#d9822c' : '#f2a03d'); }
    a.legs = [[P(b, -9, -34, foot(-9))], [P(b, 9, -34, foot(9, 1))]];
    var t = a.tor = P(b, 0, -30);
    a.af = P(t, 24, -58, D('M20-62q13 9 11 32-10 0-14-14z', '#2c2657'));
    P(t, 0, -30, D('M0-92C24-92 26-70 29-46 32-16 20-5 0-5-20-5-32-16-29-46-26-70-24-92 0-92z', K) + D('M5-62C22-62 25-46 24-32 23-14 14-8 4-8-9-8-15-18-14-34-13-50-7-62 5-62z', CREAM) + SH('M-29-46Q-26-66-22-76-22-30-2-5-20-5-28-16-31-26-29-46z'));
    a.face = P(t, 6, -74, D('M6-64Q-10-62-9-75-7-85 6-79 20-85 21-75 22-62 6-64z', CREAM) + C(-3, -68, 3.600, '#e8605c', .4) + C(17, -68, 3.400, '#e8605c', .4) + D('M1-73q6-4 13 0-1 8-6 9-7-2-7-9z', '#f2a03d') + D('M1-73q6 3 13 0-1 3-6 4-6-1-7-4z', '#d9822c'));
    a.eyes = P(a.face, 6, -77, E(0, -76, 2.700, 3.600, INK) + E(14, -76, 2.700, 3.600, INK) + C(1, -77.300, 1, '#fff') + C(15, -77.300, 1, '#fff'));
    P(t, 0, -60, D('M-26-64Q0-52 27-64l2 11Q0-41-28-53z', RED));
    a.tail = P(t, -16, -56, D('M-22-58q-11 8-12 24l11 3q0-14 9-23z', REDD));
    a.tip = P(t, 0, -98, C(0, -106, 7.500, CREAM));
    P(t, 0, -90, D('M-20-88Q-19-105 1-105 21-105 22-88z', GOLD) + '<rect x="-23" y="-92" width="48" height="10" rx="5" fill="#dba545"/>');
    a.an = P(t, -22, -60, D('M-20-64q-14 10-15 34 10 1 17-15z', '#443d7d'));
    a.arms = [{ p: a.an, b: 24, a: 12 }, { p: a.af, b: -24, a: 12, far: 1 }];
    a.loose = [{ p: t, b: 0, a: 8, lag: 0, slow: 1 }, { p: a.tail, b: 0, a: 10, lag: .3 }, { p: a.tip, b: 0, a: 12, lag: .3 }];
    a.up = [[a.an, 120], [a.af, -120]];
    return a;
  }

  function reindeer(par, x) {
    var a = new Actor(par, x, { L: 58, th: 26, T: 580, sh: 58, lift: .8, toe: 7, heel: 6 }), b = a.bob, B = '#b0764d', K = '#8d5a3d', A = '#ecd2a8';
    function leg(h, k) { var c = k ? K : B; return D('M' + (h - 10) + '-64h19q-1 18-5 26l-1 28h-9l-1-28q-4-10-3-26z', c) + D('M' + (h - 6) + '-12h10l3 12H' + (h - 7) + 'z', INK) + (k ? '' : L('M' + (h - 5) + '-22h7', CREAM, 5)); }
    var nf = P(b, 22, -58, leg(22)), ff = P(b, 33, -58, leg(33, 1)), nb = P(b, -38, -58, leg(-38)), fb = P(b, -28, -58, leg(-28, 1));
    b.el.insertBefore(ff.el, nf.el); b.el.insertBefore(fb.el, nf.el);
    a.legs = [[nf, fb], [ff, nb]];
    var t = a.tor = P(b, 0, -60);
    a.tail = P(t, -50, -86, D('M-47-90q-14-6-19 3 6 11 20 8z', CREAM) + D('M-47-91q-12-7-18-1 8 5 18 7z', K));
    P(t, 0, -60, D('M-52-78Q-52-98-26-97 6-90 28-98 46-96 44-72 40-50 8-50L-30-50Q-52-52-52-78z', B) + D('M-44-56Q-10-48 30-55 20-48 4-48h-34q-10-2-14-8z', CREAM, .75) + SH('M-52-78q0-10 6-14Q-42-60 38-58 30-50 8-50h-38Q-52-52-52-78z') + C(-34, -86, 3, CREAM) + C(-24, -89, 2.600, CREAM) + C(-26, -80, 2.600, CREAM) + D('M-14-95Q0-92 14-94L17-62Q0-56-17-62z', RED) + D('M-17-67Q0-61 17-67v5Q0-56-17-62z', GOLD));
    var n = a.neck = P(t, 32, -80, D('M18-88Q34-106 38-128L60-122Q58-86 42-68 24-66 18-88z', B) + SH('M18-88Q34-106 38-128l5 1Q42-100 28-72 20-76 18-88z') + L('M26-94Q40-82 53-88', RED, 8) + C(43, -79, 5.500, GOLD) + L('M43-79v3', WOODD, 2));
    a.glow = P(n, 85, -126, C(85, -126, 26, '#ff5148', .16) + C(85, -126, 16, '#ff5148', .28));
    a.side1 = P(n, 48, -128, D('M36-134Q24-146 16-143 20-129 36-126z', B) + D('M33-133q-7-6-12-6 4 7 12 9z', '#e8a583') +
      L('M43-142Q34-156 38-174M37-162Q28-164 25-172M39-152q-9 0-13-5', A, 5.500) + L('M52-143Q56-156 66-166M57-154Q55-164 60-173M60-159q8 1 13-3', '#d3b588', 5) +
      D('M34-130Q36-146 52-145 64-143 70-133 86-130 87-121 86-110 70-111 56-110 46-112 33-116 34-130z', B) + D('M64-122Q72-131 82-129 89-125 87-119 85-110 70-111 60-111 64-122z', '#f0d9bd') + L('M83-114q-7 4-13 1', INK, 2.200) + C(60, -121, 4.500, '#e8605c', .4) + C(85, -126, 7.500, '#f0453f') + C(82.500, -128.500, 2, '#fff', .8));
    a.eyes = P(a.side1, 59, -132, E(59, -132, 3.200, 4.600, INK) + C(60.300, -133.800, 1.300, '#fff'));
    a.front = P(n, 49, -126, L('M41-142Q30-154 32-172M32-160Q23-161 19-169M35-151q-9 1-14-4', A, 5.500) + L('M57-142Q68-154 66-172M66-160Q75-161 79-169M63-151q9 1 14-4', A, 5.500) + D('M35-134Q20-144 12-138 18-124 36-125z', B) + D('M63-134Q78-144 86-138 80-124 62-125z', B) +
      D('M32-133q-9-5-14-4 5 7 15 8zM66-133q9-5 14-4-5 7-15 8z', '#e8a583') + D('M49-147Q68-147 67-126 66-103 49-102 32-103 31-126 30-147 49-147z', B) + D('M49-124Q65-123 64-112 62-100 49-100 36-100 34-112 33-123 49-124z', '#f0d9bd') + L('M41-107q8 6 16 0', INK, 2.400) + C(36, -118, 4.500, '#e8605c', .4) + C(62, -118, 4.500, '#e8605c', .4) + C(49, -118, 8.500, '#f0453f') + C(46.500, -121, 2.200, '#fff', .8));
    a.front.set({ sx: .2, o: 0 });
    a.eyes2 = P(a.front, 49, -131, E(41, -131, 3.500, 5, INK) + E(57, -131, 3.500, 5, INK) + C(42.300, -133, 1.500, '#fff') + C(58.300, -133, 1.500, '#fff'));
    a.loose = [{ p: n, b: 0, a: 4, lag: .1 }, { p: a.tail, b: 0, a: 14, lag: .2 }];
    a.up = [];
    return a;
  }
  function pulse(a, t0, t1) { a.glow.wag(t0, 620, Math.ceil((t1 - t0) / 620), { o: .35, sx: .85, sy: .85 }, { o: 1, sx: 1, sy: 1 }); }
  /* the reindeer turns its head to the viewer and back */
  function face(a, t, on) {
    var s = on ? a.side1 : a.front, n = on ? a.front : a.side1;
    s.go(t, 130, { sx: .25 }, IN).go(t + 130, 1, { o: 0 }, LIN);
    n.go(t + 129, 1, { o: 1 }, LIN).go(t + 131, 190, { sx: 1 }, BACK);
    a.neck.go(t, 300, { r: on ? -6 : 0 });
    return t + 330;
  }

  function robin(par, x) {
    var a = new Actor(par, x, { L: 14, th: 20, T: 300, sh: 15 }), b = a.bob, B = '#94694c', K = '#76503a';
    a.legs = [[P(b, -3, -12, L('M-3-12V-1M-3-1h6M-3-1h-3', WOODD, 2.600))], [P(b, 4, -12, L('M4-12V-1M4-1h6M4-1h-3', WOODD, 2.600))]];
    var t = a.tor = P(b, 0, -14);
    a.wf = P(t, 2, -34, D('M-6-36Q-4-14-18-8-28-22-20-34z', K)); a.wf.set({ o: 0 });
    a.tail = P(t, -16, -22, D('M-13-27L-37-23-35-15-12-17z', K));
    P(t, 0, -14, D('M-20-24Q-20-40 0-42 20-42 21-25 20-8 0-8-18-9-20-24z', B) + D('M2-9Q22-10 22-28 18-38 10-38 0-30-1-20-2-12 2-9z', '#fff4df'));
    a.head = P(t, 6, -36, C(8, -44, 16, B) + D('M10-55Q26-54 24-40 25-24 14-20 2-22-1-32-2-50 10-55z', '#e2503f') + D('M23-48l11 5-11 4z', '#f2a03d'));
    a.eyes = P(a.head, 13, -46, E(13, -46, 2.900, 3.600, INK) + C(14.200, -47.300, 1.100, '#fff'));
    a.wn = P(t, 0, -34, D('M4-36Q8-18-8-12-24-10-31-15-20-20-17-31-8-40 4-36z', K) + L('M-22-15q8-1 14-7M-17-20q7-1 12-6', '#5d3d2d', 1.800));
    a.loose = []; a.up = [];
    return a;
  }
  function flap(a, t0, t1) {
    a.wf.go(t0, 1, { o: 1 }, LIN); a.root.go(t0, 1, {}, LIN);
   
    for (var t = t0, i = 0; t < t1; t += 85, i++) { a.wn.go(t, 85, { r: i % 2 ? 30 : 118, sy: i % 2 ? 1 : 1.150 }); a.wf.go(t, 85, { r: i % 2 ? 30 : 126 }); }
    a.wn.go(t1, 130, { r: 0, sy: 1 }, OUT); a.wf.go(t1, 60, { r: 0 }).go(t1 + 60, 1, { o: 0 }, LIN);
    a.legs.forEach(function (g) { g[0].go(t0, 120, { sy: .4, r: 35 }).go(t1 - 260, 200, { sy: 1, r: -14 }).go(t1, 60, { r: 0 }); });
  }

  /* ---------- props ---------- */
  function box(x, y, w, h, c, r) {
    return '<rect x="' + (x - w / 2) + '" y="' + (y - h) + '" width="' + w + '" height="' + h + '" rx="2" fill="' + c + '"/>' + D('M' + (x - w / 2) + ' ' + (y - h) + 'h' + w * .3 + 'v' + h + 'h-' + w * .3 + 'z', '#231a48', .14) +
      '<rect x="' + (x - 4) + '" y="' + (y - h) + '" width="8" height="' + h + '" fill="' + r + '"/><rect x="' + (x - w / 2) + '" y="' + (y - h * .58) + '" width="' + w + '" height="6" fill="' + r + '"/>' +
      '<g transform="translate(' + x + ' ' + (y - h) + ')">' + L('M0 0Q-13-3-10-10-3-13 0 0 3-13 10-10 13-3 0 0', r, 3.800) + '</g>';
  }
  function minibox(x, y, w, h, c, r) { return '<rect x="' + (x - w / 2) + '" y="' + (y - h) + '" width="' + w + '" height="' + h + '" rx="2" fill="' + c + '"/><rect x="' + (x - 3) + '" y="' + (y - h) + '" width="6" height="' + h + '" fill="' + r + '"/>' + L('M' + x + ' ' + (y - h) + 'q-9-2-7-7 5-2 7 7 2-9 7-7 2 5-7 7', r, 3); }
  function puffAt(par, x, y, r) { return P(par, x, y, C(x, y, r, '#fff', .9) + C(x + r * .9, y + r * .4, r * .6, '#fff', .9) + C(x - r * .9, y + r * .3, r * .7, SNOWD)).set({ o: 0, sx: .3, sy: .3 }); }
  function poof(p, t, dx, dy, s, d) { p.go(t, 1, { x: 0, y: 0, o: 1, sx: .3, sy: .3 }, LIN).go(t + 1, d || 520, { x: dx, y: dy, sx: s || 1.300, sy: s || 1.300, o: 0 }, OUT); }

  /* ---------- the acts. Each gets the stage g {W: width in its own units, X: a free spot, act, el}
     and returns its length in ms ---------- */
  var A = {}, INFO = {};
  function def(name, o, f) { A[name] = f; INFO[name] = o; }

  def('presents', { n: 1, walk: 1 }, function (g) {
    var a = elf(g, -70), t, S = [], par, X = g.X;
    hold(a, -62, -66); a.tor.set({ r: -5 });
    var y = -52, spec = [[50, 30, '#c4574f', GOLD], [42, 26, '#4f8a9b', CREAM], [36, 24, '#7a6cc0', GOLD], [24, 20, '#3f8a6d', '#ff9d7a']];
    par = a.tor;
    spec.forEach(function (s) { par = P(par, 46, y, box(46, y, s[0], s[1], s[2], s[3])); S.push(par); y -= s[1] + (0); });
    a.tor.el.appendChild(a.an.el);
    S[0].set({ r: 5 });
    S.forEach(function (s, i) { if (i) a.loose.push({ p: s, b: 0, a: 1.500 + i * 1.200, lag: .1 + i * .18, slow: 1 }); });
    t = a.to(0, X);
    var w0 = t; t = a.stop(t, 200);
    /* it tips back over him, he scuttles back under it; it tips forward, he scuttles after it */
    a.tor.go(t, 260, { r: -14 });
    S.forEach(function (s, i) { if (i) s.go(t + i * 50, 420, { r: -8 - i * 3 }, IO); });
    t = a.walk(t + 330, 3, { back: 1, T: 300 }); t = a.stop(t, 60);
    a.tor.go(t, 300, { r: 6 });
    S.forEach(function (s, i) { if (i) s.go(t + i * 50, 420, { r: 9 + i * 3 }, IO); });
    t = a.walk(t + 330, 5, { T: 280 }); t = a.stop(t, 60);
    a.tor.go(t, 300, { r: -5 });
    S.forEach(function (s, i) { if (i) s.go(t + i * 40, 260, { r: -5 }).go(t + 280 + i * 40, 240, { r: 3 }).go(t + 540 + i * 40, 240, { r: 0 }); });
    S[3].go(t + 820, 200, { y: -30, r: -14 }, OUT).go(t + 1040, 180, { y: 0, r: 0 }, IN).go(t + 1220, 90, { sy: .85 }).go(t + 1310, 130, { sy: 1 }, BACK);
    a.look(t + 900, -7); a.head.go(t + 900, 250, { r: -6 });
    a.eyes.go(t + 1500, 80, { sy: .1 }).go(t + 1900, 90, { sy: 1 });
    a.tor.go(t + 1450, 260, { sy: 1.040 }).go(t + 1750, 320, { sy: .960 }).go(t + 2080, 200, { sy: 1 });
    t += 2350; a.look(t, 0); a.head.go(t, 200, { r: 0 });
    a.blink(0, w0);
    return a.to(t + 120, g.W + 110);
  });

  def('treesled', { n: 1, walk: 1 }, function (g) {
    var X = g.X, s = P(g, 0, 0), t, a, i;
    /* a fir lying on its side: skirts to the left, tip to the right */
    function tier(x, y0, y1, tip, c) { var m = (y0 + y1) / 2, h = (y1 - y0) / 4; return D('M' + tip + ' -54Q' + (x + (tip - x) * .45) + ' ' + (m - h * .8) + ' ' + x + ' ' + y0 + 'q-9 ' + h * .5 + ' 2 ' + h + ' -9 ' + h * .5 + ' 0 ' + h + ' -9 ' + h * .5 + ' 0 ' + h + ' -9 ' + h * .5 + ' -2 ' + h + 'Q' + (x + (tip - x) * .45) + ' ' + (m + h * .8) + ' ' + tip + ' -54z', c) +
      L('M' + (x + 2) + ' ' + (y0 + 1) + 'Q' + (x + (tip - x) * .45) + ' ' + (m - h * .8) + ' ' + (tip - (tip - x) * .25) + ' ' + (m - h * .35), '#eef0fb', 6); }
    P(s, 0, 0, shadow(78));
    var r = P(s, 62, -17, L('M62-17L118-46', WOODD, 3));
    P(s, 0, 0, L('M-62-4H54Q72-4 72-20M-44-4v-16M38-4v-16', GOLD, 5) + '<rect x="-66" y="-25" width="122" height="8" rx="3" fill="#c4574f"/>');
    var tr = P(s, 0, -26, D('M-88-61h30v14h-30z', WOODD) + C(-88, -54, 7, '#8d5a3d') + tier(-58, -98, -24, 14, '#1f5a4c') + tier(-26, -89, -26, 48, '#267060') + tier(8, -80, -31, 88, '#2f8370') +
      L('M-20-24Q-30-56-18-93M30-26Q20-56 32-74', '#e0a354', 4) + C(-44, -48, 5, RED) + C(-6, -42, 5, GOLD) + C(20, -62, 4.500, '#8fd6ff') + C(-30, -72, 4.500, '#ff9d7a') + C(48, -50, 4.500, RED) + D('M90-70l4.500 10 11 1-8 7.500 2.500 11-10-6-10 6 2.500-11-8-7.500 11-1z', GOLD));
    a = elf(g, -30, { T: 620 }); a.arms.forEach(function (z) { z.busy = 1; }); a.an.set({ r: 62 }); a.af.set({ r: 50 }); a.tor.set({ r: 13 });
    var gap = 146; s.set({ x: a.x - gap });
    function haul(t0, n, o) { var x0 = a.x, t1 = a.walk(t0, n, o); s.go(t0, t1 - t0, { x: s.p.x + (a.x - x0) }, LIN); for (var i = 0; i < n; i++) tr.go(t0 + i * 310, 90, { y: -2.500, r: -.8 }, OUT).go(t0 + i * 310 + 90, 200, { y: 0, r: 0 }); return t1; }
    t = haul(0, a.steps(X)); a.blink(0, t);
    /* it sticks: he is yanked back */
    s.go(t, 60, { x: s.p.x + 6 }, OUT); tr.go(t, 90, { r: 3 }, OUT).go(t + 90, 250, { r: 0 }, BACK);
    a.tor.go(t, 120, { r: -12 }, OUT).go(t + 120, 300, { r: 0 }, IO); a.an.go(t, 120, { r: 78 }).go(t + 200, 200, { r: 30 }); a.tip.go(t, 120, { r: -30 }).go(t + 120, 300, { r: 0 });
    t = a.stop(t + 400, 260); r.go(t - 200, 250, { r: 9, sx: .92 });
    a.look(t, -7); t += 600; a.look(t, 0); t = a.turn(t + 100);
    a.an.go(t, 200, { r: -72 }); a.af.go(t, 200, { r: -66 }); r.go(t, 200, { r: 2, sx: 1 });
    t += 260;
    for (i = 0; i < 3; i++) {
      a.tor.go(t, 220, { r: 8, sy: .96 }, IO).go(t + 220, 240, { r: -20 - i * 3, sy: 1.020 }, SNAP); a.tip.go(t + 240, 200, { r: 24 }).go(t + 440, 200, { r: 0 });
      a.eyes.go(t + 220, 70, { sy: .15 }).go(t + 520, 80, { sy: 1 });
      if (i < 2) { tr.go(t + 280, 110, { r: 3 + i }, OUT).go(t + 400, 220, { r: 0 }, BACK); t += 640; } else t += 330;
    }
    /* free! the sledge shoots past and he hops out of its way */
    s.go(t, 640, { x: s.p.x + 250 }, OUT); tr.go(t, 160, { r: -7 }, OUT).go(t + 160, 260, { r: 3 }).go(t + 420, 240, { r: 0 });
    r.go(t, 120, { r: 60, sx: .7 }).go(t + 640, 1, { r: 0, o: 0 }, LIN);
    a.jump(t - 60, 92, 520); a.tor.go(t, 200, { r: 0 }); a.an.go(t, 200, { r: 140 }).go(t + 480, 200, { r: 6 }); a.af.go(t, 200, { r: -140 }).go(t + 480, 200, { r: -6 });
    t += 900; a.look(t, -7); a.eyes.go(t + 250, 80, { sy: .1 }).go(t + 420, 80, { sy: 1 });
    a.look(t + 700, 0); t = a.turn(t + 800);
    /* now he pushes it from behind */
    a.an.go(t, 200, { r: -74 }); a.af.go(t, 200, { r: -80 }); a.tor.go(t, 200, { r: 9 });
    var back = s.p.x - 122 - a.x, n = a.steps(a.x + Math.max(1, back)); if (back > 10) t = a.walk(t, n);
    t = haul(t, a.steps(g.W + 200), { T: 520 });
    return t;
  });

  def('cane', { n: 2, walk: 1 }, function (g) {
    var X = g.X, k = Math.random() * 2 | 0, b = elf(g, -290, { k: k }), f = elf(g, -80, { k: 2 + (k + 1) % 2 }), c = P(g, 0, 0), cb = P(c, 0, -46), t, i;
    var s = '', x; for (x = -52; x < 240; x += 26) s += D('M' + x + '-55h13l-9 18h-13z', RED);
    P(cb, 0, -46, L('M-46-46H252Q280-46 280-66T254-86', CREAM, 18) + s + L('M268-50l9 6M274-63h12M266-78l8-8', RED, 9).replace(/round/g, 'butt') + SH('M-54-45q1 6 8 7H252q14 0 22-8l4 3q-10 6-26 6H-46q-8 0-8-8z') + C(24, -45, 8, b.c.hat) + C(18, -50, 3.500, b.c.hat) + C(218, -45, 8, f.c.hat) + C(212, -50, 3.500, f.c.hat));
    [b, f].forEach(function (a) { hold(a, -38, -30); });
    c.set({ x: b.x });
    function go(t, n) { var x0 = b.x; b.walk(t, n); f.walk(t, n); c.go(t, n * 230, { x: c.p.x + b.x - x0 }, LIN); for (var i = 0; i < n; i++) cb.go(t + i * 230, 115, { y: 3 }, IN).go(t + i * 230 + 115, 115, { y: 0 }, OUT); return t + n * 230; }
    t = go(0, f.steps(X + 100)); b.blink(0, t); f.blink(300, t);
    /* the front one stops dead to wave; the back one walks into the cane */
    f.stop(t); f.look(t + 200, -8);
    var x0 = b.x; b.walk(t, 1); c.go(t, 230, { x: c.p.x + 14 }, LIN).go(t + 230, 260, { x: c.p.x }, BACK);
    b.stop(t + 250); b.tor.go(t + 260, 110, { r: 16 }, OUT).go(t + 380, 300, { r: -6 }).go(t + 700, 200, { r: 0 }); b.tip.go(t + 660, 160, { r: 0 });
    b.eyes.go(t + 250, 60, { sy: .1 }).go(t + 640, 100, { sy: 1 });
    f.tor.go(t + 330, 100, { r: 9 }, OUT).go(t + 450, 260, { r: 0 }, BACK);
    f.af.go(t + 700, 260, { r: -132 }, BACK); f.af.wag(t + 980, 170, 7, { r: -92 }, { r: -130 }); f.af.go(t + 2250, 260, { r: -30 });
    f.head.go(t + 760, 240, { r: -6 }); f.head.go(t + 2200, 260, { r: 0 });
    b.head.go(t + 900, 200, { r: 10 }).go(t + 1300, 200, { r: -8 }).go(t + 2100, 200, { r: 0 }); b.look(t + 1300, -7); b.look(t + 2100, 0);
    b.eyes.go(t + 1500, 70, { sy: .1 }).go(t + 1590, 90, { sy: 1 });
    f.look(t + 2250, 0); t += 2600;
    b.x = x0 + b.half();
    /* off again, the back one half a step behind and catching up */
    c.go(t, 1, {}, LIN);
    return go(t, b.steps(g.W + 80));
  });

  def('snowman', { n: 1, walk: 1 }, function (g) {
    var a = snowman(g, -60, { bird: 1 }), t = 0, n = Math.max(3, Math.round((g.X + 60) / 112)), i;
    for (i = 0; i < n; i++) t = bound(a, t, 112);
    t += 200; a.blink(0, t);
    a.look(t, -8); a.head.go(t, 240, { r: -5 });
    t += 350;
    /* raises his hat, and somebody lives in it */
    a.an.go(t, 380, { r: 72, sx: 1.450 }, IO); a.tor.go(t, 380, { r: -4 });
    a.hat.go(t + 330, 120, { y: 3, sy: .95 }).go(t + 460, 380, { y: -20, x: -17, r: -62, sy: 1 }, BACK); a.an.go(t + 470, 360, { r: 86, sx: 1.550 }, BACK);
    a.bird.go(t + 700, 260, { sx: 1, sy: 1 }, BACK).wag(t + 1300, 150, 4, { r: 13 }, { r: -13 }); a.bird.go(t + 1900, 100, { r: 0 });
    a.eyes.go(t + 900, 90, { sy: .12 }).go(t + 1500, 90, { sy: 1 });
    a.head.go(t + 860, 260, { r: 8 }).go(t + 1550, 260, { r: -4 });
    a.bird.go(t + 2150, 160, { sx: 0, sy: 0 }, IN);
    a.hat.go(t + 2200, 260, { y: 0, x: 0, r: 0 }, IN).go(t + 2460, 80, { sy: .85 }).go(t + 2540, 180, { sy: 1 }, BACK);
    a.head.go(t + 2460, 80, { sy: .93, r: 0 }).go(t + 2540, 180, { sy: 1 }, BACK);
    a.an.go(t + 2200, 260, { r: 72, sx: 1.450 }).go(t + 2500, 320, { r: 0, sx: 1 }, BACK); a.tor.go(t + 2500, 200, { r: 0 });
    a.look(t + 2700, 0); t += 3000;
    var t2 = t; while (a.x < g.W + 80) t = bound(a, t, 124, 40);
    a.blink(t2, t); return t;
  });

  function chuckle(a, t, n) {
    a.mouth.go(t, 120, { sy: 1 }); a.head.go(t, 200, { r: -9 });
    a.belly.wag(t, 110, n, { sy: .93, sx: 1.040, y: 3 }, { sy: 1.040, sx: .98, y: -3 }); a.tor.wag(t + 40, 110, n, { y: 2.500 }, { y: -2 });
    a.eyes.go(t + 80, 80, { sy: .18 }).go(t + n * 110, 100, { sy: 1 });
    a.sack.wag(t + 80, 110, n, { r: 3 }, { r: -2 }); a.tip.wag(t + 60, 110, n, { r: 14 }, { r: -8 });
    t += n * 110;
    a.belly.go(t, 160, { sy: 1, sx: 1, y: 0 }); a.tor.go(t + 40, 160, { y: 0 }); a.mouth.go(t, 160, { sy: .1 }); a.head.go(t, 260, { r: 0 }); a.tip.go(t + 60, 200, { r: 0 }); a.sack.go(t + 80, 200, { r: 0 });
    return t + 260;
  }
  def('santa', { n: 1, walk: 1, big: 1 }, function (g) {
    var a = santa(g, -90), t = a.to(0, Math.min(g.X, 900)); a.blink(0, t);
    t = a.stop(t, 420); a.look(t, -9); a.arms[0].busy = 1;
    a.af.go(t + 100, 160, { r: 12 }).go(t + 260, 380, { r: -140 }, BACK); a.tor.go(t + 260, 300, { r: -3 });
    t = a.af.wag(t + 660, 210, 7, { r: -102 }, { r: -142 });
    a.af.go(t, 360, { r: -30 }); t = chuckle(a, t + 60, 12); a.tor.go(t, 200, { r: 0 });
    t += 200; a.look(t, 0); a.arms[0].busy = 0; t = a.turn(t, 300);
    var t1 = a.to(t + 60, -100); a.blink(t, t1); return t1;
  });

  def('gingerbread', { n: 2, walk: 1 }, function (g) {
    var a = ginger(g, -60).lean(8), X = Math.max(g.X, 1000), t = a.to(0, X), i; a.blink(0, t);
    t = a.stop(t, 260); a.tor.go(t - 100, 200, { r: 0 }); a.look(t, -6); t += 200;
    /* catches his breath, then sees who is behind */
    a.an.go(t, 200, { r: 30 }); a.af.go(t, 200, { r: -30 });
    for (i = 0; i < 3; i++) a.tor.go(t + i * 420, 200, { sy: .94 }).go(t + i * 420 + 200, 200, { sy: 1.030 });
    a.tor.go(t + 1260, 100, { sy: 1 });
    var d = dog(g, -80), dT = d.T, tX = t + 1500, dist = X - 250 + 80, n = Math.round(dist / d.half());
    var td = Math.max(0, tX - n * dT / 2); var tdE = d.walk(td, n);
    t = Math.max(tX, tdE - 380);
    a.look(t - 700, 3); t = a.turn(t - 420, 200);
    a.eyes.go(t, 90, { sy: 1.350, sx: 1.200 }, BACK); a.an.go(t, 160, { r: 150 }, BACK); a.af.go(t, 160, { r: -150 }, BACK); a.jump(t, 34, 300);
    a.smile.go(t, 1, { o: 0 }, LIN); a.gasp.go(t, 1, { o: 1, sx: .4, sy: .4 }, LIN).go(t + 1, 160, { sx: 1.150, sy: 1.150 }, BACK);
    t += 640; a.eyes.go(t, 100, { sy: 1.120, sx: 1.050 }); a.look(t, 0); t = a.turn(t, 160); a.tor.go(t, 200, { r: 13 });
    var tg = a.to(t, g.W + 70);
    /* the dog skids, barks twice and gives chase */
    d.stop(tdE, 200); d.tor.go(tdE, 160, { r: -9 }, OUT).go(tdE + 160, 200, { r: 0 }); d.x += 30; d.root.go(tdE, 240, { x: d.x }, OUT);
    d.tail.wag(tdE + 680, 90, 8, { r: 20 }, { r: -20 });
    t = tdE + 420;
    for (i = 0; i < 2; i++) { d.head.go(t + i * 260, 90, { r: -16, y: -3 }, OUT).go(t + i * 260 + 90, 130, { r: 4, y: 0 }); d.bob.go(t + i * 260, 90, { y: -5 }, OUT).go(t + i * 260 + 90, 110, { y: 0 }, IN); }
    return Math.max(tg, d.to(tdE + 1080, g.W + 90));
  });

  def('penguin', { n: 1, walk: 1 }, function (g) {
    var a = penguin(g, -40), t = a.to(0, Math.min(g.X, 1050)), i, s = []; a.blink(0, t);
    for (i = 0; i < 3; i++) s.push(puffAt(a.root, -46, -8, 12));
    t = a.stop(t, 400); a.tor.go(t - 200, 150, { r: 0 });
    a.look(t, -8); t += 620; a.look(t, 3); a.arms.forEach(function (z) { z.busy = 1; });
    /* a think, a flap, a run-up and off on his tummy */
    a.an.wag(t + 200, 110, 6, { r: 85 }, { r: 25 }); a.af.wag(t + 200, 110, 6, { r: -85 }, { r: -25 });
    a.jump(t + 200, 12, 180); t += 900;
    a.tor.go(t, 220, { r: -16, sy: .93 }); a.root.go(t, 220, { x: a.x - 14 }); t += 260;
    a.legs.forEach(function (l, i) { l[0].go(t, 200, { r: 40, sy: 1 }).go(t + 200, 220, { r: 88 + i * 10, x: i ? -6 : 15, y: i ? 15 : 4 }); });
    a.bob.go(t, 230, { y: -44 }, OUT).go(t + 230, 230, { y: 4 }, IN).go(t + 460, 110, { y: -6 }, OUT).go(t + 570, 110, { y: 4 }, IN);
    a.tor.go(t, 420, { r: 84, sy: 1 }, IO); a.face.go(t + 200, 250, { r: -46, x: -2, y: 4 });
    a.an.go(t, 300, { r: 150 }); a.af.go(t, 300, { r: 22 }); a.an.wag(t + 700, 240, 12, { r: 135 }, { r: 158 });
    a.tail.go(t + 200, 260, { r: 30 }); a.tail.wag(t + 460, 120, 20, { r: 52 }, { r: 28 }); a.tip.go(t, 100, { r: 0 });
    var x1 = g.W + 120, dur = (x1 - a.x) / .62; a.x = x1; a.root.go(t, dur + 260, { x: x1 }, 'cubic-bezier(.3,.25,.7,.8)');
    for (i = 0; i * 240 < dur - 500; i++) poof(s[i % 3], t + 470 + i * 240, -130, -24 - (i % 2) * 16, 1.600, 620);
    a.blink(t + 500, t + dur); return t + dur + 260;
  });

  def('reindeer', { n: 1, walk: 1, big: 1 }, function (g) {
    var a = reindeer(g, -110), t = a.to(0, g.X), t1;
    a.blink(0, t); t1 = t; t = a.stop(t, 520);
    a.neck.go(t - 60, 420, { r: 26 }).go(t + 500, 100, { r: 30 }).go(t + 620, 100, { r: 24 }).go(t + 900, 300, { r: 0 }); t += 1300;
    t = face(a, t, 1); a.glow.go(t - 330, 200, { x: -36, y: 8 });
    a.glow.set({}); a.eyes2.go(t + 500, 80, { sy: .1 }).go(t + 600, 90, { sy: 1 }).go(t + 1500, 80, { sy: .1 }).go(t + 1640, 90, { sy: 1 });
    a.front.go(t + 700, 220, { r: 9 }).go(t + 1300, 240, { r: -5 }).go(t + 1800, 200, { r: 0 }); a.tail.wag(t + 300, 120, 8, { r: 20 }, { r: -14 });
    a.legs[0][0].go(t + 900, 160, { r: -24, sy: .8 }).go(t + 1060, 120, { r: 0, sy: 1 }, IN).go(t + 1240, 160, { r: -24, sy: .8 }).go(t + 1400, 120, { r: 0, sy: 1 }, IN);
    a.glow.go(t, 420, { sx: 1.500, sy: 1.500, o: 1 }).go(t + 500, 420, { sx: .9, sy: .9, o: .5 }).go(t + 1000, 420, { sx: 1.500, sy: 1.500, o: 1 }).go(t + 1500, 300, { sx: 1, sy: 1, o: .7 });
    t = face(a, t + 2050, 0); a.glow.go(t - 330, 200, { x: 0, y: 0 });
    var t2 = a.to(t + 80, g.W + 120); pulse(a, t + 100, t2); a.blink(t, t2); return t2;
  });

  /* an elf scoops, winds up and throws; returns the moment the ball leaves his hand */
  function lob(a, t) {
    a.arms.forEach(function (z) { z.busy = 1; });
    a.tor.go(t, 260, { r: 34, y: 4 }); a.an.go(t, 260, { r: -34 }).go(t + 280, 120, { r: -20 }).go(t + 400, 120, { r: -40 });
    a.tor.go(t + 560, 300, { r: -16, y: 0 }); a.an.go(t + 560, 320, { r: 120 }); a.af.go(t + 560, 320, { r: -95 });
    a.tor.go(t + 980, 130, { r: 18 }, SNAP).go(t + 1200, 260, { r: 0 }, BACK); a.an.go(t + 980, 70, { r: 200 }, IN).go(t + 1050, 90, { r: 300 }, OUT).go(t + 1240, 1, { r: -60 }, LIN).go(t + 1250, 260, { r: 6 }); a.af.go(t + 980, 200, { r: 30 }).go(t + 1240, 240, { r: -6 });
    a.tip.go(t + 1000, 160, { r: 26 }).go(t + 1180, 260, { r: 0 }, BACK);
    a.legs[1][0].go(t + 980, 140, { r: -18 }).go(t + 1250, 200, { r: 0 });
    return t + 1050;
  }
  function ballFrom(g, a, x0, y0, x1, y1, t, d, h) {
    var w = P(g, 0, 0).set({ x: x0, o: 0 }), b = P(w, 0, 0, C(0, 0, 9, '#fff') + D('M-9 0a9 9 0 0 0 16 5q-11 2-16-5z', SNOWD)).set({ y: y0 });
    w.go(t, 1, { o: 1 }, LIN).go(t + 1, d, { x: x1 }, LIN).go(t + d + 1, 1, { o: 0 }, LIN);
    b.go(t, d * .45, { y: Math.min(y0, y1) - h }, OUT).go(t + d * .45, d * .55, { y: y1 }, IN);
  }
  function giggle(a, t, n) { a.tor.wag(t, 100, n, { y: 3, sy: .97 }, { y: -1, sy: 1.020 }); a.tor.go(t + n * 100, 100, { y: 0, sy: 1 }); a.eyes.go(t, 80, { sy: .2 }).go(t + n * 100, 80, { sy: 1 }); a.tip.wag(t + 50, 100, n, { r: 12 }, { r: -8 }); a.tip.go(t + 50 + n * 100, 100, { r: 0 }); return t + n * 100 + 100; }

  def('snowballs', { n: 2, walk: 1 }, function (g) {
    var X = Math.min(g.X, g.W - 900), k = Math.random() * 4 | 0, b = elf(g, -60, { k: k, T: 400 }), a = elf(g, -560, { k: (k + 1 + (Math.random() * 3 | 0)) % 4, T: 400 }), t, tb, r, i, sp = [], gap = 440;
    b.fly = a.fly = 7; b.gain = a.gain = 1.150;
    var ta = a.to(0, X); tb = b.to(0, X + gap); a.blink(0, ta); b.blink(0, tb);
    a.stop(ta); tb = b.stop(tb, 200); tb = b.turn(tb);
    var hx = function () { return a.x + 34; }, tx = function () { return b.x - 34; };
    for (i = 0; i < 5; i++) sp.push(puffAt(g, 0, 0, 7));
    function splat(t, x, y) { sp.forEach(function (p, i) { p.go(t, 1, { x: x, y: y, o: 1, sx: .5, sy: .5 }, LIN).go(t + 1, 230, { x: x + [-34, -14, 10, 26, -26][i], y: y + [-22, -40, -34, -8, 12][i], sx: 1.100, sy: 1.100 }, OUT).go(t + 231, 330, { y: y + [30, 10, 14, 44, 50][i], o: 0 }, IN); }); }
    /* one: she ducks and it sails over */
    t = Math.max(ta + 330, tb) + 100;
    b.an.wag(t, 160, 6, { r: 140 }, { r: 108 }); b.arms[0].busy = b.arms[1].busy = 1; b.an.go(t + 960, 200, { r: 6 });
    r = lob(a, t); ballFrom(g, a, hx(), -92, b.x + 520, 20, r, 900, 34);
    b.eyes.go(r, 80, { sy: 1.300, sx: 1.100 }).go(r + 130, 60, { sy: .1, sx: 1 }).go(r + 640, 80, { sy: 1 });
    b.legs.forEach(function (l) { l[0].go(r + 130, 130, { sy: .5 }, OUT).go(r + 640, 180, { sy: 1 }, BACK); }); b.bob.go(r + 130, 130, { y: 18 }, OUT).go(r + 640, 180, { y: 0 }, BACK); b.tor.go(r + 130, 140, { r: 16, sy: .8 }, OUT).go(r + 640, 200, { r: 0, sy: 1 }, BACK); b.head.go(r + 130, 140, { r: 12, y: 8 }, OUT).go(r + 640, 200, { r: 0, y: 0 }, BACK);
    b.an.go(r + 130, 130, { r: 150 }).go(r + 660, 200, { r: 6 }); b.af.go(r + 130, 130, { r: -145 }).go(r + 660, 200, { r: -6 });
    splat(r + 900, b.x + 520, 14);
    /* he stamps; she thinks it is very funny */
    a.an.go(r + 700, 160, { r: 40 }); a.af.go(r + 700, 160, { r: -40 }); a.head.go(r + 700, 200, { r: 8 });
    for (i = 0; i < 3; i++) { a.legs[i % 2][0].go(r + 1000 + i * 260, 130, { sy: .7, r: -12 }, OUT).go(r + 1130 + i * 260, 80, { sy: 1, r: 0 }, IN); a.tor.go(r + 1210 + i * 260, 40, { y: 2, sy: .96 }).go(r + 1250 + i * 260, 70, { y: 0, sy: 1 }); }
    a.head.go(r + 1900, 240, { r: 0 }); a.an.go(r + 1900, 200, { r: 6 }); a.af.go(r + 1900, 200, { r: -6 });
    t = giggle(b, r + 980, 8);
    /* two: hers does not miss */
    r = lob(b, t); ballFrom(g, b, tx(), -92, a.x + 24, -96, r, 560, 30);
    t = r + 560; splat(t, a.x + 22, -96);
    a.eyes.go(t - 180, 60, { sy: 1.300 }).go(t - 20, 30, { sy: .1 });
    var mask = P(a.face, 9, -96, D('M-8-104Q-6-112 6-110 18-114 24-104 30-94 20-88 10-80 0-86-12-90-8-104z', '#fff') + D('M-8-98q-1 9 8 12 10 6 20-2-14 4-28-10z', SNOWD)).set({ o: 0 });
    mask.go(t, 1, { o: 1 }, LIN);
    a.tor.go(t, 100, { r: -20 }, OUT).go(t + 110, 340, { r: 0 }, BACK); a.head.go(t, 90, { r: -16 }, OUT).go(t + 100, 300, { r: 0 }, BACK); a.tip.go(t, 120, { r: -40 }).go(t + 130, 260, { r: 0 }, BACK); a.an.go(t, 120, { r: -70 }).go(t + 300, 260, { r: 6 }); a.af.go(t, 120, { r: -100 }).go(t + 300, 260, { r: -6 });
    a.head.wag(t + 900, 80, 8, { r: 13 }, { r: -13 }); a.head.go(t + 1540, 80, { r: 0 }); a.tip.wag(t + 930, 80, 8, { r: -30 }, { r: 30 }); a.tip.go(t + 1580, 90, { r: 0 });
    mask.go(t + 1080, 260, { y: 26, o: 0 }, IN); splat(t + 1080, a.x + 22, -90); a.eyes.go(t + 1500, 90, { sy: 1 });
    giggle(b, t + 200, 9); b.jump(t + 1150, 26, 260);
    t = giggle(a, t + 1700, 7);
    b.arms.concat(a.arms).forEach(function (z) { z.busy = 0; });
    var e1 = b.turn(t - 700); e1 = b.to(e1, g.W + 80); var e2 = a.to(t, g.W + 80); a.blink(t, e2);
    return Math.max(e1, e2);
  });

  def('lamplighter', { n: 1, walk: 1, big: 1 }, function (g) {
    var X = g.stage(Math.random() < .5 ? 600 : 890) - 96, l = P(g, 0, 0).set({ x: X + 96, sy: 0, sx: .6 }), t, i;
    P(l, 0, 0, shadow(24) + D('M-13 0q0-9 13-9t13 9z', SNOW) + D('M-4-6h8v-168h-8z', INK) + D('M-9-20h18v-7H-9zM-7-120H7v-6H-7z', INK));
    var glow = P(l, 0, -196, C(0, -196, 92, '#ffcf8a', .16) + C(0, -196, 56, '#ffcf8a', .3)).set({ o: 0 });
    P(l, 0, -174, D('M-14-174h28l6-40h-40z', '#4b4478'));
    var lit = P(l, 0, -196, D('M-13-176h26l5-36h-36z', '#ffd27a') + D('M0-206q10 12 5 20-5 6-10 0-5-8 5-20z', '#fff4df')).set({ o: 0 });
    P(l, 0, -174, L('M-14-174h28l6-40h-40zM0-174v-40', INK, 4) + D('M-26-213h52L10-230H-10z', INK) + D('M-26-215q6-12 16-15 10-5 20 0 12 4 16 15-6 6-13 1-7 5-13 0-7 6-14 0-7 4-12-1z', '#eef0fb') + '<g transform="translate(0 -122)">' + D('M0 0Q-18-12-20 2-16 12 0 2 16 12 20 2 18-12 0 0z', RED) + D('M-2 1l-9 18 8-1 3-15 4 15 8 0-9-17z', REDD) + '</g>');
    var a = elf(g, -60, { stilts: 58 });
    l.go(500, 420, { sy: 1, sx: 1 }, BACK);
    a.af.set({ r: -60 }); a.arms[1].busy = 1;
    var pole = P(a.af, 7, -39, L('M7-30L-1-6', WOOD, 1, .01) + L('M7-58L7 34', WOOD, 4.500)), fl = P(pole, 7, 38, D('M7 30q9 8 5 17-5 7-10 0-4-9 5-17z', '#ffb63d') + D('M7 37q5 5 2 9-2 3-5 0-1-4 3-9z', CREAM));
    pole.set({ r: -70 });
    t = a.to(0, X); a.blink(0, t); t = a.stop(t, 420);
    a.look(t, 2); a.head.go(t, 260, { r: -14 });
    /* a wobble on the stilts first */
    a.bob.go(t + 200, 220, { r: -5 }).go(t + 420, 280, { r: 5 }).go(t + 700, 240, { r: -2 }).go(t + 940, 160, { r: 0 }); a.an.go(t + 200, 200, { r: 110 }).go(t + 420, 240, { r: 60 }).go(t + 940, 260, { r: 10 });
    t += 1150;
    a.af.go(t, 520, { r: -112 }, IO); pole.go(t, 520, { r: -32 }); a.tor.go(t, 520, { r: 5 });
    lit.go(t + 760, 60, { o: 1 }).go(t + 860, 60, { o: .3 }).go(t + 960, 80, { o: 1 }); glow.go(t + 960, 700, { o: 1 }, OUT);
    a.af.go(t + 1200, 420, { r: -60 }); pole.go(t + 1200, 420, { r: -70 }); a.tor.go(t + 1200, 420, { r: 0 });
    a.look(t + 1300, -8); a.head.go(t + 1300, 260, { r: -4 }); a.an.go(t + 1500, 320, { r: 150 }, BACK); a.an.wag(t + 1850, 150, 5, { r: 108 }, { r: 140 }); a.an.go(t + 2620, 260, { r: 6 });
    a.eyes.go(t + 1700, 80, { sy: .1 }).go(t + 2000, 90, { sy: 1 });
    a.look(t + 2650, 0); a.head.go(t + 2650, 260, { r: 0 }); t += 2950;
    for (i = 0; i < 9; i++) glow.go(t + i * 700, 350, { o: .72 }).go(t + i * 700 + 350, 350, { o: 1 });
    var e = a.to(t, g.W + 80); a.blink(t, e); t = Math.max(e, t + 6400);
    glow.go(t, 300, { o: 0 }); lit.go(t, 300, { o: 0 }); l.go(t + 300, 340, { sy: 0, sx: .6 }, 'cubic-bezier(.5,-.6,.8,.5)');
    return t + 660;
  });

  def('buildsnowman', { n: 2, walk: 1 }, function (g) {
    var X = Math.min(g.X, g.W - 700), a = elf(g, -140, { T: 560 }), t, i;
    var b = P(g, 0, 0).set({ x: a.x + 62 }), sh = P(b, 0, 0, shadow(36)).set({ sx: .5, sy: .5 }), size = P(b, 0, 0).set({ sx: .42, sy: .42 });
    var roll = P(size, 0, -34, C(0, -34, 35, SNOW) + D('M-35-34a35 35 0 0 0 58 26Q-14-8-20-34-22-52-14-66-35-58-35-34z', SNOWD) + L('M8-56q9 3 12 11M-6-20q6 6 14 5', SNOWD, 3.500));
    hold(a, -62, -74); a.tor.set({ r: 13 });
    var n = a.steps(X), x0 = a.x; t = a.walk(0, n);
    b.go(0, t, { x: b.p.x + a.x - x0 }, LIN); size.go(0, t, { sx: 1, sy: 1 }, LIN); sh.go(0, t, { sx: 1, sy: 1 }, LIN); roll.go(0, t, { r: 360 * Math.max(2, Math.round((a.x - x0) / 185)) }, LIN);
    a.blink(0, t); t = a.stop(t, 300);
    /* the finished fellow is waiting, folded away, inside the first ball */
    var s = snowman(g, b.p.x); s.root.set({ o: 0 }); s.root.go(t, 1, { o: 1 }, LIN); b.go(t + 1, 1, { o: 0 }, LIN); size.go(t - 200, 198, { sx: 1.120, sy: .92 }, OUT); s.bob.set({ sx: 1.040, sy: 1.020 }); s.bob.go(t + 10, 200, { sx: 1, sy: 1 }, BACK);
    s.tor.set({ sx: 0, sy: 0, y: 26 }); s.head.set({ sx: 0, sy: 0, y: 14 }); s.hat.set({ o: 0 }); s.an.set({ sx: 0, sy: 0 }); s.af.set({ sx: 0, sy: 0 }); s.eyes.set({ sy: .1 }); s.tail.set({ sy: 0 });
    a.tor.go(t, 200, { r: 0 }); a.an.go(t, 200, { r: 6 }); a.af.go(t, 200, { r: -6 }); a.look(t, -7);
    t += 420; a.look(t, 0);
    function pop(p, t) { p.go(t, 300, { sx: 1.080, sy: 1.080, y: -8 }, BACK).go(t + 300, 130, { sx: 1.050, sy: .92, y: 2 }, IN).go(t + 430, 190, { sx: 1, sy: 1, y: 0 }, BACK); }
    function pat(t) { a.tor.go(t, 180, { r: 24 }).go(t + 200, 200, { r: 4 }, BACK); a.an.go(t, 160, { r: -40 }).go(t + 180, 220, { r: -120 }, BACK).go(t + 460, 100, { r: -88 }, IN).go(t + 560, 200, { r: -110 }); a.af.go(t, 160, { r: -50 }).go(t + 180, 220, { r: -130 }, BACK).go(t + 460, 100, { r: -96 }, IN).go(t + 560, 200, { r: -116 }); a.tip.go(t + 200, 160, { r: 18 }).go(t + 400, 260, { r: 0 }, BACK); }
    pat(t); pop(s.tor, t + 220); s.bob.go(t + 680, 90, { sy: .93, sx: 1.040 }).go(t + 780, 180, { sy: 1, sx: 1 }, BACK); t += 900;
    pat(t); pop(s.head, t + 220); s.tor.go(t + 860, 90, { sy: .95 }).go(t + 950, 160, { sy: 1 }, BACK); t += 900;
    s.an.go(t + 420, 260, { sx: 1, sy: 1 }, BACK); s.af.go(t + 560, 260, { sx: 1, sy: 1 }, BACK); s.tail.go(t + 200, 260, { sy: 1 }, BACK); t += 380;
    /* the hat goes on, and that is what does it */
    a.an.go(t - 380, 200, { r: 6 }); a.af.go(t - 380, 200, { r: -6 }); a.tor.go(t - 380, 200, { r: 0 }); t = a.walk(t - 260, 3, { back: 1, T: 420 }); t = a.stop(t, 120);
    var j = t + 260; a.tor.go(t, 240, { r: 8, sy: .9 }); a.tor.go(j + 60, 200, { r: 0, sy: 1 }); a.jump(j - 60, 40, 400); a.an.go(t, 240, { r: 40 }).go(j, 160, { r: -100 }, OUT).go(j + 560, 200, { r: 6 }); a.af.go(t, 240, { r: 30 }).go(j, 160, { r: -120 }, OUT).go(j + 560, 200, { r: -6 });
    s.hat.set({ y: 40, x: -70, r: -360, sx: .5, sy: .5 }); s.hat.go(j + 60, 1, { o: 1 }, LIN).go(j + 61, 240, { x: -26, y: -52, r: -130, sx: 1, sy: 1 }, OUT).go(j + 301, 140, { x: 0, y: 0, r: 0 }, IN).go(j + 440, 80, { sy: .85 }).go(j + 520, 180, { sy: 1 }, BACK);
    s.head.go(j + 440, 80, { sy: .93 }).go(j + 520, 180, { sy: 1 }, BACK);
    t = j + 1000; a.look(t - 200, -7); a.head.go(t - 200, 200, { r: -5 });
    s.eyes.go(t, 100, { sy: 1 }, BACK).go(t + 260, 70, { sy: .1 }).go(t + 340, 80, { sy: 1 }).go(t + 480, 70, { sy: .1 }).go(t + 560, 90, { sy: 1 });
    s.look(t + 700, -9); t += 900;
    a.look(t, 2); a.head.go(t, 120, { r: 0 }); a.eyes.go(t + 60, 80, { sy: 1.350, sx: 1.150 }).go(t + 700, 120, { sy: 1, sx: 1 });
    a.an.go(t + 60, 140, { r: 145 }, BACK).go(t + 640, 260, { r: 6 }); a.af.go(t + 60, 140, { r: -145 }, BACK).go(t + 640, 260, { r: -6 }); a.jump(t + 40, 30, 280);
    s.an.go(t + 300, 260, { r: 60 }, BACK).wag(t + 560, 140, 4, { r: 38 }, { r: 66 }); s.an.go(t + 1140, 200, { r: 0 }); s.look(t + 1200, 0);
    a.arms.forEach(function (z) { z.busy = 0; }); t += 1350;
    /* and off they go together */
    var t2 = t; while (s.x < g.W + 90) t2 = bound(s, t2, 122);
    var e = a.to(t + 700, g.W + 60); s.blink(t, t2); a.blink(t, e);
    return Math.max(e, t2);
  });

  def('robin', { n: 1 }, function (g) {
    var X = g.X, k = 1.250, w = P(g, 0, 0), a, t, i;
    w.set({ sx: k, sy: k }); a = robin(w, X / k - 420);
    a.root.ghost = 1;
    /* down in a long curve, lands with a bounce */
    a.bob.set({ y: -430, r: 14 }); a.x = X / k; a.root.go(0, 1900, { x: a.x }, OUT);
    a.bob.go(0, 1500, { y: -26, r: 8 }, 'cubic-bezier(.3,.5,.5,1)').go(1500, 250, { y: -34, r: -18 }).go(1750, 200, { y: 0, r: 0 }, IN).go(1950, 80, { sy: .8, sx: 1.100 }).go(2030, 180, { sy: 1, sx: 1 }, BACK);
    flap(a, 0, 1860); a.tail.go(1500, 200, { r: 40 }).go(1950, 260, { r: 0 }, BACK);
    var sh = P(w, 0, 0, shadow(17)); w.el.insertBefore(sh.el, a.root.el); sh.set({ x: a.x, o: 0, sx: .5, sy: .5 }); sh.go(1200, 750, { o: 1, sx: 1, sy: 1 }, IN);
    function hopTo(t, dx) { a.bob.go(t, 60, { sy: .86 }).go(t + 60, 110, { y: -14, sy: 1.040 }, OUT).go(t + 170, 110, { y: 0, sy: 1 }, IN).go(t + 280, 60, { sy: .9 }).go(t + 340, 90, { sy: 1 }); a.x += dx * a.f; a.root.go(t + 60, 220, { x: a.x }, LIN); sh.go(t + 60, 220, { x: a.x }, LIN); a.tail.go(t + 260, 90, { r: 24 }).go(t + 350, 130, { r: 0 }); return t + 430; }
    t = 2450; a.head.go(t, 90, { r: -16 }, SNAP); a.head.go(t + 450, 90, { r: 12 }, SNAP); a.head.go(t + 900, 90, { r: 0 }, SNAP); t += 1150;
    t = hopTo(t, 26); t = hopTo(t, 26); t = a.turn(t + 150, 130); a.head.go(t + 200, 90, { r: -14 }, SNAP).go(t + 600, 90, { r: 0 }, SNAP); t += 850;
    t = hopTo(t, 22);
    for (i = 0; i < 3; i++) { a.tor.go(t + i * 230, 90, { r: 48 }, IN).go(t + i * 230 + 100, 110, { r: 8 }); } a.tor.go(t + 700, 120, { r: 0 }); t += 950;
    t = a.turn(t, 130); a.head.go(t, 100, { r: -20 }, SNAP);
    /* a verse of song */
    a.tor.wag(t + 150, 120, 8, { sy: 1.060, r: -6 }, { sy: .96, r: -3 }); a.tor.go(t + 1120, 100, { sy: 1, r: 0 }); a.head.go(t + 1120, 120, { r: 0 }); a.tail.wag(t + 150, 120, 8, { r: 16 }, { r: 0 }); t += 1350;
    /* crouch and away */
    a.bob.go(t, 220, { sy: .76, sx: 1.080 }); t += 240; flap(a, t, t + 2300);
    a.bob.go(t, 200, { sy: 1.050, sx: 1, r: -24, y: -60 }, OUT).go(t + 200, 2000, { y: -560, r: -8, sy: 1 }, IO); a.x += 640; a.root.go(t, 2200, { x: a.x }, IN); sh.go(t, 300, { o: 0, sx: .4, sy: .4 });
    a.blink(1900, t); return t + 2200;
  });

  /* something that is thrown about: w slides along, b goes up, down and round */
  function tossed(g, art) {
    var w = P(g, 0, 0), b = P(w, 0, 0, art);
    return {
      w: w, b: b,
      put: function (x, y, o) { w.set({ x: x }); b.set(mix({ y: y }, o || {})); return this; },
      fly: function (t, d, x, y, h, r, s, ease) {
        var y0 = b.p.y, top = Math.min(y0, y) - h, up = Math.sqrt(y0 - top + 1), dn = Math.sqrt(y - top + 1), k = up / (up + dn), q = { y: top, r: b.p.r + (r - b.p.r) * k };
        if (s) q.sx = q.sy = b.p.sx + (s - b.p.sx) * k;
        w.go(t, d, { x: x }, ease || LIN); b.go(t, d * k, q, OUT).go(t + d * k, d * (1 - k), s ? { y: y, r: r, sx: s, sy: s } : { y: y, r: r }, IN); return t + d;
      },
      thud: function (t) { var k = b.p.sx; b.go(t, 80, { sy: k * .84, sx: k * 1.080 }, OUT).go(t + 80, 170, { sy: k, sx: k }, BACK); }
    };
  }
  function spark(x, y, r) { return D('M' + x + ' ' + (y - r) + 'L' + (x + r * .25) + ' ' + (y - r * .25) + ' ' + (x + r) + ' ' + y + ' ' + (x + r * .25) + ' ' + (y + r * .25) + ' ' + x + ' ' + (y + r) + ' ' + (x - r * .25) + ' ' + (y + r * .25) + ' ' + (x - r) + ' ' + y + ' ' + (x - r * .25) + ' ' + (y - r * .25) + 'z', '#ffe9a8'); }

  def('delivery', { n: 1, walk: 1, big: 1 }, function (g) {
    /* the tree stands at 745: he comes up to it from whichever side he is on */
    var X = g.stage(g.act.dir > 0 ? 628 : 862), gift = tossed(g, box(0, 0, 46, 36, '#c4574f', GOLD)), a = santa(g, -100), t, t1, i, st = [];
    t = a.to(0, X - 260, { T: 560 }); a.lift = .68; a.arms[0].busy = 1; a.tor.go(t, 300, { r: 7 }); a.af.go(t, 300, { r: -62 });
    t = a.to(t, X, { T: 900 }); a.blink(0, t); t = a.stop(t, 380); t1 = t;
    a.tor.go(t, 300, { r: 0 });
    /* a look round: nobody about */
    a.look(t, -16, 240); a.head.go(t, 240, { r: -4 }); a.look(t + 750, 4, 240); a.head.go(t + 750, 240, { r: 3 }); t += 1400;
    /* a tap of the nose, and the present sees itself out of the sack */
    a.look(t, -4); a.head.go(t, 240, { r: 0 }); a.af.go(t, 300, { r: -128 }, BACK).go(t + 420, 110, { r: -140 }).go(t + 530, 140, { r: -124 }); a.sack.go(t + 420, 120, { r: 5 }).go(t + 540, 200, { r: 0 }, BACK);
    gift.put(a.x - 40, -96, { sx: .2, sy: .2, o: 0 }); gift.b.go(t + 480, 1, { o: 1 }, LIN).go(t + 500, 420, { y: -205, sx: .8, sy: .8, r: -10 }, OUT).go(t + 920, 360, { y: -198, r: 4 });
    var gx = g.stage(g.act.dir > 0 ? 704 : 786); gift.fly(t + 1280, 780, gx, -128, 22, 0, .8); gift.thud(t + 2060);
    for (i = 0; i < 3; i++) { st.push(P(g, gx + [-34, 6, 36][i], -150 - (i % 2) * 40, spark(gx + [-34, 6, 36][i], -150 - (i % 2) * 40, 13)).set({ o: 0, sx: .1, sy: .1 })); st[i].go(t + 2060 + i * 110, 200, { o: 1, sx: 1, sy: 1, r: 40 }, BACK).go(t + 2300 + i * 110, 340, { o: 0, sx: .2, sy: .2, r: 90 }, IN); }
    a.af.go(t + 1280, 780, { r: -72 }, IO); a.look(t + 1280, 3); a.head.go(t + 1280, 700, { r: 6 }); t = chuckle(a, t + 2200, 7);
    /* shh */
    var sh = P(a.tor, 34, -92, L('M34-92L49-76', REDD, 20) + L('M49-76L36-91', REDD, 19) + L('M27-97l13-8', CREAM, 9) + C(24, -106, 9.500, GREEN) + L('M22-110L18-121', GREEN, 7)).set({ o: 0, sx: .7, sy: .7 });
    a.look(t, -9); a.head.go(t, 220, { r: -3 }); a.af.go(t, 160, { r: -40 }, IN).go(t + 160, 1, { o: 0 }, LIN); sh.go(t + 160, 1, { o: 1 }, LIN).go(t + 161, 220, { sx: 1, sy: 1 }, BACK);
    a.eyes.go(t + 700, 90, { sy: .1 }).go(t + 1000, 100, { sy: 1 }); a.tor.go(t + 420, 260, { sy: .98, r: 3 }).go(t + 1300, 200, { sy: 1, r: 0 });
    sh.go(t + 1400, 150, { sx: .7, sy: .7 }, IN).go(t + 1551, 1, { o: 0 }, LIN); a.af.go(t + 1551, 1, { o: 1 }, LIN).go(t + 1553, 220, { r: -62 });
    t += 1750; a.look(t, 0); a.head.go(t, 200, { r: 0 }); t = a.turn(t, 300); a.tor.go(t, 200, { r: 7 });
    t = a.walk(t + 40, 6, { T: 800 }); a.tor.go(t, 300, { r: 3 }); a.arms[0].busy = 0; t1 = a.to(t, -110, { T: 540 }); a.blink(t, t1);
    gift.b.go(t1 - 100, 500, { o: 0 }); return t1 + 420;
  });

  def('tower', { n: 2, walk: 1 }, function (g) {
    var X = Math.max(700, Math.min(g.X, g.W - 700)), k = Math.random() * 4 | 0, b = elf(g, -60, { k: k }), a = elf(g, -330, { T: 520, k: (k + 2) % 4 }), t, tb, i, S = [], y = -46, par = a.tor;
    /* she stops to read her list */
    hold(b, -58, -70); var list = P(b.tor, 36, -58, D('M24-88h28v52q-14 5-28 0z', CREAM) + '<rect x="21" y="-93" width="34" height="8" rx="4" fill="#e3cfa6"/>' + L('M29-77h17M29-68h13M29-59h17M29-50h10', '#b08d74', 2.500)); b.tor.el.appendChild(b.an.el);
    tb = b.to(0, X); b.blink(0, tb); b.stop(tb); b.head.go(tb + 200, 260, { r: 10 }); b.look(tb + 200, 3);
    /* and he cannot see a thing */
    hold(a, -58, -64);
    [[64, 32, '#4f8a9b', CREAM], [56, 28, '#c4574f', GOLD], [50, 30, '#7a6cc0', '#ffb8a0'], [42, 24, '#3f8a6d', GOLD]].forEach(function (q) { par = P(par, 25, y, box(25, y, q[0], q[1], q[2], q[3])); S.push(par); y -= q[1]; a.loose.push({ p: par, b: 0, a: 1 + S.length * .7, lag: S.length * .15, slow: 1 }); });
    a.tor.el.appendChild(a.an.el); a.tor.set({ r: -4 });
    var top = tossed(g, box(0, 0, 34, 24, '#e0a043', RED)), held = P(par, 25, y, box(25, y, 34, 24, '#e0a043', RED));
    t = a.to(0, X - 78); t = Math.max(t, 0);
    list.go(tb + 400, 600, {}); b.head.wag(tb + 700, 420, 4, { r: 6 }, { r: 12 });
    /* bump */
    var ax = a.x; a.stop(t, 100);
    S.forEach(function (q, i) { q.go(t, 130, { r: 6 + i * 2 }, OUT).go(t + 140 + i * 30, 300, { r: -7 - i }, IO).go(t + 460 + i * 30, 280, { r: 3 }).go(t + 760 + i * 30, 260, { r: 0 }); });
    a.tor.go(t, 120, { r: 5 }, OUT).go(t + 130, 300, { r: -9 }).go(t + 500, 300, { r: -4 });
    held.go(t + 60, 1, { o: 0 }, LIN); top.put(ax + 43, y + 6, { o: 0 }); top.b.go(t + 60, 1, { o: 1 }, LIN);
    b.tor.go(t, 110, { r: 24 }, OUT).go(t + 150, 260, { r: 2 }); b.tip.go(t, 130, { r: -34 }).go(t + 160, 260, { r: 10 }).go(t + 420, 200, { r: 0 }); b.eyes.go(t, 60, { sy: 1.300, sx: 1.100 }); b.head.go(t, 110, { r: -14 }, OUT);
    /* the list goes up in the air, she scrambles forward, and catches what comes down */
    list.go(t + 20, 320, { y: -46, x: 20, r: 80 }, OUT).go(t + 340, 420, { y: 34, x: 56, r: 190, o: 0 }, IN);
    b.walk(t + 60, 3, { T: 330 }); b.stop(t + 560); b.look(t + 300, 5);
    b.an.go(t + 80, 160, { r: 60 }).go(t + 300, 260, { r: -96 }, BACK); b.af.go(t + 80, 160, { r: -150 }).go(t + 300, 260, { r: -100 }, BACK);
    i = top.fly(t + 61, 900, b.x + 50, -62, 74, 360, 0, 'cubic-bezier(.15,.7,.4,1)'); top.thud(i);
    b.legs.forEach(function (l) { l[0].go(i, 100, { sy: .66 }, OUT).go(i + 200, 220, { sy: 1 }, BACK); }); b.bob.go(i, 100, { y: 12 }, OUT).go(i + 200, 220, { y: 0 }, BACK); top.b.go(i + 250, 1, {}, LIN);
    b.an.go(i, 100, { r: -62 }, OUT); b.af.go(i, 100, { r: -66 }, OUT); b.eyes.go(i + 40, 60, { sy: .1, sx: 1 }).go(i + 420, 100, { sy: 1 });
    /* swap to one she is holding, so it moves with her */
    var mine = P(b.tor, 48, -50, box(48, -50, 34, 24, '#e0a043', RED)).set({ o: 0 }); b.tor.el.appendChild(b.an.el); mine.go(i + 440, 1, { o: 1 }, LIN); top.b.go(i + 440, 1, { o: 0 }, LIN);
    t = i + 560; b.look(t, -7); b.head.go(t, 200, { r: -5 }); b.tor.go(t + 260, 260, { sy: 1.040 }).go(t + 560, 300, { sy: .960 }).go(t + 860, 200, { sy: 1 });
    a.tor.go(t, 240, { r: -12 }).go(t + 900, 300, { r: -4 });
    t += 1250; b.look(t, 0); b.head.go(t, 200, { r: 0 }); b.loose.push({ p: mine, b: 0, a: 3, lag: .3, slow: 1 });
    a.T = b.T = 520; var e = b.to(t, g.W + 70), e2 = a.to(t + 260, g.W + 90); b.blink(t, e); return Math.max(e, e2);
  });

  def('chain', { n: 2, walk: 1 }, function (g) {
    var three = !g.tv, gap = three ? 380 : 300, X = Math.min(g.X, g.W - gap - 420), i, t, tb, em = [], G = [];
    var sack = P(g, 0, 0), sk = P(sack, 0, 0, D('M-30-52Q-42-20-36-4-18 4 0 1 22 3 36-4 42-22 28-52q-28-10-58 0z', '#a8714e') + SH('M-30-52Q-42-20-36-4q10 3 18 4-6-26 4-55-9 0-16 3z') + E(-1, -53, 30, 8, '#6b4430') + L('M-31-53q30-13 60 0', '#c08a62', 5)).set({ x: -22, y: -34, r: -16, sx: .85, sy: .85 });
    var k = Math.random() * 4 | 0, a = elf(g, -60, { k: k }), m = three ? elf(g, -60 + gap / 2, { k: (k + 1) % 4 }) : null, b = elf(g, -60 + gap, { k: (k + 2) % 4 }), cart = P(g, 0, 0), cx = 112;
    cart.set({ x: b.x + cx }); P(cart, 0, 0, shadow(62) + L('M-46-44L-74-60', WOOD, 6) + D('M-52-58H54L46-18H-44z', WOODD));
    function wheel(x) { return P(cart, x, -13, C(x, -13, 13, INK) + C(x, -13, 9.500, '#c4574f') + L('M' + (x - 7) + '-13h14M' + x + '-20v14', GOLD, 2.500) + C(x, -13, 3, GOLD)); }
    [['#c4574f', GOLD, 40, 32], ['#4f8a9b', CREAM, 32, 26], ['#7a6cc0', GOLD, 34, 40], ['#3f8a6d', '#ffb8a0', 58, 44]].forEach(function (q) { G.push(tossed(g, box(0, 0, q[2], q[3], q[0], q[1])).put(0, 0, { o: 0, sx: .3, sy: .3 })); });
    var front = P(g, 0, 0, D('M-56-46H58L48-16H-46z', '#a8714e') + SH('M-56-46h24l6 30h-20z') + '<rect x="-60" y="-51" width="122" height="8" rx="3" fill="#8d5a3d"/>' + D('M1-41l3 7 8 .7-6 5 2 8-7-4-7 4 2-8-6-5 8-.7z', GOLD)).set({ x: cart.p.x }), w1 = wheel(-28), w2 = wheel(30);
    g.el.appendChild(w1.el); g.el.appendChild(w2.el); [w1, w2].forEach(function (w) { w.set({ x: cart.p.x }); });
    a.arms[0].busy = 1; a.an.set({ r: 118 }); hold(b, -66, -72); b.tor.set({ r: 9 });
    function roll(t0, d, dx) { [cart, front].forEach(function (p) { p.go(t0, d, { x: p.p.x + dx }, LIN); }); [w1, w2].forEach(function (w) { w.go(t0, d, { x: w.p.x + dx, r: w.p.r + dx / 13 * 57.300 }, LIN); }); G.forEach(function (q) { if (q.done) q.w.go(t0, d, { x: q.w.p.x + dx }, LIN); }); }
    function step(t0, x) { var n = a.steps(x), x0 = a.x, e = a.walk(t0, n); if (m) m.walk(t0, n); b.walk(t0, n); roll(t0, e - t0, a.x - x0); sack.go(t0, e - t0, { x: sack.p.x + a.x - x0 }, LIN); return e; }
    sack.set({ x: a.x }); t = step(0, X); [a, b].concat(m || []).forEach(function (e) { e.blink(0, t); });
    a.stop(t); if (m) m.stop(t); b.stop(t); b.tor.go(t + 150, 200, { r: 0 });
    /* sack down in front, everyone faces the way the presents come */
    sk.go(t + 150, 260, { x: 20, y: -74, r: 6, sx: 1, sy: 1 }, OUT).go(t + 410, 220, { x: 62, y: 0, r: 0 }, IN).go(t + 630, 90, { sy: .84, sx: 1.070 }, OUT).go(t + 720, 180, { sy: 1, sx: 1 }, BACK);
    a.an.go(t + 150, 440, { r: -40 }); a.arms[1].busy = 1; a.af.go(t + 150, 440, { r: -40 }); if (m) { m.arms.forEach(function (z) { z.busy = 1; }); m.turn(t + 400, 180); } b.turn(t + 400, 180);
    var t0 = t + 1000, beat = 1150, hop = three ? 330 : 520, bx = b.x, ax = a.x, land = [[-22, -46], [16, -46], [-26, -76], [14, -70]];
    G.forEach(function (q, i) {
      var u = t0 + i * beat, big = i === 3, z = u + 520, k = land[i];
      if (big) { u += 260; z = u + 640; }
      a.tor.go(u, 200, { r: 36 }).go(u + 280, z - u - 280, { r: big ? -14 : -6 }, SNAP).go(z + 160, 160, { r: 0 }); a.an.go(u, 200, { r: -62 }).go(z - 120, 140, { r: -112 }, OUT).go(z + 160, 200, { r: -40 }); a.af.go(u, 200, { r: -62 }).go(z - 120, 140, { r: -112 }, OUT).go(z + 160, 200, { r: -40 }); a.tip.go(u + 60, 200, { r: -20 }).go(z - 100, 180, { r: 20 }).go(z + 120, 200, { r: 0 });
      sk.go(u + 180, 90, { sy: (1 - i * .13) * .9 }, OUT).go(u + 280, 180, { sy: 1 - (i + 1) * .13 }, BACK);
      q.put(ax + 62, -30, {}); q.b.go(u + 170, 1, { o: 1 }, LIN).go(u + 171, z - u - 175, { y: big ? -74 : -88, sx: 1, sy: 1, r: -8 }, OUT); q.w.go(u + 171, z - u - 175, { x: ax + 46 }, LIN);
      function take(e, t1, x) { e.an.go(t1 - 200, 180, { r: -86 }).go(t1, 90, { r: big ? -52 : -66 }, OUT); e.af.go(t1 - 200, 180, { r: -92 }).go(t1, 90, { r: big ? -58 : -72 }, OUT); e.tor.go(t1, 90, { sy: big ? .86 : .94, r: big ? -10 : -3 }, OUT).go(t1 + 100, 160, { sy: 1, r: 0 }, BACK); e.eyes.go(t1 - 20, 60, { sy: big ? .1 : .7 }).go(t1 + 220, 80, { sy: 1 }); }
      if (three) { var mx = m.x; z = q.fly(z, hop, mx - 44, big ? -52 : -62, 34, 4); take(m, z); m.an.go(z + 110, 180, { r: -120 }).go(z + 330, 160, { r: -40 }); m.af.go(z + 110, 180, { r: -120 }).go(z + 330, 160, { r: -40 }); m.turn(z + 110, 170); z = q.fly(z + 110, hop, bx - 44, big ? -52 : -62, 62, 8); m.turn(z + 80, 170); }
      else z = q.fly(z, hop, bx - 44, big ? -52 : -62, big ? 50 : 76, big ? 6 : 360 * (i % 2) + 4);
      take(b, z); b.an.go(z + 130, 170, { r: -122 }).go(z + 420, 200, { r: -40 }); b.af.go(z + 130, 170, { r: -122 }).go(z + 420, 200, { r: -40 }); b.turn(z + 140, 190);
      z = q.fly(z + 130, 430, cart.p.x + k[0], k[1], 72, q.b.p.r - (q.b.p.r % 360) + (i % 2 ? 4 : -4)); q.thud(z); q.done = 1;
      front.go(z, 80, { sy: big ? .9 : .95 }, OUT).go(z + 80, 180, { sy: 1 }, BACK);
      if (big) { G.slice(0, 3).forEach(function (o, j) { o.b.go(z + 10, 130, { y: land[j][1] - 14 }, OUT).go(z + 140, 130, { y: land[j][1] }, IN); }); b.jump(z + 500, 18, 220); a.jump(z + 380, 18, 220); if (m) m.jump(z + 440, 18, 220); } else b.turn(z + 60, 170);
      t = z;
    });
    if (m) m.turn(t + 1000, 180);
    /* the empty sack goes on top and they are away */
    sk.go(t + 1000, 260, { y: -40, r: -20, sy: .4 }, OUT).go(t + 1260, 200, { o: 0, sx: .5, y: -30 }, IN); a.an.go(t + 900, 200, { r: -30 }).go(t + 1300, 200, { r: 6 }); a.af.go(t + 1300, 200, { r: -6 }); a.tor.go(t + 900, 200, { r: 16 }).go(t + 1200, 200, { r: 0 });
    b.an.go(t + 1000, 200, { r: -66 }); b.af.go(t + 1000, 200, { r: -72 }); b.tor.go(t + 1000, 200, { r: 9 });
    a.arms.forEach(function (z) { z.busy = 0; }); if (m) m.arms.forEach(function (z) { z.busy = 0; });
    t += 1500; var n = a.steps(g.W + 60), x0 = a.x, e = a.walk(t, n); if (m) m.walk(t, n); b.walk(t, n); roll(t, e - t, a.x - x0);
    return e;
  });

  def('mrsclaus', { n: 1, walk: 1, big: 1 }, function (g) {
    var a = mrs(g, -70), t = a.to(0, g.X), i, t1, e; a.blink(0, t); t1 = t;
    t = a.stop(t, 420); a.look(t, -8); a.head.go(t, 260, { r: -5 });
    /* offers the tray round, then has a good sniff herself */
    a.tray.go(t + 200, 300, { y: 2, r: 4 }).go(t + 520, 340, { y: -1, x: 3, r: -8 }, BACK); a.af.go(t + 200, 300, { r: 4 }).go(t + 520, 340, { r: -8, x: 3 }, BACK); a.tor.go(t + 520, 300, { r: 4 });
    a.eyes.go(t + 1500, 90, { sy: .1 }).go(t + 1620, 90, { sy: 1 }); a.head.go(t + 1100, 300, { r: 7 }).go(t + 1700, 300, { r: -5 });
    a.tray.go(t + 2100, 300, { y: -2, x: -2, r: -15 }); a.af.go(t + 2100, 300, { x: -2, r: -15 }); a.tor.go(t + 2100, 300, { r: 0 }); a.look(t + 2100, 2); a.head.go(t + 2100, 340, { r: 14 }); a.eyes.go(t + 2350, 100, { sy: .14 }).go(t + 3250, 100, { sy: 1 });
    a.tor.go(t + 2500, 500, { sy: 1.045 }).go(t + 3000, 360, { sy: .97 }).go(t + 3360, 200, { sy: 1 }); a.head.go(t + 3000, 300, { r: -7 }).go(t + 3500, 240, { r: 0 });
    a.tray.go(t + 3300, 300, { x: 0, y: 0, r: 0 }); a.af.go(t + 3300, 300, { x: 0, r: 0 }); t += 3750; a.look(t - 200, 0);
    e = a.to(t, g.W + 90); a.blink(t, e);
    a.steam.forEach(function (s, i) { for (var u = i * 460; u < e - 1400; u += 1400) s.go(u, 1, { x: 0, y: 4, o: 0, sy: .5, sx: .8 }, LIN).go(u + 1, 420, { x: 0, y: -6, o: .85, sy: 1 }, OUT).go(u + 421, 900, { x: -5, y: -30, o: 0, sy: 1.250, sx: 1.300 }, LIN); });
    return e;
  });

  /* the far hill's own outline (village.js paints it; the lobby lifts it 45px) */
  function hillY(act, x) { x *= act.s; return (hill(act.dir < 0 ? 1920 - x : x) - 645) / act.s; }
  function hill(x) { return Math.min(641 + Math.sin(x / 260 + .6) * 24 + Math.sin(x / 75) * 6, 661); }
  def('train', { n: 1, back: 1 }, function (g) {
    var s = g.s, V = .245, len = 660, dur = (g.W + len + 60) / V, cars = [], i, m = g.act.dir;
    function world(x) { x *= s; return m < 0 ? 1920 - x : x; }
    function wheel(p, x, r, big) { var w = P(p, x, -r, C(x, -r, r, INK) + C(x, -r, r - 3.500, big ? '#c4574f' : '#8d5a3d') + L('M' + (x - r + 5) + ' ' + -r + 'h' + (2 * r - 10) + 'M' + x + ' ' + (-2 * r + 5) + 'v' + (2 * r - 10), GOLD, 3) + C(x, -r, 3.500, GOLD)); return w; }
    function car(off, art, load) {
      var c = P(g, 0, 0), b = P(c, 0, 0, load); c.off = off;
      P(c, 0, 0, art); cars.push(c); c.b = b; return c;
    }
    function truck(c, d, last) { return D('M-56-54H56L50-16H-50z', c) + SH('M-56-54h24l4 38h-22z') + '<rect x="-60" y="-59" width="120" height="8" rx="3" fill="' + d + '"/>' + D('M-60-18H60v7H-60z', INK) + (last ? '' : L('M-100-14h40', INK, 5)) + D('M0-46l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z', GOLD) + [-32, 32].map(function (x) { return C(x, -11, 11, INK) + C(x, -11, 7, d) + C(x, -11, 3, GOLD); }).join(''); }
    /* last truck first, so the engine is painted over its own coupling */
    car(-len + 60, truck('#7a6cc0', '#ecd2a8', 1), '<g>' + D('M-34-54Q-36-84-20-84-4-84-6-54z', '#c98b52') + C(-29, -98, 5.500, '#c98b52') + C(-11, -98, 5.500, '#c98b52') + C(-20, -90, 13, '#c98b52') + E(-18, -86, 6, 5, '#f0d9bd') + C(-23, -93, 1.900, INK) + C(-14, -93, 1.900, INK) + C(-17, -88, 2, INK) + '</g>' + minibox(22, -56, 38, 30, '#3f8a6d', RED) + minibox(26, -84, 22, 16, GOLD, RED));
    car(-len + 220, truck('#3f8a6d', GOLD), D('M0-150L16-122H8l16 28H14l20 38H-34l20-38h-10l16-28h-8z', '#1f5a4c') + L('M-8-122q8 5 16 0M-14-94q14 7 28 0', '#eef0fb', 5) + C(-8, -76, 4.500, RED) + C(10, -72, 4.500, GOLD) + C(2, -104, 4, '#8fd6ff') + D('M0-164l3.500 8 8.500 1-6.500 6 2 8.500-7.500-4.500-7.500 4.500 2-8.500-6.500-6 8.500-1z', GOLD));
    car(-len + 380, truck('#c4574f', CREAM), minibox(-30, -56, 36, 34, '#4f8a9b', CREAM) + minibox(8, -56, 32, 26, '#e0a354', '#a83c40') + minibox(36, -56, 22, 40, '#7a6cc0', GOLD) + minibox(-4, -80, 28, 22, RED, CREAM));
    var e = car(-len + 552, L('M-108-14h46', INK, 5) + D('M-62-18H72v8H-62z', INK) + '<rect x="-18" y="-64" width="82" height="42" rx="16" fill="#2f7a68"/>' + D('M-18-34h82q-2 12-16 12h-66z', '#231a48', .2) + '<rect x="4" y="-64" width="6" height="42" fill="' + GOLD + '"/><rect x="34" y="-64" width="6" height="42" fill="' + GOLD + '"/>' + D('M-60-92h48v72h-48z', '#c4574f') + SH('M-60-92h16v72h-16z') + '<rect x="-46" y="-82" width="25" height="24" rx="4" fill="#ffd27a"/>' + D('M-68-100Q-36-110-4-100v8H-68z', INK) + D('M-68-101Q-36-120-4-101-20-97-36-99-52-96-68-101z', '#eef0fb') + D('M40-64l-3-22h-5v-7h24v7h-5l-3 22z', INK) + D('M18-64q0-10 7-10t7 10z', GOLD) + C(65, -48, 6, GOLD) + D('M66-20l20 14v6H60z', '#a83c40'),
      null);
    P(e.b, 0, 0, '');
    var pf = [], puffs = 4; for (i = 0; i < puffs; i++) pf.push(P(e, 44, -96, C(44, -100, 13, '#efe9f7') + C(33, -95, 9, '#d9d2ec') + C(54, -94, 8, '#efe9f7')).set({ o: 0, sx: .3, sy: .3 }));
    var drv = P(e, -33, -60, C(-33, -66, 9, '#f6cba6') + D('M-43-68Q-40-84-32-82-22-80-23-68z', GREEN) + C(-30, -67, 1.700, INK) + '<rect x="-46" y="-59" width="25" height="6" fill="#c4574f"/>'); drv.wag(0, 480, Math.ceil(dur / 480), { y: -2 }, { y: 1 });
    [wheel(e, -34, 19, 1), wheel(e, 12, 15, 1), wheel(e, 50, 15, 1)].forEach(function (w, i) { w.go(0, dur, { r: dur * V / (i ? 15 : 19) * 57.300 }, LIN); });
    /* every truck rides the hill for itself */
    cars.forEach(function (c, j) {
      var N = 34; function pose(u) { var x = -30 + c.off - 0 + u * (g.W + len + 60), y = (hill(world(x)) - 645) / s, y2 = (hill(world(x + 40)) - 645) / s, y1 = (hill(world(x - 40)) - 645) / s; return { x: x, y: y, r: Math.atan2(y2 - y1, 80) * 57.300 }; }
      c.set(pose(0)); for (var i = 0; i < N; i++) c.go(dur * i / N, dur / N, pose((i + 1) / N), LIN);
      if (c !== e) c.b.wag(j * 90, 230, Math.ceil(dur / 230) - 1, { y: -2.500, r: 1 }, { y: 0, r: -1 });
    });
    pf.forEach(function (p, i) { var per = 1500; for (var t = i * per / puffs; t < dur - per; t += per) p.go(t, 1, { x: 0, y: 0, o: 0, sx: .3, sy: .3 }, LIN).go(t + 1, 200, { x: -26, y: -20, o: .95, sx: .75, sy: .75 }, OUT).go(t + 201, per - 210, { x: -250, y: -84, o: 0, sx: 2.100, sy: 2.100 }, LIN); });
    return dur;
  });

  /* ---------- quiet acts for the question screen ---------- */
  def('tiptoe', { n: 1, walk: 1 }, function (g) {
    var a = elf(g, -60, { T: 760 }), t; a.lift = .66; hold(a, -58, -66);
    var p = P(a.tor, 40, -50, box(40, -46, 36, 28, '#7a6cc0', GOLD)); a.tor.el.appendChild(a.an.el); a.tor.set({ r: 9 });
    a.loose.push({ p: p, b: 0, a: 3, lag: .3, slow: 1 });
    t = a.to(0, Math.min(g.X, 760)); a.blink(0, t); t = a.stop(t, 420); a.look(t, -8); a.tor.go(t, 260, { r: 0 }); a.head.go(t, 260, { r: -4 });
    /* a finger to the lips */
    var sh = P(a.tor, -4, -68, L('M-6-68L9-57', '#231a48', 14, .16) + L('M-6-69L9-58 7-68', a.c.c, 11.500) + L('M2-70l10-1', CREAM, 6) + C(6, -77, 7, a.c.hat) + L('M5-80L3-89', a.c.hat, 5)).set({ o: 0, sx: .8, sy: .8 });
    a.an.go(t + 300, 160, { r: -96 }, IN).go(t + 460, 1, { o: 0 }, LIN); sh.go(t + 460, 1, { o: 1 }, LIN).go(t + 461, 200, { sx: 1, sy: 1 }, BACK).go(t + 1600, 140, { sx: .8, sy: .8 }, IN).go(t + 1741, 1, { o: 0 }, LIN);
    a.an.go(t + 1741, 1, { o: 1 }, LIN).go(t + 1743, 220, { r: -58 }); a.eyes.go(t + 900, 90, { sy: .1 }).go(t + 1010, 90, { sy: 1 });
    t += 2100; a.look(t, 0); a.tor.go(t, 220, { r: 9 }); a.head.go(t, 220, { r: 0 });
    t = a.turn(t + 100, 260); var e = a.to(t + 60, -90); a.blink(t, e); return e;
  });
  def('waddle', { n: 1, walk: 1 }, function (g) {
    var a = penguin(g, -50), t = a.to(0, Math.min(g.X, 900)); a.blink(0, t); t = a.stop(t, 420); a.tor.go(t - 200, 160, { r: 0 });
    a.look(t, -8); a.an.wag(t + 300, 150, 6, { r: 90 }, { r: 50 }); a.an.go(t + 1250, 200, { r: 24 }); a.look(t + 1500, 0); t = a.turn(t + 1750, 260);
    var e = a.to(t, -60); a.blink(t, e); return e;
  });
  function peek(mk, sx) {
    return function (g) {
      var hide = 175, up = 78, a = mk(g, g.X), t; a.root.ghost = 1;
      a.root.set({ y: hide }); t = 0;
      a.root.go(t, 420, { y: up + 44 }, OUT); t += 900; a.look(t, 5); a.look(t + 500, -14); t += 1100;
      a.root.go(t, 420, { y: up }, BACK); a.look(t + 200, -5); t += 700;
      a.eyes.go(t, 80, { sy: .1 }).go(t + 100, 90, { sy: 1 }).go(t + 1700, 80, { sy: .1 }).go(t + 1800, 90, { sy: 1 });
      if (sx) t = sx(a, t + 300); else { a.head.go(t + 300, 300, { r: 9 }).go(t + 1100, 340, { r: -7 }).go(t + 2000, 260, { r: 0 }); t += 2600; }
      a.root.go(t, 140, { y: up - 10 }, OUT).go(t + 140, 300, { y: hide }, IN);
      return t + 460;
    };
  }
  def('peekelf', { n: 1, peek: 1 }, peek(function (g, x) { return elf(g, x); }, function (a, t) { a.arms.forEach(function (z) { z.busy = 1; }); a.an.go(t, 320, { r: 140 }, BACK); a.an.wag(t + 340, 180, 7, { r: 108 }, { r: 140 }); a.an.go(t + 1620, 260, { r: 6 }); a.head.go(t, 300, { r: 6 }).go(t + 1500, 300, { r: 0 }); return t + 2100; }));
  def('peeksnowman', { n: 1, peek: 1 }, peek(function (g, x) { return snowman(g, x); }, function (a, t) { a.hat.go(t, 300, { y: -26, r: -14 }, BACK).go(t + 700, 200, { y: 0, r: 0 }, IN).go(t + 900, 70, { sy: .86 }).go(t + 970, 160, { sy: 1 }, BACK); a.head.go(t + 1300, 300, { r: 9 }).go(t + 1900, 300, { r: 0 }); return t + 2300; }));
  def('peekreindeer', { n: 1, peek: 1 }, function (g) {
    var a = reindeer(g, g.X), t; a.root.ghost = 1;
    a.side1.set({ o: 0 }); a.front.set({ o: 1, sx: 1 }); a.glow.set({ x: -36, y: 8, o: .5 }); a.root.set({ y: 190 });
    a.root.go(0, 700, { y: 138 }, OUT); a.front.go(500, 260, { r: -8 }).go(1000, 260, { r: 8 }).go(1500, 220, { r: 0 });
    a.root.go(1700, 460, { y: 98 }, BACK); t = 2300;
    a.eyes2.go(t, 80, { sy: .1 }).go(t + 100, 90, { sy: 1 }).go(t + 1500, 80, { sy: .1 }).go(t + 1600, 90, { sy: 1 });
    a.glow.go(t + 200, 500, { o: 1, sx: 1.400, sy: 1.400 }).go(t + 800, 500, { o: .4, sx: 1, sy: 1 }).go(t + 1400, 500, { o: 1, sx: 1.400, sy: 1.400 }).go(t + 2000, 300, { o: .4, sx: 1, sy: 1 });
    a.front.go(t + 700, 300, { r: 10 }).go(t + 1300, 300, { r: -4 }).go(t + 1900, 260, { r: 0 }); t += 2700;
    a.root.go(t, 380, { y: 200 }, 'cubic-bezier(.5,-.4,.8,.5)'); return t + 400;
  });

  /* ---------- the party: come in from the side, dance, go home ---------- */
  var STEP = {
    elf: function (a, t, n) {
      for (var i = 0; i < n; i++) {
        var u = t + i * 480, l = a.legs[i % 2][0], m = i % 2 ? 1 : -1;
        a.bob.go(u, 200, { y: -20 }, OUT).go(u + 200, 180, { y: 0 }, IN).go(u + 380, 50, { sy: .94 }).go(u + 430, 50, { sy: 1 });
        l.go(u, 190, { r: i % 2 ? 48 : -58 }, OUT).go(u + 200, 180, { r: 0 }, IN); a.tor.go(u, 240, { r: 7 * m }); a.head.go(u + 60, 240, { r: -9 * m }); a.tip.go(u + 90, 200, { r: 24 }).go(u + 300, 180, { r: -12 });
        a.an.go(u, 240, { r: i % 2 ? 132 : 95 }); a.af.go(u, 240, { r: i % 2 ? -95 : -138 });
      }
      return t + n * 480;
    },
    ginger: function (a, t, n) {
      for (var i = 0; i < n; i++) {
        var u = t + i * 480, o = i % 2 === 0;
        a.bob.go(u, 200, { y: -26 }, OUT).go(u + 200, 180, { y: 0 }, IN).go(u + 380, 50, { sy: .92 }).go(u + 430, 50, { sy: 1 });
        a.legs[0][0].go(u, 300, { r: o ? 24 : 0 }); a.legs[1][0].go(u, 300, { r: o ? -24 : 0 }); a.an.go(u, 300, { r: o ? 150 : 12 }); a.af.go(u, 300, { r: o ? -150 : -12 }); a.head.go(u + 60, 260, { r: o ? 7 : -7 });
        if (i % 6 === 5) { a.f = -a.f; a.root.go(u, 200, { sx: a.f }); }
      }
      return t + n * 480;
    },
    santa: function (a, t, n) {
      for (var i = 0; i < n; i++) {
        var u = t + i * 480, m = i % 2 ? 1 : -1;
        a.tor.go(u, 440, { r: 6 * m }); a.belly.go(u + 40, 200, { sy: .95, sx: 1.040, y: 3 }).go(u + 250, 200, { sy: 1.020, sx: 1, y: -2 }); a.sack.go(u + 90, 440, { r: -6 * m }); a.head.go(u + 60, 420, { r: -5 * m }); a.tip.go(u + 120, 400, { r: 14 * m });
        a.legs[i % 2][0].go(u, 180, { sy: .84 }, OUT).go(u + 200, 160, { sy: 1 }, IN); a.af.go(u, 440, { r: m > 0 ? -145 : -100 });
      }
      a.tor.go(t + n * 480, 200, { r: 0 }); a.belly.go(t + n * 480, 100, { sy: 1, y: 0 }); a.af.go(t + n * 480, 200, { r: -30 }); return t + n * 480;
    },
    snowman: function (a, t, n) {
      for (var i = 0; i < n; i++) {
        var u = t + i * 480, m = i % 2 ? 1 : -1;
        a.bob.go(u, 200, { y: -24, sy: 1.050, sx: .97, r: 5 * m }, OUT).go(u + 200, 170, { y: 0 }, IN).go(u + 370, 60, { sy: .88, sx: 1.070 }, OUT).go(u + 430, 50, { sy: .95, sx: 1.030 });
        a.tor.go(u + 40, 420, { r: -5 * m }); a.head.go(u + 80, 400, { r: 8 * m }); a.an.go(u, 220, { r: 62 }).go(u + 220, 230, { r: 26 }); a.af.go(u, 220, { r: -52 }).go(u + 220, 230, { r: -16 }); a.tail.go(u + 60, 200, { r: -14 }).go(u + 260, 200, { r: 24 });
      }
      a.bob.go(t + n * 480, 160, { sy: 1, sx: 1, r: 0 }); return t + n * 480;
    },
    penguin: function (a, t, n) {
      for (var i = 0; i < n; i++) {
        var u = t + i * 480, m = i % 2 ? 1 : -1;
        a.tor.go(u, 300, { r: 15 * m }, SNAP); a.legs[i % 2][0].go(u, 160, { sy: .7 }, OUT).go(u + 200, 160, { sy: 1 }, IN); a.bob.go(u, 180, { y: -7 }, OUT).go(u + 180, 170, { y: 0 }, IN);
        a.an.go(u, 220, { r: m > 0 ? 125 : 40 }); a.af.go(u, 220, { r: m > 0 ? -40 : -125 }); a.tip.go(u + 60, 260, { r: -30 * m }); a.tail.go(u + 80, 260, { r: 24 * m });
      }
      return t + n * 480;
    }
  };
  function party(who, mk, edge) {
    def('party' + who, { n: 1, party: 1 }, function (g) {
      var a = mk(g, -edge), t = 0, X = g.X, N = 26, legless = who === 'snowman';
      if (legless) while (a.x < X - 40) t = bound(a, t, 100); else { t = a.to(0, X); t = a.stop(t, 260); a.arms.forEach(function (z) { z.busy = 1; }); }
      a.look(t, -6); t = STEP[who](a, t, N);
      a.legs.forEach(function (l) { l.forEach(function (p) { p.go(t, 120, { r: 0, sy: 1 }); }); });
      if (a.tor) a.tor.go(t, 200, { r: 0 }); a.head && a.head.go(t, 200, { r: 0 });
      a.arms.forEach(function (z) { z.p.go(t, 260, { r: z.b }); z.busy = 0; });
      a.look(t + 200, 0); t += 300; if (a.f > 0) t = a.turn(t);
      if (legless) while (a.x > -edge) t = bound(a, t, 100); else t = a.to(t, -edge);
      a.blink(0, t); return t;
    });
  }
  party('elf', function (g, x) { return elf(g, x); }, 60);
  party('santa', santa, 100);
  party('snowman', snowman, 80);
  party('penguin', penguin, 50);
  party('ginger', ginger, 50);

  /* ---------- the sky ---------- */
  def('star', { n: 0, sky: 1 }, function (g) {
    var a = 14 + Math.random() * 14, x = 200 + Math.random() * 900, y = 50 + Math.random() * 170, w = P(g, 0, 0).set({ x: x, y: y, r: a }), d = 1150;
    var s = P(w, 0, 0, D('M0 0L-250-3Q-260 0-250 3z', '#fff4df', .16) + D('M0 0L-150-3.500q-8 3.500 0 7z', '#fff4df', .35) + D('M2 0L-60-4q-6 4 0 8z', '#fff4df', .8) + D('M0-13L3.500-3.500 13 0 3.500 3.500 0 13-3.500 3.500-13 0-3.500-3.500z', '#fff') + C(0, 0, 18, '#ffe9b8', .25)).set({ o: 0, sx: .2 });
    s.go(0, 200, { o: 1, sx: 1, x: 130 }, LIN).go(200, d - 520, { x: 560 }, LIN).go(d - 320, 320, { x: 760, o: 0, sx: .5 }, OUT);
    return d + 60;
  });
  def('skyrobin', { n: 1, sky: 1 }, function (g) {
    var w = P(g, 0, 0).set({ sx: 1.150, sy: 1.150 }), a = robin(w, -60), i, d = 7200, y = 150 + Math.random() * 110; a.root.ghost = 1;
    a.bob.set({ y: y }); a.root.go(0, d, { x: g.W / 1.150 + 60 }, LIN); a.legs.forEach(function (l) { l[0].set({ sy: .3, r: 40 }); });
    a.wf.set({ o: 1 });
    /* flap, flap, flap, glide */
    for (i = 0; i < 6; i++) { var t = i * 1200; a.bob.go(t, 700, { y: y - 46, r: -9 }, IO).go(t + 700, 500, { y: y, r: 9 }, IO); a.wn.wag(t, 88, 8, { r: 112 }, { r: 26 }); a.wf.wag(t, 88, 8, { r: 124 }, { r: 26 }); a.wn.go(t + 704, 100, { r: 84 }); a.wf.go(t + 704, 100, { r: 96 }); }
    a.blink(0, d); return d;
  });

  /* ---------- the stage and the timetable ---------- */
  var layers = null, tv = false, dead = false, scene = 'off', limit = 2, timer = 0, live = [], last = '', bag = [], starTimer = 0;
  var SCENES = {
    lobby: { y: 868, s: .66, gap: [9000, 14000], first: 500, max: 3, stars: 1, pool: ['presents', 'treesled', 'cane', 'snowman', 'santa', 'gingerbread', 'penguin', 'reindeer', 'snowballs', 'lamplighter', 'buildsnowman', 'robin', 'mrsclaus', 'train', 'far', 'delivery', 'tower', 'chain'] },
    question: { y: 1068, s: .78, rest: 1, gap: [12000, 25000], first: 7000, max: 1, pool: ['tiptoe', 'waddle', 'robin', 'peekelf', 'peeksnowman', 'peekreindeer'] },
    scores: { y: 822, s: 1, gap: [5000, 10000], first: 1500, max: 1, pool: ['star', 'star', 'skyrobin'] },
    final: { y: 890, s: 1, acts: 3, gap: [2600, 5200], first: 400, max: 3, stars: 1, pool: ['partyelf', 'partysanta', 'partysnowman', 'partypenguin', 'partyginger'] }
  };
  var FAR = ['reindeer', 'presents', 'mrsclaus', 'snowman', 'tiptoe'];
  function rand(a, b) { return a + Math.random() * (b - a); }

  function start(name, far) {
    var info = INFO[name], cfg = SCENES[scene] || SCENES.lobby, back = far || info.back, busy = 0, acts = 0, i;
    if (!info || !layers) return false;
    if ((info.n && !limit) || document.hidden) return false;
    /* anything whose end was missed (the page was hidden, say) goes now */
    live.slice().forEach(function (a) { if (Date.now() > a.until) end(a); });
    if (!info.n && live.some(function (a) { return a.name === name; })) return false;
    for (i = 0; i < live.length; i++) { busy += live[i].n; if (live[i].n) acts++; }
    if (info.n && acts >= (limit > 1 ? cfg.acts || 2 : limit)) return false;
    if (info.n && busy + info.n > Math.min(cfg.max === 1 && scene !== 'off' ? 1 : 3, tv ? 2 : 3)) return false;
    var act = { name: name, until: 0, n: info.n, parts: [], cast: [], anims: [], dir: Math.random() < .5 ? 1 : -1 },
      lay = info.sky ? layers.sky : back ? layers.back : layers.front, s = info.sky ? 1 : back ? (info.back ? .56 : .46) : cfg.s, y = info.sky ? 0 : back ? 645 : info.peek && scene === 'question' ? 1080 : cfg.y;
    act.s = s; act.hilly = far;
    if (info.party) { var L0 = 0, R0 = 0; live.forEach(function (a) { if (a.dir > 0) L0++; else R0++; }); if (L0 !== R0) act.dir = L0 > R0 ? -1 : 1; }
    var el = act.el = document.createElement('div'), W = 1920 / s, X = 0, tries, ok;
    el.className = 'fk-act';
    el.style.transform = act.dir < 0 ? 'translate(1920px,' + y + 'px) scale(' + -s + ',' + s + ')' : 'translate(0,' + y + 'px) scale(' + s + ')';
    /* a spot to stop at, clear of whoever else is about (in stage px, then in the act's own units) */
    for (tries = 0; tries < 12; tries++) {
      X = info.party ? rand(90, 330) : rand(430, 1180); ok = true; act.at = act.dir < 0 ? 1920 - X : X;
      for (i = 0; i < live.length; i++) if (live[i].at && Math.abs(live[i].at - act.at) < (info.party ? 130 : 300)) ok = false;
      if (ok) break;
    }
    var g = { el: el, act: act, W: W, s: s, X: X / s, tv: tv, stage: function (x) { return (act.dir < 0 ? 1920 - x : x) / s; } };
    var dur = Math.max(1, A[name](g));
    act.parts.forEach(function (p) {
      var st = p.el.style, k = p.k, j, fade, end;
      if (!k.length) { if (p.p.x || p.p.y || p.p.r || p.p.sx !== 1 || p.p.sy !== 1) st.transform = css(p.p); if (p.p.o !== 1) st.opacity = p.p.o; return; }
      for (j = 0; j < k.length; j++) if (k[j].p.o !== 1) fade = true;
      end = Math.max(dur, k[k.length - 1].t);
      if (k[k.length - 1].t < end) k.push({ t: end, p: k[k.length - 1].p });
      p.frames = k.map(function (q) { var f = { offset: Math.min(1, q.t / end), transform: css(q.p), easing: q.e || LIN }; if (fade) f.opacity = q.p.o; return f; });
      p.end = end;
    });
    paint(act.parts, lay);
    lay.appendChild(el);
    act.parts.forEach(function (p) { if (p.frames) { act.anims.push(p.el.animate(p.frames, { duration: p.end, fill: 'both' })); p.frames = p.k = null; } });
    act.ups = act.cast.map(function (c) { return { hop: c.hop.el, up: c.up.map(function (u) { return [u[0].el, u[1]]; }) }; });
    /* one small clock of its own ends the act */
    var clock = act.clock = act.anims[0] && el.animate([{ opacity: 1 }, { opacity: 1 }], { duration: dur });
    clock.onfinish = function () { end(act); };
    act.parts = act.cast = null;
    act.dur = dur; act.until = Date.now() + dur + 1500;
    live.push(act);
    return true;
  }
  function end(act) {
    var i = live.indexOf(act); if (i >= 0) live.splice(i, 1);
    if (act.gone) return; act.gone = true;
    act.clock.onfinish = null; act.clock.cancel(); act.anims.forEach(function (a) { a.cancel(); }); act.anims = [];
    if (act.el.parentNode) act.el.parentNode.removeChild(act.el);
  }
  function clearAll() {
    var old = live; live = [];
    old.forEach(function (act) { act.clock.onfinish = null; var f = act.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280, fill: 'forwards' }); setTimeout(function () { f.cancel(); end(act); }, 290); });
  }
  function next() {
    timer = 0;
    var cfg = SCENES[scene]; if (!cfg) return;
    if (!bag.length) { bag = cfg.pool.slice(); for (var i = bag.length - 1; i > 0; i--) { var j = Math.random() * (i + 1) | 0, x = bag[i]; bag[i] = bag[j]; bag[j] = x; } }
    var done = false;
    for (var k = 0; k < bag.length && !done; k++) {
      var n = bag[k], far = n === 'far', real = far ? FAR[Math.random() * FAR.length | 0] : n;
      if (real === last && cfg.pool.length > 3) continue;
      if (live.some(function (a) { return a.name === real; })) continue;
      if (start(real, far)) { bag.splice(k, 1); last = real; done = true; }
    }
    timer = setTimeout(next, done ? rand(cfg.gap[0], cfg.gap[1]) + (cfg.rest && live.length ? live[live.length - 1].dur : 0) : 1500);
  }
  function stars() { starTimer = setTimeout(function () { if (limit > 1) start('star'); stars(); }, rand(14000, 32000)); }

  return {
    init: function (l, opts) {
      layers = l; tv = !!(opts && opts.tv);
      dead = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || !Element.prototype.animate;
    },
    scene: function (name) {
      if (dead || !layers) return;
      if (name === scene && name !== 'off') return;
      clearTimeout(timer); clearTimeout(starTimer); timer = starTimer = 0; bag = []; clearAll();
      scene = SCENES[name] ? name : 'off';
      if (scene === 'off') return;
      timer = setTimeout(next, SCENES[scene].first);
      if (SCENES[scene].stars) stars();
    },
    play: function (name) { return !dead && !!A[name] && start(name); },
    /* how many acts may be on at once: 2 usually, 1 on a struggling device, 0 for none */
    limit: function (n) { n = Math.max(0, Math.min(2, n | 0)); if (n === limit) return; limit = n; if (!n) clearAll(); },
    names: Object.keys(A),
    kit: { elf: elf, santa: santa, mrs: mrs, snowman: snowman, penguin: penguin, reindeer: reindeer, ginger: ginger, robin: robin, STEP: STEP, bound: bound, flap: flap, face: face, P: P },
    /* everyone about does two little jumps with their arms up */
    cheer: function () {
      if (dead) return;
      live.forEach(function (act) {
        act.ups.forEach(function (c, i) {
          var o = { duration: 420, iterations: 2, delay: i * 90 };
          c.hop.animate([{ transform: 'translateY(0) scale(1,1)', easing: OUT }, { transform: 'translateY(2px) scale(1.06,.9)', offset: .18, easing: OUT }, { transform: 'translateY(-26px) scale(.98,1.04)', offset: .55, easing: IN }, { transform: 'translateY(0) scale(1.05,.93)', offset: .9, easing: OUT }, { transform: 'translateY(0) scale(1,1)' }], o);
          c.up.forEach(function (u) { u[0].animate([{ transform: 'rotate(' + u[1] + 'deg)' }, { transform: 'rotate(' + u[1] * .86 + 'deg)', offset: .5 }, { transform: 'rotate(' + u[1] + 'deg)' }], o); });
        });
      });
    }
  };
})();
