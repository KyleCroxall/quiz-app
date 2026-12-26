// The village crowd: a whole street of people that costs almost nothing to show.
// Everyone is built from the same drawings as the townspeople, but painted once as a strip of small pictures (like a flick book).
// After that each one is a single picture sliding past a little window, so a Fire TV can have a dozen of them about at once.
// The regulars have names, habits and opinions. Scenes: Crowd.scene('lobby' | 'question' | 'scores' | 'final' | 'off').
window.Crowd = (function () {
  var T = window.Town && Town.kit, F, rail = null, halt = 0, layers = null, tv = false, dead = true, ctx = function () { return {}; }, scene = 'off', level = 2, scale = 1;
  var RAD = Math.PI / 180, LIN = 'linear', CREAM = '#fff4df';
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.random() * a.length | 0]; }
  function chance(p) { return Math.random() < p; }
  function r2(n) { return Math.round(n * 100) / 100; }
  function shuffle(l) { var a = l.slice(), i, j, x; for (i = a.length - 1; i > 0; i--) { j = Math.random() * (i + 1) | 0; x = a[i]; a[i] = a[j]; a[j] = x; } return a; }

  /* ---------- from moving parts to still pictures ---------- */
  var EASE = { linear: function (u) { return u; } };
  function ease(e) {
    if (!e) return EASE.linear;
    if (EASE[e]) return EASE[e];
    var n = e === 'ease-in-out' ? [.42, 0, .58, 1] : (e.match(/-?[\d.]+/g) || [0, 0, 1, 1]).map(Number);
    function b(a, c, t) { var m = 1 - t; return 3 * m * m * t * a + 3 * m * t * t * c + t * t * t; }
    return (EASE[e] = function (u) { var lo = 0, hi = 1, t = u, i; for (i = 0; i < 14; i++) { if (b(n[0], n[2], t) < u) lo = t; else hi = t; t = (lo + hi) / 2; } return b(n[1], n[3], t); });
  }
  function poseAt(p, t) {
    var k = p.k, i, a, b, u, o, q;
    if (!k || !k.length) return p.p;
    if (t <= k[0].t) return k[0].p;
    for (i = 1; i < k.length; i++) if (t < k[i].t) { a = k[i - 1]; b = k[i]; u = ease(a.e)((t - a.t) / (b.t - a.t)); o = {}; for (q in b.p) o[q] = a.p[q] + (b.p[q] - a.p[q]) * u; return o; }
    return k[k.length - 1].p;
  }
  function draw(el, t, px, py) {
    var s = '', c = el.firstElementChild, p, q;
    for (; c; c = c.nextElementSibling) {
      if (!(p = c._p)) continue;
      q = poseAt(p, t); if (q.o <= .02) continue;
      s += '<g transform="translate(' + r2(p.jx - px + q.x) + ' ' + r2(p.jy - py + q.y) + ') rotate(' + r2(q.r) + ') scale(' + r2(q.sx) + ' ' + r2(q.sy) + ')"' + (q.o < 1 ? ' opacity="' + r2(q.o) + '"' : '') + '>' +
        (p.art && !p.ghost ? '<g transform="translate(' + -p.jx + ' ' + -p.jy + ')">' + p.art + '</g>' : '') + draw(c, t, p.jx, p.jy) + '</g>';
    }
    return s;
  }
  function stage() { return { el: document.createElement('div'), act: { parts: [], cast: [] } }; }

  /* A recipe: box [left, top, right, bottom] round the feet, and clips. Each clip builds the figure on a stage, moves it, and says
     which stretch of time to photograph: { n pictures, t0, dur }. */
  function bake(rec, k, done) {
    var b = rec.box, cw = Math.ceil((b[2] - b[0]) * k), ch = Math.ceil((b[3] - b[1]) * k), q = Math.min(tv ? 1 : 1.6, scale), cells = [], loops = {}, name;
    T.knees(!tv || rec.knees);
    for (name in rec.clips) {
      var st = stage(), c = rec.clips[name](st), n = c.n;
      loops[name] = { i: cells.length, n: n, dur: c.dur, v: (c.v || 0) * k };
      for (var j = 0; j < n; j++) cells.push(draw(st.el, c.t0 + c.dur * j / n, 0, 0));
    }
    var cv = document.createElement('canvas'), g = cv.getContext('2d'), total = cells.length, at = 0, STEP = tv ? 5 : 10;
    cv.width = Math.round(cw * total * q); cv.height = Math.round(ch * q); cv.style.width = cw * total + 'px'; cv.style.height = ch + 'px';
    (function some() {
      if (at >= total) { done({ cv: cv, cw: cw, ch: ch, x: b[0] * k, y: b[1] * k, loops: loops, k: k }); return; }
      var m = Math.min(STEP, total - at), s = '', i, img = new Image(), from = at; at += m;
      for (i = 0; i < m; i++) s += '<svg x="' + i * cw + '" width="' + cw + '" height="' + ch + '" viewBox="' + b[0] + ' ' + b[1] + ' ' + cw / k + ' ' + ch / k + '">' + cells[from + i] + '</svg>';
      img.onload = function () { g.drawImage(img, from * cw * q, 0, m * cw * q, ch * q); setTimeout(some, tv ? 60 : 10); };
      img.onerror = function () { setTimeout(some, 10); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + Math.round(m * cw * q) + '" height="' + Math.round(ch * q) + '" viewBox="0 0 ' + m * cw + ' ' + ch + '">' + s + '</svg>');
    })();
  }

  /* ---------- people ---------- */
  var WALK = function () { return tv ? 12 : 16; };
  /* o: carry, bent, fly, T, th, lean, extra(a) to dress them up further, dog */
  function person(w, o) {
    o = o || {};
    function fig(st, po) {
      var front = o.front ? o.front(w) : o.carry ? T.carry(w, o.carry) : 0, p = { ride: 1, eyes: 0, side: 0, front: front, back: o.back, an: front ? 0 : undefined, bent: o.bent, fly: o.fly, T: o.T || (w.kid ? 640 : w.old ? 1050 : 940), th: o.th, lean: o.lean, bend: o.bend };
      for (var i in po) p[i] = po[i];
      /* somebody arm in arm with them goes behind */
      var z = o.duo && T.person(st, o.duo.dx, o.duo.w, { ride: 1, eyes: 0, side: 0, T: p.T }), a = T.person(st, 0, w, p); a.mate = z; if (z) z.root.set({ y: -3 });
      if (o.legs === 0) a.legs.forEach(function (g) { g[0].set({ o: 0 }); }); return a;
    }
    function dog(st, a) { var d = T.dog(st, 62, { ride: 1, k: o.dog - 1 }); d.T = a.T / 2; var h = T.handAt(a, -30); a.arms[0].busy = 1; a.an.set({ r: -30 }); new T.Tie(st, '#7a2f3a', 2.2, 12).set(h, { x: 62 + d.neck.x, y: d.neck.y }); return d; }
    var clips = {
      walk: function (st) {
        var a = fig(st), d = o.dog && dog(st, a);
        a.walk(0, 6, a.half(), a.T); if (a.mate) a.mate.walk(0, 6, a.half(), a.T); if (d) { d.walk(0, 12, d.half(), d.T); d.tail.wag(0, a.T / 8, 32, { r: 26 }, { r: -16 }); }
        return { n: WALK(), t0: a.T, dur: a.T, v: a.speed() };
      },
      stand: function (st) { var a = fig(st); if (o.dog) dog(st, a); a.head.set({ r: -3 }); return { n: 1, t0: 0, dur: 1000 }; },
      wave: function (st) {
        var a = fig(st); if (o.dog) dog(st, a).tail.wag(0, 95, 8, { r: 26 }, { r: -16 });
        a.head.set({ r: -7 }); if (a.af) { a.af.set({ r: -116, sy: 1.15 }); a.af.wag(0, 190, 4, { r: -150 }, { r: -116 }); } a.bob.wag(0, 190, 4, { y: -1.5 }, { y: 0 }); if (a.mate) a.mate.head.set({ r: 7 });
        return { n: 6, t0: 0, dur: 380 };
      },
      cheer: function (st) {
        var a = fig(st); if (o.dog) dog(st, a); var h = w.kid ? 26 : 17;
        a.bob.go(0, 120, { sy: .92 }).go(120, 190, { y: -h, sy: 1.03 }, 'cubic-bezier(.25,.46,.45,.94)').go(310, 190, { y: 0, sy: 1 }, 'cubic-bezier(.55,.08,.68,.53)');
        a.head.set({ r: -9 }); if (a.af) a.af.set({ r: -140, sy: 1.1 }).wag(0, 125, 4, { r: -154 }, { r: -128 }); if (a.an) a.an.set({ r: 140, sy: 1.1 }).wag(0, 125, 4, { r: 128 }, { r: 154 }); if (a.mate) { a.mate.af.set({ r: -132 }).wag(0, 125, 4, { r: -146 }, { r: -124 }); a.mate.bob.go(0, 250, { y: -7 }).go(250, 250, { y: 0 }); }
        return { n: 7, t0: 0, dur: 500 };
      }
    };
    var top = -146 * w.s - (w.kid ? 34 : 24) - (o.up || 0), wide = o.wide || (o.carry === 'tree' ? 72 : 50);
    return { box: [Math.min(-wide * w.s, o.duo ? o.duo.dx - 46 : 0) - 4, top, (o.dog ? 122 : o.right || Math.max(48, wide)) * w.s + 4, 9], clips: clips, w: w };
  }
  /* a dog or a cat out on its own; whatever it drags along is part of the picture */
  function pet(p) {
    var o = p.o || {};
    function fig(st) { var d = T.dog(st, 0, { ride: 1, c: p.pet }); d.T = o.T || 480; if (o.drag) o.drag(st, d); return d; }
    return { box: [p.left || -72, p.tall || -74, p.right || 66, 9], clips: {
      walk: function (st) { var d = fig(st); d.walk(0, 6, d.half(), d.T); d.tail.wag(0, d.T / 4, 16, { r: 22 }, { r: -14 }); return { n: WALK(), t0: d.T, dur: d.T, v: d.speed() }; },
      stand: function (st) { fig(st).head.set({ r: -8 }); return { n: 1, t0: 0, dur: 1000 }; },
      wave: function (st) { var d = fig(st); d.head.set({ r: -14 }); d.tail.wag(0, 95, 8, { r: 26 }, { r: -16 }); d.bob.wag(0, 190, 4, { r: -3 }, { r: 0 }); return { n: 6, t0: 0, dur: 380 }; },
      cheer: function (st) { var d = fig(st); d.bob.go(0, 230, { y: -16, r: -8 }).go(230, 230, { y: 0, r: 0 }); d.tail.wag(0, 115, 4, { r: 30 }, { r: -20 }); return { n: 6, t0: 0, dur: 460 }; }
    } };
  }
  /* three hens in berets, keeping together */
  function hens() {
    function all(st, D, hop) {
      [-50, 0, 48].forEach(function (x, i) {
        var c = ['#c98b52', CREAM, '#8a5238'][i], b = T.P(st, x, 0, T.E(x, 0, 17, 4, '#5a5296', .32)), g = T.P(b, x, 0), k = i * D / 3;
        [-3, 5].forEach(function (h, j) { var l = T.P(g, x + h, -14, T.L('M' + (x + h) + '-14V-1h5', '#e0912f', 2.800)); if (!hop) l.go(0, 1, { r: j ? 24 : -24 }).wag(1, D / 2, 8, { r: j ? -24 : 24 }, { r: j ? 24 : -24 }); });
        T.P(g, x, 0, T.D('M' + (x - 19) + '-36q-8-10-4-16 8 8 14 8 8-1 10-10 3-10 11-9 10 1 9 12 2 24-10 30-10 6-20 2-10-5-10-17z', c) + T.D('M' + (x - 10) + '-30q8-5 14 1-5 9-14-1z', T.dk(c === CREAM ? '#e8d3b0' : c)) + T.D('M' + (x + 21) + '-46l9 3-9 3z', '#f2a03d') + T.D('M' + (x + 17) + '-40q5 1 4 7-5-1-4-7z', '#d8443f') + T.C(x + 16, -46, 2, '#2b2140') + T.D('M' + (x + 1) + '-52q-2-9 10-10 13 0 12 7-10-2-22 3z', ['#d8443f', '#38406f', '#2b2140'][i]) + T.L('M' + (x + 12) + '-62v-3', ['#d8443f', '#38406f', '#2b2140'][i], 2));
        if (hop) g.go(k, D / 4, { y: -12 }).go(k + D / 4, D / 4, { y: 0 }); else g.go(0, 1, { r: 0 }).wag(1, D / 4, 16, { r: 3, y: -2 }, { r: -3, y: 0 });
      });
    }
    return { box: [-84, -88, 84, 8], clips: {
      walk: function (st) { all(st, 420); return { n: WALK(), t0: 421, dur: 420, v: 92 }; }, stand: function (st) { all(st, 400, 1); return { n: 1, t0: 0, dur: 1000 }; },
      wave: function (st) { all(st, 480, 1); return { n: 8, t0: 0, dur: 620 }; }, cheer: function (st) { all(st, 420, 1); return { n: 8, t0: 0, dur: 520 }; }
    } };
  }
  /* a hill climber: somebody small on a sledge behind them */
  function puller(w, z) {
    var r = person(w, {}), walk = r.clips.walk;
    r.clips = { walk: function (st) {
      var sl = T.P(st, 0, 0, T.E(0, 1, 34, 5, '#5a5296', .32)).set({ x: -64 }), sb = T.P(sl, 0, 0, T.sledge()), a = T.person(st, 0, w, { ride: 1, eyes: 0, side: 0, lean: 12, T: 760 });
      if (z) { var b = T.person(sb, -4, z, { ride: 1, eyes: 0, sit: 34, over: T.sit(z, 6, -9) }); b.root.ghost = 1; b.root.set({ y: -13 }); b.an.set({ r: -30 }); b.af.set({ r: -40 }); }
      a.arms[0].busy = 1; a.an.set({ r: 62 }); var h = T.handAt(a, 62); new T.Tie(st, '#e8d3b0', 2.2, 9).set({ x: h.x + 6, y: h.y }, { x: -31, y: -13 });
      sb.wag(0, 190, 12, { y: -1.5, r: -1.2 }, { y: 0, r: .6 }); a.walk(0, 6, a.half() * .8, a.T); return { n: WALK(), t0: a.T, dur: a.T, v: a.speed() * .8 };
    }, stand: function (st) { return r.still(st); } };
    r.still = function (st) { var c = r.clips.walk(st); return { n: 1, t0: c.t0, dur: 1 }; };
    r.box = [-104, -118, 46, 9]; return r;
  }
  /* down the hill: one or two on the sledge, arms in the air */
  function rider(ws) {
    return { box: [-52, ws.length > 1 ? -132 : -112, 50, 12], clips: { ride: function (st) {
      var sb = T.P(st, 0, 0, T.sledge());
      ws.forEach(function (w, i) {
        var big = i > 0, b = T.person(sb, ws.length > 1 ? (big ? -14 : 8) : -4, w, { ride: 1, eyes: 0, sit: 34, over: T.sit(w, 6, -9) }); b.root.ghost = 1; b.root.set({ y: -13 });
        b.tor.set({ r: -8 }); b.head.set({ r: -6 });
        if (big && chance(.5)) { b.an.set({ r: -62 }); b.af.set({ r: -62 }); } else { b.an.set({ r: 138, sy: 1.15 }).wag(0, 70, 4, { r: 152 }, { r: 130 }); b.af.set({ r: -138, sy: 1.15 }).wag(0, 70, 4, { r: -150 }, { r: -128 }); }
        b.bob.wag(0, 70, 4, { y: -3 }, { y: 0 });
      });
      sb.wag(0, 70, 4, { y: -2, r: -1.6 }, { y: 0, r: 1 });
      sb.el.insertBefore(sb.el.lastElementChild, sb.el.firstChild);
      return { n: 4, t0: 0, dur: 280 };
    } } };
  }
  /* on the ice */
  function skater(w, o) {
    o = o || {};
    return { box: [-62 * w.s, -146 * w.s - 26, 62 * w.s, 10], clips: { skate: function (st) {
      var a = T.person(st, 0, w, { ride: 1, eyes: 0, side: 0 }), D = o.wobble ? 1000 : 1700, h = D / 2; a.hold(o.wobble ? 100 : 46, o.wobble ? -100 : 34);
      if (o.wobble) { /* first time on skates */
        a.legsTo(0, 1, 14, -14); a.tor.set({ r: -12 }).wag(0, h / 2, 8, { r: 13 }, { r: -12 }); a.an.wag(0, h / 4, 16, { r: 140 }, { r: 60 }); a.af.wag(0, h / 4, 16, { r: -60 }, { r: -140 }); a.legs[0][0].wag(1, h / 2, 8, { r: -10 }, { r: 18 }); a.legs[1][0].wag(1, h / 2, 8, { r: 14 }, { r: -16 }); a.head.set({ r: 6 });
      } else {
        a.tor.set({ r: 12 }); a.head.set({ r: -8 }); a.legsTo(0, 1, 0, -14);
        for (var i = 0; i < 4; i++) { var t = i * h, m = i % 2, S = a.legs[m][0], O = a.legs[1 - m][0]; S.go(t, h * .55, { r: 44 }).go(t + h * .55, h * .45, { r: 4 }); if (S.kn) S.kn.go(t, h * .55, { r: 26 }).go(t + h * .55, h * .45, { r: 0 }); O.go(t, h * .8, { r: -12 }); a.an.go(t, h, { r: m ? 60 : -34 }); a.af.go(t, h, { r: m ? -44 : 50 }); a.tor.go(t, h, { r: m ? 9 : 15 }); }
      }
      T.L && T.P(st, 0, 0, '');
      return { n: tv ? 10 : 14, t0: o.wobble ? 0 : D, dur: D };
    } } };
  }

  /* ---------- Christmas folk, drawn half as big again as the townspeople, so shown smaller ---------- */
  var BIG = .66;
  function folk(mk, o) {
    o = o || {};
    var r = { box: o.box || [-52, -190, 58, 11], big: 1, clips: {} };
    r.clips.walk = function (st) { var a = mk(st, 0); if (o.pre) o.pre(a, st); var n = 6; a.root.go = function () { return this; }; a.walk(0, n); return { n: WALK(), t0: a.T, dur: a.T, v: a.half() / (a.T / 2) * 1000 }; };
    r.clips.stand = function (st) { var a = mk(st, 0); if (o.pre) o.pre(a, st); return { n: 1, t0: 0, dur: 1000 }; };
    r.clips.cheer = function (st) { var a = mk(st, 0); if (o.step) F.STEP[o.step](a, 0, 4); else a.bob.go(0, 200, { y: -18 }).go(200, 200, { y: 0 }); return { n: o.step ? 12 : 6, t0: o.step ? 960 : 0, dur: o.step ? 960 : 400 }; };
    r.clips.wave = function (st) { var a = mk(st, 0); if (o.pre) o.pre(a, st); if (a.an && !o.pre) a.an.set({ r: 108 }).wag(0, 180, 4, { r: 140 }, { r: 108 }); if (a.head) a.head.set({ r: -5 }); return { n: 6, t0: 0, dur: 360 }; };
    return r;
  }
  function hopper(mk, box) {
    return { box: box, big: 1, clips: { walk: function (st) { var a = mk(st, 0); a.root.go = function () { return this; }; F.bound(a, 0, 100); F.bound(a, 850, 100); return { n: WALK(), t0: 850, dur: 850, v: 100 / 850 * 1000 }; },
      stand: function (st) { mk(st, 0); return { n: 1, t0: 0, dur: 1000 }; }, wave: function (st) { var a = mk(st, 0); a.an.wag(0, 180, 4, { r: 62 }, { r: 26 }); a.head.set({ r: 6 }); return { n: 6, t0: 0, dur: 360 }; }, cheer: function (st) { var a = mk(st, 0); F.STEP.snowman(a, 0, 4); return { n: 12, t0: 960, dur: 960 }; } } };
  }
  function bellySlide() {
    return { box: [-74, -74, 74, 12], big: 1, clips: { ride: function (st) { var w = F.P(st, 0, 0, '').set({ r: 82, x: -44, y: -30 }), a = F.penguin(w, 0); a.root.ghost = 1; a.an.wag(0, 70, 4, { r: 120 }, { r: 60 }); a.af.wag(0, 70, 4, { r: -60 }, { r: -120 }); a.bob.wag(0, 70, 4, { x: 2 }, { x: 0 }); a.head && a.head.set({ r: -40 }); return { n: 4, t0: 0, dur: 280 }; } } };
  }

  /* ---------- the regulars ---------- */
  function me() { var c = ctx(), l = c.names || []; return l.length ? pick(l) : ''; }
  function toYou(a, b) { return function () { var n = me(); return n ? a.replace('$', n) : b; }; }
  /* everybody's looks and lines are in village-cast.js */
  var CAST = window.Cast && window.Town ? Cast(Town.kit, toYou) : { who: [], others: [], talk: [] }, WHO = CAST.who, TALK = CAST.talk;
  var FOLK = [
    { n: 'Pip the elf', make: function () { return folk(function (g, x) { return F.elf(g, x, { k: 0 }); }, { step: 'elf' }); }, say: ["I'm on my break.", "Shh. You haven't seen me.", 'Forty thousand to wrap. By hand.', 'The big man has no idea about the glitter.', "It's elf and safety gone mad.", toYou('$? Checking the list. Oh dear.', 'Checking the list. Oh dear.')] },
    { n: 'Juniper the elf', make: function () { return folk(function (g, x) { return F.elf(g, x, { k: 2 }); }, { step: 'elf' }); }, say: ['Who ordered the drum kit?', 'The big man says hurry up!', "It's not the size, it's the bells.", 'Pip said he would do the ribbons. Pip lied.', 'Eleven months of nothing. Then THIS.', toYou('$ asked for WHAT?', 'Somebody asked for WHAT?')] },
    { n: 'Flake', make: function () { return hopper(F.snowman, [-76, -228, 78, 12]); }, say: ['Is it me, or is it warm?', "I've got a carrot nose for this.", 'Nobody mention summer.', 'I used to be a puddle. We all did.', 'Whose scarf is this? Mine now.', toYou('Do you like my eyes, $? They are coal.', 'Do you like my eyes? They are coal.')] },
    { n: 'Waddles', make: function () { return folk(F.penguin, { step: 'penguin', box: [-66, -140, 62, 11] }); }, say: ['Wrong pole.', 'Got any fish?', 'I dressed up specially.', 'It is a bit warm for me here.', 'I took a wrong turn at Norway.', toYou('Are you a penguin, $? Shame.', 'Any other penguins? Shame.')] },
    { n: 'Snap', make: function () { return folk(F.ginger, { step: 'ginger', box: [-66, -160, 70, 11] }); }, say: ["You can't catch me!", 'Do not dunk me.', 'Has anyone seen my button?', 'Winston made me. I made a run for it.', 'It is not a limp. Somebody nibbled me.', toYou('I can see you licking your lips, $.', 'I can see you licking your lips.')] },
    { n: 'Rudolph', make: function () { return folk(F.reindeer, { box: [-82, -196, 124, 11] }); }, say: ['Warming up for tonight.', 'Yes, it really glows.', 'Any carrots going?', 'The others are very supportive now.', 'I do the fog. Dasher does the parking.', toYou('I know where you live, $. Obviously.', 'I know where everyone lives. Obviously.')] }
  ];
  var ALL = WHO.concat(FOLK, CAST.others);
  function called(n) { return ALL.filter(function (p) { return p.n === n; })[0]; }

  /* ---------- the bank of painted strips: painted once, used again and again ---------- */
  var bank = [], painting = false, waiting = [];
  function sprite(key, k, make, then, first) {
    if (sheets && sheets[key]) return ready(key, k, then);
    var i, b; for (i = 0; i < bank.length; i++) if ((b = bank[i]).key === key && b.k0 === k && !b.busy) { b.busy = true; b.at = ++stamp; then(b); return; }
    waiting[first ? 'unshift' : 'push']([key, k, make, then, scene]); paintNext();
  }
  /* On a Fire TV even painting them once is hard work, so their strips come ready painted (public/crowd, made by firetv/tools/crowd-sheets.js). */
  var sheets = null, SHEET = '/crowd/';
  function ready(key, k, then) {
    var m = sheets[key], r = k / m.k, img = new Image(), at = scene, loops = {}, n;
    for (n in m.loops) loops[n] = { i: m.loops[n].i, n: m.loops[n].n, dur: m.loops[n].dur, v: m.loops[n].v * r };
    waiting.push([key]); var me = waiting[waiting.length - 1];
    img.onload = img.onerror = function () { var i = waiting.indexOf(me); if (i >= 0) waiting.splice(i, 1); if (scene === at && i >= 0 && img.width) then({ cv: img, cw: m.cw, ch: m.ch, x: m.x, y: m.y, loops: loops, k: k, k0: k, r: r, key: key }); };
    img.style.width = m.w + 'px'; img.style.height = m.ch + 'px'; img.src = SHEET + m.f;
  }
  var stamp = 0;
  function room() { return tv ? 15 : 26; }
  function paintNext() {
    if (painting || !waiting.length) return;
    var w = waiting.shift(); if (w[4] !== scene) return paintNext();
    /* too many kept: let the one unused for longest go */
    var idle = bank.filter(function (b) { return !b.busy; }).sort(function (a, b) { return a.at - b.at; });
    while ((bank.length >= room() || idle.length > 7) && idle.length) /* (with a cast this big, most won't be back for a good while) */ { var o = idle.shift(); bank.splice(bank.indexOf(o), 1); o.cv.width = 0; }
    painting = true;
    setTimeout(function () {
      var rec; try { rec = w[2](); } catch (e) { painting = false; if (window.console) console.warn('crowd', e); return; }
      bake(rec, w[1] * (rec.big ? BIG : 1), function (s) { s.key = w[0]; s.k0 = w[1]; s.busy = true; s.at = ++stamp; s.rec = rec; bank.push(s); painting = false; if (w[4] === scene) w[3](s); else s.busy = false; setTimeout(paintNext, tv ? 260 : 30); });
    }, tv ? 120 : 0);
  }

  /* ---------- somebody on the street ---------- */
  var out = [];
  function Body(s, layer, z) {
    this.s = s; this.dir = 1; this.anims = []; this.timers = []; this.gen = scene;
    this.el = document.createElement('div'); this.el.className = 'cw-go'; this.el.style.zIndex = z || 0;
    this.win = document.createElement('div'); this.win.className = 'cw-win';
    this.win.style.cssText = 'left:' + s.x + 'px;top:' + s.y + 'px;width:' + s.cw + 'px;height:' + s.ch + 'px;transform-origin:' + -s.x + 'px ' + -s.y + 'px'; this.r = s.r || 1; this.face(1);
    this.win.appendChild(s.cv); this.el.appendChild(this.win); layer.appendChild(this.el); out.push(this);
  }
  Body.prototype = {
    clip: function (name, off) {
      var c = this.s.loops[name] || this.s.loops.stand || this.s.loops.walk, w = this.s.cw; if (this.flick) this.flick.cancel(); this.now = name;
      if (c.n === 1) { this.s.cv.style.transform = 'translateX(' + -c.i * w + 'px)'; this.flick = null; return this; }
      this.flick = this.s.cv.animate([{ transform: 'translateX(' + -c.i * w + 'px)' }, { transform: 'translateX(' + -(c.i + c.n) * w + 'px)' }], { duration: c.dur, iterations: Infinity, easing: 'steps(' + c.n + ')', delay: -(off || 0) * c.dur });
      return this;
    },
    face: function (d) { this.dir = d; this.win.style.transform = this.r === 1 ? (d < 0 ? 'scaleX(-1)' : '') : 'scale(' + d * this.r + ',' + this.r + ')'; return this; },
    at: function (x, y) { this.x = x; this.y = y; this.el.style.transform = 'translate(' + x + 'px,' + y + 'px)'; return this; },
    /* walk to x, then f */
    to: function (x, f, v) {
      var s = this, c = this.s.loops.walk, d = Math.abs(x - this.x) / ((v || 1) * c.v) * 1000, a; this.face(x < this.x ? -1 : 1); this.clip('walk', Math.random());
      a = this.move([{ transform: 'translate(' + this.x + 'px,' + this.y + 'px)' }, { transform: 'translate(' + x + 'px,' + this.y + 'px)' }], d); this.goal = x;
      a.onfinish = function () { s.at(x, s.y); a.cancel(); if (f && !s.gone) f.call(s); }; return d;
    },
    move: function (fr, d, o) { var p = { duration: Math.max(1, d), easing: LIN, fill: 'both' }; for (var k in o) p[k] = o[k]; var a = this.el.animate(fr, p); this.travel = a; this.anims.push(a); if (this.anims.length > 6) this.anims.shift(); return a; },
    wait: function (ms, f) { var s = this; this.timers.push(setTimeout(function () { if (!s.gone) f.call(s); }, ms)); return this; },
    say: function (text, ms) {
      if (this.bubble) this.bubble.remove();
      if (typeof text === 'function') text = text();
      var b = this.bubble = document.createElement('div'); b.className = 'cw-say'; b.textContent = text; b.style.bottom = (-this.s.y * this.r - 20 * this.s.k0) + 'px';
      this.el.appendChild(b); talking = performance.now() + (ms || 3600);
      /* keep it all on the screen */
      var half = b.offsetWidth / 2 + 14, x = this.x, dx = Math.max(0, half - x) - Math.max(0, x + half - 1906); if (dx) { b.style.left = dx + 'px'; b.style.setProperty('--tail', 'calc(50% - ' + dx + 'px)'); }
      b.animate([{ opacity: 0, transform: 'translateX(-50%) scale(.7)' }, { opacity: 1, transform: 'translateX(-50%) scale(1)', easing: 'ease-out' }], { duration: 200 });
      return this.wait(ms || 3600, function () { b.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).onfinish = function () { b.remove(); }; });
    },
    end: function () {
      if (this.gone) return; this.gone = true; this.timers.forEach(clearTimeout); this.anims.forEach(function (a) { a.onfinish = null; a.cancel(); }); if (this.flick) this.flick.cancel();
      var i = out.indexOf(this); if (i >= 0) out.splice(i, 1); this.el.remove(); this.s.cv.remove(); this.s.busy = false; if (this.done) this.done();
    }
  };
  var talking = 0;
  function quiet() { return performance.now() > talking + 1500; }

  /* ---------- who walks where. Lanes: behind the houses and along the road (never across the front of a house: only the postie and the elf go up to a door) ---------- */
  var LANES = {
    lobby: { back: { l: 'back', y: 676, k: .48 }, far: { l: 'front', y: 846, k: .82, talk: 1 }, near: { l: 'front', y: 878, k: .9 } },
    question: { far: { l: 'front', y: 906, k: .74 } },
    scores: {}, final: { far: { l: 'front', y: 884, k: .9 } }
  };
  function crowdSize() { return level === 0 ? 0 : { lobby: tv ? [0, 5, 9][level] : [0, 7, 14][level], question: tv ? [0, 2, 4][level] : [0, 4, 8][level], final: tv ? [0, 5, 8][level] : [0, 8, 14][level], scores: tv ? [0, 3, 5][level] : [0, 5, 8][level] }[scene] || 0; }
  /* Everyone gets a turn before anyone comes round again: a shuffled pack of names, dealt one by one, kept from screen to screen (and from day to day). */
  var deck = null, passers = 0, KEEP = 'village.deck';
  function pack() {
    if (!deck) { deck = []; try { deck = JSON.parse(localStorage.getItem(KEEP)) || []; } catch (e) {} deck = deck.filter(called); }
    if (!deck.length) { deck = shuffle(ALL).map(function (p) { return p.n; }); /* whoever was out last goes to the bottom */ deck = recent.concat(deck.filter(function (n) { return recent.indexOf(n) < 0; })); }
    return deck;
  }
  var recent = [];
  function take(n) { var i = pack().indexOf(n); if (i < 0) return; deck.splice(i, 1); recent.push(n); if (recent.length > 24) recent.shift(); try { localStorage.setItem(KEEP, JSON.stringify(deck)); } catch (e) {} }
  function deal() { var l = pack(), i, p; for (i = l.length - 1; i >= 0; i--) if (!out4(p = called(l[i]))) { take(p.n); return p; } return null; }
  /* the parts of somebody's looks that aren't written down come from their name, so they are the same person every time */
  function looks(name, kind, fix) {
    var h = 7, i, was = Math.random, w; for (i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 2147483646; h++;
    Math.random = function () { h = h * 16807 % 2147483647; return h / 2147483647; };
    try { w = T.who(kind, fix); } finally { Math.random = was; }
    if (fix && fix.tone != null) { w.sk = T.SKIN[fix.tone][0]; w.nose = T.SKIN[fix.tone][1]; } return w;
  }
  function recipe(p) { return function () {
    if (p.make) return p.make(); if (p.pet) return pet(p); if (p.hens) return hens();
    if (!p.w) { p.w = looks(p.n, p.kind, p.fix); if (p.o.duo) p.o.duo.w = looks(p.n + ' two', p.o.duo.kind, p.o.duo.fix); }
    return person(p.w, p.o);
  }; }
  function out4(p) { return out.some(function (b) { return b.who === p; }) || waiting.some(function (w) { return w[0] === p.n; }); }

  function spot(b) { try { return new DOMMatrix(getComputedStyle(b.el).transform).e; } catch (e) { return b.x || 0; } }
  function untake(n) { deck.push(n); recent = recent.filter(function (m) { return m !== n; }); }
  /* somewhere to stop with a bit of room round it, clear of the pond */
  function place() { for (var i = 0, x; i < 8; i++) { x = rand(300, 1280); if (!out.some(function (b) { return (b.lane === 'far' || b.lane === 'near') && Math.abs((b.stopAt || -999) - x) < 230; })) return x; } return x; }
  function passer(o) {
    o = o || {};
    var p = o.who, set = LANES[scene], names = Object.keys(set), n, ln;
    if (!p) p = deal(); else take(p.n); if (!p || out4(p) && !o.who) return;
    var use = {}; names.forEach(function (k) { use[k] = 0; }); out.forEach(function (b) { if (b.lane) use[b.lane]++; });
    var pref = scene === 'lobby' ? ['back', 'far', 'near'] : names;
    n = o.lane || pref.slice().sort(function (a, b) { return use[a] - use[b] + (Math.random() - .5) * 1.4; })[0]; ln = set[n];
    if (p.say && chance(.7) && set.far && set.far.talk && use.far < 3) { n = o.lane || 'far'; ln = set[n]; }
    /* nobody sets off on somebody else's heels, or strolls on while there's a crowd by the pond */
    var front = ln.l === 'front', dir = o.dir || pick([1, -1]), clash = function (d) { return out.some(function (b) { var x = spot(b); return b.lane && (b.lane === n || front && (b.lane === 'far' || b.lane === 'near')) && (d > 0 ? x < 230 && b.dir > 0 : scene === 'lobby' && front ? x > 1500 && b.dir < 0 : x > 1690 && b.dir < 0); }); };
    if (!o.seek && !o.dir && clash(dir)) { dir = -dir; if (clash(dir)) { untake(p.n); return; } }
    var start = dir > 0 ? -150 : 2070; if (o.seek) { start = 180 + (o.seek - 1) * 330 + rand(-50, 50); }
    passers++;
    sprite(p.n, ln.k, recipe(p), function (s) {
      if (scene === 'off' || !layers) { s.busy = false; passers--; return; }
      var b = new Body(s, layers[ln.l], ln.y), y = ln.y + rand(-4, 4) | 0, from = dir > 0 ? -150 : 2070, to = 1920 - from; b.who = p; b.lane = n; b.done = function () { passers--; };
      b.at(start, y);
      if (p.pair) { /* and right behind: the other one */ sprite(p.n, ln.k, recipe(p), function (s2) { if (b.gone) { s2.busy = false; return; } var b2 = new Body(s2, layers[ln.l], ln.y); b2.at(b.x - dir * 90, y + 3); b2.lane = n; b2.to(to, b2.end); }); }
      var chatty = ln.talk && p.say && !o.quick, stopAt = place();
      if (chatty && Math.abs(stopAt - b.x) > 200 && (stopAt - b.x) * dir > 0 && chance(.8)) b.to(stopAt, function () {
        if (!quiet() || blocked()) return b.to(to, b.end);
        b.clip(chance(.5) ? 'wave' : 'stand'); b.say(pick(p.say)); b.wait(900, function () { b.clip('stand'); }); b.wait(3300, function () { b.to(to, b.end); });
      }); else b.to(to, b.end);
    });
  }
  /* two neighbours meet, have a word, and carry on */
  function meeting() {
    /* two who have something to say to each other, and haven't been out yet */
    var left = pack(), t = pick(TALK.filter(function (t) { return left.indexOf(t[0]) >= 0 && left.indexOf(t[1]) >= 0 && !out4(called(t[0])) && !out4(called(t[1])); })); if (!t) return false;
    var ln = LANES.lobby.far, X = rand(420, 1250), a = called(t[0]), b = called(t[1]), got = [], says = t.slice(2), wide = 46 + (a.o && a.o.duo ? 24 : 0) + (b.o && (b.o.duo || b.o.right) ? 20 : 0); take(a.n); take(b.n);
    passers += 2;
    [a, b].forEach(function (p, j) { sprite(p.n, ln.k, recipe(p), function (s) { var d = j ? -1 : 1, m = new Body(s, layers.front, ln.y); m.who = p; m.lane = 'far'; m.done = function () { passers--; if (got[1 - j]) got[1 - j].left = 1; }; m.at(j ? 2070 : -150, ln.y); got[j] = m; if (got[0] && got[1]) go(); }); });
    function go() {
      var here = 0, A = got[0], B = got[1];
      function arrive() {
        this.clip('stand'); if (++here < 2) return;
        if (A.gone || B.gone) return;
        says.forEach(function (line, i) { var w = i % 2 ? B : A; w.wait(i * 2500, function () { w.clip('wave'); w.say(line, 2400); w.wait(900, function () { w.clip('stand'); }); }); });
        var over = says.length * 2500 + 500; A.wait(over, function () { A.y -= 7; A.to(2070, A.end); }); B.wait(over + 100, function () { B.to(-150, B.end); });
      }
      A.to(X - wide, arrive); B.to(X + wide, arrive);
    }
  }

  /* ---------- the sledging hill and the pond, by the sign ---------- */
  var HILL = [[1990, 470], [1930, 508], [1860, 552], [1770, 604], [1680, 647], [1590, 680], [1500, 703], [1410, 717], [1330, 722]], hillWho = [], pond = [], POND = { x: 1650, y: 770, rx: 205, ry: 27 };
  function scenery() {
    var d = document.createElement('div');
    d.innerHTML = '<svg class="cw-pic" style="left:1240px;top:440px" width="780" height="400" viewBox="1240 440 780 400"><defs><linearGradient id="cwh" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9b6e2"/><stop offset=".6" stop-color="#dcdbf4"/><stop offset="1" stop-color="#e2e1f7"/></linearGradient></defs>' +
      '<path d="M2020 452L' + HILL.map(function (p) { return p.join(' '); }).join('L') + 'L1250 726Q1500 742 2020 742z" fill="url(#cwh)"/><path d="M1975 492Q1700 660 1420 719M1985 506Q1720 672 1470 722" stroke="#a9a5d8" stroke-width="3" fill="none" opacity=".7"/>' +
      '<g fill="#fff" opacity=".5"><path d="M1800 640q50-14 90-34l-20 26q-40 14-70 8z"/><path d="M1650 700q40-6 70-16l-14 16z"/></g>' +
      '<ellipse cx="1650" cy="772" rx="238" ry="37" fill="#fbfbff"/><ellipse cx="1650" cy="770" rx="222" ry="31" fill="#8fb4dc"/><ellipse cx="1642" cy="768" rx="206" ry="26" fill="#b4d6f0"/><ellipse cx="1590" cy="765" rx="120" ry="15" fill="#5fe0b0" opacity=".3"/><ellipse cx="1720" cy="770" rx="96" ry="13" fill="#a987f0" opacity=".32"/><ellipse cx="1500" cy="768" rx="42" ry="9" fill="#ffd27a" opacity=".5"/><path d="M1500 762q60-12 110-6M1600 782q70 6 130-3M1720 758q50 2 84 10" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".8"/></svg>';
    layers.back.appendChild(d); return d;
  }
  var land = null;
  function hillPath(step) { /* faster as it goes, then a long run-out behind the houses */
    var f = [], n = HILL.length, i, x, y, r, last = n - 1;
    for (i = 0; i < n; i++) { x = HILL[i][0]; y = HILL[i][1]; r = i < last ? Math.atan2(HILL[i + 1][1] - y, HILL[i + 1][0] - x) / RAD - 180 : 0; f.push({ transform: 'translate(' + x + 'px,' + (y + 4) + 'px) rotate(' + r2(r < -180 ? r + 360 : r) + 'deg)', offset: .62 * Math.pow(i / last, .72) }); }
    f.push({ transform: 'translate(' + step + 'px,692px) rotate(0deg)', offset: 1 }); f[last].easing = 'cubic-bezier(.15,.55,.4,1)'; return f;
  }
  function sledger(o) {
    var kind = pick(['kid', 'kid', 'two', 'two', 'penguin']), k = .56, key = 'hill' + (Math.random() * (tv ? 2 : 4) | 0), crew = hillWho[key] || (hillWho[key] = [T.who(pick(['boy', 'girl'])), T.who(pick(['man', 'woman', 'oldman']))]);
    crew.forEach(function (w) { w.skirt = ''; });
    var name = kind === 'penguin' ? 'belly' : key + kind; if (out.some(function (b) { return b.hill && b.s.key === name; })) return;
    sprite(name, k, function () { return kind === 'penguin' ? bellySlide() : rider(kind === 'two' ? crew : [crew[0]]); }, function (s) {
      var b = new Body(s, layers.back, 5), end = rand(980, 1260), a; b.hill = 1; b.face(-1).clip('ride');
      a = b.move(hillPath(end), rand(3300, 4200)); if (o && o.seek) a.currentTime = 900;
      a.onfinish = function () {
        b.end(); if (scene !== 'lobby') return;
        if (kind === 'penguin') return;
        /* and back up they go */
        sprite(key + 'up' + kind, k, function () { return puller(kind === 'two' ? crew[1] : crew[0], kind === 'two' ? crew[0] : null); }, function (s2) {
          var u = new Body(s2, layers.back, 4), v = s2.loops.walk.v, f = [{ transform: 'translate(' + end + 'px,690px)', offset: 0 }], tot = 0, i, px = end, py = 690, seg = []; u.hill = 1;
          for (i = HILL.length - 1; i >= 0; i--) { tot += Math.hypot(HILL[i][0] - px, HILL[i][1] - py); px = HILL[i][0]; py = HILL[i][1]; seg.push([px, py, tot]); }
          seg.forEach(function (q) { f.push({ transform: 'translate(' + q[0] + 'px,' + (q[1] + 3) + 'px)', offset: Math.min(1, q[2] / tot) }); });
          u.face(1).clip('walk'); u.move(f, tot / v * 1000).onfinish = function () { u.end(); };
        });
      };
    });
  }
  /* during the questions: somebody whizzes past the little houses on a sledge */
  function dash() {
    var i = Math.random() * 2 | 0, key = 'hill' + i, bird = chance(.3), crew = hillWho[key] || (hillWho[key] = [T.who(pick(['boy', 'girl']), { skirt: '' }), T.who(pick(['man', 'woman', 'oldman']), { skirt: '' })]);
    sprite(bird ? 'belly' : key + 'two', .74, function () { return bird ? bellySlide() : rider(crew); }, function (s) {
      var b = new Body(s, layers.front, 6), d = pick([1, -1]), a = d > 0 ? -140 : 2060; b.hill = 1; b.face(d).clip('ride');
      b.move([{ transform: 'translate(' + a + 'px,884px)' }, { transform: 'translate(' + (1920 - a) + 'px,912px)' }], rand(4200, 5600)).onfinish = function () { b.end(); };
    });
  }
  function skaters() {
    var n = [0, tv ? 2 : 3, tv ? 3 : 5][level], i = pond.length;
    pond = pond.filter(function (b) { return !b.gone; });
    while (pond.length > n) pond.pop().end();
    if (pond.length >= n || skating) return; skating = true; i = pond.length;
    var wob = i === 1, w = pondWho[i] || (pondWho[i] = T.who(i === 2 ? 'girl' : wob ? 'man' : i === 3 ? 'boy' : null, { skirt: '' }));
    sprite('skate' + i, .56, function () { return skater(w, { wobble: wob }); }, function (s) {
      skating = false; if (scene !== 'lobby') { s.busy = false; return; }
      var b = new Body(s, layers.back, 10), way = i % 2 ? -1 : 1, r = [.92, .5, .74, .62, .84][i], N = 28, f = [], j, a0 = i * 1.3; b.clip('skate', Math.random());
      for (j = 0; j <= N; j++) { var th = a0 + way * j / N * 2 * Math.PI, dx = -Math.sin(th) * way, z = .9 + .16 * Math.sin(th), m = Math.max(-1, Math.min(1, dx * 3.2)); if (Math.abs(m) < .16) m = m < 0 ? -.16 : .16; f.push({ transform: 'translate(' + r2(POND.x + Math.cos(th) * POND.rx * r) + 'px,' + r2(POND.y + Math.sin(th) * POND.ry * r) + 'px) scale(' + r2(m * z) + ',' + r2(z) + ')' }); }
      b.move(f, wob ? 21000 : rand(10500, 14500), { iterations: Infinity, fill: 'none' }); b.skates = 1; pond.push(b);
    });
  }
  var skating = false, pondWho = [];

  /* ---------- across the hills: a steam train, all its windows lit. Over the trees: a balloon ---------- */
  var pics = {};
  function picture(name, w, h, svg, then) {
    if (pics[name]) return then(pics[name]);
    var q = Math.min(tv ? 1 : 1.6, scale), img = new Image(); img.onload = function () { var c = document.createElement('canvas'); c.width = w * q; c.height = h * q; c.style.width = w + 'px'; c.style.height = h + 'px'; c.className = 'cw-pic'; c.getContext('2d').drawImage(img, 0, 0, w * q, h * q); then(pics[name] = c); };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + w * q + '" height="' + h * q + '" viewBox="0 0 ' + w + ' ' + h + '">' + svg + '</svg>');
  }
  function carriage(x, c) {
    var s = '<path d="M' + (x + 86) + ' 54h8" stroke="#1c1840" stroke-width="4"/><path d="M' + x + ' 24q0-6 6-6h74q6 0 6 6v32h-86z" fill="' + c + '"/><path d="M' + x + ' 42h86v14h-86z" fill="#231a48" opacity=".2"/><path d="M' + (x - 2) + ' 21q4-9 14-9h62q10 0 14 9-6 4-12 0-7 4-14 0-8 4-16 0-8 4-16 0-7 4-14 0-6 3-18 0z" fill="#f4f5ff"/>', i;
    for (i = 0; i < 4; i++) s += '<rect x="' + (x + 7 + i * 19) + '" y="26" width="14" height="15" rx="2.500" fill="#ffe08a"/>' + ((x + i) % 3 ? '<path d="M' + (x + 9 + i * 19) + ' 41q0-6 5-6t5 6z" fill="#5b3a5e"/><circle cx="' + (x + 14 + i * 19) + '" cy="33" r="3" fill="' + ['#f6cba6', '#9c6642', '#e5b087', '#7a4e33'][i] + '"/>' : '');
    return s + '<path d="M' + x + ' 45h86" stroke="#ffcf6b" stroke-width="2"/>' + wheel(x + 18, 6) + wheel(x + 30, 6) + wheel(x + 57, 6) + wheel(x + 69, 6);
  }
  var BIG = 1.25; // how much larger than drawn
  var LOCO = '<path d="M314 54h8" stroke="#1c1840" stroke-width="4"/><path d="M322 18h28v38h-28z" fill="#2f6b5b"/><path d="M322 18h9v38h-9z" fill="#231a48" opacity=".2"/><path d="M318 17q18-7 36 0" stroke="#eef0fb" stroke-width="6" stroke-linecap="round" fill="none"/><rect x="329" y="25" width="15" height="13" rx="2" fill="#ffe08a"/><circle cx="337" cy="31" r="3.600" fill="#f6cba6"/><path d="M333 29q4-6 8 0z" fill="#1c1840"/><path d="M350 28h44q9 4 9 14t-9 14h-44z" fill="#2f7a68"/><path d="M350 46h52q-2 9-8 10h-44z" fill="#231a48" opacity=".22"/><path d="M362 28v28M380 28v28" stroke="#ffcf6b" stroke-width="2.500"/><path d="M383 29l-3-15h-3v-4h18v4h-3l-3 15z" fill="#1c1840"/><path d="M364 28q0-7 5-7t5 7z" fill="#ffcf6b"/><path d="M400 56l16 5-12-19z" fill="#d8443f"/><circle cx="404" cy="40" r="7" fill="none" stroke="#3f8a4d" stroke-width="3.500"/><circle cx="404" cy="40" r="4" fill="#fff1bd"/><circle cx="404" cy="48" r="2" fill="#d8443f"/><path d="M334 56h24" stroke="#cfd0ee" stroke-width="2.500"/>' + wheel(334, 8) + wheel(357, 8) + wheel(381, 7);
  function wheel(x, r) { return '<circle cx="' + x + '" cy="' + (64 - r) + '" r="' + r + '" fill="#1c1840"/><circle cx="' + x + '" cy="' + (64 - r) + '" r="' + (r - 2.500) + '" fill="#a8323a"/><circle cx="' + x + '" cy="' + (64 - r) + '" r="1.800" fill="#ffcf6b"/>'; }
  /* The railway is part of a big circle (rail, from village.js). Each vehicle is stood on it at its own angle, 64 down being the top of the rails;
     then the whole train only has to turn about the middle of that circle to run along it, wheels on the rails all the way. */
  function onRails(mid, art) { var R = rail.r / BIG, d = mid - 210; return '<g transform="rotate(' + (d / R / RAD) + ' 210 ' + (64 + R) + ') translate(' + -d + ' 0)">' + art + '</g>'; }
  function trainArt() {
    return '<defs><linearGradient id="hb"><stop offset="0" stop-color="#fff1bd" stop-opacity=".55"/><stop offset="1" stop-color="#fff1bd" stop-opacity="0"/></linearGradient></defs><path d="M408 38L500 20V66L408 46z" fill="url(#hb)"/>' +
      onRails(45, carriage(2, '#a33a44')) + onRails(139, carriage(96, '#2f6b5b')) + onRails(233, carriage(190, '#a33a44')) +
      onRails(299, '<path d="M280 54h8" stroke="#1c1840" stroke-width="4"/><path d="M284 36h30v20h-30z" fill="#6b4430"/><path d="M286 26h11v11h-11z" fill="#3f8a6d"/><path d="M291 26v11" stroke="#ffcf6b" stroke-width="2.500"/><path d="M299 22h12v15h-12z" fill="#d8443f"/><path d="M305 22v15M299 29h12" stroke="#fff4df" stroke-width="2"/><path d="M283 36h32" stroke="#eef0fb" stroke-width="3" stroke-linecap="round"/>' + wheel(291, 6) + wheel(307, 6)) + onRails(364, LOCO);
  }
  var trainAt = 0, balloonAt = 0;
  function train() {
    if (pics.trainOn || !rail) return; pics.trainOn = 1;
    picture('train', 500 * BIG, 72 * BIG, '<g transform="scale(' + BIG + ')">' + trainArt() + '</g>', function (cv) {
      if (scene === 'off') { pics.trainOn = 0; return; }
      var d = document.createElement('div'), i, n = tv ? 3 : 5, R = rail.r, stop = chance(.7); d.className = 'cw-go'; d.appendChild(cv); cv.style.left = -210 * BIG + 'px'; cv.style.top = -64 * BIG + 'px'; d.style.transformOrigin = '0 ' + R + 'px';
      /* the signal drops, and shows green till it has gone by */
      var g = document.createElement('div'); g.className = 'cw-pic'; g.style.cssText = 'left:995px;top:' + (rail.y - 60) + 'px;width:10px;height:10px;border-radius:50%;background:#7dffa8;box-shadow:0 0 9px 3px rgba(125,255,168,.6)'; layers.far.appendChild(g);
      for (i = 0; i < n; i++) { var p = document.createElement('div'); p.className = 'cw-pic'; p.style.cssText = 'left:200px;top:-84px;width:32px;height:25px;border-radius:50%;background:#dcd9f4;opacity:0'; d.appendChild(p); p.animate([{ transform: 'translate(0,0) scale(.4)', opacity: 0 }, { opacity: .8, offset: .12 }, { transform: 'translate(-150px,-46px) scale(2.3)', opacity: 0 }], { duration: 2600, iterations: Infinity, delay: -i * 2600 / n }); }
      layers.far.appendChild(d); live.push(d); d.sign = g; d.stays = 1;
      function at(x) { return { transform: 'translate(' + rail.x + 'px,' + rail.y + 'px) rotate(' + Math.asin((x - rail.x) / R) / RAD + 'deg)' }; }
      function mark(x, o, e) { var f = at(x); f.offset = o; if (e) f.easing = e; return f; }
      /* most of them call at the halt: the carriages by the platform */
      var fr = stop ? [mark(-380, 0, 'cubic-bezier(.2,.55,.45,1)'), mark(halt + 89, .26), mark(halt + 89, .4, 'cubic-bezier(.5,0,.85,.75)'), mark(halt + 640, .6), mark(2560, 1)] : [at(-380), at(2560)];
      d.animate(fr, { duration: stop ? 42000 : 32000, fill: 'both' }).onfinish = function () { drop(d); };
    });
  }
  var BALLOON = '<path d="M70 4c40 0 62 30 62 62 0 38-32 58-44 84H52C40 124 8 104 8 66 8 34 30 4 70 4z" fill="#d8443f"/><path d="M70 4c18 0 28 30 28 62 0 38-12 58-18 84H60c-6-26-18-46-18-84C42 34 52 4 70 4z" fill="#fff4df"/><path d="M70 4c5 0 9 30 9 62 0 38-4 58-5 84h-8c-1-26-5-46-5-84 0-32 4-62 9-62z" fill="#3f8a6d"/><path d="M8 66q62 26 124 0l-1 12q-61 26-122 0z" fill="#ffcf6b"/><path d="M8 66C8 34 30 4 70 4 40 20 30 60 44 110 24 96 8 88 8 66z" fill="#231a48" opacity=".16"/><path d="M54 152l4 26M86 152l-4 26" stroke="#fff4df" stroke-width="2.5"/><path d="M52 176h36l-4 24H56z" fill="#a8714e"/><path d="M52 176h36v6H52z" fill="#6b4430"/><circle cx="70" cy="166" r="8" fill="#f6cba6"/><path d="M60 164q2-14 12-16l10-6-1 20q-10-4-21 2z" fill="#3f8a6d"/><circle cx="83" cy="142" r="3" fill="#ffcf6b"/><path d="M78 172l12-10" stroke="#3f8a6d" stroke-width="5" stroke-linecap="round"/><circle cx="91" cy="161" r="3.500" fill="#f6cba6"/>';
  function balloon() {
    if (pics.balloonOn) return; pics.balloonOn = 1;
    picture('balloon', 140, 204, BALLOON, function (cv) {
      var d = document.createElement('div'), x = rand(980, 1180); d.className = 'cw-go'; d.appendChild(cv); layers.far.appendChild(d); live.push(d);
      cv.animate([{ transform: 'rotate(-3deg)' }, { transform: 'rotate(3deg)' }], { duration: 3200, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
      d.animate([{ transform: 'translate(' + x + 'px,640px) scale(.7)' }, { transform: 'translate(' + (x + 70) + 'px,330px) scale(.76)', offset: .45, easing: 'ease-in-out' }, { transform: 'translate(' + (x + 190) + 'px,-230px) scale(.86)' }], { duration: 46000, fill: 'both' }).onfinish = function () { drop(d); };
    });
  }
  var live = [], news = null, leaving = false; /* (a train carries on when the screen changes: it's on the same hills) */
  function drop(d) { if (d.sign) d.sign.remove(); var i = live.indexOf(d); if (i >= 0) live.splice(i, 1); (d.getAnimations ? d.getAnimations({ subtree: true }) : []).forEach(function (a) { a.onfinish = null; a.cancel(); }); d.remove(); pics.trainOn = pics.balloonOn = 0; live.forEach(function (e) { if (e.contains(pics.train)) pics.trainOn = 1; if (e.contains(pics.balloon)) pics.balloonOn = 1; }); }

  /* ---------- spectators: on the scores they line the bottom, at the end they come running ---------- */
  function spectators() {
    var n = crowdSize(), i;
    for (i = 0; i < n; i++) (function (i) {
      var p = deal(); if (!p) return;
      sprite(p.n, .92, recipe(p), function (s) {
        var b = new Body(s, layers.front, 20 + i), x, y; b.who = p;
        if (scene === 'scores') { x = 1880 - i * (640 / n); y = 1088 + (i % 2) * 14; b.at(x, y + 150).face(-1).clip('cheer', Math.random()); b.move([{ transform: 'translate(' + x + 'px,' + (y + 150) + 'px)' }, { transform: 'translate(' + x + 'px,' + y + 'px)' }], 600, { easing: 'cubic-bezier(.2,1.4,.4,1)', delay: i * 140 }); }
        else { var left = i % 2 === 0, slot = i / 2 | 0; x = left ? 60 + slot * 74 : 1860 - slot * 74; y = 890 + (slot % 2) * 16; b.at(left ? -120 : 2040, y).to(x, function () { this.face(left ? 1 : -1).clip(won ? 'cheer' : 'stand', Math.random()); }, 1.5); }
      });
    })(i);
  }
  var won = false;

  /* ---------- the timetable ---------- */
  var timer = 0, hillAt = 0, meetAt = 0, passAt = 0;
  function blocked() { return !!ctx().busy; }
  function tick() {
    timer = setTimeout(tick, 1100);
    if (!level || document.hidden || painting && waiting.length > 2) return;
    var t = performance.now();
    if (scene === 'lobby') {
      if (t > hillAt) { hillAt = t + (tv ? rand(6000, 10000) : rand(3500, 7000)); if (out.filter(function (b) { return b.hill; }).length < [0, 2, tv ? 3 : 6][level]) sledger(); }
      if (t > meetAt && quiet() && !blocked() && passers < crowdSize() + 1) { meetAt = t + rand(24000, 42000); if (meeting() !== false) return; }
      if (t > trainAt) { trainAt = t + rand(70000, 110000); train(); }
      if (t > balloonAt && level > 1) { balloonAt = t + rand(120000, 180000); balloon(); }
      skaters();
    } else if (scene === 'question' && t > hillAt) { hillAt = t + rand(9000, 16000); if (!out.some(function (b) { return b.hill; })) dash();
    } else if (scene !== 'final' && t > trainAt) { trainAt = t + rand(70000, 120000); train(); }
    if ((scene === 'lobby' || scene === 'question') && passers < crowdSize() && t > passAt) { passAt = t + (scene === 'lobby' ? rand(700, 2400) : rand(1200, 3600)); passer(); }
  }
  function clear() { clearTimeout(timer); timer = 0; waiting = []; skating = false; out.slice().forEach(function (b) { b.end(); }); live.slice().forEach(function (d) { if (!d.stays || !level || leaving) drop(d); }); pond = []; passers = 0; if (land) { land.remove(); land = null; } }

  return {
    init: function (l, o) {
      layers = l; tv = !!o.tv; ctx = o.ctx || ctx; rail = o.rail; halt = o.halt; F = window.Folk && Folk.kit;
      dead = true; var got = tv ? fetch(SHEET + 'sheets.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { sheets = j; }).catch(function () {}) : Promise.resolve();
      return got.then(function () { dead = !T || !F || !ALL.length || !Element.prototype.animate || !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); });
    },
    size: function (s) { scale = Math.max(.5, s * (window.devicePixelRatio || 1)); },
    scene: function (name) {
      if (dead || !layers) return;
      if (!LANES[name]) name = 'off'; if (name === scene) return;
      var early = scene === 'off'; leaving = name === 'off'; clear(); leaving = false; scene = name; won = false; if (name === 'off' || !level) return;
      var t = performance.now();
      if (name === 'lobby') { land = scenery(); hillAt = t + 600; meetAt = t + rand(12000, 20000); trainAt = t + rand(9000, 16000); balloonAt = t + rand(30000, 50000); passAt = 0; for (var i = 0; i < Math.min(4, crowdSize()); i++) passer({ seek: i + 1 }); }
      else if (name === 'question') { passAt = t + 1800; hillAt = t + rand(3000, 9000); }
      else setTimeout(function () { if (scene === name) spectators(); }, name === 'final' ? 500 : 250);
      timer = setTimeout(tick, early ? 900 : 500);
      /* the elf was cut short by the change of screen: he tries again */
      if (news && performance.now() - news.t < 9000) { var nw = news.fx; setTimeout(function () { if (scene === name) Crowd.elf(nw); }, 900); }
    },
    limit: function (n) {
      n = n > 1 ? 2 : n > 0 ? 1 : 0; if (n === level || dead) { level = n; return; }
      var less = n < level, none = !level; level = n; if (scene === 'off') return;
      if (none) { var sc = scene; clear(); scene = 'off'; Crowd.scene(sc); return; }
      if (!less) return;
      if (!n) { var s = scene; clear(); if (s === 'lobby') land = scenery(); return; }
      var extra = out.filter(function (b) { return b.lane; }).length - crowdSize(); out.filter(function (b) { return b.lane; }).slice(0, Math.max(0, extra)).forEach(function (b) { b.end(); });
      skaters();
    },
    /* somebody's right, or somebody's won: everyone jumps for joy */
    cheer: function (stay) {
      if (dead) return; if (stay) won = true;
      out.forEach(function (b) {
        if (b.skates || b.hill || !b.s.loops.cheer || b.now === 'cheer') return;
        var a = b.travel, run = a && a.playState === 'running', was = b.now;
        if (stay && run) return;
        if (run) a.pause(); b.clip('cheer', Math.random());
        if (!stay) b.wait(1500 + Math.random() * 300, function () { if (scene === 'scores' || won) return; b.clip(was || 'walk'); if (run) a.play(); });
      });
    },
    /* a chat to a newcomer */
    greet: function (name) {
      if (dead || scene !== 'lobby') return; var l = out.filter(function (b) { return b.lane === 'far' && !b.gone && b.travel && b.travel.playState === 'running'; });
      var b = pick(l); if (!b) return; var box = layers.front.getBoundingClientRect(), k = box.width / 1920 || 1, x = (b.el.getBoundingClientRect().left - box.left) / k; if (x < 200 || x > 1380) return;
      var a = b.travel; a.pause(); b.x = x; b.clip('wave'); b.say(pick(['Hello, $!', 'Welcome, $!', "Look, it's $!", '$! You made it!']).replace('$', name), 2600); b.wait(2700, function () { b.clip('walk'); a.play(); });
    },
    /* the runaway elf turns up on the telly: caught (by whom), or away */
    elf: function (fx) {
      if (dead || !level) return false;
      news = { fx: fx, t: performance.now() }; if (scene === 'off') return true;
      var p = out4(FOLK[0]) ? FOLK[1] : FOLK[0]; if (out4(p)) p = { n: 'Tinsel the elf', make: function () { return folk(function (g, x) { return F.elf(g, x, { k: 1 }); }, { step: 'elf' }); } }; if (out4(p)) return true;
      var y = { lobby: 846, question: 906, scores: 1062, final: 900 }[scene], X = rand(620, 1200), here = scene, dir = pick([1, -1]);
      sprite(p.n, .92, recipe(p), function (s) {
        if (scene !== here) { s.busy = false; return; }
        var b = new Body(s, layers.front, 40); b.who = p; b.at(dir > 0 ? -120 : 2040, y);
        b.to(X, function () {
          news = null; b.clip(fx.got ? 'cheer' : 'wave');
          b.say(fx.got ? pick(['$ caught me!', 'Fair cop, $.', '$ has quick thumbs!', 'All right, $, you win!']).replace('$', fx.name) : pick(['Too slow, all of you!', 'Nobody caught me!', "Can't catch an elf!"]), 3200);
          b.wait(3300, function () { b.to(dir > 0 ? 2040 : -120, b.end, 2.4); });
        }, scene === 'lobby' ? 2.4 : 3.4);
      }, true);
      return true;
    },
    /* every strip a Fire TV needs, as pictures: used once by firetv/tools/crowd-sheets.js */
    paintSheets: function (each) {
      tv = true; scale = 1; sheets = null; var list = [], i;
      ALL.forEach(function (p) { list.push([p.n, .92, recipe(p)]); });
      list.push(['Tinsel the elf', .92, function () { return folk(function (g, x) { return F.elf(g, x, { k: 1 }); }, { step: 'elf' }); }]);
      for (i = 0; i < 2; i++) (function (i, c) {
        list.push(['hill' + i + 'kid', .74, function () { return rider([c[0]]); }], ['hill' + i + 'two', .74, function () { return rider(c); }], ['hill' + i + 'upkid', .56, function () { return puller(c[0], null); }], ['hill' + i + 'uptwo', .56, function () { return puller(c[1], c[0]); }]);
      })(i, [T.who(i ? 'girl' : 'boy', { skirt: '' }), T.who(i ? 'man' : 'woman', { skirt: '' })]);
      list.push(['belly', .74, bellySlide]);
      [null, 'man', 'girl', 'boy', 'oldwoman'].forEach(function (kind, i) { var w = T.who(kind, { skirt: '' }); list.push(['skate' + i, .56, function () { return skater(w, { wobble: i === 1 }); }]); });
      return list.reduce(function (job, l) { return job.then(function () { return new Promise(function (ok) { var rec = l[2](); bake(rec, l[1] * (rec.big ? BIG : 1), function (s) { each(l[0], { k: l[1], w: parseInt(s.cv.style.width), cw: s.cw, ch: s.ch, x: s.x, y: s.y, loops: s.loops }, s.cv); ok(); }); }); }); }, Promise.resolve());
    },
    /* for the phones (pals.js): any of the cast, on any page */
    cast: ALL,
    actor: function (n, k, layer, then) {
      var p = called(n); if (dead || !p) return;
      if (scene === 'off') scene = 'phone'; sprite(p.n, k, recipe(p), function (s) { then(new Body(s, layer), p); });
    },
    /* a still picture of one of them, for the album */
    portrait: function (n) {
      var p = called(n); if (dead || !p) return ''; T.knees(false);
      var r = recipe(p)(), st = stage(), c = r.clips.stand(st), b = r.box;
      return '<svg viewBox="' + b[0] + ' ' + b[1] + ' ' + (b[2] - b[0]) + ' ' + (b[3] - b[1]) + '">' + draw(st.el, c.t0, 0, 0) + '</svg>';
    },
    count: function () { return { out: out.length, bank: bank.length, waiting: waiting.length, level: level, passers: passers, mb: r2(bank.reduce(function (n, b) { return n + b.cv.width * b.cv.height * 4 / 1e6; }, 0)) }; },
    now: { chase: function (layer, line) { /* Scout across the hills, and Tariq after him */
      var pair = ['Scout', 'Tariq'].map(called); if (dead || !level || pair.some(function (p) { return !p || out4(p); })) return false; pair.forEach(function (p) { take(p.n); });
      var dir = pick([1, -1]), here = scene, K = .46;
      pair.forEach(function (p, i) { sprite(p.n, K, recipe(p), function (s) {
        if (scene !== here) { s.busy = false; return; }
        var b = new Body(s, layer, 1), f = [], N = 26, j, x, a = dir > 0 ? -70 : 1990, z = 1920 - a; b.who = p; b.hill = 1; b.face(dir).clip('walk'); if (b.flick) b.flick.playbackRate = i ? 1.7 : 1.9;
        for (j = 0; j <= N; j++) { x = a + (z - a) * j / N; f.push({ transform: 'translate(' + r2(x) + 'px,' + r2(line(x) + 5) + 'px)' }); }
        b.move(f, 13000, { delay: i * 1300 }).onfinish = function () { b.end(); };
      }); });
      return true; },
      dash: dash, sledger: sledger, meeting: meeting, train: train, balloon: balloon, passer: passer }
  };
})();
