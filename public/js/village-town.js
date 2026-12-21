/* The townspeople: neighbours, shoppers, children, dogs and a little traffic on the village's one road.
 *
 * How it works (same idea as village-folk.js): a figure is a few small drawings, each on a div at its joint.
 * A story is written out in full before it starts: every part gets one track of poses, and each track becomes
 * ONE Web Animation on transform/opacity. Nothing runs in script while a story plays, and its elements are
 * removed when it ends. All art and all stories run left to right; the story's container mirrors them. */
window.Town = (function () {
  'use strict';
  var INK = '#2b2140', CREAM = '#fff4df', GOLD = '#ffcf6b', SNOW = '#f7f8ff', SNOWD = '#cfd0ee', WOOD = '#6b4430', WOODD = '#4a2d22',
    RED = '#d8443f', REDD = '#a8323a', GREEN = '#2f6b5b', GREEND = '#255d4c';
  var LIN = 'linear', IO = 'ease-in-out', IN = 'cubic-bezier(.55,.08,.68,.53)', OUT = 'cubic-bezier(.25,.46,.45,.94)',
    BACK = 'cubic-bezier(.3,1.7,.5,1)', SNAP = 'cubic-bezier(.2,.8,.3,1)', RAD = Math.PI / 180;

  /* ---------- drawing helpers ---------- */
  function at(o) { return o ? ' opacity="' + o + '"' : ''; }
  function C(x, y, r, f, o) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + f + '"' + at(o) + '/>'; }
  function E(x, y, rx, ry, f, o) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + f + '"' + at(o) + '/>'; }
  function D(d, f, o) { return '<path d="' + d + '" fill="' + f + '"' + at(o) + '/>'; }
  function L(d, s, w, o) { return '<path d="' + d + '" fill="none" stroke="' + s + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + at(o) + '/>'; }
  function B(x, y, w, h, r, f, o) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '" fill="' + f + '"' + at(o) + '/>'; }
  function G(tr, s) { return '<g transform="' + tr + '">' + s + '</g>'; }
  function SH(d) { return D(d, '#231a48', .17); }
  function shadow(w, x) { return E(x || 0, 0, w, w * .16 + 2, '#5a5296', .32); }
  /* the same colour in the shade */
  function dk(c, k) {
    var n = parseInt(c.slice(1), 16), m = [43, 33, 76], o = [n >> 16, n >> 8 & 255, n & 255];
    k = k || .26;
    return '#' + o.map(function (v, i) { return ('0' + Math.round(v + (m[i] - v) * k).toString(16)).slice(-2); }).join('');
  }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.random() * a.length | 0]; }
  function chance(p) { return Math.random() < p; }

  /* ---------- parts and tracks ---------- */
  function Part(par, x, y, art) {
    this.jx = x; this.jy = y; this.k = []; this.p = { x: 0, y: 0, r: 0, sx: 1, sy: 1, o: 1 };
    var e = this.el = document.createElement('div');
    e.className = 'tn-p';
    e.style.left = (x - (par.jx || 0)) + 'px'; e.style.top = (y - (par.jy || 0)) + 'px';
    if (art) e.innerHTML = '<svg class="tn-s" width="1" height="1"><g transform="translate(' + -x + ' ' + -y + ')">' + art + '</g></svg>';
    par.el.appendChild(e);
    par.act.parts.push(this); this.act = par.act;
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
    wag: function (t, d, n, a, b, ease) { for (var i = 0; i < n; i++) this.go(t + i * d, d, i % 2 ? b : a, ease); return t + n * d; },
    /* follow a curve in n straight pieces: f(0..1) gives the pose */
    path: function (t, d, n, f) { for (var i = 1; i <= n; i++) this.go(t + d * (i - 1) / n, d / n, f(i / n), LIN); return this; }
  };
  function r2(n) { return Math.round(n * 1000) / 1000; }
  function css(p) { return 'translate(' + r2(p.x) + 'px,' + r2(p.y) + 'px) rotate(' + r2(p.r) + 'deg) scale(' + r2(p.sx) + ',' + r2(p.sy) + ')'; }
  function P(par, x, y, art) { return new Part(par, x, y, art); }

  /* ---------- anything that walks: root (travel) > bob (weight) > legs and upper body ---------- */
  function Actor(par, x, o) {
    this.act = par.act; par.act.cast.push(this);
    this.s = o.s || 1; this.ride = !!o.ride; this.x = x; this.f = 1; this.side = o.side || 0;
    this.root = P(par, 0, 0, shadow(o.sh || 21)).set({ x: x, sx: this.s, sy: this.s });
    this.bob = P(this.root, 0, 0);
    this.L = o.L; this.th = o.th; this.T = o.T; this.fly = o.fly || 0; this.lift = o.lift || .82;
    this.toe = o.toe || 0; this.heel = o.heel || 0; this.bend = o.bend == null ? 46 : o.bend;
    this.legs = [[], []]; this.arms = []; this.loose = []; this.up = [];
  }
  Actor.prototype = {
    half: function () { return 2 * this.L * Math.sin(this.th * RAD) * this.s; },
    speed: function () { return this.half() / (this.T / 2) * 1000; },
    /* n half steps of hs px each, T ms for a full stride, from passing pose to passing pose. The planted leg turns
       at a steady rate and the body rises and dips by exactly what a stiff leg needs, so feet stay put on the snow. */
    walk: function (t, n, hs, T, o) {
      o = o || {};
      var s = this, th = Math.asin(Math.min(.95, hs / (2 * this.L * this.s))) / RAD, q = T / 4, h = T / 2, i, k, sn = Math.sin(th * RAD), cs = Math.cos(th * RAD),
        drop = this.L - this.L * cs - this.heel * sn, tail = this.fly ? 1 : Math.min(1, (this.L - drop - this.toe * sn) / (this.L * cs)),
        amp = Math.min(1.25, th / this.th), d = o.back ? -1 : 1;
      if (!this.ride && !o.still) { this.root.go(t, 0, {}); this.x += n * hs * this.f * d; this.root.go(t, n * h, { x: this.x }, LIN); }
      for (i = 0; i < n; i++) {
        var t0 = t + i * h, S = this.legs[this.side], O = this.legs[1 - this.side], nearFwd = this.side === 1 ? 1 : -1;
        S.forEach(function (l) {
          l.go(t0, q, { r: th * d, sy: d > 0 ? tail : 1 }, LIN).go(t0 + q, q, { r: -th * .3 * d, sy: l.kn ? 1 : s.lift }, IO);
          if (l.kn) l.kn.go(t0 + q * .55, q * .45, { r: 10 }, IN).go(t0 + q, q, { r: s.bend }, OUT);
        });
        O.forEach(function (l) {
          l.go(t0, q, { r: -th * d, sy: d > 0 ? 1 : tail }, IO).go(t0 + q, q, { r: 0, sy: 1 }, LIN);
          if (l.kn) l.kn.go(t0, q, { r: 0 }, IN);
        });
        if (this.fly) this.bob.go(t0, q, { y: -this.fly }, OUT).go(t0 + q, q, { y: 0 }, IN);
        else this.bob.go(t0, q, { y: drop }, IN).go(t0 + q, q, { y: 0 }, OUT);
        for (k = 0; k < this.arms.length; k++) { var a = this.arms[k]; if (!a.busy) a.p.go(i ? t0 + q - h : t0, i ? h : q, { r: a.b + a.a * amp * nearFwd * (a.far ? -1 : 1) }); }
        for (k = 0; k < this.loose.length; k++) {
          var z = this.loose[k];
          if (z.slow) z.p.go(t0 + z.lag * h, h, { r: z.b + z.a * (i % 2 ? 1 : -1) });
          else z.p.go(t0 + z.lag * h, q, { r: z.b + z.a }).go(t0 + z.lag * h + q, q, { r: z.b - z.a });
        }
        this.side = 1 - this.side;
      }
      return t + n * h;
    },
    /* walk to exactly x. o.dur: in exactly that long; o.T: with another rhythm; o.k: stride multiplier */
    to: function (t, x, o) {
      o = o || {};
      var dist = Math.abs(x - this.x), n = Math.max(1, Math.round(dist / (this.half() * (o.k || 1))));
      return this.walk(t, n, dist / n, o.dur ? 2 * o.dur / n : o.T || this.T, o);
    },
    /* come to rest: the raised foot lands, the body sinks and recovers */
    stop: function (t, keep) {
      this.legs.forEach(function (g) { g.forEach(function (l) { l.go(t, 120, { r: 0, sy: 1 }, IN); if (l.kn) l.kn.go(t, 120, { r: 0 }, IN); }); });
      this.bob.go(t, 130, { sy: .965, y: 0 }, OUT).go(t + 130, 200, { sy: 1 }, BACK);
      this.arms.forEach(function (a) { if (!a.busy) a.p.go(t, 280, { r: a.b }, BACK); });
      this.loose.forEach(function (z) { z.p.go(t, 170, { r: z.b + z.a * 1.8 }, OUT).go(t + 170, 240, { r: z.b - z.a }).go(t + 410, 260, { r: z.b }); });
      return t + (keep || 330);
    },
    turn: function (t, d) {
      d = d || 220; this.f = -this.f;
      this.bob.go(t, d / 2, { y: -4 }, OUT).go(t + d / 2, d / 2, { y: 0 }, IN);
      this.root.go(t, d, { sx: this.f * this.s }, IO);
      return t + d;
    },
    jump: function (t, h, d) {
      this.bob.go(t, 110, { sy: .9, sx: 1.05 }, OUT).go(t + 110, d / 2, { y: -h, sy: 1.04, sx: .97 }, OUT)
        .go(t + 110 + d / 2, d / 2, { y: 0, sy: 1, sx: 1 }, IN).go(t + 110 + d, 80, { sy: .92, sx: 1.04 }, OUT).go(t + 190 + d, 150, { sy: 1, sx: 1 }, BACK);
      return t + d + 340;
    },
    blink: function (t0, t1) {
      if (!this.eyes) return;
      for (var t = t0 + 500 + Math.random() * 900; t < t1 - 300; t += 1700 + Math.random() * 2400)
        this.eyes.go(t, 70, { sy: .1 }, IN).go(t + 90, 90, { sy: 1 }, OUT);
    },
    /* look about while walking: up at the houses, down at the snow, round to us */
    gaze: function (t0, t1) {
      this.blink(t0, t1);
      if (!this.head) return;
      for (var t = t0 + rand(600, 2400); t < t1 - 2600; t += rand(2600, 5200)) {
        var w = pick([{ r: -9, x: -1 }, { r: 7, x: 1 }, { sx: .84, r: -3 }, { r: -5, x: 2 }]), d = rand(900, 1500);
        this.head.go(t, 300, w).go(t + d, 320, { r: 0, x: 0, sx: 1 });
      }
    },
    /* arms: near and far, to these angles */
    pose: function (t, d, n, f, ease) { if (n != null) this.an.go(t, d, { r: n }, ease || IO); if (f != null) this.af.go(t, d, { r: f }, ease || IO); return t + d; },
    hold: function (n, f) { this.arms.forEach(function (z) { z.busy = 1; }); if (n != null) this.an.set({ r: n }); if (f != null) this.af.set({ r: f }); return this; },
    free: function () { this.arms.forEach(function (z) { z.busy = 0; }); return this; },
    /* legs together at angle a (skating, bracing) */
    legsTo: function (t, d, n, f, kn, kf) {
      this.legs[0].forEach(function (l) { l.go(t, d, { r: n, sy: 1 }); if (l.kn) l.kn.go(t, d, { r: kn || 0 }); });
      this.legs[1].forEach(function (l) { l.go(t, d, { r: f, sy: 1 }); if (l.kn) l.kn.go(t, d, { r: kf || 0 }); });
      return t + d;
    }
  };
  /* several figures that keep together share one travelling group, so there is only one thing to move */
  function march(t, m, as, x, o) {
    o = o || {};
    var dist = Math.abs(x - m.p.x), v = o.v || Math.min.apply(null, as.map(function (a) { return a.speed(); })), dur = dist / v * 1000;
    m.go(t, 0, {}); m.go(t, dur, { x: x }, LIN);
    as.forEach(function (a) { var n = Math.max(1, Math.round(dist / (a.half() * (o.k || 1)))); a.walk(t, n, dist / n, 2 * dur / n); });
    return t + dur;
  }

  /* ---------- a build-your-own neighbour ---------- */
  var SKIN = [['#f9d6b8', '#eeb091'], ['#f6cba6', '#e8a583'], ['#e5b087', '#cd8d64'], ['#c58a5c', '#a86e45'], ['#9c6642', '#7f4f33'], ['#7a4e33', '#5d3826']],
    HAIR = ['#33233f', '#4a2d22', '#6b4430', '#a5613a', '#d98b45', '#f0c56e', '#8d3b34'], GREY = ['#f1ecf6', '#d3cfe2', '#b9b3cc'],
    CLOTH = ['#c4574f', '#2f6b5b', '#3c5f8f', '#7d79b8', '#e0a354', '#4f8a8b', '#d98b7d', '#8a5a7c', '#403463', '#e8d3b0', '#5f86b8', '#a33a44', '#6f9a5e'],
    BRIGHT = ['#d8443f', '#ffcf6b', '#3f8a6d', '#fff4df', '#5f9bc4', '#e58d78', '#7a6cc0', '#e8605c'],
    LEGS = ['#38406f', '#4d3768', '#5b4a52', '#3d4a5c', '#6a5348', '#403463'], BOOTS = ['#4a2d22', '#2b2140', '#6b4430', '#7f4f33', '#5a2f3a'];
  var worn = [], lastHat = '';
  function other(list) { var not = Array.prototype.slice.call(arguments, 1), c, i = 0; do c = pick(list); while (not.indexOf(c) >= 0 && ++i < 20); return c; }

  /* kind: man, woman, oldman, oldwoman, boy, girl, tot. x: anything to fix by hand */
  function who(kind, x) {
    kind = kind || pick(['man', 'woman', 'man', 'woman', 'oldman', 'oldwoman']);
    var kid = kind === 'boy' || kind === 'girl' || kind === 'tot', old = kind.slice(0, 3) === 'old', fem = /woman|girl/.test(kind) || (kind === 'tot' && chance(.5)),
      k = Math.random() * SKIN.length | 0, w = { kind: kind, kid: kid, old: old, fem: fem, sk: SKIN[k][0], nose: SKIN[k][1] };
    w.s = kind === 'tot' ? .54 : kid ? rand(.62, .71) : old ? rand(.9, .96) : fem ? rand(.93, 1) : rand(.98, 1.07);
    w.hs = kind === 'tot' ? 1.36 : kid ? 1.26 : 1.06;
    w.wide = kid ? 1.02 : pick([.92, 1, 1, 1.1, 1.22]);
    w.hair = old ? pick(GREY) : pick(k > 2 ? HAIR.slice(0, 3) : HAIR);
    w.do = fem ? pick(kid ? ['bob', 'pigtails', 'pony', 'long', 'curly'] : old ? ['bun', 'curly', 'bob'] : ['bob', 'long', 'bun', 'pony', 'curly', 'long']) : old ? pick(['short', 'bald']) : pick(['short', 'short', 'curly', 'crop']);
    w.beard = !kid && !fem && chance(old ? .65 : .4) ? pick(['full', 'full', 'tache']) : '';
    w.glasses = chance(old ? .55 : .2);
    w.coat = other.apply(null, [CLOTH].concat(worn)); worn.push(w.coat); if (worn.length > 5) worn.shift();
    w.style = kid ? pick(['puffer', 'duffle', 'puffer', 'jumper']) : pick(['long', 'duffle', 'puffer', 'parka', 'long']);
    w.skirt = fem && chance(.42) ? other(CLOTH, w.coat) : '';
    w.legc = w.skirt ? pick(['#4d3768', '#a33a44', '#38406f', '#fff4df']) : pick(LEGS);
    w.boot = kid ? pick(['#d8443f', '#e0a354', '#3f8a6d', '#4a2d22', '#5f86b8']) : pick(BOOTS);
    w.hatc = other(BRIGHT, w.coat); w.trim = other(BRIGHT, w.hatc, w.coat);
    w.hat = kid ? pick(['bobble', 'bobble', 'beanie', 'trapper', 'muffs']) : old && !fem ? pick(['cap', 'cap', 'bobble', 'trapper']) : fem ? pick(['bobble', 'beanie', 'muffs', '', 'hijab', 'beret']) : pick(['bobble', 'beanie', '', 'cap', 'santa', 'trapper']);
    if (w.hat && w.hat === lastHat && w.hat !== 'bobble') w.hat = 'bobble'; lastHat = w.hat;
    if (w.hat === 'hijab') { w.do = 'none'; w.hatc = other(CLOTH, w.coat, '#403463'); }
    w.scarf = w.style === 'jumper' && chance(.5) ? '' : other(BRIGHT, w.coat, w.hatc); w.glove = chance(.6) ? w.hatc : w.scarf || w.trim;
    return mix(w, x || {});
  }

  /* everything here is drawn standing on y 0, facing right; hips at -42, neck at -79 */
  function hairBack(w) {
    var h = w.hair, s = '';
    if (w.do === 'bob') s = D('M-14-96Q-16-111 2-111 19-111 18-96L17-84Q14-79 8-80H-10Q-16-80-16-86z', h);
    if (w.do === 'long') s = D('M-14-96Q-16-111 2-111 19-111 18-96L16-82 6-76Q2-62-6-60-17-58-19-66-15-80-14-96z', h) + SH('M-15-90Q-15-76-19-66-17-58-6-60-14-70-9-88z');
    if (w.do === 'bun') s = (w.hat && w.hat !== 'muffs' ? C(-13, -86, 7, h) + C(-14, -84.500, 4, '#231a48', .14) : C(-9, -110, 8, h) + C(-10, -108.500, 5, '#231a48', .14)) + D('M-14-95Q-16-111 2-111 18-111 17-98L-6-82Q-14-86-14-95z', h);
    if (w.do === 'pony') s = D('M-9-104Q-26-104-27-88-27-76-32-72-20-70-17-82-15-90-8-94z', h) + C(-13, -99, 3, w.trim) + D('M-14-95Q-16-111 2-111 18-111 17-98L-6-82Q-14-86-14-95z', h);
    if (w.do === 'pigtails') s = D('M-10-90Q-24-90-23-76-22-68-26-66-15-64-13-76-11-82-6-84z', h) + C(-12, -88, 3, w.trim) + D('M-14-95Q-16-111 2-111 18-111 17-98L-6-82Q-14-86-14-95z', h);
    if (w.do === 'curly') s = C(-9, -88, 8, h) + C(-12, -98, 8, h) + C(-6, -107, 8, h) + C(4, -110, 8.500, h) + C(13, -106, 7.500, h) + C(-6, -95, 12, h);
    if (w.do === 'short' || w.do === 'crop') s = D('M-13.500-93Q-16-111 2-111 18-111 18-98L-4-82Q-12-85-13.500-93z', h);
    if (w.do === 'bald') s = D('M-13.500-92Q-14-98-11-100L-2-90-5-82Q-12-85-13.500-92z', h);
    if (w.hat === 'hijab') s = D('M-15-94Q-16-113 2-113 20-112 19-94 19-84 13-79 15-72 10-70-4-66-13-71-15-80-15-94z', w.hatc) + SH('M-15-94Q-15-105-9-109-12-90-4-70-10-69-13-71-15-80-15-94z');
    return s;
  }
  function headArt(w) {
    var h = w.hair, sk = w.sk, s = hairBack(w), c = w.hatc, d = dk(c);
    s += E(2.500, -92.500, 14.500, 14, sk) + (w.hat === 'hijab' || w.do === 'long' || w.do === 'bob' ? '' : E(-7.500, -89.500, 3.200, 4, sk) + E(-7.300, -89.300, 1.600, 2.200, w.nose));
    /* fringe */
    if (w.do === 'short') s += D('M-13-92Q-15-110 3-110 19-109 17.500-98 11-104 3-101-5-99-8-91-10-88-13-92z', h);
    if (w.do === 'crop') s += D('M-12.500-94Q-13-109 3-109 17-108 17.500-99 8-104-3-101-9-97-12.500-94z', h);
    if (w.do === 'bob' || w.do === 'long' || w.do === 'bun' || w.do === 'pony' || w.do === 'pigtails') s += D('M-13-90Q-16-110 3-110 19-110 17.500-95 12-98 9-104 1-96-8-96-9-91-13-90z', h);
    if (w.do === 'curly') s += C(-7, -101, 6, h) + C(1, -104, 6.500, h) + C(9, -104, 5.500, h) + C(15, -101, 4, h);
    if (w.hat === 'hijab') s += L('M-9-88Q-13-106 4-107 18-106 17-91', c, 6) + L('M-8-86Q-4-77 6-77.500 14-79 17-90', c, 5) + L('M-10-92Q-11-104 2-106', d, 1.600, .7);
    /* cheeks, nose, mouth, beard */
    s += C(-1.500, -86.500, 3.400, '#e8605c', .4) + C(15, -86.500, 3, '#e8605c', .4);
    if (w.beard === 'full') s += D('M-9-91Q-9-74 6-73.500 18-74 17-89 13-86 10-87 7-88 4-86-4-85-9-91z', h) + L('M4-83q3 3 6.500 0', dk(h, .55), 1.800);
    else if (!w.sing) s += L('M3-83.500q4 4.500 8.500 .3', INK, 1.800);
    s += E(9, -88, 3.200, 2.800, w.nose);
    if (w.beard === 'tache' || w.beard === 'full') s += D('M9-86Q4-88.500 0-84 5-82 9-84 13-82 17-85 14-88 9-86z', w.beard === 'full' ? dk(h, .1) : h);
    s += L('M.5-96.500q2.500-2 4.600-.6M12-97.200q2-1 3.600.5', w.old ? GREY[1] : dk(h, .3), 1.500);
    if (w.glasses) s += '<g fill="none" stroke="' + (w.old ? GOLD : INK) + '" stroke-width="1.400"><circle cx="4" cy="-91.500" r="4.700"/><circle cx="14" cy="-91.500" r="4.400"/><path d="M-1-92l-7-1"/></g>';
    return s + (w.loose ? '' : hatArt(w));
  }
  function hatArt(w) {
    var c = w.hatc, d = dk(c), s = '';
    if (w.hat === 'bobble' || w.hat === 'beanie') {
      s += D('M-13-99Q-13-117 3-117 18-116 18-99z', c) + SH('M-13-99Q-13-114-1-116.500-8-110-6-99z');
      if (w.stripe !== 0) s += L('M-9-106.500Q3-110.500 16-106.500', w.trim, 2.600);
      s += B(-15.500, -103, 36, 7.600, 3.800, d) + (w.hat === 'bobble' ? C(3, -119, 5.600, w.trim) + C(1.500, -118, 3.500, '#231a48', .1) : '');
    }
    if (w.hat === 'santa') s += D('M-13-100Q-10-118 2-119 16-117 18-100z', RED) + D('M-3-118Q-22-122-24-106l4 2Q-14-114-2-108z', REDD) + C(-22.500, -103, 4.600, CREAM) + B(-15.500, -104, 36, 8, 4, CREAM);
    if (w.hat === 'cap') s += D('M-15-99Q-17-112 0-112.500 16-112 19-102L25-99.500Q25-96 19-97H-12z', c) + SH('M-15-99Q-17-112 0-112.500-9-107-8-97h-4z') + L('M-12-99Q4-103 19-101', d, 1.800);
    if (w.hat === 'beret') s += D('M-17-103Q-18-115 0-116 18-116 19-105 18-98 2-100-14-97-17-103z', c) + SH('M-17-103Q-18-115 0-116-11-108-8-98-15-98-17-103z') + L('M1-116l1-3.500', c, 2.400);
    if (w.hat === 'trapper') s += D('M-13-99Q-13-115 3-115 18-114 18-99z', c) + D('M-14-103h9l2 18q-7 4-11-2z', d) + B(-14, -105.500, 34, 9, 4.500, '#e8d3b0') + D('M-13-93q7-2 10 0l1 8q-6 4-11-1z', '#e8d3b0');
    if (w.hat === 'muffs') s += L('M-6-95Q-7-112 4-112 14-112 16-100', c, 3.400) + C(-7, -91, 6, w.trim) + C(-7.500, -90, 3.800, '#231a48', .1);
    if (w.hat === 'helmet') s += D('M-15-99Q-15-117 3-117 20-116 20-100L23-98.500H-14z', c) + D('M-9-103q3-10 11-11M3-104q0-8 4-9.500', 'none') + L('M-6-103q2-8 9-10M5-103q0-6 4-9', d, 2.600) + L('M-6-98L0-79', INK, 1.400);
    if (w.hat === 'band') s += D('M-13.500-101Q2-107 18-101.500l-.5 6Q2-101-13.500-95z', c) + L('M-13-98Q2-104 17.500-98.500', w.trim, 1.400);
    if (w.hat === 'post') s += D('M-14-100Q-17-113 2-114 20-113 18-100z', c) + SH('M-14-100Q-17-113 2-114-8-108-7-100z') + B(-14.500, -103.500, 33, 5, 2, RED) + D('M10-99.500q10-1 15 3.500-6 1.500-17 0z', INK) + C(9, -107, 2.600, GOLD);
    if (w.hat === 'towel') s += D('M-14-98Q-15-113 3-113 19-112 18.500-98Q2-104-7-97-11-88-9-72-17-68-20-73-18-88-14-98z', '#fff4df') + L('M-8-110.500Q-15-100-15-74M2-112.500v7.500M11-111l1.500 9', '#c4574f', 2.400) + L('M-13-102Q2-107 18-101.500', '#5f86b8', 4) + L('M-12-101l-6 9', '#5f86b8', 2.400);
    if (w.hat === 'halo') s += '<ellipse cx="2" cy="-118" rx="13" ry="3.800" fill="none" stroke="' + GOLD + '" stroke-width="3"/>' + L('M-9-116l1 8', '#dba545', 1.400);
    if (w.hat === 'sheep') s += C(-9, -101, 6.500, SNOW) + C(-3, -107, 7, SNOW) + C(6, -108, 7, SNOW) + C(13, -103, 6, SNOW) + D('M-13-98q-12-2-14 6 8 5 14-1z', '#e8b9a5') + C(-9, -99, 4, SNOWD, .6);
    if (w.hat === 'crown') s += D('M-12-99L-14-114-6-108 2-117 9-108 18-114 17-99Q3-103-12-99z', GOLD) + C(2, -104, 2, RED) + C(10, -104, 1.700, '#3f8a6d') + C(-6, -103.500, 1.700, '#5f9bc4');
    return s;
  }
  function eyesArt(w) { return E(4.500, -91.500, 2.100, 2.900, INK) + E(14, -91.500, 2, 2.900, INK) + C(5.300, -92.600, .8, '#fff') + C(14.800, -92.600, .8, '#fff'); }

  function bodyArt(w) {
    var c = w.coat, d = dk(c), s = '', t = w.trim;
    if (w.skirt) s += D('M-12-48Q-16-30-19-20-9-14 0-15 10-14 19-20 16-32 12-48z', w.skirt) + SH('M-12-48Q-16-30-19-20q5 3 11 4Q-8-30-4-48z') + L('M-17-24Q0-18 17.500-24', t, 2.200, .7);
    if (w.style === 'long') {
      s += D('M-12-77Q0-83 12-77 17-60 19-29 0-23-19-29-17-60-12-77z', c) + SH('M-12-77l5-2Q-13-56-9-27L-19-29Q-17-60-12-77z') + L('M6-72Q9-50 9-27', d, 1.600) + C(11.500, -62, 1.500, GOLD) + C(12.200, -52, 1.500, GOLD) + C(12.800, -42, 1.500, GOLD) + L('M-7-48l7 1.500', d, 2) + D('M-15.500-56Q0-51 16.500-56v4.500Q0-46-16-51.500z', d);
    } else if (w.style === 'duffle') {
      s += E(-9, -76, 9, 6.500, d) + D('M-12-77Q0-83 12-77 17-60 18-35 0-30-18-35-17-60-12-77z', c) + SH('M-12-77l5-2Q-13-56-9-33L-18-35Q-17-60-12-77z') + L('M7-73Q9-52 9-32.500', d, 1.600) + L('M4-65l10 .5M4.500-56l10 .5M5-47l10 .5', CREAM, 2.200) + B(-10, -48, 11, 8, 2, d);
    } else if (w.style === 'puffer') {
      s += B(-14, -80, 28, 14, 7, c) + B(-17, -69.500, 34, 13, 6.500, c) + B(-18, -59, 36, 13, 6.500, c) + B(-17.500, -48.500, 35, 13, 6.500, c) + D('M-13-73H13L15-42H-15z', c) + L('M-14-68Q0-65 14-68M-16-57.500Q0-54.500 16-57.500M-16-47Q0-44 16-47', d, 1.500) + SH('M-13-79Q-22-60-17.500-41-13-35-8-35.500-13-58-7-80z') + L('M8-78V-36', d, 1.600);
    } else if (w.style === 'parka') {
      s += E(-7, -77, 13, 7, '#e8d3b0') + D('M-12-77Q0-83 12-77 17-60 18.500-33 0-27-18.500-33-17-60-12-77z', c) + SH('M-12-77l5-2Q-13-56-9-30L-18.500-33Q-17-60-12-77z') + L('M7-74V-29', d, 2) + B(-9, -50, 12, 10, 2, d) + L('M-9-47.500h12', c, 1.200) + L('M-14.500-57.500Q0-54 15-57.500', d, 1.600);
    } else if (w.style === 'jumper') {
      s += D('M-12-77Q0-83 12-77 16-60 16-39 0-34-16-39-16-60-12-77z', c) + SH('M-12-77l5-2Q-12-56-9-37L-16-39Q-16-60-12-77z') + L('M-15-40Q0-35 15-40', d, 4) +
        (w.motif === 'deer' ? D('M-1-60q-2-7-7-7 1 3 3 4-4 0-5 2 4 2 8 2zM5-60q2-7 7-7-1 3-3 4 4 0 5 2-4 2-8 2z', WOODD) + E(2, -55.500, 5.500, 6.500, '#a8714e') + C(2, -52, 2.300, RED) + C(0, -57.500, .9, INK) + C(4, -57.500, .9, INK)
          : L('M-14.500-64l4 3.500 4-3.500 4 3.500 4-3.500 4 3.500 4-3.500 4 3.500', t, 2.200) + L('M-15.500-48l4 3.500 4-3.500 4 3.500 4-3.500 4 3.500 4-3.500 4 3.500', t, 2.200) + C(-8, -55, 1.500, CREAM) + C(-1, -55, 1.500, CREAM) + C(6, -55, 1.500, CREAM) + C(13, -55, 1.500, CREAM));
    }
    else if (w.style === 'robe') {
      s += D('M-11-77Q0-83 11-77 15-50 18-15 0-9-18-15-15-50-11-77z', c) + SH('M-11-77l5-2Q-11-46-8-12L-18-15Q-15-50-11-77z') + L('M-14-52Q0-47 14-52', t, 3) + L('M8-50l1 14', t, 2.400) + L('M-17-17Q0-11 17-17', t, 2.600);
    } else if (w.style === 'sheep') {
      s += [[-10, -72, 9], [2, -74, 10], [11, -69, 8], [-14, -60, 9.500], [0, -58, 13], [13, -57, 9.500], [-12, -46, 9.500], [0, -43, 10.500], [12, -46, 9]].map(function (q) { return C(q[0], q[1], q[2], SNOW); }).join('') + L('M-14-62q4 5 8 0M-6-50q4 5 8 0M4-64q4 5 8 0M8-49q3 4 6 0M-15-47q3 4 6 0', SNOWD, 2);
    }
    if (w.wide !== 1) s = G('scale(' + w.wide + ' 1)', s);
    if (w.apron) s += D('M-3-72h12l5 34q-10 4-20 1z', CREAM);
    if (w.strap) s += L('M-10-78L14-50', w.strap, 3);
    if (w.scarf && w.hat !== 'hijab') s += D('M-12-79Q0-71 14-79q4 4 1 8Q0-64-13-71-15-76-12-79z', w.scarf) + D('M4-73l8-1 3 17-9 2z', dk(w.scarf, .14)) + L('M6.500-57l-.5 3M9.500-57.500v3M12.500-58l.7 3', dk(w.scarf, .14), 1.600);
    else if (w.hat !== 'hijab') s += D('M-10-79Q0-73 12-79l1 4Q0-69-11-75z', d);
    return s;
  }
  function armArt(w, x, far) {
    var c = far ? dk(w.coat, .32) : dk(w.coat, .08), g = far ? dk(w.glove, .3) : w.glove, fat = w.style === 'puffer' ? 11.500 : 9.500;
    return L('M' + x + '-72Q' + (x - 3) + '-60 ' + (x + 1) + '-49.500', c, fat) + (w.style === 'puffer' ? L('M' + (x - 7) + '-62l9-2M' + (x - 6) + '-54l10-3', dk(c), 1.300) : '') + L('M' + (x - 3) + '-48l8-1.500', w.style === 'jumper' || w.style === 'parka' ? dk(c) : g, 4) + C(x + 2, -43, 5, g) + C(x + 5.500, -46.500, 2.300, g);
  }
  function bentArm(w, x, far) {
    var c = far ? dk(w.coat, .32) : dk(w.coat, .08), g = far ? dk(w.glove, .3) : w.glove;
    return L('M' + x + '-72Q' + (x - 6) + '-62 ' + (x - 3) + '-57L' + (x + 9) + '-57', c, 9) + L('M' + (x + 10) + '-61v8', dk(c), 3) + C(x + 14, -58, 4.800, g);
  }
  /* both arms round something held in front; hands meet at (x, y) */
  function hugArms(w, x, y) {
    var c = dk(w.coat, .08), g = w.glove;
    return L('M-6-72Q-7-58 0-54L' + (x - 6) + ' ' + y, c, 9.500) + C(x, y, 5, g) + C(x + 2, y - 4, 2.300, g);
  }
  function legArt(w, h, far, part) {
    var c = far ? dk(w.legc, .3) : w.legc, b = far ? dk(w.boot, .35) : w.boot, k = w.skirt ? 7 : 10;
    var up = L('M' + h + '-41V-22', c, k), lo = L('M' + h + '-22V-10', c, k - .5) + D('M' + (h - 6) + '-15.500h11.500q0 6 6 7.500 6 1.500 5.500 8H' + (h - 6) + 'q-1.500-8 0-15.500z', b) + B(h - 7, -17.500, 13.500, 4.500, 2.200, far ? dk('#e8d3b0', .3) : '#e8d3b0');
    return part === 1 ? up : part === 2 ? lo : up + lo;
  }
  var KNEES = true;
  function leg(par, w, h, far) {
    var p = P(par, h, -42, legArt(w, h, far, KNEES ? 1 : 0));
    if (KNEES) p.kn = P(p, h, -22, legArt(w, h, far, 2));
    return p;
  }
  /* o: ride (someone else moves it), eyes: 0 to leave the eyes still (cheaper), an/af: '' for no such arm */
  function person(par, x, w, o) {
    o = o || {};
    var kid = w.kid, a = new Actor(par, x, { s: w.s * (o.s || 1), L: 42, th: o.th || (w.old ? 20 : kid ? 25 : 23), T: o.T || (kid ? rand(600, 680) : w.old ? rand(1000, 1080) : rand(880, 1010)), sh: 20 * w.wide, toe: 15, heel: 5, ride: o.ride, fly: o.fly, bend: o.bend, side: chance(.5) ? 1 : 0 }), b = a.bob;
    a.w = w;
    a.legs = [[], []];
    if (o.under) P(b, 0, 0, o.under);
    if (!o.sit) { var lf = leg(b, w, 5, 1), ln = leg(b, w, -4); a.legs = [[ln], [lf]]; }
    var t = a.tor = P(b, 0, -42);
    if (o.sit) t.set({ y: o.sit });
    if (o.lean) t.set({ r: o.lean });
    a.back = o.back ? P(t, 0, -42, o.back) : null;
    if (o.af !== 0) a.af = P(t, 8, -72, (o.bent ? bentArm : armArt)(w, 8, 1));
    P(t, 0, -42, bodyArt(w));
    var hw = P(t, 1, -78).set({ sx: w.hs, sy: w.hs });
    a.head = P(hw, 1, -78, headArt(w) + (o.eyes === 0 ? eyesArt(w) : ''));
    if (o.eyes !== 0) a.eyes = P(a.head, 9, -91.500, eyesArt(w));
    if (w.sing) a.mouth = P(a.head, 7, -81, E(7, -81, 3.300, 3.900, '#7c2230') + E(7, -79, 2, 1.500, '#e8605c'));
    if (o.over) P(b, 0, 0, o.over);
    if (o.front) a.front = P(t, 0, -72, o.front);
    if (o.an !== 0) a.an = P(t, -6, -72, (o.inHand || '') + (o.bent ? bentArm : armArt)(w, -6));
    if (a.an) a.arms.push({ p: a.an, b: 4, a: w.old ? 16 : 27 });
    if (a.af) a.arms.push({ p: a.af, b: -4, a: w.old ? 14 : 25, far: 1 });
    return a;
  }

  /* ---------- odds and ends they carry ---------- */
  function box(x, y, w, h, c, r) {
    return B(x - w / 2, y - h, w, h, 2, c) + D('M' + (x - w / 2) + ' ' + (y - h) + 'h' + w * .28 + 'v' + h + 'h-' + w * .28 + 'z', '#231a48', .14) + B(x - 2.500, y - h, 5, h, 0, r) + B(x - w / 2, y - h * .6, w, 4, 0, r) +
      G('translate(' + x + ' ' + (y - h) + ')', L('M0 0Q-9-8-8-2-5 1 0 0 9-8 8-2 5 1 0 0', r, 2.600));
  }
  function bag(x, y, w, h, c, m) {
    return L('M' + (x - w * .25) + ' ' + y + 'q' + w * .25 + '-9 ' + w * .5 + ' 0', WOODD, 1.800) + D('M' + (x - w / 2) + ' ' + y + 'h' + w + 'l1.500 ' + h + 'h-' + (w + 3) + 'z', c) + D('M' + (x - w / 2) + ' ' + y + 'h' + w * .26 + 'v' + h + 'h-' + (w * .26 + 1.500) + 'z', '#231a48', .14) + (m || C(x + 1, y + h * .5, w * .16, CREAM));
  }
  function heart(x, y, k, c) { return G('translate(' + x + ' ' + y + ') scale(' + k + ')', D('M0 10Q-13 1-11-6-8-12 0-6 8-12 11-6 13 1 0 10z', c) + C(-5, -5, 2.200, '#fff', .5)); }
  function note(k, c) {
    return k % 2 ? L('M4 0V-20L16-23V-4', c, 2.800) + L('M4-20L16-23', c, 5) + G('rotate(-18)', E(0, 1, 5, 3.700, c)) + G('translate(12 -4) rotate(-18)', E(0, 1, 5, 3.700, c)) : L('M4 0V-22q1 7 8 9', c, 2.800) + G('rotate(-18)', E(0, 1, 5.200, 3.800, c));
  }
  function ice(x, w) { return E(x, 1, w, 6, '#8fb7dc', .75) + E(x - w * .1, 0, w * .82, 4.200, '#c5e2f6', .9) + L('M' + (x - w * .5) + ' 0h' + w * .35 + 'M' + (x + w * .1) + ' 2h' + w * .3, '#fff', 1.800); }
  function group(g, x) { return P(g, 0, 0).set({ x: x }); }
  /* where a hand is when that arm is at angle r (from the figure's own feet) */
  function handAt(a, r, far) { var c = Math.cos(r * RAD), s = Math.sin(r * RAD); return { x: ((far ? 8 : -6) + 2 * c - 29 * s) * a.s, y: (-72 + 2 * s + 29 * c) * a.s }; }
  /* a line tied between two points */
  function Tie(par, col, w, sag) { this.p = P(par, 0, 0, L('M0 0Q50 ' + sag + ' 100 0', col, w)); }
  Tie.prototype = {
    pose: function (a, b, tight) { var dx = b.x - a.x, dy = b.y - a.y; return { x: a.x, y: a.y, sx: Math.hypot(dx, dy) / 100, r: Math.atan2(dy, dx) / RAD, sy: tight || 1 }; },
    set: function (a, b) { this.p.set(this.pose(a, b)); return this; },
    go: function (t, d, a, b, e, tight) { this.p.go(t, d, this.pose(a, b, tight), e); return this; }
  };
  /* thrown things: from a to b in d ms, h px high */
  function arc(p, t, d, a, b, h, spin) {
    var r0 = p.p.r;
    p.go(t, 1, { x: a.x, y: a.y, o: 1 }, LIN);
    return p.path(t + 1, d, 8, function (u) { return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u - 4 * h * u * (1 - u), r: r0 + (spin || 0) * u }; });
  }

  /* ---------- dogs ---------- */
  var DOGS = [
    { c: '#e3bb84', d: '#c79a62', ear: '#c08d55', L: 18, len: 15, w: 19, s: 1, tail: 'plume', col: '#d8443f' },
    { c: '#f7f0e4', d: '#d9cbbd', ear: '#7f4f33', L: 15, len: 12, w: 17, s: .86, tail: 'up', col: '#3f8a6d', coat: '#c4574f', patch: 1 },
    { c: '#8a5238', d: '#6d3d2b', ear: '#5b3225', L: 10, len: 23, w: 15, s: .95, tail: 'thin', col: '#ffcf6b', coat: '#3f8a6d' },
    { c: '#3a3048', d: '#2b2140', ear: '#2b2140', L: 18, len: 15, w: 18, s: .95, tail: 'plume', col: '#5f9bc4', bib: 1 }];
  function dog(par, x, o) {
    o = o || {};
    var c = DOGS[o.k != null ? o.k : Math.random() * DOGS.length | 0], L0 = c.L, a = new Actor(par, x, { L: L0, th: 30, T: 480, sh: c.len + 10, lift: .68, ride: o.ride, s: c.s, toe: 2, heel: 1 }), b = a.bob, y = -L0 - 6, e = c.len;
    a.dumb = 1; a.c = c;
    function lg(h, far) { var k = far ? dk(c.d, .22) : c.c; return P(b, h, -L0, L('M' + h + ' ' + (-L0 - 1) + 'V-4', k, 6.500) + L('M' + h + '-3h3.500', k, 6)); }
    var ff = lg(e + 1, 1), fb = lg(-e + 4, 1), nf = lg(e - 4), nb = lg(-e);
    a.legs = [[nf, fb], [ff, nb]];
    a.tail = P(b, -e - 5, y - 3, c.tail === 'plume' ? D('M' + (-e - 3) + ' ' + (y - 6) + 'q-14-2-17-17-1-3 3-2 4 9 9 8 6 2 7 6z', c.c) : L('M' + (-e - 4) + ' ' + (y - 3) + 'q-8-2-9-' + (c.tail === 'up' ? 14 : 9), c.c, 4.500));
    P(b, 0, y, L('M' + -e + ' ' + y + 'H' + e, c.c, c.w) + SH('M' + (-e - c.w / 2) + ' ' + (y + 1) + 'Q0 ' + (y + 6) + ' ' + (e + 8) + ' ' + (y + 2) + 'q-3 ' + (c.w / 2 - 2.500) + '-8 ' + (c.w / 2 - 1) + 'H' + -e + 'q-8 0-' + c.w / 2 + '-' + (c.w / 2) + 'z') + (c.bib ? D('M' + (e - 1) + ' ' + (y - 8) + 'q11 3 9 11-3 7-10 6z', '#f7f0e4') : '') +
      (c.coat ? D('M' + (-e + 1) + ' ' + (y - c.w / 2 - 1.500) + 'H' + (e - 3) + 'l1 ' + (c.w * .82) + 'Q0 ' + (y + c.w * .52) + ' ' + (-e - 1) + ' ' + (y + c.w * .36) + 'z', c.coat) + L('M' + (-e * .45) + ' ' + (y - c.w / 2) + 'v' + c.w * .8 + 'M' + e * .35 + ' ' + (y - c.w / 2) + 'v' + c.w * .8, dk(c.coat), 2) : ''));
    var hx = e + 3, hy = y - 5;
    a.head = P(b, hx, hy, L('M' + hx + ' ' + (hy + 2) + 'l3-7', c.c, 11) + L('M' + (hx - 4) + ' ' + (hy + 1) + 'q6 4 11 1', c.col, 3.600) + C(hx + 4, hy + 5, 2.200, GOLD) + E(hx + 6, hy - 11, 9.500, 9, c.c) + (c.patch ? D('M' + (hx + 4) + ' ' + (hy - 20) + 'q9-1 11 7-3 8-9 6-6-4-2-13z', c.ear) : '') + E(hx + 15, hy - 8.500, 7, 5.200, c.bib ? '#f7f0e4' : c.c) + E(hx + 20.500, hy - 11, 2.800, 2.400, INK) + L('M' + (hx + 18) + ' ' + (hy - 6) + 'q-3 2.500-7 .5', c.c === '#3a3048' ? '#8f86a8' : INK, 1.400) + D('M' + (hx + 12) + ' ' + (hy - 5) + 'q4 1 4-.5 .500 6-2 6t-2-5.500z', '#ee7a7c') +
      E(hx + 9.500, hy - 13, 1.900, 2.500, c.bib ? '#120c22' : INK) + C(hx + 10.200, hy - 14, .8, '#fff') + D('M' + (hx - 1) + ' ' + (hy - 18) + 'q6-3 8 2 0 11-6 12-6-3-2-14z', c.ear));
    a.neck = { x: (hx + 3) * c.s, y: (hy) * c.s };
    return a;
  }
  function wagtail(a, t0, t1, amp) { a.tail.wag(t0, 150, Math.max(2, Math.round((t1 - t0) / 300) * 2), { r: amp || 26 }, { r: -(amp || 26) * .6 }); }

  /* ---------- the stories ---------- */
  var STORY = {}, INFO = {}, ORDER = [];
  function def(name, info, f) { STORY[name] = f; INFO[name] = info; ORDER.push(name); }

  /* someone out for a walk: something under the arm, a look round, a wave, a check of the time */
  def('stroll', {}, function (g) {
    var w = who(), carry = pick(['', '', 'gift', 'wreath', 'bread', 'cup']), front = '', t, a, arms = {};
    if (carry === 'gift') front = L('M-6-72Q-9-60 0-56L10-55', dk(w.coat, .08), 9.500) + box(16, -46, 25, 21, other(BRIGHT, w.coat), CREAM) + C(12, -52, 5, w.glove);
    if (carry === 'wreath') front = '<circle cx="3" cy="-50" r="13" fill="none" stroke="#2f7a55" stroke-width="8"/>' + L('M-7-58l5 5M1-65l3 5M13-58l-4 3M12-44l-4-2M-6-42l4-2', '#255d4c', 2.400) + C(-8, -51, 2, RED) + C(9, -60, 2, RED) + C(11, -43, 2, RED) + D('M3-40l-8 8 3 1 5-6 5 6 3-1z', RED) + L('M-6-72Q-8-64-2-62', dk(w.coat, .08), 9.500) + C(1, -62, 5, w.glove);
    if (carry === 'bread') front = L('M-14-52L22-82', '#c98a4b', 8) + L('M-3-62l4 2M4-68l4 2M11-74l4 2', '#f3d3a0', 1.800) + D('M-19-54l9-8 12 13-9 8z', '#e8d3b0') + L('M-6-72Q-10-58-2-56', dk(w.coat, .08), 9.500) + C(2, -56, 5, w.glove);
    if (carry === 'cup') front = L('M-6-72Q-9-58 0-56L13-62', dk(w.coat, .08), 9.500) + D('M13-74h11l-1.500 14h-8z', CREAM) + B(12, -76, 13, 3.500, 1.500, w.trim) + C(17, -63, 5, w.glove);
    if (carry) arms.an = 0;
    a = person(g, g.A, w, { an: arms.an, front: front || 0 });
    if (chance(.45)) { t = a.to(0, g.Z); a.gaze(0, t); return t; }
    t = a.to(0, g.X); a.gaze(0, t - 400); t = a.stop(t, 380);
    a.blink(t, t + 2600);
    if (carry) { a.head.go(t, 300, { r: -10 }).go(t + 900, 260, { sx: .84, r: -3 }).go(t + 1900, 260, { sx: 1, r: 0 }); a.af.go(t + 500, 320, { r: -118, sy: 1.15 }, BACK).wag(t + 850, 190, 5, { r: -150 }, { r: -116 }); a.af.go(t + 1850, 300, { r: -4, sy: 1 }); t += 2300; }
    else if (chance(.5)) { a.head.go(t, 260, { r: -11 }); a.af.go(t + 200, 340, { r: -118, sy: 1.15 }, BACK).wag(t + 560, 200, 6, { r: -150 }, { r: -116 }); a.af.go(t + 1800, 320, { r: -4, sy: 1 }); a.head.go(t + 1900, 260, { r: 0 }); t += 2300; }
    else { a.an.go(t, 320, { r: -112 }); a.head.go(t + 60, 300, { r: 12 }).go(t + 1250, 200, { r: -8, sx: .9 }).go(t + 1900, 200, { r: 0, sx: 1 }); a.an.go(t + 1200, 260, { r: 4 }); a.bob.go(t + 1250, 120, { y: -5 }, OUT).go(t + 1370, 120, { y: 0 }, IN); t += 1900; var z = a.to(t, g.Z, { T: a.T * .72 }); a.blink(t, z); return z; }
    var e = a.to(t, g.Z); a.gaze(t, e); return e;
  });

  def('couple', {}, function (g) {
    var m = group(g, g.A), ka = pick(['man', 'woman', 'oldman']), kb = pick(ka === 'oldman' ? ['oldwoman'] : ['woman', 'man', 'woman']);
    var wb = who(kb), wa = who(ka), b = person(m, 33, wb, { ride: 1, an: 0, side: 0 }), a = person(m, 0, wa, { ride: 1, af: 0 }), t;
    b.root.set({ y: -4 }); b.side = a.side; b.T = a.T;
    a.front = P(a.tor, 8, -70, L('M9-71Q12-59 24-59', dk(wa.coat, .2), 9) + C(28, -59, 4.800, wa.glove));
    t = march(0, m, [a, b], g.X); a.gaze(0, t - 300); b.gaze(0, t - 300);
    a.stop(t); t = b.stop(t, 420); a.blink(t, t + 5200); b.blink(t, t + 5200);
    /* look at that! */
    b.af.go(t, 380, { r: -128 }, BACK); b.head.go(t, 300, { r: -11 }); a.head.go(t + 260, 300, { r: -12 }); b.af.go(t + 1500, 340, { r: -4 });
    var h = P(m, 0, 0, heart(0, 0, 1, '#ef5d62')).set({ x: 19, y: -112 * a.s, o: 0, sx: .2, sy: .2 });
    t += 1700;
    b.head.go(t, 260, { sx: -1, r: 0 }); a.head.go(t, 260, { r: -3 }); b.head.go(t + 420, 260, { r: -8, x: -4 }); a.head.go(t + 420, 260, { r: 8, x: 5 }); a.bob.go(t + 420, 260, { r: 3 }).go(t + 1500, 300, { r: 0 });
    h.go(t + 620, 260, { o: 1, sx: 1.150, sy: 1.150, y: -124 * a.s }, BACK).go(t + 880, 900, { y: -156 * a.s, r: 9 }, OUT).go(t + 1780, 400, { y: -170 * a.s, o: 0, r: -4 }, LIN);
    a.head.go(t + 1500, 300, { r: 0, x: 0 }); b.head.go(t + 1500, 300, { r: 0, x: 0 }).go(t + 1900, 260, { sx: 1 });
    t += 2300; var e = march(t, m, [a, b], g.Z); a.gaze(t, e); b.gaze(t, e); return e;
  });

  def('parentchild', {}, function (g) {
    var m = group(g, g.A), w = who(pick(['man', 'woman'])), k = who(pick(['girl', 'boy'])), a = person(m, 0, w, { ride: 1 }), c = person(m, 41 * w.s, k, { ride: 1, fly: 9, T: 720 }), t;
    c.wave = a.wave = false; c.T = 720; c.th = 25;
    a.af.set({ r: -24 }); a.arms[1].busy = 1; c.an.set({ r: 88 }); c.arms[0].busy = 1;
    a.T = 900;
    t = march(0, m, [a, c], g.X); a.gaze(0, t - 300); c.blink(0, t);
    a.stop(t); t = c.stop(t, 300);
    /* mum, dad, LOOK */
    c.af.go(t, 260, { r: -128, sy: 1.15 }, BACK); c.head.go(t, 240, { r: -12 }); a.head.go(t + 300, 320, { r: 9 }).go(t + 1200, 340, { r: -10 });
    c.jump(t + 250, 13, 300); c.jump(t + 850, 15, 320); c.jump(t + 1500, 11, 280);
    a.blink(t, t + 3000); c.blink(t, t + 3000);
    c.head.go(t + 2100, 220, { sx: -1, r: -10 }).go(t + 2800, 220, { sx: 1, r: 0 }); a.head.go(t + 2100, 240, { r: 8 }).go(t + 2320, 180, { r: 14 }).go(t + 2500, 180, { r: 7 }).go(t + 2680, 180, { r: 14 }).go(t + 2860, 220, { r: 0 });
    c.af.go(t + 2100, 260, { r: -4, sy: 1 });
    t += 3150; var e = march(t, m, [a, c], g.Z); a.gaze(t, e); c.blink(t, e); return e;
  });

  def('dogwalk', { max: 1000 }, function (g) {
    var m = group(g, g.A), w = who(), d0 = 58, d1 = 88, a = person(m, 0, w, { ride: 1 }), d = dog(m, d0, { ride: 1 }), t, t1, e;
    var AR = -30, HA = handAt(a, AR), HB = handAt(a, -74), tie = new Tie(m, '#7a2f3a', 2.200, 12);
    function col(x, dy) { return { x: x + d.neck.x, y: d.neck.y + (dy || 0) }; }
    a.arms[0].busy = 1; a.an.set({ r: AR }); tie.set(HA, col(d0));
    d.loose = [{ p: d.head, b: 0, a: 4, lag: .2 }];
    t = march(0, m, [a, d], g.X - 60); a.gaze(0, t - 300); wagtail(d, 0, t);
    /* stop for a very important smell */
    a.stop(t); d.stop(t); d.head.go(t + 300, 260, { r: 62, y: 7, x: 3 }); wagtail(d, t + 300, t + 2300, 16);
    d.head.wag(t + 560, 130, 10, { r: 68 }, { r: 58 }); a.head.go(t + 300, 280, { r: 12 }).go(t + 1300, 260, { r: -8 }).go(t + 1900, 240, { r: 8 }); a.blink(t, t + 2400);
    tie.go(t + 300, 260, HA, col(d0, 7));
    t += 2300;
    /* squirrel! */
    d.head.go(t, 110, { r: -16, y: 0, x: 0 }, SNAP); tie.go(t, 110, HA, col(d0)); d.tail.go(t, 100, { r: 38 }); a.head.go(t + 60, 160, { r: -4 });
    t1 = t + 380; d.legs.forEach(function (l) { l[0].go(t + 120, 180, { sy: .8 }).go(t + 300, 80, { sy: 1 }); });
    var run = 430, V = .27, D0 = run / V, n = Math.round(run / (d.half() * 1.150)), n2 = Math.round(run / (a.half() * 1.25));
    m.go(t1, 0, {}); m.go(t1, D0, { x: m.p.x + run }, LIN);
    d.root.go(t1, 260, { x: d1 }, OUT); a.an.go(t1, 240, { r: -80 }, SNAP); a.tor.go(t1, 240, { r: 13 }); a.head.go(t1, 240, { r: -14 }); tie.go(t1, 250, HB, col(d1), OUT, .15);
    a.arms[1].a = 60; a.arms[1].b = 30;
    d.walk(t1, n, run / n, 2 * D0 / n); a.walk(t1, n2, run / n2, 2 * D0 / n2); wagtail(d, t1, t1 + D0, 30);
    t = t1 + D0; g.act.no.push([t1 - 380, t]);
    a.stop(t); d.stop(t); d.root.go(t, 260, { x: d0 }, BACK); a.tor.go(t, 280, { r: 0 }); a.an.go(t, 260, { r: AR }); tie.go(t, 260, HA, col(d0));
    a.arms[1].a = 25; a.arms[1].b = -4; a.af.go(t + 200, 300, { r: -4 });
    a.head.go(t + 200, 260, { r: 10 }); a.bob.wag(t + 420, 260, 4, { sy: 1.025 }, { sy: .985 }); a.bob.go(t + 1460, 160, { sy: 1 }); wagtail(d, t, t + 1500); d.head.go(t + 200, 240, { r: -12, sx: 1 });
    t += 1700; a.head.go(t - 150, 260, { r: 0 }); d.head.go(t - 150, 200, { r: 0 });
    e = march(t, m, [a, d], g.Z); a.gaze(t + 200, e); wagtail(d, t, e); return e;
  });

  /* he carries everything; she catches the one that falls without breaking step */
  def('shopping', { max: 1200 }, function (g) {
    var m = group(g, g.A), wm = who('man', { s: 1, wide: 1.100 }), wf = who('woman'), a, b, t, e, u;
    var bags = bag(16, -40, 22, 22, '#d8443f') + bag(1, -38, 19, 20, '#3f8a6d', D('M1-33l2 4 4 .5-3 3 1 4-4-2-4 2 1-4-3-3 4-.5z', GOLD));
    a = person(m, 0, wm, { ride: 1, an: 0, af: 0 }); b = person(m, 86, wf, { ride: 1 });
    a.front = P(a.tor, 4, -58, box(27, -48, 38, 22, '#7a6cc0', GOLD) + box(29, -72, 30, 20, '#e8605c', CREAM) + box(25, -94, 27, 15, '#4f8a8b', '#fff4df') + bags + hugArms(wm, 18, -50));
    var top = P(a.front, 27, -110, box(27, -111, 21, 15, GOLD, RED));
    a.front.set({ r: -3 }); a.loose = [{ p: a.front, b: -3, a: 1.500, lag: .2, slow: 1 }]; a.wave = false; a.tor.set({ r: -3 }); a.T = b.T = 900;
    t = march(0, m, [a, b], g.X); b.gaze(0, t - 700); a.blink(0, t); a.stop(t); u = b.stop(t, 260);
    a.front.wag(t + 200, 230, 6, { r: 3 }, { r: -8 }); a.head.wag(t + 200, 230, 6, { r: -6 }, { r: 6 }); a.bob.wag(t + 340, 230, 4, { x: 4 }, { x: -3 }); a.bob.go(t + 1300, 200, { x: 0 });
    top.go(t + 700, 200, { r: 5, x: 2 }).go(t + 950, 200, { r: -4, x: 0 }).go(t + 1250, 190, { r: 16, x: 9 }, IN);
    /* over it goes */
    var hb = handAt(b, 100), tx = (hb.x + 86) / a.s - 25, ty = hb.y / a.s + 106, got = P(b.an, -4, -43, box(-4, -36, 21 / b.s, 15 / b.s, GOLD, RED)).set({ o: 0, r: -100 });
    top.path(t + 1440, 480, 7, function (q) { return { x: 9 + (tx - 9) * q, y: ty * q * q - 26 * 4 * q * (1 - q) * .5, r: 16 + 344 * q }; });
    b.an.go(t + 1500, 300, { r: 100 }, BACK).go(t + 1920, 90, { r: 84 }, OUT); top.go(t + 1920, 90, { y: ty + 7 }, OUT).go(t + 2010, 160, { y: ty }, BACK); b.an.go(t + 2010, 160, { r: 100 }, BACK); top.go(t + 2171, 1, { o: 0 }, LIN); got.go(t + 2170, 1, { o: 1 }, LIN).go(t + 3300, 420, { r: 38 }); b.an.go(t + 3300, 420, { r: -38 }, BACK);
    b.head.go(t + 2300, 220, { sx: -1, r: -4 }).go(t + 3300, 220, { sx: 1, r: 0 }); a.head.go(t + 2100, 260, { r: -5 }).go(t + 2900, 300, { r: 0 }); a.front.go(t + 1600, 300, { r: -3 }); b.blink(t, t + 3500);
    t += 3800; b.arms[0].busy = 1; g.act.no.push([u, t]); b.wave = false; e = march(t, m, [a, b], g.Z); a.blink(t, e); b.gaze(t, e); return e;
  });

  /* whoops */
  def('slip', { max: 1150 }, function (g) {
    var patch = P(g, 0, 0, ice(0, 62)).set({ x: g.X + 44, o: 0 }).go(0, 900, { o: 1 }, LIN);
    var w = who(pick(['man', 'woman'])), a = person(g, g.A, w), t = a.to(0, g.X), i, u, x0; a.gaze(0, t - 300);
    g.act.no.push([t - 200, t + 5000]); x0 = a.x;
    a.root.go(t, 0, {}); a.root.go(t, 700, { x: x0 + 78 }, OUT);
    a.arms.forEach(function (z) { z.busy = 1; });
    /* legs going like the clappers, arms like windmills */
    for (i = 0; i < 6; i++) { u = t + i * 170; a.legsTo(u, 170, i % 2 ? 34 : -44, i % 2 ? -40 : 32, i % 2 ? 30 : 0, i % 2 ? 0 : 30); a.bob.go(u, 85, { y: -5 }, OUT).go(u + 85, 85, { y: 2 }, IN); a.tor.go(u, 170, { r: [-22, 18, -26, 20, -14, 10][i] }); }
    a.an.go(t, 1100, { r: -724 }, IO); a.af.go(t + 60, 1100, { r: 716 }, IO); a.head.go(t, 120, { r: -8 }).go(t + 500, 200, { r: 10 }).go(t + 800, 200, { r: -8 });
    a.eyes.go(t, 80, { sy: 1.350, sx: 1.200 });
    t += 1040;
    a.legsTo(t, 160, 20, -20); a.bob.go(t, 160, { y: 5, sy: .94 }, OUT); a.tor.go(t, 180, { r: 6 }); a.an.go(t + 120, 200, { r: -724 + 70 + 360 * 0 }); a.af.go(t + 120, 200, { r: 716 - 80 }); a.head.go(t, 200, { r: 0 });
    /* hold it... hold it */
    t += 900; a.bob.go(t, 260, { y: 0, sy: 1 }); a.legsTo(t, 260, 0, 0); a.tor.go(t, 260, { r: 0 }); a.an.go(t, 320, { r: -716 }); a.af.go(t, 320, { r: 716 }); a.eyes.go(t, 160, { sy: 1, sx: 1 });
    /* did anybody see? */
    a.head.go(t + 420, 160, { sx: -1 }).go(t + 1150, 170, { sx: 1 }).go(t + 1700, 160, { sx: .82, r: 4 }); a.blink(t + 300, t + 2300); a.eyes.go(t + 2350, 80, { sy: .1 }).go(t + 2450, 90, { sy: 1 });
    a.head.go(t + 2500, 200, { sx: 1, r: -9 }); a.bob.go(t + 2500, 180, { sy: 1.030 }, OUT).go(t + 2700, 180, { sy: 1 });
    t += 2900; a.an.set({}); a.arms[0].b = -716; a.arms[1].b = 716; a.free();
    a.x = x0 + 78; a.legs.forEach(function (l) { l[0].go(t, 1, { r: 0 }); });
    var no = P(g, 0, 0, note(0, '#8a6fc0')).set({ o: 0, sx: .8, sy: .8 }), n2 = P(g, 0, 0, note(1, '#4f8a8b')).set({ o: 0, sx: .7, sy: .7 }), e = a.to(t, g.Z, { T: a.T * .74 });
    /* whistling, very casually */
    var sp = (g.Z - x0 - 78) / (e - t);
    [no, n2].forEach(function (p, j) { for (var k = 0; k < 2; k++) { var s = t + 500 + j * 700 + k * 1600, x = x0 + 78 + sp * (s - t) + 20; p.go(s, 1, { x: x, y: -98, o: 0, r: -8 }, LIN).go(s + 1, 200, { o: 1, y: -108 }, OUT).go(s + 201, 900, { x: x + 26, y: -140, r: 12 }, OUT).go(s + 1101, 260, { o: 0, y: -148 }, LIN); } });
    a.blink(t, e); patch.go(e - 5000, 2000, { o: 0 }, LIN); return e;
  });

  /* the little one's turn on the sledge */
  function sledgeArt() { return L('M-30-3H24q12 0 11-11', '#7a5a4a', 4) + L('M-20-14v10M14-14v10', '#7a5a4a', 3.500) + B(-28, -19, 52, 6, 3, '#d8443f') + B(-28, -15, 52, 2.500, 1, '#a8323a'); }
  function sitLegs(w, x, y) { return L('M' + x + ' ' + y + 'l14-1', w.legc, 10) + D('M' + (x + 12) + ' ' + (y - 9) + 'h8q3 6 2 14h-9z', w.boot) + D('M' + (x + 12) + ' ' + (y - 9) + 'h8l1 4h-9z', '#e8d3b0'); }
  def('sledge', { max: 1200 }, function (g) {
    var m = group(g, g.A), k = who(pick(['boy', 'girl']), { s: .72 }), z = who('tot', { s: .5, hat: 'bobble' }), sl = P(m, 0, 0, E(0, 1, 34, 5, '#5a5296', .32)).set({ x: -64 }), t, e, i;
    var sb = P(sl, 0, 0, sledgeArt()), r = person(sb, -4, z, { ride: 1, sit: 34, over: sitLegs(z, 6, -9) }); r.root.el.firstChild.style.display = 'none'; r.root.set({ y: -13 }); r.dumb = 1; r.ride = 1;
    var a = person(m, 0, k, { ride: 1, lean: 9 }); a.arms[0].busy = 1; a.an.set({ r: 62 });
    var H = handAt(a, 62), tie = new Tie(m, '#e8d3b0', 2.200, 9).set({ x: H.x + 6, y: H.y }, { x: -31, y: -13 }), W2 = { x: -31, y: -13 };
    r.an.set({ r: -30 }); r.af.set({ r: -40 }); a.wave = false; a.T = 700;
    t = march(0, m, [a], g.X); a.blink(0, t); r.blink(0, t); sb.wag(0, 260, Math.round(t / 260), { y: -1.500, r: -1.200 }, { y: 0, r: .6 });
    /* stuck! */
    a.stop(t); t += 350; a.head.go(t, 200, { sx: -1, r: 6 }).go(t + 900, 200, { sx: 1, r: 0 }); r.af.go(t + 200, 200, { r: -110 }); r.af.wag(t + 400, 150, 4, { r: -145 }, { r: -105 }); t += 1200;
    for (i = 0; i < 3; i++) { a.tor.go(t, 240, { r: 26 }, OUT); a.legsTo(t, 240, 26, -12); a.root.go(t, 240, { x: 7 }, OUT); tie.go(t, 240, { x: H.x + 16, y: H.y + 4 }, W2, OUT, .2); sb.go(t + 120, 120, { r: -3 }).go(t + 240, 200, { r: 0 }); a.tor.go(t + 260, 220, { r: 10 }); a.root.go(t + 260, 220, { x: 0 }); tie.go(t + 260, 220, { x: H.x + 6, y: H.y }, W2); t += 520; }
    /* and off it shoots */
    g.act.no.push([t - 3000, t + 2200]);
    a.tor.go(t, 200, { r: 14 }); r.an.go(t, 200, { r: -222, sy: 1.25 }, BACK); r.af.go(t, 200, { r: -138, sy: 1.25 }, BACK); r.bob.go(t, 160, { r: -13 }, OUT).go(t + 500, 400, { r: 0 }, BACK); sb.go(t, 130, { r: -7, y: -4 }, OUT).go(t + 130, 160, { r: 0, y: 0 }, IN);
    a.fly = 8; e = march(t, m, [a], Math.min(g.X + 420, 1500), { v: 190, k: 1.200 }); a.fly = 0; r.an.wag(t + 220, 170, 10, { r: -236 }, { r: -212 }); r.af.wag(t + 220, 170, 10, { r: -120 }, { r: -146 });
    r.an.go(e, 300, { r: -30, sy: 1 }); r.af.go(e, 300, { r: -40, sy: 1 }); a.tor.go(e, 300, { r: 9 });
    t = e; e = march(t, m, [a], g.Z); a.gaze(t, e); r.blink(t, e); sb.wag(t, 260, Math.round((e - t) / 260), { y: -1.500, r: -1.200 }, { y: 0, r: .6 }); return e;
  });

  /* the post: up to a real front door, a card through the letterbox, a touch of the cap */
  def('postman', { lane: 'far' }, function (g) {
    var ds = (doors ? doors() : []).map(function (d) { return { x: g.at(d.x), k: d.k || .8, y: d.x }; }).filter(function (d) { return d.y > 170 && d.y < 1420; });
    if (!ds.length) return 0;
    var d = pick(ds), S1 = Math.max(.52, Math.min(.8, .66 * d.k + .14)), w = who(pick(['man', 'woman']), { coat: '#c8403c', style: 'parka', legc: '#38406f', hat: 'post', hatc: '#38406f', scarf: '#38406f', glove: '#38406f', skirt: '', loose: 1, wide: 1, s: 1, do: 'short' });
    var a = person(g, g.A, w, { front: L('M-9-78L10-50', WOODD, 2.800) + D('M-1-54h24l1 19q-13 4-26 0z', '#8a5a3c') + D('M-1-54h24q-1 9-12 10-11-1-12-10z', '#a8714e') + D('M3-54l3-9 14 2-1 7z', CREAM) + D('M9-54l1-11 11 1 0 10z', '#e8605c') });
    var cap = P(a.head, 3, -102, hatArt(w)), side = 118, x0 = d.x - side - 20, t, e, half = a.half(), i, n, h = a.T / 2, dy = 704 - g.y;
    t = a.to(0, x0); a.gaze(0, t - 300);
    n = Math.round(side * .86 / (half * (1 + S1) / 2)); n = Math.max(3, n);
    function climb(t, x1, y1, s0, s1) {
      var xa = a.root.p.x, ya = a.root.p.y, tot = 0, acc = 0, k; for (k = 0; k < n; k++) tot += s0 + (s1 - s0) * (k + .5) / n;
      a.walk(t, n, half * .9, a.T, { still: 1 });
      for (k = 0; k < n; k++) { acc += s0 + (s1 - s0) * (k + .5) / n; var q = acc / tot, s = s0 + (s1 - s0) * (k + 1) / n; a.root.go(t + k * h, h, { x: xa + (x1 - xa) * q, y: ya + (y1 - ya) * q, sx: s * a.s, sy: s * a.s }, LIN); }
      a.x = x1; return t + n * h;
    }
    g.act.no.push([t, t + n * h * 2 + 4200]);
    var X1 = d.x - 21 * S1;
    t = climb(t, X1, dy, 1, S1); t = a.stop(t, 260);
    /* find it, post it */
    var card = P(a.an, -3, -40, B(-10, -47, 16, 11, 1, CREAM) + D('M-10-47l8 6 8-6', 'none') + L('M-10-47l8 6 8-6', '#c4574f', 1.300)).set({ o: 0 });
    a.head.go(t, 200, { r: 14 }); a.an.go(t, 260, { r: -34 }).go(t + 500, 60, {}); card.go(t + 480, 30, { o: 1 }, LIN); a.an.go(t + 560, 320, { r: -88 }, BACK); a.head.go(t + 560, 260, { r: 0 });
    card.go(t + 1050, 260, { y: 9, sy: .15 }, IN).go(t + 1310, 40, { o: 0 }, LIN); a.an.go(t + 1500, 280, { r: 0 });
    /* evening all */
    a.head.go(t + 1700, 200, { sx: .84 }); a.af.go(t + 1700, 300, { r: -190 }, BACK); cap.go(t + 2050, 180, { y: -8, r: -12 }, OUT).go(t + 2450, 180, { y: 0, r: 0 }, IN); a.head.go(t + 2050, 180, { r: 7 }).go(t + 2450, 200, { r: 0, sx: 1 }); a.af.go(t + 2650, 280, { r: -4 }); a.blink(t, t + 2600);
    t += 3000; t = climb(t, d.x + side + 20 * S1, 0, S1, 1);
    e = a.to(t, g.Z); a.gaze(t, e); return e;
  });

  def('carols', { min: 420, max: 1150, big: 1 }, function (g) {
    var m = group(g, g.A), n = g.tv ? 3 : 4, kinds = shuffle(['woman', 'man', pick(['oldman', 'oldwoman']), 'woman']), cast = [], i, t, e, notes = [];
    kinds[n - 1] = pick(['girl', 'boy']);
    for (i = 0; i < n; i++) {
      var w = who(kinds[i], { sing: 1, beard: '' }), bk = pick(['#c4574f', '#3f8a6d', '#3c5f8f', '#8a5a7c']);
      cast[i] = person(m, (n - 1) * 27 - i * 54, w, { ride: 1, eyes: g.tv ? 0 : 1, an: 0, af: 0,
        front: L('M8-72Q14-60 22-58', dk(w.coat, .32), 9) + D('M3-71l15 4 15-5 1 17-16 5-15-4z', bk) + D('M5-70.500l13 3.500v14l-13-3.500zM32-71.500l-14 4.500v14l14-4.500z', SNOW) + L('M8-66l7 2M8-62l7 2M21-65l8-2.500M21-61l8-2.500', '#b6b1d6', 1.200) + L('M-6-72Q-8-57 2-56L11-57', dk(w.coat, .08), 9.500) + C(14, -56, 5, w.glove) });
      cast[i].wave = false; cast[i].front.set({ r: 34 }); cast[i].mouth.set({ sy: .16 });
    }
    t = march(0, m, cast, g.X, { v: 78 });
    cast.forEach(function (c, i) { if (!g.tv) c.gaze(0, t - 300); c.stop(t + i * 60); });
    t += 700;
    /* books up, a breath, and... */
    cast.forEach(function (c, i) {
      c.front.go(t + i * 130, 420, { r: -5 }, BACK); if (!g.tv) c.head.go(t + 200, 300, { r: 5 }); c.bob.go(t + 900, 260, { sy: 1.030 }, OUT).go(t + 1160, 160, { sy: 1 });
      var u = t + 1250, s = i % 2 ? 1 : -1, j;
      for (j = 0; j < 9; j++) { c.bob.go(u + j * 1100, 1100, { r: (j % 2 ? 1 : -1) * 3 }); if (!g.tv) c.head.go(u + j * 1100, 1000, { r: (j % 2 ? 3 : -8), sx: j === 3 + i ? .84 : 1 }); }
      c.bob.go(u + 9900, 400, { r: 0 });
      for (j = 0; j < 12; j++) c.mouth.go(u + j * 820 + (i % 3) * 60, 170, { sy: pick([1, 1.150, .8]), sx: pick([1, .8, 1.150]) }, OUT).go(u + j * 820 + 520 + (i % 3) * 60, 150, { sy: .3, sx: 1 }, IN);
      c.mouth.go(u + 10000, 200, { sy: .16 }); c.blink(u, u + 9000);
      if (!g.tv) c.head.go(u + 10100, 250, { r: 9 }).go(u + 10600, 250, { r: 0 }); c.front.go(u + 10700 + i * 90, 360, { r: 34 });
    });
    var cols = [GOLD, '#fff4df', '#ff9d8a', '#9fe0c0'];
    for (i = 0; i < (g.tv ? 3 : 4); i++) {
      var q = P(m, 0, 0, note(i, cols[i])).set({ o: 0 });
      for (var j = 0; j < 4; j++) { var s0 = t + 1400 + i * 620 + j * 2500, x0 = (n - 1) * 27 - ((i + j) % n) * 54 + 18, dr = (i + j) % 2 ? 26 : -20; q.go(s0, 1, { x: x0, y: -100, o: 0, r: -12, sx: .5, sy: .5 }, LIN).go(s0 + 1, 260, { o: 1, y: -118, sx: 1.200, sy: 1.200 }, BACK).go(s0 + 261, 800, { x: x0 + dr, y: -148, r: 12 }).go(s0 + 1061, 800, { x: x0 + dr * .3, y: -176, r: -8 }).go(s0 + 1861, 420, { x: x0 + dr, y: -192, o: 0 }, LIN); }
    }
    t += 12700; e = march(t, m, cast, g.Z, { v: 78 }); if (!g.tv) cast.forEach(function (c) { c.gaze(t, e); }); return e;
  });

  def('chat', { min: 420, max: 1200 }, function (g) {
    var wa = who(pick(['man', 'oldman', 'woman'])), wb = who(pick(['woman', 'oldwoman', 'man'])), a = person(g, g.A, wa), b = person(g, 0, wb), t, u, e1, e2;
    /* the other one sets out from the far side in time to meet */
    t = a.to(0, g.X - 31); b.f = -1; b.x = g.X + 31 + b.speed() * t / 1000; b.root.set({ x: b.x, sx: -b.s }); b.to(0, g.X + 31, { dur: t });
    a.gaze(0, t - 1700); b.gaze(0, t - 1700);
    a.stop(t); b.stop(t); t += 340;
    
    a.blink(t, t + 9000); b.blink(t, t + 9000);
    u = t + 1400;
    function nod(p, s, n) { for (var i = 0; i < n; i++) p.head.go(s + i * 360, 170, { r: 8 }).go(s + i * 360 + 170, 190, { r: -1 }); }
    function talk(p, s, n) { for (var i = 0; i < n; i++) { p.an.go(s + i * 620, 280, { r: i % 2 ? -44 : -72 }).go(s + i * 620 + 280, 300, { r: -54 }); if (i % 2) p.af.go(s + i * 620, 300, { r: -96 }).go(s + i * 620 + 320, 280, { r: -36 }); p.head.go(s + i * 620, 260, { r: i % 2 ? -7 : 4 }); p.bob.go(s + i * 620, 160, { y: -1.500 }).go(s + i * 620 + 160, 160, { y: 0 }); } p.an.go(s + n * 620, 300, { r: 4 }); p.af.go(s + n * 620, 300, { r: -4 }); p.head.go(s + n * 620, 240, { r: 0 }); }
    talk(a, u, 4); nod(b, u + 700, 4); u += 2900;
    /* it was THIS big */
    b.an.go(u, 300, { r: -56 }); b.af.go(u, 300, { r: -84 }); b.head.go(u, 260, { r: -6 }); b.an.wag(u + 300, 260, 4, { r: -22 }, { r: -48 }); b.af.wag(u + 300, 260, 4, { r: -128 }, { r: -100 }); b.an.go(u + 1500, 300, { r: 4 }); b.af.go(u + 1500, 300, { r: -4 }); b.head.go(u + 1500, 240, { r: 0 });
    a.head.go(u + 200, 200, { r: -9, x: -1 }); a.eyes.go(u + 300, 120, { sy: 1.300, sx: 1.150 }).go(u + 1500, 160, { sy: 1, sx: 1 }); a.head.go(u + 1500, 240, { r: 0, x: 0 });
    u += 1900;
    /* a good laugh */
    [a, b].forEach(function (p, i) { p.head.go(u + i * 90, 200, { r: -13 }); p.bob.wag(u + 100 + i * 60, 105, 12, { y: -3.500 }, { y: 0 }); p.eyes.go(u + 150, 90, { sy: .18 }).go(u + 1400, 120, { sy: 1 }); p.head.go(u + 1450, 260, { r: 0 }); });
    b.af.go(u + 100, 240, { r: -52 }).go(u + 1450, 260, { r: -4 }); u += 1900;
    nod(a, u, 2); nod(b, u + 150, 2); a.af.go(u + 100, 300, { r: -118 }, BACK).go(u + 480, 180, { r: -148 }).go(u + 660, 180, { r: -118 }).go(u + 900, 280, { r: -4 });
    u += 1350;
    e1 = a.to(u, g.Z); e2 = b.to(u + 80, g.A); a.gaze(u, e1); b.gaze(u, e2); return Math.max(e1, e2);
  });

  def('snowball', { min: 480, max: 1150 }, function (g) {
    var E1 = g.tv ? 0 : 1, a = person(g, g.A, who('boy'), { fly: 7, T: 520, th: 28 }), b = person(g, g.A - 120, who('girl'), { fly: 7, T: 520, th: 28, eyes: E1 }), t, u, i, xa = g.X + 118, xb = g.X - 118;
    a.arms.forEach(function (z) { z.a = 40; }); b.arms.forEach(function (z) { z.a = 40; }); a.T = b.T = 520;
    t = a.to(0, xa); u = b.to(0, xb); a.blink(0, t); b.blink(0, u); a.stop(t); t = a.turn(t + 200); b.stop(u);
    t = Math.max(t, u + 300); g.act.no.push([t - 600, t + 7600]);
    var ball = P(g, 0, 0, C(0, 0, 7.500, '#fff') + D('M-7.500 0Q-6 7.500 0 7.500 6 7 7.300 1.500 0 5-7.500 0z', '#aeb0dc')).set({ o: 0 }), balls = [ball, ball, ball], puff = P(g, 0, 0, C(-9, -3, 5, SNOW) + C(7, -7, 5.500, SNOW) + C(0, 3, 6.500, SNOW) + C(11, 4, 4, SNOW) + C(-4, -11, 4, SNOW) + C(-14, 6, 3, SNOW)).set({ o: 0, sx: .2, sy: .2 });
    function scoop(p, s) { p.tor.go(s, 220, { r: 42 }, OUT).go(s + 420, 220, { r: -8 }); p.an.go(s, 220, { r: -30 }).go(s + 400, 240, { r: 110 }); p.bob.go(s, 220, { sy: .93 }).go(s + 420, 200, { sy: 1 }); return s + 700; }
    function hurl(p, s) { p.an.go(s, 90, { r: 130 }).go(s + 90, 150, { r: -95 }, SNAP).go(s + 420, 300, { r: 4 }); p.tor.go(s + 60, 170, { r: 16 }, SNAP).go(s + 420, 260, { r: 0 }); return s + 190; }
    function splat(s, x, y) { puff.go(s, 1, { x: x, y: y, o: 1, sx: .3, sy: .3 }, LIN).go(s + 1, 190, { sx: 1.200, sy: 1.200 }, OUT).go(s + 191, 420, { y: y + 26, o: 0, sx: 1.500, sy: 1.300 }, IN); }
    /* one: over her head */
    scoop(a, t); u = hurl(a, t + 720); arc(balls[0], u, 560, { x: xa - 22, y: -62 }, { x: xb - 60, y: -2 }, 34); ball.go(u + 561, 60, { o: 0, sx: 1.800, sy: .3 }, OUT).go(u + 625, 1, { sx: 1, sy: 1 }, LIN);
    b.bob.go(u + 120, 150, { sy: .62, sx: 1.080 }, OUT).go(u + 620, 200, { sy: 1, sx: 1 }, BACK); b.head.go(u + 640, 200, { sx: -1 }).go(u + 1000, 180, { sx: 1 });
    /* two: straight in the tummy */
    t = u + 1000; scoop(b, t); u = hurl(b, t + 720); arc(balls[1], u, 460, { x: xb + 22, y: -62 }, { x: xa - 8, y: -40 }, 26); balls[1].go(u + 461, 30, { o: 0 }, LIN); splat(u + 455, xa - 10, -42);
    a.bob.go(u + 460, 110, { r: 9, y: -5 }, OUT).go(u + 570, 240, { r: 0, y: 0 }, BACK); a.pose(u + 460, 130, 60, -90, OUT); a.pose(u + 900, 260, 4, -4); a.head.go(u + 460, 120, { r: 12 }).go(u + 800, 220, { r: 0 });
    /* she thinks this is hilarious */
    b.jump(u + 620, 15, 280); b.jump(u + 1200, 15, 280); b.pose(u + 620, 200, -216, -138, BACK); b.pose(u + 1800, 240, 4, -4); b.head.go(u + 620, 200, { r: -12 }).go(u + 1800, 200, { r: 0 });
    /* three: right on the hat, and run */
    t = u + 1150; scoop(a, t); u = hurl(a, t + 720); arc(balls[2], u, 470, { x: xa - 22, y: -62 }, { x: xb + 4, y: -80 }, 30); balls[2].go(u + 471, 30, { o: 0 }, LIN); splat(u + 465, xb + 4, -82);
    b.head.go(u + 465, 90, { r: -20 }, OUT).go(u + 560, 260, { r: 0 }, BACK); b.bob.go(u + 465, 110, { r: -7 }).go(u + 580, 240, { r: 0 }, BACK); if (b.eyes) b.eyes.go(u + 470, 60, { sy: .12 }).go(u + 900, 100, { sy: 1.200 }).go(u + 1200, 100, { sy: 1 });
    a.jump(u + 540, 12, 260); t = a.turn(u + 1150); u = a.to(t, g.Z); b.pose(t, 200, -100, -80); b.arms[0].b = -90; b.arms[1].b = -70; b.arms[0].a = b.arms[1].a = 18; var e = b.to(t + 380, g.Z, { T: 500 });
    a.blink(t, u); b.blink(t + 1200, e); return Math.max(u, e);
  });

  /* a run, a run, a run and... wheeee */
  def('slide', { min: 420, max: 900 }, function (g) {
    var far = 400, a, t, e, x0;
    var patch = P(g, 0, 0, ice(0, 235)).set({ x: g.X + far / 2 + 30, o: 0 }).go(0, 900, { o: 1 }, LIN);
    a = person(g, g.A, who(pick(['boy', 'girl', 'man', 'girl'])), { fly: 0 }); a.arms.forEach(function (z) { z.a = 30; });
    t = a.to(0, g.X - 330); a.gaze(0, t - 200); t = a.stop(t, 300);
    a.head.go(t, 200, { r: 6 }); a.an.wag(t + 100, 170, 4, { r: 40 }, { r: -30 }); a.af.wag(t + 100, 170, 4, { r: -40 }, { r: 30 }); a.bob.go(t + 200, 300, { sy: .93 }).go(t + 700, 120, { sy: 1 }); t += 850;
    g.act.no.push([t - 900, t + 6200]);
    a.fly = 7; a.tor.go(t, 220, { r: 13 }); a.arms.forEach(function (z) { z.a = 46; }); t = a.to(t, g.X, { T: a.T * .56, k: 1.150 }); a.fly = 0;
    a.hold(); x0 = a.x; a.root.go(t, 0, {}); a.root.go(t, 2300, { x: x0 + far }, 'cubic-bezier(.12,.55,.45,1)'); a.x = x0 + far;
    a.legsTo(t, 180, 26, -24, 0, 0); a.bob.go(t, 200, { y: 6 }, OUT); a.tor.go(t, 200, { r: -9 }); a.pose(t, 220, 112, -102, BACK); a.head.go(t, 200, { r: -7 });
    a.an.wag(t + 260, 240, 7, { r: 96 }, { r: 122 }); a.af.wag(t + 260, 240, 7, { r: -118 }, { r: -90 }); a.tor.wag(t + 260, 300, 5, { r: 5 }, { r: -9 }); a.eyes.go(t + 100, 120, { sy: 1.250 }).go(t + 1900, 120, { sy: 1 });
    t += 2100; a.legsTo(t, 200, 0, 0); a.bob.go(t, 200, { y: 0 }); a.tor.go(t, 220, { r: 0 }); a.pose(t, 260, -216, -138, BACK); t = a.jump(t + 260, 20, 320); a.head.go(t - 400, 200, { sx: .84 }).go(t + 200, 200, { sx: 1, r: 0 }); a.pose(t, 280, 4, -4); a.free(); a.arms.forEach(function (z) { z.a = 26; });
    t += 400; e = a.to(t, g.Z); a.gaze(t, e); patch.go(e - 5000, 2000, { o: 0 }, LIN); return e;
  });

  def('grandad', {}, function (g) {
    var w = who(pick(['oldman', 'oldman', 'oldwoman']), { glasses: true }), stick = L('M-3-45L4 0', WOOD, 3.400) + L('M-11-46q1-4 8-1', WOOD, 3.600), a = person(g, g.A, w, { an: 0, lean: 5 }), t, e, i;
    a.an = P(a.tor, -6, -72, stick + armArt(w, -6)); a.wave = false;
    /* the stick is planted for one step and swings through on the next, so its tip stays put too */
    function sticks(t0, n, side, hs) { var A = Math.asin(hs / 2 / (72 * a.s)) / RAD, h = a.T / 2; for (var i = 0; i < n; i++) if ((i + side) % 2) a.an.go(t0 + i * h, h, { r: A, y: 0 }, LIN); else a.an.go(t0 + i * h, h / 2, { r: 0, y: -6 }).go(t0 + i * h + h / 2, h / 2, { r: -A, y: 0 }); }
    function go(t0, x) { var d = Math.abs(x - a.x), n = Math.max(1, Math.round(d / a.half())), s = a.side; sticks(t0, n, s, d / n); return a.walk(t0, n, d / n, a.T); }
    t = go(0, g.X); a.gaze(0, t - 300); t = a.stop(t, 420); a.an.go(t - 420, 250, { r: 0, y: 0 });
    a.head.go(t, 300, { r: -8 }).go(t + 700, 300, { sx: .86, r: -4 }); a.tor.go(t, 340, { r: 0 }); a.blink(t, t + 3600);
    a.an.go(t + 500, 460, { r: -205 }, BACK).wag(t + 980, 230, 6, { r: -178 }, { r: -208 }); a.bob.wag(t + 980, 230, 6, { y: -2 }, { y: 0 }); a.an.go(t + 2400, 460, { r: 0 }); a.head.go(t + 2500, 300, { sx: 1, r: 0 }); a.tor.go(t + 2700, 300, { r: 5 });
    t += 3300; e = go(t, g.Z); a.gaze(t, e); return e;
  });

  def('jogger', { min: 500 }, function (g) {
    var w = who(pick(['man', 'woman']), { style: 'jumper', motif: 'deer', coat: pick(['#d8443f', '#2f6b5b', '#3c5f8f']), hat: 'band', hatc: '#fff4df', trim: '#d8443f', scarf: '', skirt: '', legc: '#403463', boot: '#f2a03d', wide: 1, glasses: false }), a = person(g, g.A, w, { bent: 1, fly: 8, T: 640, th: 27, lean: 6, bend: 62 }), t, e, i, h = 200;
    a.arms[0].b = 0; a.arms[0].a = 34; a.arms[1].b = 0; a.arms[1].a = 34; a.T = 640;
    t = a.to(0, g.X); a.blink(0, t);
    /* mustn't cool down */
    g.act.no.push([t, t + 10 * h + 200]); a.hold(); a.tor.go(t, 200, { r: 0 });
    for (i = 0; i < 10; i++) { var l = a.legs[i % 2][0], u = t + i * h; l.go(u, h / 2, { r: -42, sy: l.kn ? 1 : .8 }, OUT).go(u + h / 2, h / 2, { r: 0, sy: 1 }, IN); if (l.kn) l.kn.go(u, h / 2, { r: 74 }, OUT).go(u + h / 2, h / 2, { r: 0 }, IN); a.bob.go(u, h / 2, { y: -7 }, OUT).go(u + h / 2, h / 2, { y: 0 }, IN); if (i < 4 || i > 8) a.pose(u, h, i % 2 ? 30 : -34, i % 2 ? -34 : 30); }
    a.head.go(t + 400, 200, { sx: .84, r: -5 }).go(t + 9 * h, 200, { sx: 1, r: 0 }); a.af.go(t + 4 * h, 220, { r: -118 }, BACK).wag(t + 4 * h + 220, 150, 4, { r: -92 }, { r: -120 });
    t += 10 * h; a.free(); a.tor.go(t, 200, { r: 6 }); e = a.to(t, g.Z); a.blink(t, e); return e;
  });

  def('pizza', { min: 420, max: 1050 }, function (g) {
    var w = who(pick(['man', 'woman']), { hat: 'cap', hatc: '#d8443f', coat: '#3f8a6d', style: 'puffer', scarf: '#ffcf6b', glove: '#fff4df' }), a = person(g, g.A, w, { an: 0, af: 0 }), t, e, i;
    function pz(y, k) { return B(15, y - 8, 38, 8, 1.500, k % 2 ? '#f3e3c8' : '#fff4df') + B(15, y - 2.500, 38, 2.500, 1, '#d9b98e') + (k % 2 ? B(26, y - 7, 16, 3, 1, '#d8443f') : C(34, y - 5.500, 1.800, '#3f8a6d')); }
    a.front = P(a.tor, 4, -58, pz(-50, 0) + pz(-58.500, 1) + hugArms(w, 24, -47));
    var p2 = P(a.front, 34, -67, pz(-67, 0) + pz(-75.500, 1)), p3 = P(p2, 34, -84, pz(-84, 0) + pz(-92.500, 1)), p4 = P(p3, 34, -101, pz(-101, 0) + D('M22-109q12-6 24 0z', '#e8a05c')); a.wave = false;
    a.loose = [{ p: a.front, b: -2, a: 1.200, lag: .1, slow: 1 }, { p: p2, b: 0, a: 1.500, lag: .25, slow: 1 }, { p: p3, b: 0, a: 2, lag: .4, slow: 1 }];
    if (!g.tv) a.loose.push({ p: p4, b: 0, a: 2.500, lag: .55, slow: 1 });
    a.tor.set({ r: -3 });
    t = a.to(0, g.X); a.gaze(0, t - 300);
    function tip(s, d, r) { a.front.go(s, d, { r: r * .3 }); p2.go(s + 40, d, { r: r * .8 }); p3.go(s + 90, d, { r: r }); p4.go(s + 130, d, { r: r * 1.200 }); }
    /* oh no. ohhh no */
    g.act.no.push([t - 200, t + 5200]); a.eyes.go(t, 100, { sy: 1.300, sx: 1.200 });
    tip(t, 420, 11); a.tor.go(t, 300, { r: 8 }); t = a.to(t, a.x + 92, { T: 340, k: .5 });
    tip(t, 420, -12); a.tor.go(t, 300, { r: -10 }); t = a.to(t, a.x - 120, { T: 380, k: .5, back: 1 }); 
    tip(t, 420, 9); a.tor.go(t, 300, { r: 5 }); t = a.to(t, a.x + 62, { T: 380, k: .5 }); a.stop(t);
    tip(t, 320, -5); tip(t + 360, 300, 3); tip(t + 700, 300, 0); a.tor.go(t, 320, { r: -3 }); t += 1100;
    a.eyes.go(t, 200, { sy: .12, sx: 1 }).go(t + 700, 120, { sy: 1 }); a.head.go(t, 260, { r: 9 }).go(t + 800, 240, { r: 0 }); a.bob.go(t, 300, { sy: 1.030 }).go(t + 350, 420, { sy: .97 }).go(t + 800, 200, { sy: 1 }); t += 1100;
    e = a.to(t, g.Z, { T: a.T * 1.120, k: .8 }); a.blink(t, e); return e;
  });

  /* the biggest turkey in town, and its admirer */
  def('turkey', { min: 480 }, function (g) {
    var m = group(g, g.A), w = who(pick(['man', 'woman', 'oldwoman']), { apron: 1, style: 'long' }), a = person(m, 0, w, { ride: 1, an: 0, af: 0 }), d = dog(m, -74, { ride: 1 }), t, e, i;
    a.front = P(a.tor, 4, -58, E(34, -50, 34, 5.500, '#8f8bc0') + E(34, -52, 34, 5.500, '#e4e3f8') + D('M8-55Q6-72 24-82 44-88 56-74 64-64 60-54 34-49 8-55z', '#c9783d') + D('M8-55Q6-72 24-82l5-1.500Q16-68 22-52 12-52 8-55z', '#231a48', .16) + D('M40-74q14-7 21 3 3 11-9 13-12-2-12-16z', '#dc9550') + L('M58-70l11-8', '#fff4df', 5) + C(70, -81, 3, '#fff4df') + C(72, -77, 3, '#fff4df') + L('M20-74q7-5 14-6', '#f0b878', 3) + C(12, -52, 3.500, '#5f9a4e') + C(18, -50.500, 3, '#d8443f') + C(52, -50.500, 3.500, '#5f9a4e') + C(58, -52, 3, '#d8443f') + hugArms(w, 14, -48));
    var st = P(a.front, 34, -88, L('M26-90q-6-7 0-13t0-12M42-92q-6-7 0-13t0-12', '#fff', 3.600, .75)); a.wave = false;
    a.loose = [{ p: a.front, b: -2, a: 1.500, lag: .2, slow: 1 }]; a.tor.set({ r: -5 });
    d.head.set({ r: -26 }); d.loose = [];
    t = march(0, m, [a, d], g.X); a.gaze(0, t - 300); wagtail(d, 0, t, 30);
    a.stop(t); d.stop(t + 120); t += 450;
    /* is something following me? */
    a.head.go(t, 220, { sx: -1, r: 5 }); d.head.go(t + 160, 130, { sx: -1, r: -8 }, SNAP); d.tail.go(t + 100, 150, { r: 0 }); d.bob.go(t + 160, 200, { r: 0, y: 0 });
    a.head.go(t + 1300, 220, { sx: 1, r: 0 }); d.head.go(t + 1700, 160, { sx: 1, r: -20 }).go(t + 1900, 200, { r: -30 }); wagtail(d, t + 1800, t + 2600, 34);
    a.head.go(t + 2300, 150, { sx: -1, r: 5 }); d.head.go(t + 2380, 100, { sx: -1, r: -10 }, SNAP); a.head.go(t + 3100, 220, { sx: 1, r: 0 }); d.head.go(t + 3400, 180, { sx: 1, r: -26 });
    a.blink(t, t + 3300); t += 3700; e = march(t, m, [a, d], g.Z); a.gaze(t, e); wagtail(d, t, e, 30);
    for (i = 0; i * 1500 < e; i++) st.go(i * 1500, 1, { y: 5, sy: .7, o: 0 }, LIN).go(i * 1500 + 1, 500, { o: .85, y: -2, sy: 1 }, OUT).go(i * 1500 + 501, 950, { o: 0, y: -13, sy: 1.150 }, LIN);
    return e;
  });

  def('wheels', {}, function (g) {
    var w = who(pick(['man', 'woman', 'oldwoman', 'girl']), { skirt: '' }), kid = w.kid, R = 19, ch = other(BRIGHT, w.coat, '#fff4df'), a, t, e, i;
    if (kid) w.s = .78;
    a = person(g, g.A, w, { sit: 13, an: 0, side: 0, sh: 27, under: E(9, -5, 5, 5, dk('#4a4568')) + L('M-17-62V-24H14L20-7H28', dk(ch, .35), 3.600) + L('M-17-62h-7', INK, 3.600) + B(-19, -58, 6, 32, 3, ch) });
    a.legs = [[], []];
    P(a.bob, 0, 0, L('M-2-32H16', dk(w.legc, .2), 11) + L('M16-32L19-14', w.legc, 9) + D('M13-15h10q1 5 7 6 4 2 3 4H13z', w.boot) + D('M-14-36Q4-41 21-36l3 18Q4-13-13-20z', ch) + L('M-13-25Q4-19 23-23M-14-31Q4-26 22-30', CREAM, 1.800, .7));
    if (chance(.6)) P(a.bob, 0, 0, box(11, -36, 22, 16, other(BRIGHT, w.coat, ch), CREAM));
    P(a.bob, 0, 0, C(25, -4.500, 4.500, INK) + C(25, -4.500, 1.800, CREAM));
    var spokes = ''; for (i = 0; i < 8; i++) spokes += 'M-4-' + R + 'L' + r2(-4 + Math.cos(i * Math.PI / 4) * (R - 2)) + ' ' + r2(-R + Math.sin(i * Math.PI / 4) * (R - 2));
    var wh = P(a.bob, -4, -R, '<circle cx="-4" cy="-19" r="17.500" fill="#fff" opacity=".12"/><circle cx="-4" cy="-19" r="17.500" fill="none" stroke="' + INK + '" stroke-width="3.400"/>' + L(spokes, '#b9b3cc', 1.200) + '<circle cx="-4" cy="-19" r="14" fill="none" stroke="' + GOLD + '" stroke-width="1.800" stroke-dasharray="5 4"/>' + C(-4, -19, 3, ch));
    a.an = P(a.bob, -6, -59, G('translate(0 13)', armArt(w, -6))); a.an.set({ r: 20 });
    function roll(t0, x, d) { a.root.go(t0, 0, {}); a.root.go(t0, d, { x: x }, LIN); wh.go(t0, 0, {}); wh.go(t0, d, { r: wh.p.r + (x - a.x) / (R * a.s) / RAD }, LIN); for (var s = t0; s < t0 + d - 500; s += 1150) { a.an.go(s, 460, { r: -42 }).go(s + 460, 480, { r: 20 }); a.tor.go(s, 460, { r: 6 }).go(s + 460, 480, { r: 0 }); } a.x = x; return t0 + d; }
    var v = .1; t = roll(0, g.X, (g.X - g.A) / v); a.gaze(0, t - 300);
    a.bob.go(t, 160, { r: 2.500 }, OUT).go(t + 160, 260, { r: 0 }, BACK); a.blink(t, t + 2600); a.head.go(t + 200, 260, { sx: .85, r: -6 }); a.an.go(t, 260, { r: 0 }).go(t + 1900, 260, { r: 20 }); a.af.go(t + 260, 340, { r: -118, sy: 1.15 }, BACK).wag(t + 620, 190, 6, { r: -150 }, { r: -116 }); a.af.go(t + 1800, 320, { r: -4, sy: 1 }); a.head.go(t + 1900, 260, { sx: 1, r: 0 });
    t += 2300;
    /* and a wheelie, because you can */
    if (!w.old) { a.bob.go(t, 260, { r: -15, x: -2, y: -2 }, BACK).go(t + 900, 260, { r: 0, x: 0, y: 0 }, IN).go(t + 1160, 90, { sy: .97 }).go(t + 1250, 160, { sy: 1 }); a.an.go(t, 200, { r: -35 }).go(t + 1000, 240, { r: 20 }); t += 1450; }
    e = roll(t, g.Z, (g.Z - a.x) / v); a.gaze(t, e); return e;
  });

  /* a gust of wind has other ideas about that hat */
  def('gust', { min: 420, max: 850 }, function (g) {
    var w = who(pick(['man', 'woman', 'oldman']), { hat: pick(['bobble', 'cap', 'santa']), loose: 1, do: 'short', glasses: false }), a = person(g, g.A, w, {}), on = P(a.head, 3, -104, hatArt(w)), t, u, e, i, hs = w.hs * w.s;
    var hat = P(g, 0, 0, G('scale(' + r2(hs) + ') translate(-3 107)', hatArt(w))).set({ o: 0 }), GY = -9 * hs, hx, hy = (-78 - 29 * w.hs) * w.s;
    t = a.to(0, g.X); a.gaze(0, t - 300); t = a.stop(t, 260); g.act.no.push([t - 700, t + 9500]);
    var wind = P(g, 0, 0, L('M0 0q30-10 60 0t60 0 40-14 16-20-22 8-12 12M20 22q34-9 70 0t50-4', '#fff', 3, .8)).set({ o: 0, x: g.X - 190, y: -120 });
    wind.go(t - 200, 260, { o: 1, x: g.X - 110 }, LIN).go(t + 60, 700, { x: g.X + 100 }, LIN).go(t + 760, 260, { x: g.X + 170, o: 0 }, LIN);
    hx = g.X + 3 * w.s; on.go(t + 120, 1, { o: 0 }, LIN);
    function hop(s, d, x1, h, spin) { arc(hat, s, d, { x: hx, y: hat.p.y }, { x: x1, y: GY }, h, spin); hx = x1; return s + d; }
    hat.set({ x: hx, y: hy }); hat.go(t + 119, 1, { o: 1 }, LIN);
    u = hop(t + 120, 900, g.X + 210, 60, 720); hat.wag(u, 160, 2, { r: 730 }, { r: 715 });
    a.tor.go(t + 100, 200, { r: -8 }); a.pose(t + 160, 220, -216, -138, BACK); a.head.go(t + 160, 200, { r: -14 }); a.eyes.go(t + 160, 100, { sy: 1.350, sx: 1.200 }); a.head.go(t + 800, 200, { r: 6 });
    t += 1100; a.fly = 6; a.tor.go(t, 200, { r: 12 }); a.hold(); a.pose(t, 200, -80, -96); t = a.to(t, g.X + 176, { T: 520, k: 1.150 }); a.stop(t);
    /* nearly... */
    a.tor.go(t + 60, 260, { r: 52 }, OUT); a.pose(t + 60, 240, -50, -60); a.head.go(t + 60, 200, { r: -20 }); hat.go(t + 330, 1, {}, LIN); u = hop(t + 330, 700, g.X + 400, 40, 540);
    a.pose(t + 420, 120, -20, -26); a.tor.go(t + 900, 260, { r: 0 }); a.head.go(t + 900, 200, { r: 0 }); a.pose(t + 900, 240, 4, -4);
    /* hands on hips. right then */
    a.bob.go(t + 1250, 90, { y: -5 }, OUT).go(t + 1340, 90, { y: 0 }, IN); t += 1600; a.tor.go(t, 200, { r: 12 }); a.pose(t, 200, -90, -110); t = a.to(t, g.X + 378, { T: 440, k: 1.200 }); a.fly = 0; a.stop(t); hat.go(t, 60, { sy: .8 }, OUT).go(t + 60, 120, { sy: 1 });
    a.tor.go(t + 60, 240, { r: 56 }, OUT); a.head.go(t + 60, 200, { r: -14 }); a.pose(t + 60, 230, -48, -58); t += 420;
    /* got you */
    var top = { x: a.x + 3 * w.s, y: hy }; hat.go(t, 340, { x: a.x + 34, y: -64 }, IO).go(t + 340, 340, { x: top.x, y: top.y - 8 }, IO).go(t + 680, 120, { y: top.y, r: 1260 - hat.p.r > 0 ? hat.p.r : hat.p.r }, IN);
    var full = Math.round(hat.k[hat.k.length - 1].p.r / 360) * 360; hat.k[hat.k.length - 1].p = mix(hat.p, { r: full }); hat.k[hat.k.length - 2].p = mix(hat.k[hat.k.length - 2].p, { r: full }); hat.p = hat.k[hat.k.length - 1].p;
    a.tor.go(t, 340, { r: 0 }); a.pose(t, 340, -92, -100); a.pose(t + 340, 340, -178, -160); a.head.go(t, 300, { r: 0 }).go(t + 760, 90, { r: 6 }).go(t + 850, 160, { r: 0 }); a.eyes.go(t, 120, { sy: 1, sx: 1 });
    hat.go(t + 860, 1, { o: 0 }, LIN); on.go(t + 860, 1, { o: 1 }, LIN); a.pose(t + 1000, 300, 4, -4); a.blink(t + 900, t + 1800); a.head.go(t + 1300, 200, { sx: .84, r: -4 }).go(t + 1900, 200, { sx: 1, r: 0 });
    /* one hand on it all the way home */
    t += 2150; a.an.go(t, 280, { r: -178 }); a.arms[1].busy = 0; a.arms[0].busy = 1; e = a.to(t, g.Z); a.gaze(t, e); return e;
  });

  /* running a little late for the school nativity */
  def('nativity', { big: 1 }, function (g) {
    var m = group(g, g.A), cast = [], t, e, roles = ['star', 'angel', 'king', 'sheep', 'shepherd'];
    if (g.tv) roles.splice(1, 1);
    var base = { skirt: '', beard: '', scarf: '', glasses: false, do: 'short' }, x = 100;
    roles.forEach(function (r, i) {
      var o = { ride: 1, eyes: g.tv ? 0 : 1, an: 0, af: 0 }, w;
      if (r === 'star') { w = who('girl', mix(base, { coat: '#ffcf6b', style: 'jumper', hat: '', hatc: GOLD, do: 'none', legc: '#fff4df', trim: '#fff4df' })); o.back = '';
        o.front = L('M-6-72Q-18-64-24-70M8-72Q18-62 27-68', '#e0a83f', 8) + C(-26, -71, 4.600, w.sk) + C(29, -69, 4.600, w.sk); }
      if (r === 'angel') { w = who('girl', mix(base, { coat: '#fff4df', style: 'robe', trim: GOLD, hat: 'halo', do: 'long', hair: '#f0c56e' })); o.back = D('M-6-70Q-26-96-38-84-42-66-28-58-34-48-24-44-12-46-6-58z', '#fff') + D('M-6-70Q-20-84-32-80-20-72-6-62z', SNOWD) + L('M-30-62q8 0 14-2', SNOWD, 2); o.front = L('M-6-72Q-6-58 6-56L14-60', dk('#fff4df', .12), 8.500) + C(17, -62, 4.600, w.sk) + L('M18-60V-84', '#e8605c', 2) + D('M18-92l3 6 6.500 1-5 4.500 1.500 6.500-6-3.500-6 3.500 1.500-6.500-5-4.500 6.500-1z', GOLD); }
      if (r === 'king') { w = who('boy', mix(base, { coat: '#6a4fa3', style: 'robe', trim: GOLD, hat: 'crown' })); o.back = D('M-9-76Q-26-50-28-12-14-8-6-14L-4-70z', '#c4363a') + L('M-28-13Q-16-9-6-14', '#fff4df', 4); o.front = box(20, -50, 20, 17, GOLD, RED) + hugArms(w, 14, -50); }
      if (r === 'sheep') { w = who('boy', mix(base, { coat: '#eef0fb', style: 'sheep', hat: 'sheep', legc: '#403463', boot: INK })); o.front = L('M-6-68Q-9-56-2-50', SNOWD, 9) + C(0, -46, 4.600, INK); }
      if (r === 'shepherd') { w = who('boy', mix(base, { coat: '#a9764f', style: 'robe', trim: '#e8d3b0', hat: 'towel' })); o.front = L('M20 0V-92q0-12 9-12t8 9', WOOD, 3.600) + L('M-6-72Q-8-58 4-56L17-58', dk(w.coat, .1), 9) + C(20, -58, 4.800, w.sk); }
      w.s = .66 + (i % 2) * .04; w.hs = 1.260;
      var c = person(m, x, w, o); cast.push(c); c.wave = false; x -= 52;
      if (r === 'star') { /* her face looks out of the middle of the star */ var hd = c.head.el.firstChild.firstChild; hd.innerHTML = D('M2-128L13-106 37-107 23-87 33-65 10-72-8-57-9-81-31-91-9-101z', GOLD) + D('M2-128L-9-101-31-91-9-81-8-57 0-64-2-80 2-92-3-104z', '#231a48', .1) + E(2.500, -90, 14.500, 14, w.sk) + C(-2, -85, 3.400, '#e8605c', .4) + C(15, -85, 3, '#e8605c', .4) + L('M3-83.500q4 5 8.500 .3', INK, 1.800) + E(9, -88, 3, 2.600, w.nose) + (o.eyes ? '' : eyesArt(w)); }
    });
    if (!g.tv) { var tw = who('woman', { hat: 'beret' }), tc = person(m, 158, tw, { ride: 1, an: 0, front: 0 }); tc.front = P(tc.tor, -6, -70, L('M-6-72Q-9-57 2-55L12-58', dk(tw.coat, .08), 9.500) + B(9, -72, 17, 21, 1.500, WOOD) + B(11, -69, 13, 16, 1, SNOW) + L('M13-65h8M13-61h8M13-57h5', '#9b95c4', 1.300) + C(12, -57, 4.800, tw.glove)); tc.lead = 1; cast.push(tc); }
    t = march(0, m, cast, g.X, { v: 74 }); cast.forEach(function (c) { c.gaze(0, t - 300); c.stop(t); });
    t += 500; g.act.no.push([t, t + 4000]);
    if (tc) { tc.head.go(t, 240, { sx: -1, r: 0 }); [0, 1, 2, 3, 4].forEach(function (i) { tc.head.go(t + 400 + i * 260, 130, { r: 7 }).go(t + 530 + i * 260, 130, { r: 0 }); }); tc.head.go(t + 2900, 240, { sx: 1 }); }
    /* a practice twirl from the star, a bow from the king, a baa from the sheep */
    cast.forEach(function (c, i) { var s = t + 300 + i * 420; if (c === tc) return; if (i === 0) { c.jump(s, 14, 300); c.root.go(s + 120, 180, { sx: -c.s }).go(s + 330, 180, { sx: c.s }); } else if (i === 2) { c.tor.go(s, 300, { r: 26 }).go(s + 600, 320, { r: 0 }, BACK); } else { c.jump(s, 10, 260); c.head.go(s, 200, { r: -12 }).go(s + 600, 240, { r: 0 }); } c.blink(t, t + 3000); });
    t += 3300; e = march(t, m, cast, g.Z, { v: 82 }); cast.forEach(function (c) { c.gaze(t, e); }); return e;
  });

  /* ---------- wheels, windows and passengers ---------- */
  /* a head and shoulders behind glass */
  function bust(x, y, k, w) {
    w = w || who(); if (w.hat === 'bobble') w.hat = 'beanie';
    var c = w.coat;
    return G('translate(' + x + ' ' + y + ') scale(' + k + ')', D('M-16 0Q-16-16 0-17 17-16 18 0z', c) + (w.scarf ? D('M-10-15Q0-9 13-15l1 6Q0-3-12-9z', w.scarf) : '') + G('translate(0 64)', headArt(w) + eyesArt(w)));
  }
  function wheelArt(x, y, r, hub, n) {
    var s = C(x, y, r, '#2b2540') + C(x, y, r * .68, hub || '#d9d5ee'), i, a; n = n || 5;
    for (i = 0; i < n; i++) { a = i * Math.PI * 2 / n; s += C(r2(x + Math.cos(a) * r * .42), r2(y + Math.sin(a) * r * .42), r * .13, dk(hub || '#d9d5ee', .5)); }
    return s + C(x, y, r * .18, dk(hub || '#d9d5ee', .6)) + L('M' + (x - r * .84) + ' ' + y + 'a' + r * .84 + ' ' + r * .84 + ' 0 0 1 ' + r * .5 + '-' + r * .78, '#6d6690', 1.600);
  }
  function spokes(x, y, r, col, n) {
    var d = '', i; n = n || 8;
    for (i = 0; i < n; i++) d += 'M' + x + ' ' + y + 'L' + r2(x + Math.cos(i * 6.2832 / n) * (r - 1)) + ' ' + r2(y + Math.sin(i * 6.2832 / n) * (r - 1));
    return '<circle cx="' + x + '" cy="' + y + '" r="' + (r - 1.500) + '" fill="none" stroke="' + INK + '" stroke-width="3.400"/>' + L(d, '#b9b3cc', 1.100) + C(x + r * .55, y - r * .3, 2, GOLD) + C(x, y, 2.600, col);
  }
  /* o: w half width of the shadow, wheels [[x, r, hub]], body art, over (in front of the wheels) */
  function Car(g, o) {
    this.g = g; this.x = g.A - 60; this.o = o;
    this.root = P(g, 0, 0, E(0, 0, o.w, 7, '#4b4386', .34)).set({ x: this.x });
    this.under = P(this.root, 0, 0);
    this.body = P(this.root, 0, -8, o.body);
    var s = this; this.wheels = o.wheels.map(function (w) { var p = P(s.root, w[0], -w[1], w[3] ? spokes(w[0], -w[1], w[1], w[2]) : wheelArt(w[0], -w[1], w[1], w[2])); p.R = w[1]; return p; });
    if (o.over) this.over = P(this.body, 0, -8, o.over);
  }
  Car.prototype = {
    drive: function (t, x, v, ease) {
      var d = Math.abs(x - this.x) / v * 1000; ease = ease || LIN;
      this.root.go(t, 0, {}); this.root.go(t, d, { x: x }, ease);
      var dx = x - this.x; this.wheels.forEach(function (w) { w.go(t, 0, {}); w.go(t, d, { r: w.p.r + dx / w.R / RAD }, ease); });
      this.x = x; return t + d;
    },
    /* springs: small, uneven, never quite the same */
    bounce: function (t0, t1, amp) { amp = amp || 1; for (var t = t0, i = 0; t < t1 - 500; i++) { var d = rand(150, 260); this.body.go(t, d, { y: i % 2 ? 0 : -rand(1, 2.400) * amp, r: rand(-.5, .5) * amp }); t += d; } this.body.go(t, 200, { y: 0, r: 0 }); return this; },
    /* pull up and pull away: the nose dips, then lifts */
    halt: function (t) { this.body.go(t - 500, 420, { r: 1.600, y: 1 }).go(t - 60, 200, { r: -.9 }, OUT).go(t + 140, 260, { r: 0, y: 0 }); return this; },
    away: function (t) { this.body.go(t, 350, { r: -1.800 }).go(t + 350, 500, { r: 0 }); return this; },
    exhaust: function (t0, t1, x, y, n) {
      n = n || 2;
      for (var i = 0; i < n; i++) { var p = P(this.under, x, y, C(x, y, 7, '#e9e6f8') + C(x - 7, y + 2, 5, '#dcd8f2') + C(x + 5, y + 3, 4.500, '#f4f2fd')).set({ o: 0, sx: .3, sy: .3 }); for (var t = t0 + i * 620; t < t1 - 1200; t += 620 * n) p.go(t, 1, { x: 0, y: 0, o: 0, sx: .3, sy: .3, r: 0 }, LIN).go(t + 1, 160, { x: -10, y: -2, o: .8, sx: .7, sy: .7 }, OUT).go(t + 161, 620 * n - 200, { x: -52, y: -20, o: 0, sx: 1.700, sy: 1.700, r: -40 }, OUT); }
      return this;
    }
  };
  /* headlights: a soft wedge on the road ahead */
  function beam(x, y) { return D('M' + x + ' ' + (y - 4) + 'L' + (x + 74) + ' ' + (y - 9) + 'Q' + (x + 92) + ' ' + (y / 2 - 6) + ' ' + (x + 84) + ' 0H' + (x + 30) + 'z', '#ffe9b0', .2) + D('M' + x + ' ' + (y - 3) + 'L' + (x + 46) + ' ' + (y - 4) + 'Q' + (x + 62) + ' ' + (y / 2) + ' ' + (x + 58) + ' 0H' + (x + 30) + 'z', '#ffe9b0', .26); }
  function lamp(x, y, r) { return C(x, y, r + 4, '#ffe08a', .35) + C(x, y, r, '#fff1bd'); }

  /* the family car, with the tree that was definitely going to fit */
  def('car', { veh: 1 }, function (g) {
    var c = pick(['#5b9ea0', '#c4574f', '#e0a354', '#7d8fc4']), d = dk(c), t, i, tree = '';
    for (i = 0; i < 5; i++) { var x = 58 - i * 27, h = 9 + i * 3.600; tree = D('M' + x + ' -94Q' + (x - 22) + ' ' + (-94 - h) + ' ' + (x - 40) + ' ' + (-95 - h * 1.250) + 'L' + (x - 32) + ' -94L' + (x - 40) + ' ' + (-93 + h * .8) + 'Q' + (x - 22) + ' ' + (-94 + h * .7) + ' ' + x + ' -94z', i % 2 ? '#1f5a4c' : '#2b7060') + tree; }
    var v = new Car(g, {
      w: 92, wheels: [[-48, 15, '#e8e4f7'], [50, 15, '#e8e4f7']],
      body: beam(80, -36) + D('M-52-94h-38l-3 4 3 4h38z', WOOD) + tree + C(-26, -100, 2.600, GOLD) + C(2, -92, 2.600, '#ff7d6e') + C(-46, -88, 2.600, '#8fd6ff') +
        L('M-40-78h76M-34-78v-5M28-78v-5', '#4b4386', 2.600) + D('M-46-46Q-42-78-20-80H16Q36-78 46-46z', c) + D('M-37-47Q-34-72-18-73.500H-4V-47z', '#ffd98f') + D('M2-73.500H14Q29-72 37-47H2z', '#ffd98f') +
        bust(17, -47, .62, who(pick(['man', 'woman']), { hat: pick(['cap', 'beanie', 'santa']) })) + bust(-20, -47, .55, who(pick(['girl', 'boy']))) +
        D('M-86-18Q-90-44-66-48L-44-49H44Q74-48 84-36 88-28 87-18z', c) + D('M-86-18Q-88-34-80-42-70-26-30-25H87l.300 7z', '#231a48', .15) + L('M-1-73V-22M-40-49H45', d, 1.800) + L('M-9-41h6', CREAM, 2.200) +
        D('M-70-18Q-68-38-48-38-28-38-26-18z', d) + D('M28-18Q30-38 50-38 70-38 72-18z', d) + L('M-90-17h12M76-17h15', '#d9d5ee', 5) + lamp(80, -36, 5.500) + C(-87, -36, 3, '#ff6a5e') + E(4, -50, 20, 2, '#fff', .35),
      over: L('M-24-80Q-28-100-22-112M18-80Q16-92 20-100', '#e8d3b0', 2)
    });
    t = v.drive(0, g.Z + 60, 215); v.bounce(0, t).exhaust(200, t, -94, -16); return t;
  });

  def('postvan', { veh: 1 }, function (g) {
    var c = '#cf3f3c', d = dk(c), t, u, v = new Car(g, {
      w: 84, wheels: [[-44, 15, '#f0d9a8'], [46, 15, '#f0d9a8']],
      body: beam(76, -34) + D('M-76-18V-84Q-76-98-62-98H34Q54-97 62-74L68-50Q80-47 80-34V-18z', c) + D('M-76-18V-84Q-76-98-62-98h8Q-64-60-58-30L80-28V-18z', '#231a48', .14) + D('M24-54V-84H37Q48-83 53-70L58-54z', '#ffd98f') + bust(38, -53, .62, who(pick(['man', 'woman']), { hat: 'post', hatc: '#38406f', coat: '#c8403c', beard: '', glasses: false })) + D('M24-54h34l-1-4H24z', d) +
        B(-54, -80, 58, 38, 3, '#fff4df') + L('M-54-79l29 21 29-21', '#d8443f', 3) + D('M-25-66q-9-7-7-12 3-5 7 0 4-5 7 0 2 5-7 12z', '#d8443f') + L('M16-90V-24M-68-34H66', d, 1.800) + L('M20-46h6', GOLD, 2.400) + B(-70, -103, 62, 7, 3, '#eef0fb') +
        D('M-66-18Q-64-38-44-38-24-38-22-18z', d) + D('M24-18Q26-38 46-38 66-38 68-18z', d) + L('M-80-17h12M70-17h14', '#3a3358', 5) + lamp(76, -34, 5) + B(-44, -113, 22, 13, 2, '#7a6cc0') + B(-20, -110, 17, 10, 2, '#e0a354') + L('M-33-113v13M-12-110v10', CREAM, 2.400)
    });
    /* a quick stop to check the address */
    u = g.at(rand(500, 1200)); t = v.drive(0, u - 150, 230); v.bounce(0, t - 300).exhaust(200, t, -84, -15, 2); t = v.drive(t, u, 128, 'cubic-bezier(.3,.6,.5,1)'); v.halt(t);
    var flash = P(v.body, 79, -46, C(79, -46, 9, '#ffb347', .5) + C(79, -46, 4.500, '#ffcf6b')).set({ o: 0 }); for (var i = 0; i < 5; i++) flash.go(t - 900 + i * 560, 60, { o: 1 }, LIN).go(t - 620 + i * 560, 60, { o: 0 }, LIN);
    t += 2100; v.away(t); u = t; t = v.drive(t, v.x + 170, 145, 'cubic-bezier(.5,0,.75,.55)'); t = v.drive(t, g.Z + 60, 235); v.bounce(u + 1000, t); return t;
  });

  def('plough', { veh: 1 }, function (g) {
    var c = '#e8973f', d = dk(c), t, i, v = new Car(g, {
      w: 100, wheels: [[-58, 18, '#6d6690'], [-20, 18, '#6d6690'], [48, 18, '#6d6690']],
      body: beam(66, -44) + D('M-90-26V-66L-80-70H4V-26z', d) + D('M-90-66Q-84-88-66-84-58-98-42-90-28-100-14-88-2-90 4-68z', '#eef0fb') + D('M-90-66Q-84-88-66-84-78-76-70-66z', SNOWD) + B(-92, -68, 98, 8, 3, c) + L('M-70-58v26M-46-58v26M-22-58v26', dk(c, .45), 2) +
        D('M8-22V-100Q8-106 16-106H46Q54-106 57-98L64-62Q70-60 70-50V-22z', c) + D('M8-22V-100Q8-106 16-106h6Q14-60 20-30L70-28v6z', '#231a48', .14) + D('M22-66V-96H45Q50-96 52-90L57-66z', '#ffd98f') + bust(38, -65, .64, who(pick(['woman', 'man', 'oldman']), { hat: 'trapper', coat: '#3f8a6d' })) + D('M22-66h35l-1-4H22z', d) + L('M14-48H66', CREAM, 3) + L('M14-48H66', '#c4574f', 3).replace('stroke-linecap="round"', 'stroke-dasharray="8 8"') +
        L('M-96-24H72', '#3a3358', 7) + lamp(67, -46, 5) + L('M70-30L92-26M70-20L92-14', '#3a3358', 5) + D('M92-52Q80-28 92-1L112-1Q98-26 104-50z', '#c4574f') + D('M92-52Q80-28 92-1l5 0Q88-28 97-51z', '#231a48', .2)
    });
    var bea = P(v.body, 30, -110, B(23, -113, 14, 8, 3, '#ff9d4a') + C(30, -112, 17, '#ffb347', .3)); bea.set({ o: .35 });
    /* the snow curls over in front of the blade */
    var curl = P(v.root, 108, 0, D('M96 2Q92-34 110-50 124-60 136-48 144-38 136-30 131-38 124-36 120-20 146-8 158-2 162 2z', '#f7f8ff') + D('M96 2Q92-34 110-50 104-20 124 2z', SNOWD) + D('M124-36Q131-38 136-30q-6-4-12-6z', SNOWD) + C(150, -4, 9, '#f7f8ff') + C(164, -2, 6, '#eef0fb'));
    var bits = (g.tv ? [0] : [0, 1, 2]).map(function (i) { return P(v.root, 126, -48, C(126, -48, 5 - i, '#fff') + C(134, -42, 3, SNOW)).set({ o: 0 }); });
    t = v.drive(0, g.Z + 90, 165); v.bounce(0, t, 1.200); if (!g.tv) v.exhaust(200, t, 0, -104, 2);
    curl.wag(0, 210, Math.floor(t / 210), { sy: 1.070, r: 2, sx: .98 }, { sy: .95, r: -1, sx: 1.030 }); bea.wag(0, 330, Math.floor(t / 330), { o: 1 }, { o: .15 });
    bits.forEach(function (p, i) { for (var s = i * 240; s < t - 800; s += 720) p.go(s, 1, { x: 0, y: 0, o: 1, r: 0 }, LIN).go(s + 1, 300, { x: 18 + i * 7, y: -20 - i * 5, r: 90 }, OUT).go(s + 301, 330, { x: 36 + i * 10, y: 40, r: 200, o: .9 }, IN).go(s + 631, 60, { o: 0 }, LIN); });
    return t;
  });

  /* half past nine and all's merry */
  def('bus', { veh: 1 }, function (g) {
    var c = '#c8373a', d = dk(c), s = '', i, x, t, kinds = shuffle(['man', 'woman', 'oldwoman', 'boy', 'girl', 'oldman', 'woman', 'man']), n = 0, bulbs = '';
    s += beam(116, -28) + D('M-116-16V-112Q-116-122-106-122H100Q112-122 114-110L118-52V-16z', c) + D('M-116-16V-112Q-116-122-106-122h7Q-106-70-104-26H118v10z', '#231a48', .14);
    for (i = 0; i < 6; i++) { x = -106 + i * 34; s += B(x, -114, 30, 27, 3.500, '#ffd98f'); if (i !== 4) s += '<svg x="' + x + '" y="-116" width="30" height="29" viewBox="' + x + ' -116 30 29">' + bust(x + (i === 2 ? 10 : 14), -87, i === 2 ? .5 : .56, who(i === 2 ? 'boy' : kinds[n++], i === 2 ? { coat: '#5f9bc4', glove: GOLD } : null)) + '</svg>'; }
    for (i = 0; i < 4; i++) { x = -74 + i * 34; s += B(x, -70, 30, 26, 3.500, '#ffd98f'); if (i !== 1) s += '<svg x="' + x + '" y="-72" width="30" height="28" viewBox="' + x + ' -72 30 28">' + bust(x + 14, -43, .56, who(kinds[n++])) + '</svg>'; }
    s += B(-110, -72, 31, 54, 3, dk(c, .42)) + L('M-106-45h23', GOLD, 2.200) + L('M-101-70v50', GOLD, 2) + B(66, -72, 32, 32, 4, '#ffd98f') + '<svg x="66" y="-74" width="32" height="34" viewBox="66 -74 32 34">' + bust(83, -39, .6, who(pick(['man', 'woman']), { hat: 'santa' })) + '</svg>' + D('M103-108h9.500l2 22h-11.500zM104-72h12l1.500 28h-13.500z', '#ffe7b4') +
      B(-116, -84.500, 233, 9, 0, '#fff4df') + L('M-114-80Q-96-70-78-80T-42-80-6-80 30-80 66-80 102-80 116-80', '#2f7a55', 4.500);
    for (i = 0; i < 12; i++) bulbs += C(-105 + i * 18 + 9, -76.500 + (i % 2 ? -3 : 1.500), 2.600, ['#ffcf6b', '#ff7d6e', '#fff4df', '#8fd6ff'][i % 4]);
    s += bulbs + B(-104, -127, 200, 7, 3.500, '#eef0fb') + '<circle cx="110" cy="-34" r="8" fill="none" stroke="#2f7a55" stroke-width="5"/>' + C(110, -26.500, 2.600, GOLD) + D('M-80-16Q-78-38-58-38-38-38-36-16z', d) + D('M44-16Q46-38 66-38 86-38 88-16z', d) + L('M-120-16h12M108-16h12', '#3a3358', 5) + lamp(114, -24, 4.500) + C(-115, -30, 3, '#ff6a5e');
    var v = new Car(g, { w: 124, wheels: [[-58, 17, '#e8e4f7'], [66, 17, '#e8e4f7']], body: s });
    /* somebody upstairs is waving at everyone */
    var w = P(v.body, -15, -90, L('M-15-90v-13', dk('#5f9bc4', .1), 4.500) + C(-15, -105, 3.600, GOLD)).set({ r: 14 });
    t = v.drive(0, g.Z + 80, 175); v.bounce(0, t, .8).exhaust(200, t, -122, -14); w.wag(600, 230, Math.floor((t - 1200) / 230), { r: -20 }, { r: 26 }); return t;
  });

  /* it is minus two. he has not sold a single one */
  def('icecream', { veh: 1 }, function (g) {
    var c = '#f2b8c0', d = '#d98b9c', t, u, i, x0, v = new Car(g, {
      w: 80, wheels: [[-42, 14, '#fff4df'], [44, 14, '#fff4df']],
      body: beam(72, -32) + D('M-72-18V-78Q-72-88-62-88H32Q48-87 55-70L62-48Q76-46 76-34V-18z', '#fff4df') + D('M-72-46H60.500L62-48Q76-46 76-34V-18H-72z', c) + D('M-72-18V-78Q-72-88-62-88h6Q-62-50-56-28H76v10z', '#231a48', .13) +
        D('M22-50V-78H33Q43-77 48-66L53-50z', '#ffd98f') + bust(35, -49, .6, who('man', { hat: 'trapper', hatc: '#5f86b8', coat: '#3c5f8f', scarf: '#d8443f', beard: 'tache', glasses: false })) + D('M22-50h31l-1-3.500H22z', d) +
        B(-54, -76, 58, 30, 3, '#ffd98f') + D('M-58-78H8l4 11q-5 5-10 0-5 5-10 0-5 5-10 0-5 5-10 0-5 5-10 0-5 5-10 0-6 5-12 0z', '#d8443f') + D('M-46-78h12l-2 13q-5 3-10 0zM-22-78h12l0 13q-5 3-10 0zM2-78h6l4 11q-5 5-10 0z', '#fff4df') + L('M-56-45H6', '#8f6a5a', 4) +
        G('translate(-42 -34)', D('M-4 0h8L0 14z', '#d9a05c') + C(0, -2, 5, '#fff')) + G('translate(-24 -34)', D('M-4 0h8L0 14z', '#d9a05c') + C(0, -2, 5, '#a9d6c4')) + G('translate(-6 -34)', D('M-4 0h8L0 14z', '#d9a05c') + C(0, -2, 5, '#f7f0b8')) +
        D('M-64-18Q-62-36-42-36-22-36-20-18z', d) + D('M22-18Q24-36 44-36 64-36 66-18z', d) + L('M-76-17h12M66-17h13', '#3a3358', 5) + lamp(72, -32, 5) + D('M-70-86q8-8 20-5 20-6 40 0 20-5 42 5z', '#eef0fb')
    });
    var cone = P(v.body, -22, -88, D('M-33-104h22L-22-84z', '#d9a05c') + L('M-29-100l10 10M-16-103l-9 12', '#b57f42', 1.600) + C(-28, -109, 8.500, '#fff') + C(-16, -109, 8.500, '#f2b8c0') + C(-22, -117, 8, '#fff4df') + D('M-24-126q4-4 7 0l-4 7z', RED) + D('M-36-109q3-8 10-8-6 6-3 13z', '#231a48', .1));
    /* hang on. this isn't Margate */
    x0 = g.at(rand(620, 1150)); t = v.drive(0, x0 - 170, 150); v.bounce(0, t); cone.wag(0, 420, Math.floor(t / 420), { r: 3 }, { r: -3 }); t = v.drive(t, x0, 88, 'cubic-bezier(.3,.6,.5,1)'); v.halt(t); cone.go(t - 300, 260, { r: 11 }).go(t, 300, { r: -8 }).go(t + 300, 300, { r: 4 }).go(t + 600, 260, { r: 0 }); v.exhaust(200, t, -80, -14, 2);
    var q = P(v.root, 52, -92, D('M52-92Q48-99 40-104 30-124 58-127 88-126 84-108 78-97 62-98z', '#fff') + G('translate(60 -112) scale(' + g.dir + ' 1)', L('M-5-4q0-6 5.500-6t5 5q0 4-5 5.500v2', '#c4574f', 3.400) + C(.5, 7.500, 2, '#c4574f'))).set({ sx: 0, sy: 0 });
    q.go(t + 500, 320, { sx: 1, sy: 1 }, BACK).go(t + 1000, 300, { r: 5 }).go(t + 1500, 300, { r: -4 }).go(t + 2400, 200, { sx: 0, sy: 0, r: 0 }, IN);
    /* brrr */
    for (i = 0; i < 12; i++) v.body.go(t + 1300 + i * 60, 60, { x: i % 2 ? 0 : 1.300 }); t += 2800; v.away(t); u = t; t = v.drive(t, v.x + 160, 105, 'cubic-bezier(.5,0,.75,.55)'); t = v.drive(t, g.Z + 60, 165); v.bounce(u + 1000, t); cone.wag(u + 200, 420, Math.floor((t - u - 200) / 420), { r: 3 }, { r: -3 }); return t;
  });

  /* two cheerful passengers, one patient horse */
  def('sleigh', { veh: 1, slow: 1 }, function (g) {
    var col = pick([['#a8663f', '#7f4a30', '#3a2430'], ['#e9e3f2', '#c4bcd8', '#a79fc4'], ['#5b4048', '#432e3a', '#2b2140']]), B0 = col[0], K = col[1], M = col[2], v = 118, d = (g.Z - g.A + 300) / v * 1000, x0 = g.A - 60, i, m = P(g, 0, 0).set({ x: x0 });
    m.go(0, d, { x: g.Z + 230 }, LIN);
    /* the sleigh */
    var s = P(m, 0, 0, E(-104, 0, 74, 7, '#4b4386', .34)), w1 = who(pick(['woman', 'oldwoman']), { hat: 'beret' }), w2 = who(pick(['man', 'oldman']), { hat: pick(['santa', 'cap']) }), kid = who(pick(['girl', 'boy']), { hat: 'beanie' });
    var sl = P(s, -104, -4, L('M-168-5H-52q18 0 18-20', '#dba545', 5) + L('M-148-20v14M-76-20v14', '#dba545', 4.500) + D('M-178-64Q-164-72-158-56L-154-50H-70Q-58-50-56-64-54-74-44-72-34-68-42-54-50-20-78-18H-146Q-172-20-178-64z', '#9e2f37') +
      bust(-128, -53, .86, w2) + bust(-97, -53, .84, w1) + bust(-71, -51, .68, kid) +
      D('M-146-52Q-104-62-62-52L-58-36H-150z', '#3f7a5c') + L('M-146-46Q-104-56-61-46M-128-55v18M-104-57v20M-80-55v18', GOLD, 2, .8) + D('M-178-64Q-164-72-158-56L-154-44H-56Q-50-46-46-54-50-20-78-18H-146Q-172-20-178-64z', '#c8373a') + D('M-178-64Q-174-30-146-26H-78Q-60-28-50-44-56-20-78-18H-146Q-172-20-178-64z', '#231a48', .16) + L('M-156-38H-62', GOLD, 2.400) + D('M-104-36q-9-7-7-12 3-5 7 0 4-5 7 0 2 5-7 12z', GOLD) + D('M-176-62q6-9 14-4 5 4 6 12-12-9-20-8z', '#eef0fb'));
    sl.wag(0, 420, Math.floor(d / 420), { y: -1.200, r: .7 }, { y: 0, r: -.5 });
    /* the horse trots: opposite corners together */
    var h = new Actor(m, 58, { L: 46, th: 26, T: 620, sh: 52, lift: .78, ride: 1, toe: 4, heel: 3, s: .92, bend: 0 }), b = h.bob; h.dumb = 1;
    function lg(x, far, back) { var c = far ? K : B0; return P(b, x, -46, D('M' + (x - 8.500) + '-54h17q1 14-4 22l-1 24h-7l-1-24q-5-8-4-22z', c) + D('M' + (x - 5) + '-13h9l3 13H' + (x - 6.500) + 'z', INK) + D('M' + (x - 6) + '-18q5-4 11 0l1 6H' + (x - 7) + 'z', far ? dk('#f1ecf6', .3) : '#f1ecf6')); }
    var ff = lg(31, 1), fb = lg(-27, 1), nf = lg(22), nb = lg(-36); h.legs = [[nf, fb], [ff, nb]];
    var tail = P(b, -46, -74, D('M-44-78Q-64-78-62-50-62-36-68-28-50-30-46-48-44-62-40-70z', M));
    P(b, 0, -46, D('M-48-66Q-50-86-26-86-2-80 18-86 40-86 41-64 38-44 10-43L-28-43Q-48-46-48-66z', B0) + SH('M-48-66q0-9 5-13Q-38-52 36-51 28-43 10-43h-38Q-48-46-48-66z') + D('M-22-85.500Q-4-81 12-85L15-56Q-4-50-24-56z', '#c8373a') + D('M-24-60Q-4-54 15-60l0 5Q-4-49-24-55z', GOLD) + L('M20-86Q30-66 22-46', '#4a2d22', 4.500) + C(25, -76, 2.700, GOLD) + C(27, -66, 2.700, GOLD) + C(26, -56, 2.700, GOLD) + L('M24-70Q-40-62-114-54', '#4a2d22', 2.600));
    var n = P(b, 30, -72, D('M16-76Q30-96 40-116L60-108Q56-78 42-58 22-56 16-76z', B0) + SH('M16-76Q30-96 40-116l5 2Q38-86 26-60 18-64 16-76z') + D('M42-122Q22-116 14-82 14-74 18-74 24-86 32-90 30-98 38-102 38-110 46-112z', M) + D('M40-118L40-131 48-122zM50-120L53-132 58-119z', B0) + D('M38-112Q42-124 56-121 70-114 80-98 84-90 78-86 70-82 60-90 48-94 42-100z', B0) + D('M68-102Q76-100 80-94 82-88 77-86 70-83 63-89z', '#f1ecf6') + C(77, -93, 1.500, INK) + L('M74-87q-4 0-7-3', INK, 1.500) + E(57, -109, 2.400, 3.200, INK) + C(58, -110.200, .9, '#fff') + D('M44-122q8-5 13 3-5 5-9 4z', M) + L('M46-99L52-118M52-96l15-9', '#c8373a', 2.600) + D('M50-123q-8-11-1-15 6 5 4 12 5-8 11-5-2 7-10 9z', '#3f8a6d') + C(51, -125, 3, RED));
    h.loose = [{ p: n, b: 0, a: 3, lag: .1 }, { p: tail, b: 0, a: 12, lag: .2 }];
    var N = Math.round(d / 1000 * v / h.half()); h.walk(0, N, v * d / 1000 / N, 2 * d / N);
    return d;
  });

  def('bicycle', { veh: 1 }, function (g) {
    var w = who(pick(['woman', 'man', 'woman']), { hat: 'helmet', style: pick(['puffer', 'duffle']), skirt: '', do: 'pony', s: 1, wide: 1, legc: pick(['#4f7fa8', '#8a5a7c', '#6b7a4e']), boot: '#7f4f33' }), v = 150, x0 = g.A, d = (g.Z - x0) / v * 1000, m = P(g, 0, 0, E(0, 0, 46, 6, '#4b4386', .34)).set({ x: x0, sx: .93, sy: .93 }), R = 18, c = other(BRIGHT, w.coat, '#fff4df'), i;
    m.go(0, d, { x: g.Z }, LIN);
    if (w.do === 'pony' && !w.fem) w.do = 'short';
    var turns = (g.Z - x0) / .93 / (R * 2 * Math.PI) / 2.100, K = [-2, -20], H = [-13, -56], A = 23, B1 = 23.500, n = Math.max(6, Math.round(turns * 10));
    /* hip, knee and ankle worked out for every tenth of a turn, so feet really are on the pedals */
    function limb(par, far) {
      var th = P(par, H[0], H[1], L('M' + H[0] + ' ' + H[1] + 'v' + A, far ? dk(w.legc, .3) : w.legc, 9.500)), sh = P(th, H[0], H[1] + A, L('M' + H[0] + ' ' + (H[1] + A) + 'v' + (B1 - 5), far ? dk(w.legc, .3) : w.legc, 8.500) + G('translate(' + H[0] + ' ' + (H[1] + A + B1 + 3) + ')', D('M-5-12h9q1 5 7 6 4 1 4 6H-5z', far ? dk(w.boot, .35) : w.boot)));
      function pose(u) {
        var a = u * turns * 6.28318 + (far ? Math.PI : 0), px = K[0] + 8 * Math.cos(a), py = K[1] + 8 * Math.sin(a) - 3, dx = px - H[0], dy = py - H[1], q = Math.min(A + B1 - .5, Math.hypot(dx, dy)), base = Math.atan2(dy, dx), k = Math.acos((A * A + q * q - B1 * B1) / (2 * A * q)), ta = base - k, kx = H[0] + A * Math.cos(ta), ky = H[1] + A * Math.sin(ta), sa = Math.atan2(py - ky, px - kx);
        return [ta / RAD - 90, (sa - ta) / RAD];
      }
      var p0 = pose(0); th.set({ r: p0[0] }); sh.set({ r: p0[1] });
      th.path(0, d, n, function (u) { return { r: pose(u)[0] }; }); sh.path(0, d, n, function (u) { return { r: pose(u)[1] }; });
    }
    var bob = P(m, 0, 0);
    limb(bob, 1);
    var bw = P(m, -27, -R, spokes(-27, -R, R, c)), fw = P(m, 31, -R, spokes(31, -R, R, c)); [bw, fw].forEach(function (p) { p.go(0, d, { r: (g.Z - x0) / .93 / R / RAD }, LIN); });
    P(m, 0, 0, L('M-27-18L-2-20 21-46 -11-44zM-11-44L-27-18M-12-50L-2-20M20-54L31-18', c, 3.600) + L('M-19-57h12', INK, 5) + L('M-12-50l-1.500-6', c, 3.600) + L('M20-54q-2-7 6-7l3 1', '#3a3358', 3.400) + L('M-44-24Q-42-40-27-40-14-39-11-28M16-30Q22-40 34-39 47-36 49-24', dk(c), 2.800) + D('M24-60h26l-3 20H28z', '#a8714e') + L('M26-54h22M27-47h20', '#7f4f33', 1.600) + box(32, -58, 13, 13, '#d8443f', GOLD) + box(44, -58, 11, 10, '#7a6cc0', CREAM) + C(-46, -28, 2.800, '#ff6a5e') + lamp(52, -46, 3.200));
    var cr = P(m, K[0], K[1], C(K[0], K[1], 5, '#8f8bc0') + L('M' + (K[0] - 8) + ' ' + K[1] + 'h16', '#3a3358', 2.600)); cr.go(0, d, { r: turns * 360 }, LIN);
    limb(bob, 0);
    var a = P(bob, H[0], H[1]).set({ r: 13 }), up = P(a, -4, -42).set({ x: -6, y: -14 });
    P(up, 0, -42, L('M8-72Q18-62 31-62', dk(w.coat, .32), 9) + bodyArt(w)); var hw = P(up, 1, -78).set({ sx: 1.060, sy: 1.060, r: -9 }), hd = P(hw, 1, -78, headArt(w)), ey = P(hd, 9, -91.500, eyesArt(w));
    P(up, -6, -72, L('M-6-72Q8-57 25-55', dk(w.coat, .08), 9.500) + C(27, -54, 4.800, w.glove));
    bob.wag(0, 260, Math.floor(d / 260), { y: -1.400 }, { y: 0 });
    var bell = d * .4; hd.go(bell, 260, { sx: .84, r: -4 }).go(bell + 1300, 260, { sx: 1, r: 0 }); Actor.prototype.blink.call({ eyes: ey }, 0, d); return d;
  });

  /* ---------- the stage and the timetable ---------- */
  var STORIES = ORDER.filter(function (n) { return !INFO[n].veh; }), VEHICLES = ORDER.filter(function (n) { return INFO[n].veh; });
  /* the pavement side is behind, vehicles run down the middle, the near side is in front */
  var LANE = { far: 826, road: 850, near: 868 };
  var layer = null, lanes = null, tv = false, dead = true, scene = 'off', level = 2, timer = 0, live = [], queue = [], vqueue = [], last = '', vlast = '', nextAt = 0, vehAt = 0, want = 3, doors = null;

  /* how many moving parts each one takes [normally, on a TV stick] */
  var COST = { stroll: [10, 8], couple: [18, 14], parentchild: [17, 13], dogwalk: [20, 18], shopping: [20, 16], slip: [14, 13], sledge: [17, 15], postman: [12, 10], carols: [33, 19], chat: [20, 16], snowball: [24, 18], slide: [12, 11], grandad: [11, 9], jogger: [11, 9], pizza: [13, 11], turkey: [17, 15], wheels: [8, 8], gust: [14, 12], nativity: [34, 19], car: [6, 6], postvan: [7, 7], plough: [12, 8], bus: [7, 7], icecream: [8, 8], sleigh: [9, 9], bicycle: [11, 11] };
  function now() { return performance.now(); }
  /* whoever is about to walk off the edge no longer counts: their place can be taken.
     (their own clock, not the wall's: it stands still whenever the page is not being drawn) */
  function staying(a) { return a.dur - (a.clock.currentTime || 0) > 4500; }
  function busy() { return live.reduce(function (n, a) { return n + (staying(a) ? a.n : 0); }, 0); }
  function budget() { return tv ? [0, 12, 24][level] : [0, 20, 45][level]; }

  function start(name, o) {
    o = o || {};
    var info = INFO[name], W = 1920, i, tries, X = 0;
    if (!info || !layer || dead) return false;
    var lane = o.lane || (info.veh ? 'road' : null), dir = o.dir || 0, use = { far: 0, near: 0 }, way = 0;
    live.forEach(function (a) { if (!a.veh) { use[a.lane]++; way += a.dir; } });
    if (!lane) lane = info.lane || (use.far === use.near ? pick(['far', 'near']) : use.far < use.near ? 'far' : 'near');
    if (!dir) dir = info.veh || !way ? pick([1, -1]) : way > 0 ? -1 : 1;
    var act = { name: name, veh: !!info.veh, lane: lane, dir: dir, parts: [], cast: [], anims: [], no: [] };
    /* a spot to stop at, clear of whoever else is about, and clear of the signpost */
    for (tries = 0; tries < 14; tries++) {
      X = o.x || rand(info.min || 330, info.max || 1330); var ok = true;
      for (i = 0; i < live.length; i++) if (live[i].at && Math.abs(live[i].at - X) < 300) ok = false;
      if (ok) break;
    }
    act.at = info.veh ? 0 : X;
    var el = act.el = document.createElement('div'), y = LANE[lane] + (info.veh ? 0 : dir * 3 + rand(-5, 1) | 0);
    el.className = 'tn-act';
    el.style.transform = dir < 0 ? 'translate(' + W + 'px,' + y + 'px) scale(-1,1)' : 'translate(0,' + y + 'px)';
    el.style.zIndex = y;
    KNEES = !tv && !info.big;
    var g = { el: el, act: act, y: y, dir: dir, X: dir < 0 ? W - X : X, A: -215, Z: W + 215, tv: tv, at: function (x) { return dir < 0 ? W - x : x; } };
    var dur = STORY[name](g);
    if (!dur) return false;
    act.parts.forEach(function (p) {
      var st = p.el.style, k = p.k, j, fade, end;
      if (!k.length) { if (p.p.x || p.p.y || p.p.r || p.p.sx !== 1 || p.p.sy !== 1) st.transform = css(p.p); if (p.p.o !== 1) st.opacity = p.p.o; return; }
      for (j = 0; j < k.length; j++) if (k[j].p.o !== 1) { fade = true; break; }
      end = Math.max(dur, k[k.length - 1].t);
      if (k[k.length - 1].t < end) k.push({ t: end, p: k[k.length - 1].p });
      p.frames = k.map(function (q) { var f = { offset: Math.min(1, q.t / end), transform: css(q.p), easing: q.e || LIN }; if (fade) f.opacity = q.p.o; return f; });
      p.end = end;
    });
    lanes[lane].appendChild(el);
    var moving = act.parts.filter(function (p) { return p.frames; }), t0 = document.timeline.currentTime;
    act.n = moving.length;
    act.team = act.cast.filter(function (c) { return !c.dumb; }).map(function (c) {
      return { root: c.root.el, bob: c.bob.el, head: c.head && c.head.el, an: c.an && c.an.el, af: c.af && c.af.el, wave: c.wave, legs: c.legs[0].concat(c.legs[1]).reduce(function (l, p) { l.push(p.el); if (p.kn) l.push(p.kn.el); return l; }, []) };
    });
    /* one small clock of its own ends the story */
    act.clock = el.animate([{ opacity: 1 }, { opacity: 1 }], { duration: dur }); if (!o.now && !o.seek) act.clock.startTime = t0;
    act.clock.onfinish = function () { end(act); };
    /* handing long tracks to the browser takes a moment on a TV stick, so it is done a few at a time.
       They all count from the same instant, and nobody is in view for the first second anyway. */
    (function feed() {
      act.feed = 0;
      moving.splice(0, o.now || o.seek ? 99 : 4).forEach(function (p) { var a = p.el.animate(p.frames, { duration: p.end, fill: 'both' }); if (!o.now && !o.seek) a.startTime = t0; act.anims.push(a); p.frames = p.k = null; });
      if (moving.length) act.feed = setTimeout(feed, 20); else act.ready = true;
    })();
    act.parts = act.cast = null; act.dur = dur;
    if (o.seek) { act.anims.concat(act.clock).forEach(function (a) { a.currentTime = o.seek; }); }
    live.push(act);
    return true;
  }
  function end(act) {
    var i = live.indexOf(act); if (i >= 0) live.splice(i, 1);
    if (act.gone) return; act.gone = true;
    clearTimeout(act.held); clearTimeout(act.feed); act.clock.onfinish = null; act.clock.cancel(); act.anims.forEach(function (a) { a.cancel(); }); act.anims = [];
    if (act.el.parentNode) act.el.parentNode.removeChild(act.el);
  }
  function clearAll(keep) {
    var old = live.filter(function (a) { return a !== keep; }); live = keep ? [keep] : [];
    old.forEach(function (act) {
      act.clock.onfinish = null; clearTimeout(act.held); clearTimeout(act.feed);
      var f = act.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' });
      setTimeout(function () { f.cancel(); end(act); }, 270);
    });
  }
  function shuffle(list) { var a = list.slice(), i, j, x; for (i = a.length - 1; i > 0; i--) { j = Math.random() * (i + 1) | 0; x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  /* one big story still gets a little company */
  function fits(n, extra) {
    var c = COST[n][tv ? 1 : 0], all = live.reduce(function (m, a) { return m + a.n; }, 0);
    /* light: one story or one vehicle at a time, and no crowds */
    if (level === 1) return !live.length && c <= (tv ? 16 : 20) && n !== 'carols' && n !== 'nativity';
    if (live.length && all + c > budget() + 5) return false;
    return !live.length || busy() + c <= budget() + (extra || 0) + (live.filter(staying).length === 1 ? 3 : 0);
  }
  function nextStory(o) {
    if (!queue.length) queue = shuffle(STORIES);
    for (var k = 0; k < queue.length; k++) {
      var n = queue[k];
      if (n === last || live.some(function (a) { return a.name === n; }) || !fits(n)) continue;
      if (start(n, o)) { queue.splice(k, 1); last = n; return true; }
    }
    /* nothing in the bag is small enough just now: somebody is simply out for a walk */
    return last !== 'stroll' && fits('stroll') && start('stroll', o) && !!(last = 'stroll');
  }
  function tick() {
    timer = setTimeout(tick, 900);
    if (!level || document.hidden) return;
    var t = now(), v = live.some(function (a) { return a.veh; }), folk = live.filter(function (a) { return !a.veh && staying(a); }).length;
    if (!v && t > vehAt && (level === 2 || !live.length)) {
      if (!vqueue.length) { vqueue = shuffle(VEHICLES); if (vqueue[0] === vlast) vqueue.push(vqueue.shift()); }
      if (fits(vqueue[0], 4)) { vlast = vqueue.shift(); start(vlast); vehAt = t + rand(25000, 40000); return; }
      if (t < vehAt + 14000 && folk) return; /* let the street thin out a little for it */
    }
    if (folk < want && t > nextAt && nextStory()) { nextAt = t + (level === 1 ? 0 : rand(2600, 6500)); want = level === 1 ? 1 : pick([2, 3, 3, 4]); }
  }

  /* ---------- the street takes notice of the party ---------- */
  function ok(act) {
    var t = act.clock.currentTime;
    return act.ready && !act.veh && !act.held && act.dur - t > 600 && !act.no.some(function (w) { return t > w[0] - 150 && t < w[1]; });
  }
  /* stop a story where it stands for ms, let f lay small animations over it, then carry on */
  function hold(act, ms, f) {
    var all = act.anims.concat(act.clock);
    all.forEach(function (a) { a.pause(); });
    act.team.forEach(function (c) { c.legs.forEach(function (l) { l.animate([{}, { transform: css({ x: 0, y: 0, r: 0, sx: 1, sy: 1 }), offset: 150 / ms, easing: IO }, { transform: css({ x: 0, y: 0, r: 0, sx: 1, sy: 1 }), offset: 1 - 170 / ms, easing: IO }, {}], { duration: ms }); }); });
    f(act);
    act.held = setTimeout(function () { act.held = 0; if (!act.gone) all.forEach(function (a) { a.play(); }); }, ms);
  }
  function over(el, ms, list) {
    if (!el) return;
    el.animate([{}].concat(list.map(function (q) { var f = { offset: q[0], easing: q[2] || IO }; f.transform = css(mix({ x: 0, y: 0, r: 0, sx: 1, sy: 1 }, q[1])); return f; }), [{}]), { duration: ms });
  }
  function wave() {
    var d = doors && doors() || [], x = d.length ? d[d.length - 1].x : 960, best = null, bd = 1e9;
    var box = layer.getBoundingClientRect(), k = box.width / 1920 || 1;
    live.forEach(function (act) {
      if (!ok(act)) return;
      act.team.forEach(function (c) {
        if (c.wave === false || !c.af) return;
        var px = (c.root.getBoundingClientRect().left - box.left) / k, far = Math.abs(px - x);
        if (px > 60 && px < 1860 && far < bd) { bd = far; best = { act: act, c: c, x: px }; }
      });
    });
    if (!best) return;
    var MS = 2300, behind = !!best.c.an && (x - best.x) * best.act.dir < -30;
    hold(best.act, MS, function (act) {
      over(best.c.head, MS, [[.1, { r: -6, sx: behind ? -1 : 1 }], [.35, { r: -11, sx: behind ? -1 : 1 }], [.6, { r: -5, sx: behind ? -1 : 1 }], [.88, { r: -8, sx: behind ? -1 : 1 }]]);
      var up = behind ? 150 : -150, lo = behind ? 116 : -116;
      over(behind ? best.c.an : best.c.af, MS, [.13, .25, .37, .49, .61, .73, .86].map(function (o, i) { return [o, { r: i % 2 ? up : lo, sy: 1.15 }, i ? IO : BACK]; }));
      over(best.c.bob, MS, [[.1, { sy: .97 }], [.2, { y: -3, sy: 1.02 }], [.32, {}], [.9, {}]]);
      act.team.forEach(function (c) { if (c !== best.c) over(c.head, MS, [[.2, { r: -7 }], [.85, { r: -7 }]]); });
    });
  }
  function cheer() {
    live.forEach(function (act, j) {
      if (act.veh) { over(act.anims[1] && act.anims[1].effect.target, 700, [[.2, { y: 2, sy: .97 }], [.45, { y: -9 }], [.7, { y: 1.5 }], [.85, { y: -2 }]]); return; }
      if (!ok(act)) return;
      hold(act, 1500, function () {
        act.team.forEach(function (c, i) {
          var d = .03 * ((i + j) % 4), h = -20 - 6 * (i % 2);
          over(c.bob, 1500, [[.12 + d, { sy: .9, sx: 1.05 }, OUT], [.25 + d, { y: h, sy: 1.04 }, IN], [.38 + d, { sy: .93, sx: 1.04 }, OUT], [.51 + d, { y: h, sy: 1.04 }, IN], [.64 + d, { sy: .93, sx: 1.04 }, OUT], [.74 + d, {}]]);
          if (c.wave !== false) { over(c.an, 1500, [[.2 + d, { r: 142, sy: 1.15 }], [.32 + d, { r: 118 }], [.45 + d, { r: 144, sy: 1.15 }], [.7 + d, { r: 120 }]]); over(c.af, 1500, [[.2 + d, { r: -142, sy: 1.15 }], [.32 + d, { r: -118 }], [.45 + d, { r: -144, sy: 1.15 }], [.7 + d, { r: -120 }]]); }
          over(c.head, 1500, [[.2, { r: -8 }], [.8, { r: -8 }]]);
        });
      });
    });
  }

  return {
    init: function (l, opts) {
      opts = opts || {}; layer = l; tv = !!opts.tv; doors = opts.doors || null;
      dead = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || !Element.prototype.animate;
      lanes = {};
      ['far', 'road', 'near'].forEach(function (n) { var e = lanes[n] = document.createElement('div'); e.className = 'tn-lane'; layer.appendChild(e); });
    },
    scene: function (name) {
      if (dead || !layer) return;
      name = name === 'lobby' ? 'lobby' : 'off';
      if (name === scene) return;
      clearTimeout(timer); timer = 0; clearAll(); scene = name;
      if (name === 'off') return;
      queue = []; nextAt = now() + rand(2500, 4500); vehAt = now() + rand(7000, 14000);
      timer = setTimeout(function () {
        /* the street was busy before we got here */
        if (level) { nextStory({ seek: rand(6500, 9500), dir: 1 }); if (level === 2) nextStory({ seek: rand(2500, 5000), dir: -1 }); }
        live.forEach(function (a) { a.el.animate([{ opacity: 0 }, { opacity: 1 }], 500); });
        timer = setTimeout(tick, 900);
      }, 30);
    },
    play: function (name, o) { return STORIES.concat(VEHICLES).indexOf(name) >= 0 && start(name, o); },
    names: ORDER.slice(),
    limit: function (n) {
      n = n > 1 ? 2 : n > 0 ? 1 : 0;
      if (n < level) clearAll(n ? live.filter(function (a) { return a.name !== 'carols' && a.name !== 'nativity' && a.n <= (tv ? 16 : 20); }).sort(function (a, b) { return a.n - b.n; })[0] : null);
      level = n;
    },
    react: function (kind) { if (dead || scene === 'off' && !live.length) return; if (kind === 'join') wave(); else if (kind === 'cheer') cheer(); }
  };
})();
