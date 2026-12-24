// The hills come to life: smoke from the cottages, windows that go on and off, a cable car, and now and then something happens
// (skiers, a torchlit procession, deer on the ridge, an owl, whoever is hiding behind that hill). One thing at a time, all of it tiny.
// The hills themselves are painted by village.js, which also says where everything stands (its LAND).
// Land.scene('lobby' | 'question' | 'scores' | 'final' | 'off')
window.Land = (function () {
  var L, layers = null, tv = false, dead = true, busy = function () { return false; }, scene = 'off', level = 2, live = [], always = [], timer = 0, blinker = 0, last = '', soon = 0;
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.random() * a.length | 0]; }
  function tr(x, y, more) { return 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)' + (more || ''); }
  function svg(w, h, s, x, y) { return '<svg width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" style="position:absolute;left:' + (x || 0) + 'px;top:' + (y || 0) + 'px;overflow:visible;display:block">' + s + '</svg>'; }
  function put(layer, html, keep) { var d = document.createElement('div'); d.className = 'cw-go'; d.innerHTML = html; layer.appendChild(d); (keep ? always : live).push(d); return d; }
  function gone(d) { [live, always].forEach(function (l) { var i = l.indexOf(d); if (i >= 0) l.splice(i, 1); }); (d.getAnimations ? d.getAnimations({ subtree: true }) : []).forEach(function (a) { a.onfinish = null; a.cancel(); }); d.remove(); }
  function go(d, frames, ms, o) { var p = { duration: ms, fill: 'both' }, k; for (k in o) p[k] = o[k]; var a = d.animate(frames, p); if (!o || !o.iterations) a.onfinish = function () { if (o && o.then) o.then(d); gone(d); }; return a; }

  /* the ski run as a smooth line: n+1 points from the top of the mountain to the bottom */
  function run(n) {
    var p = L.piste, out = [], i, j, m = p.length - 2, per = Math.ceil(n / m), a, b, c, u;
    for (i = 0; i < m; i++) { a = i ? [(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2] : p[0]; b = p[i + 1]; c = i === m - 1 ? p[i + 2] : [(b[0] + p[i + 2][0]) / 2, (b[1] + p[i + 2][1]) / 2]; for (j = i ? 1 : 0; j <= per; j++) { u = j / per; out.push([(1 - u) * (1 - u) * a[0] + 2 * u * (1 - u) * b[0] + u * u * c[0], (1 - u) * (1 - u) * a[1] + 2 * u * (1 - u) * b[1] + u * u * c[1]]); } }
    return out;
  }
  function puff(layer, x, y, k) {
    go(put(layer, svg(80, 50, '<g fill="#f4f5ff"><circle cx="24" cy="26" r="15"/><circle cx="42" cy="20" r="18"/><circle cx="58" cy="29" r="13"/><circle cx="36" cy="36" r="12"/></g>', -40, -25)),
      [{ transform: tr(x, y, ' scale(' + k * .3 + ')'), opacity: 0 }, { transform: tr(x, y + 6, ' scale(' + k * .7 + ')'), opacity: .95, offset: .2 }, { transform: tr(x, y + 58 * k, ' scale(' + k * 1.25 + ')'), opacity: 0 }], 1700, { easing: 'cubic-bezier(.3,.3,.6,1)' });
  }

  var DEER = function (x, y, k, down) { // looking about, or nibbling
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')" fill="none" stroke="#2b2250" stroke-linecap="round" stroke-linejoin="round"><path d="M-9-14Q0-12 9-15" stroke-width="8"/><path d="M-10-12l-2 12M-7-11l1 11M8-12l-1 12M11-13l2 13" stroke-width="2"/>' + (down ? '<path d="M10-15l7 9" stroke-width="4.500"/><path d="M17-6l4 3" stroke-width="4"/><path d="M17-9l2-7 4-2M18-12l-3-4" stroke-width="1.300"/>' : '<path d="M10-16l5-9" stroke-width="4.500"/><path d="M15-26l5 2" stroke-width="4"/><path d="M14-28l-2-8-4-3M12-35l3-4M16-28l3-8 4-2M18-34l-2-4" stroke-width="1.300"/>') + '<path d="M-13-16l-3-2" stroke-width="2.500"/></g>';
  };

  var ACT = {
    skier: function () {
      var p = run(30), c = pick(['#e2504c', '#ffcf6b', '#5fc4e0']), f = p.map(function (q, i) { var n = p[Math.min(p.length - 1, i + 1)], o = p[Math.max(0, i - 1)], dx = n[0] - o[0]; return { transform: tr(q[0], q[1], ' scaleX(' + Math.max(-1, Math.min(1, dx / 12)).toFixed(2) + ')'), opacity: i === p.length - 1 ? 0 : 1 }; });
      go(put(layers.far, svg(30, 30, '<g fill="none" stroke-linecap="round"><path d="M2 27l24-3 2-2" stroke="#2b2140" stroke-width="2"/><path d="M12 25l5-6-5-6" stroke="#2b2250" stroke-width="3.600"/><path d="M12 14l5-6" stroke="' + c + '" stroke-width="6"/><path d="M16 11l6 4-8 9" stroke="#2b2140" stroke-width="1.500"/></g><circle cx="19" cy="4" r="3.600" fill="#f6cba6"/><path d="M15.500 4q0-5 4-4.500 4 .5 3.500 3.500z" fill="' + c + '"/>', -15, -27)), f, 9500);
      return 9500;
    },
    torches: function () { // everybody down the mountain with a light in their hand
      var n = tv ? 6 : 11, p = run(24), f = p.map(function (q, i) { return { transform: tr(q[0], q[1] - 7), opacity: i && i < p.length - 1 ? 1 : 0 }; });
      for (var i = 0; i < n; i++) go(put(layers.far, '<div style="position:absolute;left:-13px;top:-13px;width:26px;height:26px;background:radial-gradient(closest-side,#fff1c4 14%,rgba(255,176,72,.62) 30%,rgba(255,160,60,0))"></div>'), f, 24000, { delay: i * 900 });
      return 24000 + n * 900;
    },
    deer: function () {
      var x = rand(1395, 1425), d = put(layers.far, svg(120, 50, '<g>' + DEER(70, 48, 1) + '</g><g opacity="0">' + DEER(70, 48, 1, 1) + '</g>' + DEER(30, 47, .66), -60, -48)), g = d.querySelectorAll('g'), to = x - 95;
      if (Math.random() < .5) { x = 1130; to = 1010; }
      var y0 = L.ridge(x) + 6, y1 = L.ridge(to) + 6, s = x > 1300 ? '' : ' scaleX(-1)'; if (x > 1300) s = ' scaleX(-1)';
      g[0].animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: 6500, fill: 'both' }); g[2].animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1, delay: 6500, fill: 'both' }); g[0].animate([{ opacity: 1 }, { opacity: 1 }], { duration: 9000, delay: 12000 });
      g[2].animate([{ opacity: 0 }, { opacity: 0 }], { duration: 9000, delay: 12000 });
      go(d, [{ transform: tr(x, y0, s), opacity: 0 }, { transform: tr((x * 3 + to) / 4, y0 * .75 + y1 * .25, s), opacity: 1, offset: .12 }, { transform: tr((x + to) / 2, (y0 + y1) / 2, s), opacity: 1, offset: .28 }, { transform: tr((x + to) / 2, (y0 + y1) / 2, s), opacity: 1, offset: .68 }, { transform: tr(to, y1, s), opacity: 0 }], 19000);
      return 19000;
    },
    puff: function () { var t = pick(L.trees.filter(function (q) { return q[0] > 40 && q[0] < 1880; })); if (!t) return 0; puff(layers.mid, t[0], L.mid(t[0]) + 12 - t[1] * .8, t[1] / 110); return 1700; },
    owl: function () {
      var d = put(layers.sky, svg(64, 44, '<g class="w1"><path d="M30 20Q14 2 0 10q4 14 28 18z" fill="#8a6a52"/></g><g class="w2"><path d="M34 20Q50 2 64 10q-4 14-28 18z" fill="#a07c60"/></g><ellipse cx="32" cy="24" rx="9" ry="11" fill="#c9a27c"/><circle cx="32" cy="15" r="9" fill="#a07c60"/><circle cx="28.500" cy="14.500" r="4.200" fill="#fff4df"/><circle cx="35.500" cy="14.500" r="4.200" fill="#fff4df"/><circle cx="28.500" cy="14.500" r="2" fill="#2b2140"/><circle cx="35.500" cy="14.500" r="2" fill="#2b2140"/><path d="M32 16l-2 3h4z" fill="#f2a03d"/><path d="M24 8l2-4 3 4zM40 8l-2-4-3 4z" fill="#a07c60"/>', -32, -22)), dir = pick([1, -1]), y = scene === 'lobby' ? rand(400, 440) : rand(560, 700), a = dir > 0 ? -60 : 1980, b = dir > 0 ? 1980 : -60, i, f = [];
      d.querySelectorAll('.w1,.w2').forEach(function (w) { w.style.transformOrigin = '32px 22px'; w.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(-.7)' }], { duration: 330, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' }); });
      for (i = 0; i <= 8; i++) f.push({ transform: tr(a + (b - a) * i / 8, y + Math.sin(i * 1.4) * 22, ' rotate(' + (dir * Math.cos(i * 1.4) * 6).toFixed(1) + 'deg)') });
      go(d, f, 13000); return 13000;
    },
    peek: function () { // somebody large, behind the hill
      var n = pick(['Betty the yeti', 'Betty the yeti', 'Rudolph', 'Flake', 'Douglas']), art = window.Crowd && Crowd.portrait && Crowd.portrait(n); if (!art) return 0;
      var x = pick([330, 540, 880, 1010, 1190]), y = L.mid(x) + 20, h = 128;
      go(put(layers.hide, art.replace('<svg', '<svg style="position:absolute;left:-60px;top:-' + h + 'px;width:120px;height:' + h + 'px"')), [{ transform: tr(x, y + h + 10) }, { transform: tr(x, y + 26), offset: .1, easing: 'cubic-bezier(.3,1.6,.5,1)' }, { transform: tr(x, y + 26), offset: .32 }, { transform: tr(x, y - 2, ' rotate(-4deg)'), offset: .4 }, { transform: tr(x, y - 2, ' rotate(5deg)'), offset: .52 }, { transform: tr(x, y - 2, ' rotate(-4deg)'), offset: .64 }, { transform: tr(x, y - 2), offset: .85 }, { transform: tr(x, y + h + 10) }], 8000);
      return 8000;
    },
    snowball: function () { // it starts small, and it picks somebody up on the way
      var p = run(16), n = p.length - 1, d = put(layers.far, '<div style="position:absolute">' + svg(48, 48, '<path d="M30 6l9-8M37 12l9-6M12 42l-7 9" stroke="#3c5f8f" stroke-width="5" stroke-linecap="round"/><circle cx="24" cy="24" r="20" fill="#f7f8ff"/><path d="M8 33q14 15 32-2-4 15-17 15-9 0-15-13z" fill="#c9cdf0"/><path d="M12 20q6-8 14-7" stroke="#dfe3fb" stroke-width="3" fill="none" stroke-linecap="round"/>', -24, -24) + '</div>');
      d.firstChild.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-360deg)' }], { duration: 700, iterations: Infinity });
      go(d, p.map(function (q, i) { return { transform: tr(q[0], q[1] - 3 - 14 * i / n, ' scale(' + (.12 + .78 * i / n).toFixed(2) + ')') }; }), 5200, { easing: 'cubic-bezier(.5,.1,.8,.8)', then: function () { puff(layers.far, p[n][0], p[n][1] - 14, 1.5); } });
      return 6500;
    },
    chase: function () { return window.Crowd && Crowd.now.chase && Crowd.now.chase(layers.mid, L.toy) ? 14000 : 0; },
    rocket: function () { // (the hills sit 30 px higher in the lobby) one small step for an elf: flips over, lands on its tail on top of the moon, plants a candy cane, goes home
      var T = 17000, d = put(layers.far, svg(80, 150,
        '<g class="fire" style="transform-origin:40px 128px"><path d="M30 128q10 58 20 0z" fill="#ff9a3d"/><path d="M34 128q6 36 12 0z" fill="#fff0b0"/></g>' +
        '<path d="M28 112L12 137h7l15-15zM52 112l16 25h-7L46 122z" fill="#c33d3a"/>' +
        '<path d="M27 128V46q0-22 13-30 13 8 13 30v82z" fill="#f4f1fb"/><path d="M44 19q9 9 9 27v82h-7z" fill="#cfcbe6"/>' +
        '<path d="M27 122l26-13v9l-20 10h-6zM27 104l26-13v9l-26 13zM27 86l26-13v9L27 95z" fill="#d8443f"/>' +
        '<circle cx="40" cy="58" r="11" fill="#2f8a57"/><circle cx="40" cy="58" r="7.500" fill="#ffd873"/><circle cx="40" cy="59" r="4.500" fill="#f0b98d"/><path d="M35 57l5-7 5 7z" fill="#2f8a57"/><circle cx="33" cy="52" r="1.800" fill="#e2504c"/><circle cx="48" cy="54" r="1.800" fill="#e2504c"/><circle cx="40" cy="69" r="2.200" fill="#e2504c"/>' +
        '<path d="M28 36Q30 8 52 4q-3 10 1 32z" fill="#d8443f"/><rect x="24" y="33" width="32" height="8" rx="4" fill="#fff"/><circle cx="54" cy="5" r="5.500" fill="#fff"/>')),
        k = ' scale(.72)', at = function (x, y, r) { return tr(x - 40, y - 107, ' rotate(' + r + 'deg)' + k); }, flag, i;
      d.style.transformOrigin = '40px 137px'; d.style.width = '80px'; d.style.height = '150px';
      d.querySelector('.fire').animate([{ opacity: 0, offset: 0 }, { opacity: 0, offset: .15 }, { opacity: 1, offset: .19 }, { opacity: 1, offset: .355 }, { opacity: 0, offset: .37 }, { opacity: 0, offset: .74 }, { opacity: 1, offset: .76 }, { opacity: 1, offset: 1 }], { duration: T, fill: 'both' });
      for (i = 0; i < 2; i++) (function (t) { setTimeout(function () { // moon dust, or possibly icing sugar
        if (dead || scene !== 'lobby') return;
        [-1, 1].forEach(function (q) { var c = put(layers.far, svg(30, 16, '<path d="M2 14q0-7 7-7 3-7 10-4 9 0 9 11z" fill="#fff" opacity=".85"/>')); go(c, [{ transform: tr(1255, 134, ' scale(.4)'), opacity: 1 }, { transform: tr(1255 + 42 * q, 138, ' scale(1.2)'), opacity: 0 }], 1300, { easing: 'ease-out' }); });
      }, t); })(i ? T * .75 : T * .35);
      flag = put(layers.far, svg(20, 34, '<path d="M8 33V11q0-7 6-7 5 0 5 6" fill="none" stroke="#fff" stroke-width="4.500" stroke-linecap="round"/><path d="M8 33V11q0-7 6-7 5 0 5 6" fill="none" stroke="#d8443f" stroke-width="4.500" stroke-dasharray="4 5"/>'));
      flag.style.transformOrigin = '8px 34px';
      go(flag, [{ transform: tr(1298, 120, ' rotate(24deg) scale(0)'), offset: 0 }, { transform: tr(1298, 120, ' rotate(24deg) scale(0)'), offset: .33 }, { transform: tr(1298, 120, ' rotate(24deg) scale(1.25)'), offset: .36 }, { transform: tr(1298, 120, ' rotate(24deg)'), offset: .38 }, { transform: tr(1298, 120, ' rotate(24deg)'), opacity: 1, offset: .94 }, { transform: tr(1298, 120, ' rotate(24deg)'), opacity: 0, offset: 1 }], T + 6000);
      go(d, [{ transform: at(960, -60, 74), offset: 0, easing: 'linear' }, { transform: at(1190, -10, 68), offset: .13, easing: 'ease-in-out' }, { transform: at(1262, 22, -7), offset: .21, easing: 'ease-in-out' }, { transform: at(1270, 70, 2), offset: .29, easing: 'cubic-bezier(.2,.7,.4,1)' }, { transform: at(1270, 118, 0), offset: .36 }, { transform: at(1270, 118, 0), offset: .75, easing: 'cubic-bezier(.6,0,.9,.5)' }, { transform: at(1290, -60, 9), offset: 1 }], T);
      return T;
    },
    saucer: function () { // the one nobody will believe you saw
      var x = rand(1180, 1330), y = L.hill(x) + 22, d = put(layers.far, svg(120, 150, '<path class="beam" d="M42 34L22 146H98L78 34z" fill="#bff5e0" opacity=".28"/><g class="pud"><circle cx="60" cy="136" r="10" fill="#5b3225"/><path d="M50 134q0-10 10-10t10 10q-4 4-7-1-4 5-7 0-3 4-6 1z" fill="#fff4df"/><circle cx="60" cy="123" r="2.600" fill="#d8443f"/></g><path d="M40 20q0-18 20-18t20 18z" fill="#bfe6ff" opacity=".85"/><circle cx="60" cy="13" r="5" fill="#8fe0b0"/><path d="M55 9q5-10 9-2z" fill="#d8443f"/><ellipse cx="60" cy="24" rx="38" ry="11" fill="#cfd3ea"/><ellipse cx="60" cy="21" rx="30" ry="6" fill="#eef0fb"/><circle cx="32" cy="26" r="3" fill="#ff7d6e"/><circle cx="46" cy="31" r="3" fill="#ffcf6b"/><circle cx="60" cy="33" r="3" fill="#8fe0b0"/><circle cx="74" cy="31" r="3" fill="#8fd6ff"/><circle cx="88" cy="26" r="3" fill="#ff7d6e"/>', -60, -150));
      d.querySelector('.beam').animate([{ opacity: 0 }, { opacity: 0, offset: .3 }, { opacity: .3, offset: .34 }, { opacity: .3, offset: .68 }, { opacity: 0, offset: .71 }, { opacity: 0 }], { duration: 11000, fill: 'both' });
      d.querySelector('.pud').animate([{ transform: 'none', opacity: 0 }, { transform: 'none', opacity: 0, offset: .33 }, { transform: 'none', opacity: 1, offset: .36 }, { transform: 'translateY(-104px) scale(.5)', opacity: 1, offset: .67 }, { transform: 'translateY(-106px) scale(.4)', opacity: 0, offset: .69 }, { transform: 'none', opacity: 0 }], { duration: 11000, fill: 'both' });
      go(d, [{ transform: tr(1980, 330, ' scale(.7)') }, { transform: tr(x + 24, y, ' scale(.7) rotate(-9deg)'), offset: .22, easing: 'cubic-bezier(.2,.8,.4,1)' }, { transform: tr(x, y, ' scale(.7)'), offset: .3 }, { transform: tr(x, y - 5, ' scale(.7)'), offset: .5 }, { transform: tr(x, y, ' scale(.7)'), offset: .75 }, { transform: tr(x - 12, y + 4, ' scale(.7) rotate(6deg)'), offset: .8, easing: 'cubic-bezier(.7,0,.9,.4)' }, { transform: tr(-160, 180, ' scale(.5) rotate(12deg)') }], 11000);
      return 11000;
    }
  };
  /* what may happen where, and how often */
  var WHAT = {
    lobby: { first: 6000, gap: [7000, 14000], pool: ['skier', 'puff', 'torches', 'deer', 'owl', 'peek', 'skier', 'snowball', 'chase', 'puff', 'rocket'], rare: 'saucer' },
    question: { first: 9000, gap: [16000, 30000], pool: ['puff', 'chase', 'puff', 'peek'] },
    scores: { first: 1500, gap: [7000, 12000], pool: ['puff', 'peek', 'chase'] },
    final: { first: 5000, gap: [9000, 16000], pool: ['owl', 'puff', 'torches'] }
  };
  var bag = [];
  function next() {
    var w = WHAT[scene]; if (!w) return; var ms = 0;
    if (!document.hidden && level && !busy()) {
      if (!bag.length) bag = w.pool.slice().sort(function () { return Math.random() - .5; });
      var n = w.rare && Math.random() < .04 ? w.rare : bag.pop(); if (n === last && bag.length) n = bag.pop(); last = n; ms = ACT[n]() || 0;
    }
    timer = setTimeout(next, ms + rand(w.gap[0], w.gap[1]) * (tv ? 1.3 : 1));
  }
  /* somebody goes to bed; somebody else can't sleep */
  function blink() {
    if (!document.hidden && level && scene !== 'off') {
      var far = Math.random() < .5, q = pick(far ? L.panes.far : L.panes.mid), d = put(far ? layers.far : layers.mid, '<div style="position:absolute;left:' + (q[0] - .5) + 'px;top:' + (q[1] - .5) + 'px;width:' + (q[2] + 1) + 'px;height:' + (q[3] + 1) + 'px;background:#332a5e"></div>'); d.style.zIndex = -1;
      setTimeout(function () { gone(d); }, rand(5000, 16000));
    }
    blinker = setTimeout(blink, rand(1800, 4200));
  }
  function settle() { // the things that are always going on
    always.slice().forEach(gone); if (!level || scene === 'off') return;
    var PLUME = '<g fill="#e6e6fb"><circle cx="13" cy="84" r="5" opacity=".75"/><circle cx="17" cy="66" r="7.500" opacity=".55"/><circle cx="14" cy="46" r="10" opacity=".36"/><circle cx="22" cy="22" r="13" opacity=".18"/></g>';
    L.smoke.slice(0, tv ? 2 : 5).forEach(function (q, i) { put(layers.mid, svg(44, 92, PLUME, -13, -90), 1).animate([{ transform: tr(q[0], q[1] + 8, ' scale(.7,.55)'), opacity: 0 }, { transform: tr(q[0] + 1, q[1] + 2, ' scale(.85,.8)'), opacity: .9, offset: .35 }, { transform: tr(q[0] + 8, q[1] - 14, ' scale(1.15,1.1)'), opacity: 0 }], { duration: 5200, delay: -i * 1700, iterations: Infinity }); });
    if (scene === 'lobby' || scene === 'final') {
      var a = L.lift[0], b = L.lift[1], A = tr(a[0], a[1] - 16), Z = tr(b[0] - 16, b[1] - 17.200);
      put(layers.far, svg(28, 34, '<path d="M14 0v10" stroke="#2b2140" stroke-width="2"/><rect x="2" y="10" width="24" height="20" rx="5" fill="#d8443f"/><rect x="5" y="13" width="8" height="8" rx="1.500" fill="#ffe08a"/><rect x="15" y="13" width="8" height="8" rx="1.500" fill="#ffe08a"/><path d="M1 11q3-5 13-5t13 5z" fill="#f4f5ff"/>', -14, 0), 1).animate([{ transform: A }, { transform: A, offset: .06 }, { transform: Z, offset: .47 }, { transform: Z, offset: .55 }, { transform: A, offset: .96 }, { transform: A }], { duration: 64000, iterations: Infinity, delay: -9000 });
    }
  }
  function stop() { clearTimeout(timer); clearTimeout(blinker); live.slice().forEach(gone); bag = []; }
  return {
    init: function (l, o) { layers = l; L = o.land; tv = !!o.tv; busy = o.busy || busy; dead = !Element.prototype.animate; },
    scene: function (n) {
      if (dead || !layers || n === scene) return; stop(); scene = WHAT[n] ? n : 'off'; settle(); if (scene === 'off') return;
      timer = setTimeout(next, WHAT[scene].first); blinker = setTimeout(blink, 1500);
    },
    limit: function (n) { if (n === level) return; level = n; if (!n) live.slice().forEach(gone); settle(); },
    play: function (n) { return ACT[n] && ACT[n](); },
    names: Object.keys(ACT)
  };
})();
