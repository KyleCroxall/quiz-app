// The showpieces: every so often something enormous, daft or beautiful happens in the village. One at a time, and the street gives way to it.
// Each is a handful of pictures, painted once just before they're needed and thrown away after, that only slide, turn and fade:
// so however big it looks, there's very little for a Fire TV to do.
// They turn up by themselves in the lobby, and whenever the phones fill the magic meter (village.js: Village.show).
// Magic.scene('lobby' | anything else), Magic.play(name), Magic.names
window.Magic = (function () {
  var layers = null, tv = false, dead = true, ctx = function () { return {}; }, scene = 'off', level = 2, on = '', run = 0, kids = [], timers = [], pics = [], timer = 0, queue = [], bag = [], quietTill = 0;
  var INK = '#2b2140', CREAM = '#fff4df', GOLD = '#ffcf6b', RED = '#d8443f', REDD = '#a8323a', GREEN = '#2f7a55', GREEND = '#1f5a4c', SNOW = '#f7f8ff', SNOWD = '#cfd0ee', WOOD = '#6b4430', IO = 'ease-in-out';
  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.random() * a.length | 0]; }
  function mix(a) { var l = a.slice(), i, j, x; for (i = l.length - 1; i > 0; i--) { j = Math.random() * (i + 1) | 0; x = l[i]; l[i] = l[j]; l[j] = x; } return l; }
  function C(x, y, r, f, o) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + f + '"' + (o ? ' opacity="' + o + '"' : '') + '/>'; }
  function E(x, y, a, b, f, o) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + a + '" ry="' + b + '" fill="' + f + '"' + (o ? ' opacity="' + o + '"' : '') + '/>'; }
  function D(d, f, o) { return '<path d="' + d + '" fill="' + f + '"' + (o ? ' opacity="' + o + '"' : '') + '/>'; }
  function L(d, s, w, o) { return '<path d="' + d + '" fill="none" stroke="' + s + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (o ? ' opacity="' + o + '"' : '') + '/>'; }
  function G(t, s) { return '<g transform="' + t + '">' + s + '</g>'; }
  function star(x, y, r, c, o) { var p = '', i, a, q; for (i = 0; i < 10; i++) { a = i * Math.PI / 5 - Math.PI / 2; q = i % 2 ? r * .44 : r; p += (i ? 'L' : 'M') + (x + Math.cos(a) * q).toFixed(1) + ' ' + (y + Math.sin(a) * q).toFixed(1); } return D(p + 'z', c || GOLD, o); }
  function twinkle(x, y, r, c, o) { return D('M' + x + ' ' + (y - r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x - r) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y - r) + 'z', c || '#fff', o); }
  function hat(x, y, k, r) { return G('translate(' + x + ' ' + y + ') rotate(' + (r || 0) + ') scale(' + k + ')', D('M-20 0Q-18-40 10-42 30-40 36-20 22-28 18-18L20 0z', RED) + D('M-20 0Q-18-40 10-42-6-28-8 0z', REDD) + '<rect x="-25" y="-6" width="50" height="13" rx="6.500" fill="#fff"/>' + C(37, -18, 8, '#fff')); }
  function T(x, y, r, s, t) { return 'translate(' + x + 'px,' + y + 'px)' + (r ? ' rotate(' + r + 'deg)' : '') + (s != null ? ' scale(' + s + (t != null ? ',' + t : '') + ')' : ''); }

  /* ---------- paint, place, move ---------- */
  function paint(w, h, svg, q) { // a picture, w by h on the screen; q: how finely it's painted
    q = (q || 1) * (tv ? 1 : Math.min(1.5, Math.max(1, (ctx().scale || 1))));
    return new Promise(function (ok, no) {
      var img = new Image();
      img.onload = function () { var c = document.createElement('canvas'); c.width = Math.round(w * q); c.height = Math.round(h * q); c.style.width = w + 'px'; c.style.height = h + 'px'; c.className = 'cw-pic'; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); pics.push(c); setTimeout(function () { ok(c); }, tv ? 40 : 0); };
      img.onerror = no;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + Math.round(w * q) + '" height="' + Math.round(h * q) + '" viewBox="0 0 ' + w + ' ' + h + '">' + svg + '</svg>');
    });
  }
  function twin(c) { var d = document.createElement('canvas'); d.width = c.width; d.height = c.height; d.style.cssText = c.style.cssText; d.className = 'cw-pic'; d.getContext('2d').drawImage(c, 0, 0); pics.push(d); return d; }
  function put(layer, z) { var d = document.createElement('div'); d.className = 'cw-go'; if (z) d.style.zIndex = z; layer.appendChild(d); kids.push(d); return d; }
  function hang(p, c, x, y, ox, oy) { // a picture hung in a holder, so its (ox, oy) is at (x, y): it turns about that point
    var h = document.createElement('div'); h.className = 'cw-go'; h.style.left = x + 'px'; h.style.top = y + 'px'; c.style.left = -ox + 'px'; c.style.top = -oy + 'px'; h.appendChild(c); p.appendChild(h); return h;
  }
  function go(el, fr, ms, o) { var p = { duration: ms, fill: 'both' }, k; for (k in o) p[k] = o[k]; return el.animate(fr, p); }
  function sway(el, a, b, ms, delay) { return go(el, [{ transform: a }, { transform: b }], ms, { iterations: Infinity, direction: 'alternate', easing: IO, delay: delay || 0 }); }
  function later(ms, f) { var me = run; timers.push(setTimeout(function () { if (me === run) f(); }, ms)); }
  function strip(p, c, n, w, h, x, y, ms) { // a flick book: n pictures side by side
    var v = document.createElement('div'); v.className = 'cw-win'; v.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px'; v.appendChild(c); p.appendChild(v);
    c.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(' + -n * w + 'px)' }], { duration: ms, iterations: Infinity, easing: 'steps(' + n + ')' }); return v;
  }
  function say(layer, x, y, text, ms) {
    var d = put(layer, 60), b = document.createElement('div'); b.className = 'cw-say'; b.textContent = text; b.style.bottom = 0; d.appendChild(b); d.style.transform = T(x, y);
    b.animate([{ opacity: 0, transform: 'translateX(-50%) scale(.6)' }, { opacity: 1, transform: 'translateX(-50%) scale(1)' }], { duration: 220, easing: 'ease-out' });
    later(ms || 3200, function () { d.remove(); });
  }
  function glitter(layer, x, y, n, far, cols) { // a puff of sparks
    kids = kids.filter(function (d) { return d.isConnected; });
    for (var i = 0; i < (tv ? Math.min(n, 10) : n); i++) (function (i) { var a = i / n * 6.28 + rand(-.3, .3), r = far * rand(.5, 1), d = put(layer, 50); d.innerHTML = '<i class="mg-spark" style="background:' + pick(cols || ['#fff', GOLD, '#bfe6ff']) + '"></i>'; go(d, [{ transform: T(x, y, 0, 1), opacity: 1 }, { transform: T(x + Math.cos(a) * r, y + Math.sin(a) * r + far * .25, 0, .2), opacity: 0 }], rand(700, 1300), { easing: 'cubic-bezier(.1,.7,.4,1)' }).onfinish = function () { d.remove(); }; })(i);
  }
  function sfx(n) { if (ctx().sfx) ctx().sfx(n); }

  /* ---------- the star whale, and her calf ---------- */
  function whaleArt() {
    var s = '<defs><linearGradient id="a" x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stop-color="#7f8cff"/><stop offset=".45" stop-color="#4a5fd0"/><stop offset="1" stop-color="#5fe0d0"/></linearGradient><radialGradient id="g"><stop offset="0" stop-color="#8fb0ff" stop-opacity=".55"/><stop offset="1" stop-color="#8fb0ff" stop-opacity="0"/></radialGradient><clipPath id="b"><path d="M40 196Q150 66 370 56 640 46 716 158 744 214 692 262 560 336 330 300 150 270 40 196z"/></clipPath></defs>' + E(400, 190, 398, 188, 'url(#g)');
    s += D('M40 196Q150 66 370 56 640 46 716 158 744 214 692 262 560 336 330 300 150 270 40 196z', 'url(#a)', .94) + '<g clip-path="url(#b)">' + D('M210 240Q420 226 560 232 660 232 740 206L720 360H200z', '#dffcf6', .82);
    for (var i = 0; i < 7; i++) s += L('M' + (300 + i * 24) + ' ' + (248 + i * 2) + 'Q' + (470 + i * 20) + ' ' + (252 + i * 11) + ' ' + 730 + ' ' + (226 + i * 13), '#7fcfd8', 3, .7);
    var h = 11; function r() { h = h * 16807 % 2147483647; return h / 2147483647; }
    for (i = 0; i < 46; i++) { var x = 90 + r() * 560, y = 66 + r() * 160; s += i % 6 ? C(x, y, 1.500 + r() * 2.500, '#fff', .5 + r() * .5) : twinkle(x, y, 9 + r() * 8, '#fff', .95); }
    s += L('M180 150L250 110 330 140 400 92 470 128 420 178 330 140', '#dfe8ff', 2, .7) + [[180, 150], [250, 110], [330, 140], [400, 92], [470, 128], [420, 178]].map(function (p) { return C(p[0], p[1], 5, '#fff'); }).join('') + '</g>';
    s += C(612, 176, 17, '#fff') + C(616, 178, 12.500, '#1c1848') + C(620, 173, 4.500, '#fff') + C(612, 184, 2.200, '#fff') + L('M592 158q18-14 38-2', '#2b3a8a', 4) + E(580, 206, 17, 9, '#ff9dcc', .5) + L('M640 226q36 2 62-22', '#2b3a8a', 5);
    return s + hat(548, 62, 1.7, -8);
  }
  function whale() {
    return Promise.all([paint(760, 360, whaleArt(), .85),
      paint(260, 240, '<defs><linearGradient id="t" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a6bdb"/><stop offset="1" stop-color="#9fb4ff"/></linearGradient></defs>' + D('M256 118Q190 106 150 96 96 20 14 14 40 66 78 110 34 156 22 222 110 206 158 142 206 142 256 146z', 'url(#t)', .95) + twinkle(70, 56, 12) + twinkle(80, 180, 10) + C(120, 110, 3, '#fff') + C(170, 122, 3, '#fff'), .8),
      paint(150, 170, '<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f52c0"/><stop offset="1" stop-color="#8fa6ff"/></linearGradient></defs>' + D('M30 8Q110 12 122 52 128 118 40 164 62 100 30 60 12 30 30 8z', 'url(#f)') + C(84, 60, 3, '#fff') + twinkle(76, 100, 9), .8)]).then(function (p) {
      function one(k, delay, dy) {
        var d = put(layers.sky, 3), a = document.createElement('div'), b = k < 1 ? p.map(twin) : p; a.className = 'cw-go'; d.appendChild(a);
        var tail = hang(a, b[1], -312, 14, 252, 131); hang(a, b[0], 0, 0, 380, 180); var fin = hang(a, b[2], 60, 70, 34, 14);
        go(tail, [{ transform: 'rotate(-13deg) scale(1,.92)' }, { transform: 'rotate(15deg) scale(1,1.04)' }], 1900, { iterations: Infinity, direction: 'alternate', easing: IO, delay: -delay });
        sway(fin, 'rotate(20deg)', 'rotate(-16deg)', 2300, -700); sway(a, 'translateY(-16px) rotate(-2.5deg)', 'translateY(18px) rotate(3deg)', 3800, -900);
        go(d, [{ transform: T(-620, 330 + dy, -12, k) }, { transform: T(330, 170 + dy, -5, k), offset: .3 }, { transform: T(900, 130 + dy, 0, k), offset: .52 }, { transform: T(1430, 200 + dy, 7, k), offset: .74 }, { transform: T(2450, 330 + dy, 10, k) }], 30000, { delay: delay });
      }
      one(1, 0, 40); one(.34, 1500, 160);
      /* she breathes out stars */
      for (var i = 0; i < 3; i++) (function (i) { later(9000 + i * 5200, function () { var x = [560, 900, 1240][i], y = [80, 40, 60][i]; for (var j = 0; j < 7; j++) (function (j) { var s = put(layers.sky, 4); s.innerHTML = '<i class="mg-star"></i>'; var e = (j - 3) * 26; go(s, [{ transform: T(x, y + 40, 0, .2), opacity: 0 }, { transform: T(x + e * .5, y - 40 + Math.abs(e) * .3, 60, 1), opacity: 1, offset: .35 }, { transform: T(x + e * 1.8, y + 150, 160, .5), opacity: 0 }], 2600, { delay: j * 70, easing: 'ease-out' }); })(j); }); })(i);
      return 32000;
    });
  }

  /* ---------- the big friendly giant behind the hills. There's a cottage on his head. They've got used to it. ---------- */
  function giantArt() {
    var i, s = '<defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#dfe0f6"/><stop offset="1" stop-color="#b9b6e2"/></linearGradient><radialGradient id="g"><stop offset="0" stop-color="#ffd98a" stop-opacity=".9"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient></defs>';
    s += D('M40 560Q20 330 120 280 150 120 260 116 372 120 400 280 500 330 480 560z', 'url(#a)') + D('M40 560Q20 330 120 280q-20 120 20 280z', '#8f8ac8', .3);
    /* pines on his shoulders */
    [[96, 296, 62], [66, 330, 50], [128, 276, 46], [424, 296, 60], [456, 334, 52], [394, 276, 44]].forEach(function (p) { var x = p[0], y = p[1], h = p[2]; s += D('M' + x + ' ' + (y - h) + 'l' + h * .24 + ' ' + h * .4 + 'h-' + h * .1 + 'l' + h * .2 + ' ' + h * .36 + 'h-' + h * .1 + 'l' + h * .14 + ' ' + h * .26 + 'h-' + h * .76 + 'l' + h * .14 + '-' + h * .26 + 'h-' + h * .1 + 'l' + h * .2 + '-' + h * .36 + 'h-' + h * .1 + 'z', GREEND) + L('M' + (x - h * .1) + ' ' + (y - h * .7) + 'l' + h * .1 + '-' + h * .28, '#fff', 4); });
    /* the cottage */
    s += D('M212 122V78H308V122z', '#c4574f') + D('M200 82L260 34 320 82z', '#5b2f4c') + L('M200 82L260 34 320 82', '#fff', 12) + '<rect x="288" y="34" width="14" height="30" fill="#8a4a48"/><rect x="224" y="90" width="20" height="18" rx="2" fill="#ffe08a"/><rect x="276" y="90" width="20" height="18" rx="2" fill="#ffe08a"/>' + D('M250 122V98q10-10 20 0v24z', '#38645c') + E(260, 122, 74, 10, '#fff');
    /* a scarf of fairy lights */
    s += L('M118 300Q260 366 404 300', '#a8323a', 34) + L('M118 292Q260 358 404 292', '#d8443f', 20);
    for (i = 0; i < 9; i++) { var u = i / 8, x = 124 + 274 * u, y = 300 + 62 * 4 * u * (1 - u) * .52; s += C(x, y, 15, ['#ffcf6b', '#ff7d6e', '#8fe0b0', '#8fd6ff'][i % 4], .35) + C(x, y, 7, ['#ffcf6b', '#ff7d6e', '#8fe0b0', '#8fd6ff'][i % 4]); }
    /* his face */
    s += C(210, 200, 34, 'url(#g)') + C(312, 200, 34, 'url(#g)') + C(210, 200, 14, INK) + C(312, 200, 14, INK) + C(215, 195, 5, '#ffe9b0') + C(317, 195, 5, '#ffe9b0') + L('M184 172q24-16 46-4M292 168q24-12 46 6', '#a9a5d8', 9) + D('M250 214q-6 34 4 40 14 0 18-10-2-20-6-30z', '#f08a34') + E(172, 236, 22, 13, '#ff9dbb', .5) + E(350, 236, 22, 13, '#ff9dbb', .5) + L('M214 262q46 34 94 0', INK, 7);
    return s;
  }
  function giant() {
    return Promise.all([paint(520, 560, giantArt(), .9), paint(200, 330, '<defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#c3c0e6"/></linearGradient></defs>' + L('M100 290Q80 190 104 96', 'url(#a)', 62) + D('M56 96Q40 40 56 34 72 32 76 66 74 14 92 12 108 14 106 62 112 16 128 20 142 26 130 70 146 44 158 52 166 66 142 104 100 134 56 96z', '#fff') + L('M66 118q36 18 74 0', RED, 18), .9)]).then(function (p) {
      var x = pick([1070, 1110]), d = put(layers.hide, 1), a = document.createElement('div'); a.className = 'cw-go'; d.appendChild(a);
      var arm = hang(a, p[1], 190, 330, 100, 296); hang(a, p[0], 0, 0, 260, 0);
      go(arm, [{ transform: 'rotate(150deg)', offset: 0 }, { transform: 'rotate(150deg)', offset: .3 }, { transform: 'rotate(18deg)', offset: .36 }, { transform: 'rotate(44deg)', offset: .41 }, { transform: 'rotate(14deg)', offset: .46 }, { transform: 'rotate(44deg)', offset: .51 }, { transform: 'rotate(14deg)', offset: .56 }, { transform: 'rotate(40deg)', offset: .61 }, { transform: 'rotate(150deg)', offset: .68 }, { transform: 'rotate(150deg)', offset: 1 }], 21000, { easing: IO });
      sway(a, 'rotate(-1.6deg)', 'rotate(1.8deg)', 1500);
      var f = [], i, n = 5; for (i = 0; i <= n; i++) f.push({ transform: T(x + 170 - i * 34, 860 - i * 100 + (i % 2 ? 26 : 0)), offset: i / n * .24, easing: 'cubic-bezier(.3,1.3,.5,1)' }); // up he comes, a step at a time
      f.push({ transform: T(x, 262), offset: .27 }, { transform: T(x, 262), offset: .74 }); for (i = 1; i <= n; i++) f.push({ transform: T(x - i * 44, 262 + i * 122), offset: .74 + i / n * .26, easing: IO });
      go(d, f, 21000); for (i = 0; i < 5; i++) later(500 + i * 1000, function () { thump(5); });
      later(7000, function () { say(layers.front, x + 70, 270, pick(['Evening. Is this the quiz?', 'Has anyone seen a contact lens? Big one.', 'Lovely village. It fits in my pocket.', 'Mind the cottage. I am only the landlord.', 'I was a snowball once. Things got out of hand.']), 5200); if (window.Crowd) Crowd.cheer(); });
      return 21500;
    });
  }
  function thump(h) { (ctx().houses || []).forEach(function (q, i) { go(q.el, [{ transform: 'translateY(0)' }, { transform: 'translateY(' + -h + 'px)', offset: .4, easing: 'ease-in' }, { transform: 'translateY(0)' }], 260, { delay: i * 18, fill: 'none' }); }); }

  /* ---------- the grand parade ---------- */
  var FLOATS = [
    [270, 330, function () { return C(135, 214, 104, 'url(#s)') + C(135, 92, 74, 'url(#s)') + hat(128, 34, 1.9, -6) + C(110, 84, 8, INK) + C(158, 84, 8, INK) + D('M134 98L204 110 134 120z', '#f08a34') + L('M104 126q30 22 60 0', INK, 6) + L('M70 156Q135 190 200 156', RED, 24) + D('M168 164l22 62-32 6-10-62z', REDD) + C(135, 216, 8, INK) + C(135, 252, 8, INK) + L('M36 190L6 150M234 190L264 150', WOOD, 10) + E(92, 66, 20, 12, '#fff', .9); }],
    [280, 320, function () { return D('M40 190Q30 60 140 50 250 60 242 180 236 292 140 300 48 292 40 190z', '#8a5a3c') + D('M70 180Q80 100 140 100 204 104 212 182 206 276 140 284 76 276 70 180z', '#e8603a') + D('M44 180Q0 220 14 270 60 262 78 214z', '#6b4430') + D('M238 180Q280 220 266 270 220 262 204 214z', '#6b4430') + C(110, 128, 13, '#fff') + C(170, 128, 13, '#fff') + C(113, 130, 8, INK) + C(167, 130, 8, INK) + D('M126 146l28 0-14 24z', '#ffcf6b') + hat(136, 66, 2, -6) + L('M110 298v18M168 298v18', '#e0a93f', 9) + E(96, 76, 22, 11, '#fff', .35); }],
    [250, 330, function () { return D('M125 14a62 62 0 0 1 44 106q56 0 66 30 0 28-56 26 4 40 34 104 6 34-26 38-28 0-62-70-34 70-62 70-32-4-26-38 30-64 34-104-56 2-56-26 10-30 66-30A62 62 0 0 1 125 14z', '#b8713a') + L('M125 24a52 52 0 0 1 32 92M30 146q20-10 50-10M220 146q-20-10-50-10M52 290q12 14 30 8M198 290q-12 14-30 8', '#fff4df', 6) + C(103, 70, 8, INK) + C(147, 70, 8, INK) + L('M98 92q27 24 54 0', '#fff', 6) + C(125, 164, 9, RED) + C(125, 194, 9, GREEN) + C(125, 224, 9, '#5f9bc4') + D('M125 124l-26-14v28zM125 124l26-14v28z', RED) + C(80, 84, 9, '#ff9d8a', .7) + C(170, 84, 9, '#ff9d8a', .7) + E(88, 44, 18, 10, '#fff', .4); }],
    [290, 300, function () { return C(145, 172, 122, '#5b3225') + D('M28 140Q34 46 145 42 256 46 262 140 244 172 218 140 194 200 166 150 142 206 118 156 92 196 72 144 46 172 28 140z', CREAM) + D('M145 44q-50-10-54-44 42 0 54 44zM145 44q50-10 54-44-42 0-54 44z', GREEN) + C(132, 34, 12, RED) + C(158, 32, 12, RED) + C(110, 180, 9, INK) + C(180, 180, 9, INK) + L('M112 212q34 30 66 0', CREAM, 7) + C(82, 206, 12, '#e8605c', .6) + C(208, 206, 12, '#e8605c', .6) + E(94, 82, 26, 12, '#fff', .8); }],
    [300, 300, function () { return star(150, 156, 150, '#e0a93f') + star(150, 150, 146, GOLD) + C(118, 142, 11, INK) + C(182, 142, 11, INK) + C(121, 138, 4, '#fff') + C(185, 138, 4, '#fff') + L('M112 172q38 36 76 0', INK, 7) + C(90, 168, 13, '#ff7d6e', .6) + C(210, 168, 13, '#ff7d6e', .6) + L('M118 72l20-34', '#fff', 9, .7); }]
  ];
  function parade() {
    if (!window.Crowd || !Crowd.actor) return Promise.resolve(0);
    var V = tv ? 112 : 124, Y = 846, who = ['Captain Crackjaw', 'Private Tin', 'Big Mal'], set = mix(FLOATS).slice(0, 4), hold = mix(['Pip the elf', 'Juniper the elf', 'Snap', 'Disco Dave', 'Olga the viking', 'Rex', 'Betty the yeti', 'Kev', 'Des', 'Beep']), x = 0, spots = [];
    who.forEach(function (n) { spots.push({ n: n, x: x }); x -= 105; });
    set.forEach(function (f, i) { x -= 130; spots.push({ n: hold[i], x: x, f: i }); x -= 200; });
    var way = 2160 - x, T0 = way / V * 1000;
    return Promise.all(set.map(function (f) { return paint(f[0], f[1], '<defs><radialGradient id="s" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#e6e7f8"/><stop offset="1" stop-color="#b9bbe4"/></radialGradient></defs>' + f[2]()); }).concat(paint(960, 420, function () { var s = '', i; for (i = 0; i < 46; i++) s += G('translate(' + rand(8, 950).toFixed(0) + ' ' + rand(8, 410).toFixed(0) + ') rotate(' + (rand(0, 180) | 0) + ')', '<rect width="11" height="7" fill="' + pick([RED, GOLD, '#8fe0b0', '#8fd6ff', '#ff9dcc', '#fff']) + '"/>'); return s; }(), tv ? .7 : 1))).then(function (p) {
      var conf = p.pop(); conf.style.width = '1920px'; conf.style.height = '840px'; var cd = put(layers.front, 28); cd.appendChild(conf);
      go(cd, [{ transform: T(0, -860), opacity: 1 }, { transform: T(-60, 900), opacity: 1 }], 9000, { iterations: Math.ceil(T0 / 9000), easing: 'linear' });
      spots.forEach(function (s, i) {
        var d = put(layers.front, 30 + i), t0 = performance.now(), me = run; go(d, [{ transform: T(s.x - 130, Y + (i % 2) * 5) }, { transform: T(s.x - 130 + way + 130, Y + (i % 2) * 5) }], T0, { easing: 'linear' });
        Crowd.actor(s.n, .92, d, function (b) {
          if (me !== run) return b.end(); b.at(0, 0).face(1).clip('walk', Math.random()); b.parade = 1; if (b.flick) b.flick.playbackRate = Math.max(.6, Math.min(1.8, V / (b.s.loops.walk.v || V))); d._b = b; void t0;
        });
        if (s.f != null) { // the balloon tugs at its rope
          var c = p[s.f], w = set[s.f][0], h = set[s.f][1], r = document.createElement('div'); r.className = 'mg-rope'; r.style.height = '120px';
          var a = hang(d, c, 14, -58, w / 2, h + 112); r.style.cssText += ';left:-1px;top:-120px'; a.insertBefore(r, c); sway(a, 'rotate(-7deg)', 'rotate(6deg)', rand(1500, 2100), -rand(0, 1500)); d.insertBefore(a, d.firstChild);
        }
      });
      later(T0 * .3, function () { if (window.Crowd) Crowd.cheer(); });
      return T0 + 300;
    });
  }

  /* ---------- the big man himself, with the whole team ---------- */
  function sleighFrame(f) {
    var s = '', i, k, up = [0, -5, -8, -3];
    function deer(x, y, j, lead) {
      var a = [[-26, 24, 30, -20], [-6, 8, 6, -4], [24, -20, -24, 26], [6, -6, -8, 10]][(f + j) % 4], leg = function (lx, r, c) { return G('translate(' + lx + ' 14) rotate(' + r + ')', L('M0 0L-3 17 3 33', c, 6)); };
      return G('translate(' + x + ' ' + (y + up[(f + j) % 4]) + ')', leg(-24, a[0], '#6b4430') + leg(18, a[2], '#6b4430') + E(0, 4, 36, 16, '#a8714e') + D('M-34 0q-10-8-14-2 4 8 12 8z', CREAM) + leg(-18, a[1], '#8a5a3c') + leg(24, a[3], '#8a5a3c') + L('M26-2L42-28', '#a8714e', 15) + E(51, -33, 16, 10, '#a8714e') + (lead ? C(67, -34, 20, '#ff5a4a', .35) + C(67, -34, 7, '#ff4a3c') : C(66, -34, 4, INK)) + C(51, -38, 2.600, INK) + L('M42-42q-10-14-2-26M38-54l-10-6M48-42q2-14 12-20M52-54l12 2', '#6b4430', 4) + L('M20-12Q30-2 40-14', RED, 6) + L('M-4-12V18', RED, 5) + C(-4, -13, 3, GOLD));
    }
    for (i = 3; i >= 0; i--) { k = 372 + i * 108; s += L('M250 118Q' + (k - 60) + ' 128 ' + k + ' ' + (92 - i * 7), '#ffcf6b', 2.500, .9) + deer(k + 14, 80 - i * 7, i + 2, 0) + deer(k, 100 - i * 7, i, i === 3); }
    /* the sleigh, the sack and Santa */
    s += G('translate(0 ' + up[f] * .5 + ')', D('M44 72Q30 6 92 10 136 0 150 42 168 60 156 84L60 96z', '#7a5a44') + D('M60 40l26-28 12 22zM104 20l30-8-4 26z', '#8a6a52') + G('rotate(-12 86 14)', '<rect x="70" y="2" width="30" height="24" fill="#3f8a6d"/><path d="M85 2v24" stroke="#ffcf6b" stroke-width="5"/>') + G('rotate(10 122 16)', '<rect x="108" y="2" width="26" height="26" fill="#5f9bc4"/><path d="M121 2v26" stroke="#fff" stroke-width="5"/>') +
      D('M170 104Q160 50 196 44 226 46 230 104z', RED) + L('M204 62L' + [236, 240, 238, 234][f] + ' ' + [26, 20, 26, 34][f], RED, 15) + C([238, 242, 240, 236][f], [20, 14, 20, 28][f], 8, '#fff') + C(200, 34, 17, '#f6cba6') + D('M184 36Q184 66 202 68 222 64 217 36 206 46 184 36z', '#fff') + C(206, 30, 2.500, INK) + C(214, 30, 2.300, INK) + C(213, 37, 4, '#e8957a') + D('M182 26Q184-2 204-2 188-8 170 8 160 18 166 26 174 18 180 22z', RED) + '<rect x="180" y="20" width="38" height="9" rx="4.500" fill="#fff"/>' + C(165, 27, 7, '#fff') + L('M210 78L250 116', RED, 10) + C(252, 116, 7, '#fff') +
      D('M26 74Q20 40 6 38 -4 60 18 104 26 142 70 142H232Q268 138 262 96 250 104 244 96 214 118 160 106 90 104 60 92 40 88 26 74z', '#c4363a') + D('M18 104q8 38 52 38H232q32-4 31-34-12 22-34 22H74q-40 0-56-26z', '#8d2536') + L('M8 40Q20 44 28 76 42 92 62 95 110 108 160 109 214 120 246 99', GOLD, 5) + star(120, 124, 11) + L('M66 142v16M222 142v16', '#e0a93f', 6) + L('M34 160H250q34-2 34-28', '#e0a93f', 7));
    return s;
  }
  function sleigh() {
    var W = 800, H = 172, i, s = '';
    for (i = 0; i < 4; i++) s += '<svg x="' + i * W + '" width="' + W + '" height="' + H + '" viewBox="0 -16 ' + W + ' 186">' + sleighFrame(i) + '</svg>';
    return Promise.all([paint(W * 4, H, s, tv ? .9 : 1), paint(620, 160, function () { var t = '<defs><linearGradient id="t"><stop offset="0" stop-color="#ffe9a8" stop-opacity="0"/><stop offset="1" stop-color="#ffe9a8" stop-opacity=".62"/></linearGradient></defs>' + D('M0 96Q300 52 620 30V130Q300 116 0 96z', 'url(#t)'), j; for (j = 0; j < 44; j++) { var x = Math.pow(Math.random(), .6) * 610, y = 84 + (Math.random() - .5) * (20 + x * .17); t += j % 4 ? C(x, y, rand(1, 3.200), '#fff', x / 700 + .1) : twinkle(x, y, rand(6, 13), pick(['#fff', GOLD, '#ffe9b0']), x / 700 + .12); } return t; }(), .8), paint(74, 96, D('M4 40Q6 4 37 4t33 36q-8-7-16 0-8-7-17 0-8-7-16 0-8-7-17 0z', RED) + D('M20 40Q20 8 37 4q17 4 17 36-8-7-17 0-8-7-17 0z', CREAM) + L('M8 40L34 68M66 40L40 68', CREAM, 2) + '<rect x="22" y="66" width="30" height="26" rx="2" fill="#3f8a6d"/><path d="M37 66v26M22 76h30" stroke="#ffcf6b" stroke-width="5"/>')]).then(function (p) {
      var d = put(layers.sky, 5), a = document.createElement('div'), T0 = 13500; a.className = 'cw-go'; d.appendChild(a); hang(a, p[1], -372, 24, 620, 80); strip(a, p[0], 4, W, H, -400, -86, 420); sway(a, 'translateY(-9px) rotate(-1.2deg)', 'translateY(9px) rotate(1deg)', 850);
      go(d, [{ transform: T(-560, 420, -15, .9) }, { transform: T(330, 240, -11, .98), offset: .3 }, { transform: T(960, 160, -5, 1.05), offset: .55 }, { transform: T(1500, 140, -4, 1), offset: .76 }, { transform: T(2560, 20, -9, .85) }], T0);
      later(2600, function () { sfx('whoosh'); say(layers.front, 520, 190, 'HO! HO! HO!', 2600); if (window.Crowd) Crowd.cheer(); });
      /* one for everybody, straight down the chimney */
      (ctx().houses || []).slice(0, 8).forEach(function (h, i) { later(1900 + Math.max(0, h.x) / 1500 * 7300, function () {
        var g = put(layers.front, 25), c = i ? twin(p[2]) : p[2]; hang(g, c, 0, 0, 37, 92); go(g, [{ transform: T(h.x - 20, 250, 12, .5) }, { transform: T(h.x + 26, 250 + (h.top - 250) * .45, -10, .95), offset: .5, easing: IO }, { transform: T(h.x, h.top + 8, 0, 1), offset: .92 }, { transform: T(h.x, h.top + 40, 0, .3), opacity: 1 }], 3000).onfinish = function () { g.remove(); glitter(layers.front, h.x, h.top, 8, 90); go(h.el, [{ transform: 'scale(1)' }, { transform: 'scale(1.06,.93)', offset: .35 }, { transform: 'scale(.97,1.05)', offset: .7 }, { transform: 'scale(1)' }], 420, { fill: 'none' }); };
      }); });
      return T0 + 1500;
    });
  }

  /* ---------- your name in stars ---------- */
  function names() {
    var l = mix(ctx().names || []).slice(0, 6), font = ctx().font || 'serif', T1 = 3900; l = l.length ? l : ['Merry', 'Christmas']; if (l.length < 6) l = l.concat(pick(['Good luck!', 'Merry Christmas']));
    l.forEach(function (n, i) { later(i * T1, function () {
      var W = 600, H = 150, t = document.createElement('canvas'), g = t.getContext('2d', { willReadFrequently: true }), f = 124, two = [0, 1].map(function () { var c = document.createElement('canvas'); c.width = W; c.height = H; c.className = 'cw-pic'; pics.push(c); return c; });
      t.width = W; t.height = H; do { f -= 4; g.font = '700 ' + f + 'px ' + font; } while (f > 30 && g.measureText(n).width > W - 40); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, W / 2, H / 2);
      var px = g.getImageData(0, 0, W, H).data, step = Math.max(4.5, f / (tv ? 17 : 21)), y = 2, k = 0, q = two.map(function (c) { return c.getContext('2d'); });
      q.forEach(function (c) { c.globalAlpha = .5; c.fillStyle = '#ffd98a'; c.font = g.font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, W / 2, H / 2); c.globalAlpha = 1; });
      (function rows() { // (a few rows at a time, so nothing else has to wait for it)
        for (var x, stop = y + (tv ? 30 : 200); y < H && y < stop; y += step) for (x = 2; x < W; x += step) if (px[((y | 0) * W + (x | 0)) * 4 + 3] > 130) { var c = q[k++ % 2], r = rand(step * .34, step * .6), X = x + rand(-1, 1), Y = y + rand(-1, 1); c.fillStyle = pick(['#fff', '#fff', '#ffe08a', '#cfe4ff']); c.beginPath(); if (Math.random() < .12) { r *= 3; c.moveTo(X, Y - r); c.quadraticCurveTo(X, Y, X + r, Y); c.quadraticCurveTo(X, Y, X, Y + r); c.quadraticCurveTo(X, Y, X - r, Y); c.quadraticCurveTo(X, Y, X, Y - r); } else c.arc(X, Y, r, 0, 6.3); c.fill(); }
        if (y < H) return later(25, rows);
      var d = put(layers.sky, 6), cx = 1128, cy = 268; two.forEach(function (c, j) { c.style.left = -W / 2 + 'px'; c.style.top = -H / 2 + 'px'; d.appendChild(c); go(c, [{ opacity: j ? 1 : .55 }, { opacity: j ? .55 : 1 }], 520, { iterations: Infinity, direction: 'alternate', easing: IO }); });
      go(d, [{ transform: T(cx, cy + 30, 0, .55), opacity: 0, easing: 'cubic-bezier(.2,.9,.3,1)' }, { transform: T(cx, cy, 0, 1), opacity: 1, offset: .16, easing: 'linear' }, { transform: T(cx, cy - 8, 0, 1.03), opacity: 1, offset: .82 }, { transform: T(cx, cy - 40, 0, 1.35), opacity: 0 }], T1 + 250).onfinish = function () { d.remove(); };
      streak(cx - 420, cy + 60, cx + 420, cy - 90, 900);
      })();
    }); });
    return Promise.resolve(l.length * T1 + 700);
  }
  function streak(x0, y0, x1, y1, ms, delay) { // a shooting star
    var d = put(layers.sky, 5), a = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI; d.innerHTML = '<i class="mg-tail"></i>';
    go(d, [{ transform: T(x0, y0, a, .3), opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .75 }, { transform: T(x1, y1, a, 1), opacity: 0 }], ms, { delay: delay || 0, easing: 'cubic-bezier(.3,.2,.7,1)' }).onfinish = function () { d.remove(); };
  }
  function meteors() {
    var n = tv ? 22 : 36, i; for (i = 0; i < n; i++) (function (i) { later(i * (9000 / n) + rand(0, 250), function () { var x = rand(250, 1900), y = rand(-60, 130), l = rand(420, 820); streak(x, y, x - l, y + l * .42, rand(700, 1300)); }); })(i);
    later(4200, function () { say(layers.front, rand(500, 1000), 760, pick(['Make a wish!', 'Quick! Wish for more pudding!', 'Ooooooh!']), 3000); });
    return Promise.resolve(10500);
  }

  /* ---------- the whole street gets up and dances ---------- */
  function dance() {
    var l = ctx().houses || [], B = 460, n = 24, notes = ['♪', '♫', '♩'], i; if (l.length < 2) return names();
    l.forEach(function (h, i) { boogie(h.el, B, n, i); });
    if (ctx().tree) go(ctx().tree, [{ transform: 'scale(.74) rotate(-4deg)' }, { transform: 'scale(.76,.7)' }, { transform: 'scale(.74) rotate(4deg)' }], B * 2, { iterations: n / 2, direction: 'alternate', easing: IO, fill: 'none' });
    for (i = 0; i < 12; i++) (function (i) { later(i * 850, function () { var d = put(layers.front, 26), h = l[i % l.length], x = h.x + rand(-30, 30); d.innerHTML = '<b class="mg-note" style="color:' + ['#ffcf6b', '#8fe0b0', '#ff9dcc', '#8fd6ff'][i % 4] + '">' + pick(notes) + '</b>'; go(d, [{ transform: T(x, h.top, -14, .4), opacity: 0 }, { transform: T(x + 22, h.top - 60, 12, 1), opacity: 1, offset: .3 }, { transform: T(x - 18, h.top - 130, -12, 1), opacity: 1, offset: .7 }, { transform: T(x + 14, h.top - 200, 10, .8), opacity: 0 }], 2400); }); })(i);
    for (i = 0; i < 4; i++) later(200 + i * 2600, function () { if (window.Crowd) Crowd.cheer(); });
    return Promise.resolve(B * n + 300);
  }
  function boogie(el, B, n, i) {
    var a = 'scale(1.07,.9)', b = 'scale(.96,1.07)', s = i % 2 ? 1 : -1;
    go(el, [{ transform: 'rotate(' + 3.500 * s + 'deg) ' + a }, { transform: 'rotate(0) translateY(-13px) ' + b, offset: .5 }, { transform: 'rotate(' + -3.500 * s + 'deg) ' + a }], B, { iterations: n, direction: 'alternate', easing: IO, fill: 'none' });
  }

  /* ---------- something in the pond ---------- */
  function nessie() {
    var sk = '#4fa38a', dk = '#3b8571';
    return Promise.all([
      paint(170, 190, D('M52 190Q34 96 62 66 74 34 112 34 156 36 158 62 154 84 118 82 96 86 98 118 100 150 112 190z', sk) + D('M52 190Q34 96 62 66 70 46 84 40 66 90 74 190z', dk) + D('M96 118q-4 40 6 72h10q-12-40-12-72z', '#d9efb0') + C(108, 50, 9, '#fff') + C(112, 51, 5.500, INK) + C(114, 48, 2, '#fff') + L('M124 72q16 4 28-6', INK, 3) + C(150, 54, 2, INK) + C(110, 70, 6, '#ff9dbb', .6) + L('M56 86l-12-6M50 110l-13-3M48 134l-13 0', '#ffcf6b', 7) + hat(98, 34, 1.050, -10) + L('M56 128Q80 142 104 126', RED, 15) + D('M60 134l-10 34 16 4 6-34z', REDD)),
      paint(150, 70, D('M4 70Q18 6 75 6 132 6 146 70z', sk) + D('M4 70Q18 6 62 7 34 20 28 70z', dk) + D('M60 8l12-8 8 9zM88 9l13-5 5 12zM34 22l5-12 11 6z', GOLD)),
      paint(330, 70, E(165, 40, 160, 26, '#5f86b8') + E(165, 38, 140, 20, '#2f4f86') + D('M12 34l30-22 26 14-10 14zM282 14l36 18-22 16-26-12zM110 6l46-4 12 12-44 6zM190 54l44-2 14 14-50 2z', '#e6f3ff') + L('M80 38q30-8 60 0M180 42q30-6 50 0', '#8fb4dc', 3))
    ]).then(function (p) {
      var X = 1650, Y = 772, T0 = 17000, hole = put(layers.back, 11), win = put(layers.back, 12); hang(hole, p[2], 0, 0, 165, 38);
      go(hole, [{ transform: T(X, Y, 0, .1), opacity: 0 }, { transform: T(X, Y, 0, 1), opacity: 1, offset: .04 }, { transform: T(X, Y, 0, 1), opacity: 1, offset: .95 }, { transform: T(X, Y, 0, .7), opacity: 0 }], T0);
      win.innerHTML = '<div class="cw-win" style="left:-165px;top:-210px;width:330px;height:216px"></div>'; win.style.transform = T(X, Y); win = win.firstChild;
      function rise(c, x, ox, h, delay, up) { var a = hang(win, c, x, 216, ox, h); go(a, [{ transform: T(0, h + 20), easing: 'cubic-bezier(.3,1.2,.5,1)' }, { transform: T(0, up, -4), offset: .1, easing: IO }, { transform: T(0, up + 8, 3), offset: .24, easing: IO }, { transform: T(0, up, -3), offset: .4, easing: IO }, { transform: T(0, up + 8, 3), offset: .56, easing: IO }, { transform: T(0, up, -3), offset: .74, easing: IO }, { transform: T(0, up + 6), offset: .86 }, { transform: T(0, h + 20) }], T0 - 800, { delay: delay }); }
      rise(p[1], 74, 75, 70, 900, 14); rise(p[0], 215, 85, 190, 300, 6);
      later(500, function () { sfx('whoosh'); glitter(layers.back, X, Y - 10, 12, 130, ['#fff', '#bfe6ff', '#8fd6ff']); });
      later(3200, function () { say(layers.front, X - 330, 730, pick(['Och. Is it spring already?', 'Keep it down. Some of us hibernate.', 'Which way is Scotland?', 'You did NOT see me. Take the photo, though.', 'Who put a lid on my loch?']), 4600); });
      later(9800, function () { say(layers.front, X - 330, 730, pick(['Right. Back to bed.', 'Lovely ice. Shame about the hole.', 'Tell nobody. Well. Tell Sandra.']), 3400); });
      return T0 + 200;
    });
  }

  /* ---------- the balloon race ---------- */
  function balloons() {
    var rope = L('M48 128l8 34M92 128l-8 34', CREAM, 2.500) + D('M50 160h40l-5 26H55z', '#a8714e') + '<rect x="49" y="158" width="42" height="7" rx="3" fill="#6b4430"/>', bird = function (c, h) { return C(70, 152, 9, c) + C(73, 151, 1.500, INK) + D('M78 151l6 2-6 3z', '#f08a34') + D('M61 148q3-12 16-9l2 5z', h); };
    var A = [
      '<rect x="60" y="0" width="20" height="13" fill="#ffcf6b"/>' + C(70, 72, 62, '#4f7fd0') + D('M10 60Q70 82 130 60v22Q70 104 10 82z', GOLD) + D('M38 20a62 62 0 0 0-22 82q-14-60 22-82z', '#fff', .45) + rope + bird('#d8443f', '#fff'),
      C(70, 72, 62, '#5b3225') + D('M9 62Q14 10 70 9 126 10 131 62 120 78 106 60 94 90 80 66 68 96 56 68 44 88 34 62 20 78 9 62z', CREAM) + D('M70 12q-18-4-20-14 16 0 20 14zM70 12q18-4 20-14-16 0-20 14z', GREEN) + C(70, 8, 6, RED) + rope + bird('#8a5a3c', GREEN),
      C(70, 74, 60, '#f6cba6') + D('M10 80Q14 136 70 136 126 136 130 80 100 102 70 86 40 102 10 80z', '#fff') + D('M8 56Q22-4 78 2 120 8 132 56z', RED) + '<rect x="4" y="46" width="132" height="18" rx="9" fill="#fff"/>' + C(50, 76, 5, INK) + C(90, 76, 5, INK) + C(70, 86, 9, '#e8957a') + rope + bird('#5f9bc4', RED),
      C(70, 72, 62, '#6f9a4a') + D('M70 10Q8 30 24 84 40 122 78 128 34 80 70 10z', '#5b8540') + D('M70 10Q132 30 118 84 104 120 80 128 116 80 70 10z', '#83ad58') + L('M70 16Q62 70 72 124M70 52q-20-2-30-18M71 72q22-6 34-22', '#a9cc7c', 3) + C(54, 76, 5, INK) + C(88, 76, 5, INK) + L('M56 92q15 13 30 0', INK, 4) + rope + bird('#ffcf6b', RED),
      C(70, 72, 62, SNOW) + D('M70 134A62 62 0 0 0 132 72Q120 116 70 134z', SNOWD) + C(48, 62, 6, INK) + C(88, 62, 6, INK) + D('M68 72L112 84 68 90z', '#f08a34') + L('M44 100q22 16 46 2', INK, 5) + hat(66, 18, 1.500, -6) + rope + bird('#8fe0b0', '#7a6cc0')
    ];
    return Promise.all(mix(A).slice(0, tv ? 4 : 5).map(function (s) { return paint(140, 190, s); })).then(function (p) {
      var T0 = 37500; p.forEach(function (c, i) {
        var d = put(layers.far, 2), a = hang(d, c, 0, 0, 70, 100), k = [1.050, .74, .9, .62, .8][i], y = [250, 330, 190, 300, 140][i]; sway(a, 'rotate(-4deg)', 'rotate(4deg)', 2300 + i * 260);
        go(d, [{ transform: T(-140, y + 170, 0, k) }, { transform: T(600, y + 30, 0, k), offset: .33 }, { transform: T(1250, y - 40, 0, k), offset: .62 }, { transform: T(2120, y - 150, 0, k) }], 26000, { delay: i * 3400 });
      });
      return T0 + 2500;
    });
  }

  /* ---------- the human cannonball (he's an elf, but it was on the poster) ---------- */
  function cannon() {
    return Promise.all([
      paint(210, 150, G('rotate(-34 84 98)', D('M40 70h136q8 0 8 8v40q0 8-8 8H40q-30-2-30-28t30-28z', '#3a3458') + D('M40 70h136q8 0 8 8v8H20q6-14 20-16z', '#5a5284') + '<rect x="168" y="62" width="18" height="72" rx="6" fill="#ffcf6b"/><rect x="76" y="68" width="12" height="60" fill="#d8443f"/>' + star(126, 98, 15)) + C(84, 112, 34, WOOD) + C(84, 112, 27, '#a8714e') + L('M84 86v52M58 112h52M66 94l36 36M102 94l-36 36', WOOD, 5) + C(84, 112, 8, GOLD)),
      paint(120, 90, L('M14 60L40 52M10 40L40 44', '#d8443f', 9) + D('M4 34l8-6 6 12-8 6zM8 58l6 10 8-8-4-8z', INK) + E(58, 48, 26, 17, GREEN) + '<rect x="50" y="31" width="7" height="34" fill="#ffcf6b"/>' + L('M74 42L108 30M74 56L108 62', GREEN, 9) + C(110, 29, 6, '#ffcf6b') + C(110, 63, 6, '#ffcf6b') + C(86, 46, 15, '#f6cba6') + D('M80 32q-2-14 14-16l-4 12zM80 60q-2 14 14 16l-4-12z', '#f6cba6') + D('M74 46Q72 26 92 28 104 32 102 40L86 38z', RED) + C(92, 44, 2.500, INK) + E(97, 50, 4, 5, '#7a2c1a')),
      paint(260, 120, D('M4 118Q20 60 70 50 100 8 146 22 204 22 214 66 250 76 256 118z', SNOW) + D('M4 118Q20 60 70 50 40 80 44 118zM150 24q44 30 30 94h76q-6-42-42-52-10-42-64-42z', SNOWD)),
      paint(70, 90, L('M26 88L22 34M46 88L50 34', '#d8443f', 11) + L('M22 38v-10M50 38v-10', '#fff', 11) + D('M14 28q0-14 10-16 8 4 6 16zM42 28q0-14 10-16 8 4 6 16z', INK)),
      paint(330, 170, [0, 1, 2].map(function (i) { return G('translate(' + (56 + i * 108) + ' 168)', E(0, -46, 32, 46, '#2b2748') + E(3, -40, 21, 36, '#fff') + C(-9, -78, 4, '#fff') + C(9, -78, 4, '#fff') + C(-8, -78, 2, INK) + C(10, -78, 2, INK) + D('M-5-70h11l-5 9z', '#f2a03d') + L('M28-56L40-92', '#2b2748', 10) + '<rect x="4" y="-156" width="66" height="62" rx="6" fill="#fff4df"/><text x="37" y="-111" font-size="' + (i > 1 ? 38 : 46) + '" font-weight="900" font-family="sans-serif" text-anchor="middle" fill="#d8443f">' + ['10', '10', pick(['9½', '3', '11'])][i] + '</text>'); }).join(''))
    ]).then(function (p) {
      var gun = put(layers.front, 22), Y = 852, bx = 250, by = Y - 128, ex = 1240, heap = put(layers.front, 21), T0 = 15500, F = 1900, A = 4300;
      hang(gun, p[0], 0, 0, 84, 146); hang(heap, p[2], 0, 0, 130, 118);
      go(gun, [{ transform: T(-220, Y) }, { transform: T(180, Y), offset: .13, easing: 'linear' }, { transform: T(180, Y, 0, 1), offset: A / T0, easing: 'linear' }, { transform: T(140, Y, -4, .94, 1.080), offset: A / T0 + .01, easing: 'ease-out' }, { transform: T(180, Y, 0, 1), offset: A / T0 + .05 }, { transform: T(180, Y, 0, 1), offset: .86 }, { transform: T(-240, Y) }], T0);
      go(heap, [{ transform: T(ex, Y + 4, 0, 0), easing: 'cubic-bezier(.3,1.5,.5,1)' }, { transform: T(ex, Y + 4, 0, 1), offset: .08 }, { transform: T(ex, Y + 4, 0, 1), offset: .92 }, { transform: T(ex, Y + 4, 0, 1, 0) }], T0);
      later(1900, function () { say(layers.front, 330, 690, 'Three… two… is this safe?', 2200); });
      later(A, function () {
        sfx('whoosh'); glitter(layers.front, bx, by, 12, 150, ['#fff', '#cfcbe6', GOLD, '#ff9d3a']); thump(7);
        var x = put(layers.front, 40), y = document.createElement('div'); y.className = 'cw-go'; x.appendChild(y); var e = hang(y, p[1], 0, 0, 60, 45);
        go(x, [{ transform: 'translateX(' + bx + 'px)' }, { transform: 'translateX(' + ex + 'px)' }], F, { easing: 'linear' });
        go(y, [{ transform: 'translateY(' + by + 'px)', easing: 'cubic-bezier(.2,.6,.5,1)' }, { transform: 'translateY(330px)', offset: .46, easing: 'cubic-bezier(.5,0,.8,.45)' }, { transform: 'translateY(' + (Y - 70) + 'px)' }], F);
        go(e, [{ transform: 'rotate(-40deg)' }, { transform: 'rotate(800deg)' }], F, { easing: 'linear' }).onfinish = function () {
          x.remove(); glitter(layers.front, ex, Y - 90, 14, 190, ['#fff', '#e6e7f8']); thump(9); if (window.Crowd) Crowd.cheer();
          var g = put(layers.front, 20); hang(g, p[3], 0, 0, 36, 90); g.style.transform = T(ex + 6, Y - 84); go(g.firstChild, [{ transform: 'rotate(-13deg)' }, { transform: 'rotate(13deg)' }], 170, { iterations: 34, direction: 'alternate', easing: IO }); later(7300, function () { g.remove(); });
        };
      });
      later(A + F + 700, function () { var j = put(layers.front, 23); hang(j, p[4], 0, 0, 165, 168); go(j, [{ transform: T(790, Y + 230), opacity: 1, easing: 'cubic-bezier(.3,1.4,.5,1)' }, { transform: T(790, Y), offset: .1, easing: 'linear' }, { transform: T(790, Y), offset: .92, opacity: 1 }, { transform: T(790, Y + 60), opacity: 0 }], 6400); });
      later(A + F + 1500, function () { say(layers.front, ex, 690, pick(['Mmmf! (Nailed it.)', 'Mmmf? (Is it still there?)', 'Mmf mmf! (Again! Again!)']), 3200); });
      return T0 + 200;
    });
  }

  /* ---------- a blizzard (somebody shook the globe) ---------- */
  function blizzard() {
    return paint(960, 540, function () { var s = '', i, r; for (i = 0; i < 80; i++) { r = rand(2, 9); s += C(rand(0, 960).toFixed(0), rand(0, 540).toFixed(0), r.toFixed(1), '#fff', (.95 - r * .05).toFixed(2)); } return s; }(), tv ? .6 : 1).then(function (c) {
      c.style.width = '2500px'; c.style.height = '1400px'; var d = twin(c), T0 = 5200; d.style.width = '2500px'; d.style.height = '1400px';
      [c, d].forEach(function (e, i) { var h = put(layers.front, 45 + i); h.appendChild(e); go(h, [{ transform: T(200, -1420), opacity: 1 }, { transform: T(-600, 1100), opacity: .9 }], 1500 + i * 500, { iterations: i ? 2 : 3, easing: 'linear', delay: i * 350 }); });
      sfx('whoosh'); (ctx().houses || []).forEach(function (h, i) { go(h.el, [{ transform: 'rotate(0)' }, { transform: 'rotate(-3deg)' }, { transform: 'rotate(1.5deg)' }, { transform: 'rotate(-2deg)' }, { transform: 'rotate(0)' }], 3600, { delay: i * 60, easing: IO, fill: 'none' }); });
      return T0;
    });
  }

  var ACT = { whale: whale, giant: giant, parade: parade, sleigh: sleigh, names: names, meteors: meteors, dance: dance, nessie: nessie, balloons: balloons, cannon: cannon, blizzard: blizzard };
  var POOL = ['whale', 'sleigh', 'giant', 'names', 'cannon', 'parade', 'nessie', 'dance', 'balloons', 'meteors'], LIGHT = ['meteors', 'balloons', 'nessie', 'cannon'];

  /* ---------- one at a time ---------- */
  function clear() {
    run++; timers.forEach(clearTimeout); timers = []; on = '';
    kids.forEach(function (d) { if (d._b && !d._b.gone) d._b.end(); (d.getAnimations ? d.getAnimations({ subtree: true }) : []).forEach(function (a) { a.onfinish = null; a.cancel(); }); d.remove(); }); kids = [];
    pics.forEach(function (c) { c.width = c.height = 0; }); pics = []; // (gives the memory back straight away)
  }
  function play(name) {
    if (dead || !layers || scene !== 'lobby' || !ACT[name]) return false;
    if (on) { if (on !== name && queue.indexOf(name) < 0 && queue.length < 2) queue.push(name); return true; }
    clear(); on = name; var me = run, i = bag.indexOf(name); if (i >= 0) bag.splice(i, 1);
    var fail = setTimeout(function () { if (me === run) clear(); }, 60000);
    ACT[name]().then(function (ms) { if (me !== run) return clearTimeout(fail); later(ms, function () { clearTimeout(fail); clear(); plan(queue.length ? 1500 : 0); }); }, function (e) { clearTimeout(fail); if (window.console) console.warn('magic', name, e); if (me === run) { clear(); plan(); } });
    return true;
  }
  function plan(ms) {
    clearTimeout(timer); if (scene !== 'lobby' || dead) return;
    timer = setTimeout(function () {
      if (on) return;
      if (document.hidden || ctx().busy || performance.now() < quietTill) return plan(4000);
      if (!queue.length && !level) { play(pick(LIGHT)); return; }
      if (!bag.length) bag = mix(POOL); play(queue.shift() || bag.pop());
      if (!on) plan();
    }, ms || rand(38000, 65000));
  }
  return {
    init: function (l, o) {
      /* a box of our own in each layer, so what's in front of what is settled there: in the sky it's behind the title, on the street it's in front of the villagers */
      layers = {}; for (var n in l) { var d = document.createElement('div'); d.className = 'cw-go'; d.style.zIndex = { front: 1500, back: 1 }[n] || 0; l[n].appendChild(d); layers[n] = d; }
      tv = !!o.tv; ctx = o.ctx || ctx; dead = !Element.prototype.animate || !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); },
    scene: function (n) { if (n === scene) return; clear(); queue = []; clearTimeout(timer); scene = n; if (n === 'lobby') plan(rand(16000, 24000)); },
    limit: function (n) { level = n; },
    play: play, treat: function () { if (!level) return play(pick(LIGHT)); if (!bag.length) bag = mix(POOL); return play(bag[bag.length - 1]); }, clear: function () { clear(); plan(); }, on: function () { return on; }, boogie: function (el) { boogie(el, 380, 10, Math.random() * 2 | 0); }, glitter: function (x, y, n, far, cols) { if (!dead && scene === 'lobby' && kids.length < 60) glitter(layers.front, x, y, n, far, cols); },
    hush: function (ms) { quietTill = performance.now() + ms; }, names: Object.keys(ACT)
  };
})();
