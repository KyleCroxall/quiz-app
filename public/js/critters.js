// Occasional cute background critters for the TV page. Emoji + CSS only; see css/critters.css.
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { window.Critters = { play: function () {}, pop: function () {} }; return; }

  var ALLOWED = ['lobby', 'intro', 'scores', 'final'];
  var DEFS = {
    penguin:  { cls: 'c-penguin',  emoji: '🐧', ms: 11500 },
    snowman:  { cls: 'c-snowman',  emoji: '⛄',       ms: 9500 },
    robin:    { cls: 'c-robin',    emoji: '🐦', ms: 12500 },
    star:     { cls: 'c-star',     emoji: '🌠', ms: 3500 },
    reindeer: { cls: 'c-reindeer', emoji: '🦌', ms: 8500 },
    ginger:   { cls: 'c-ginger',   emoji: '🍪', ms: 7500 },
    present:  { cls: 'c-present',  emoji: '🎁', ms: 8500 }
  };
  var names = Object.keys(DEFS);
  var busy = false, last = '';

  function screenOk() { return ALLOWED.indexOf(document.body.dataset.screen) !== -1; }

  function play(name) {
    var d = DEFS[name];
    if (!d || busy) return false;
    busy = true;
    var el = document.createElement('div');
    el.className = 'critter ' + d.cls;
    el.setAttribute('aria-hidden', 'true');
    var s = document.createElement('span');
    s.textContent = d.emoji;
    el.appendChild(s);
    document.body.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
      busy = false;
    }, d.ms);
    return true;
  }

  function schedule() {
    setTimeout(function () {
      if (!busy && screenOk() && !document.querySelector('.sleigh')) {
        var pick;
        // The lobby's panels fill the screen, so there only the ones that keep to the edges (the rest would cover buttons).
        var pool = document.body.dataset.screen === 'lobby' ? ['star', 'reindeer'] : names;
        do { pick = pool[Math.floor(Math.random() * pool.length)]; } while (pick === last && pool.length > 1);
        last = pick;
        play(pick);
      }
      schedule();
    }, 45000 + Math.random() * 45000);
  }


  // ---- Lobby pop-ups: a character briefly peeks from behind a panel/screen edge, sometimes with a speech bubble.
  // Positioned from the real panel rectangles so they only sit on borders/outside areas.
  function R(sel) { var e = document.querySelector(sel); return e ? e.getBoundingClientRect() : null; }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  var POPS = {
    elf: function (c) { // peeks up from behind the top edge of the Players panel
      var x = c.P.left + c.P.width * (0.55 + Math.random() * 0.3) - c.fs / 2;
      return { dir: 'up', emoji: '🧝', x: x, y: c.P.top - c.fs * 0.7, w: c.fs, h: c.fs * 0.7 };
    },
    santa: function (c) { // head slides in from the right screen edge
      var y = Math.min(c.P.top + c.P.height * 0.8, c.vh - c.fs * 2);
      return { dir: 'side', emoji: '🎅', x: c.vw - c.fs * 0.85, y: y, w: c.fs * 0.85, h: c.fs, bubble: { t: 'Ho ho ho!', x: c.vw - c.fs * 0.85 - c.fs * 3.3, y: y - c.fs * 0.9 } };
    },
    penguin: function (c) { // belly-slides into the bottom-right corner
      return { dir: 'slide', emoji: '🐧', x: c.vw - c.fs * 1.5, y: c.vh - c.fs * 1.1, w: c.fs, h: c.fs };
    },
    snowman: function (c) { // rises from the bottom edge of the screen
      var x = c.P.left + c.P.width * 0.3;
      return { dir: 'up', emoji: '⛄', x: x, y: c.vh - c.fs * 0.85, w: c.fs, h: c.fs * 0.85, bubble: { t: 'Brrr!', x: x + c.fs * 0.9, y: c.vh - c.fs * 1.9 } };
    },
    reindeer: function (c) { // peeks over the top of the join panel, by the QR code
      var x = c.J.right - c.fs * 1.3; // the right-hand end, clear of the title
      return { dir: 'up', emoji: '🦌', x: x, y: c.J.top - c.fs * 0.6 + 4, w: c.fs, h: c.fs * 0.6, bubble: { t: pick(['Join in!', 'Scan me!']), x: x - c.fs * 0.4, y: c.J.top - c.fs * 1.5 } };
    },
    ginger: function (c) { // peeks round the left side of the Players panel
      var y = c.P.top + c.P.height * (0.3 + Math.random() * 0.3);
      return { dir: 'side', emoji: '🍪', x: c.P.left - c.fs * 0.8, y: y, w: c.fs * 0.8, h: c.fs, bubble: Math.random() < 0.5 ? { t: 'Catch me!', x: c.P.left - c.fs * 4.4, y: y - c.fs * 0.9 } : null };
    },
    hamster: function (c) { // pops out of a present on the Players panel edge
      var x = c.P.left + c.P.width * 0.15;
      return { dir: 'up', emoji: '🐹', front: '🎁', x: x, y: c.P.top - c.fs * 0.9, w: c.fs, h: c.fs * 1.1, bubble: { t: 'Surprise!', x: x + c.fs * 1.1, y: c.P.top - c.fs * 1.7 } };
    },
    robin: function (c) { // lands on top of a panel, flies off
      return { dir: 'land', emoji: '🐦', x: c.P.left + c.P.width * 0.7, y: c.P.top - c.fs * 0.75, w: c.fs * 0.6, h: c.fs * 0.6 };
    },
    pudding: function (c) { // bounces up once at the bottom
      return { dir: 'bounce', emoji: '🍮', x: c.vw * 0.45, y: c.vh - c.fs * 0.9, w: c.fs, h: c.fs * 0.9, bubble: Math.random() < 0.5 ? { t: 'Yum!', x: c.vw * 0.45 + c.fs * 1.1, y: c.vh - c.fs * 1.6 } : null };
    }
  };
  var popNames = Object.keys(POPS), lastPop = '';

  function px(n) { return Math.round(n) + 'px'; }
  function pop(name) {
    var f = POPS[name];
    if (!f || busy || document.body.dataset.screen !== 'lobby') return false;
    var P = R('.players-panel'), J = R('.join');
    if (!P || !J || !P.width) return false;
    var vw = window.innerWidth, vh = window.innerHeight;
    var spec = f({ P: P, J: J, S: R('.setup'), vw: vw, vh: vh, fs: vw * 0.05 });
    busy = true;
    var els = [];
    var box = document.createElement('div');
    box.className = 'pop pop-' + spec.dir;
    box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'left:' + px(spec.x) + ';top:' + px(spec.y) + ';width:' + px(spec.w) + ';height:' + px(spec.h);
    var s = document.createElement('span');
    s.textContent = spec.emoji;
    box.appendChild(s);
    if (spec.front) {
      var fr = document.createElement('span');
      fr.className = 'pop-front';
      fr.textContent = spec.front;
      box.appendChild(fr);
    }
    document.body.appendChild(box); els.push(box);
    if (spec.bubble) {
      var b = document.createElement('div');
      b.className = 'pop-bubble';
      b.setAttribute('aria-hidden', 'true');
      b.textContent = spec.bubble.t;
      b.style.left = px(Math.max(8, spec.bubble.x)); b.style.top = px(Math.max(8, spec.bubble.y));
      document.body.appendChild(b); els.push(b);
    }
    setTimeout(function () {
      els.forEach(function (e) { if (e.parentNode) e.parentNode.removeChild(e); });
      busy = false;
    }, 3600);
    return true;
  }

  function schedulePop() {
    setTimeout(function () {
      if (!busy && document.body.dataset.screen === 'lobby' && !document.querySelector('.sleigh, .modal, .overlay')) {
        var n; do { n = pick(popNames); } while (n === lastPop);
        lastPop = n;
        pop(n);
      }
      schedulePop();
    }, 12000 + Math.random() * 13000);
  }

  window.Critters = { play: play, pop: pop };
  schedule();
  schedulePop();
})();
