// Fire TV edition: drive the TV screen with the Fire TV remote.
// Arrows move a highlight between buttons, OK selects. The app sends the other buttons via FireTVKey().
(function () {
  var native = window.FireTV || null;
  var body = document.body;
  body.classList.add('tv');
  var controls = document.getElementById('controls');
  var fs = controls && controls.querySelector('[data-act="fullscreen"]');
  if (fs) fs.remove();

  var start = document.getElementById('start');
  if (start) {
    var p = start.querySelector('p');
    if (p) p.textContent = 'Press OK on the remote to begin';
    setTimeout(function () { var b = start.querySelector('button'); if (b && document.body.contains(b)) focusEl(b); }, 300);
  }

  var hint = document.createElement('div');
  hint.className = 'tv-hint';
  hint.innerHTML = '<b>Remote:</b> ☰ settings · ⏯ pause · ⏩ next · ⏪ music on/off · arrows + OK to pick';
  body.appendChild(hint);

  // ---------------------------------------------------------------- what can be focused
  var SEL = 'button, a[href], input, select, textarea, summary, label.switch, label.pack, [tabindex]';
  var MEMORY_ATTRS = ['data-k', 'data-pack', 'data-tab', 'data-act', 'data-theme-pick', 'data-del-pack', 'data-start', 'data-again', 'data-open-settings', 'data-card', 'data-mp', 'data-mp-all', 'data-mp-count', 'data-mp-go', 'data-mp-close'];

  function isVisible(el) {
    if (el.disabled) return false;
    if (el.matches('.switch input, .pack input, input[type=file], [hidden]')) return false; // reached through their label
    if (el.closest('.hidden, .controls.idle, [hidden]')) return false;
    if (el.matches('#village .card') && !el.closest('.s-lobby')) return false; // the village's own buttons wait off-screen during a game
    if (el.matches('#village [data-again]') && !el.closest('.s-final')) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    var cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }
  function layer() {
    return document.querySelector('.settings-modal') || (document.getElementById('start')) || document;
  }
  function candidates() {
    return Array.prototype.filter.call(layer().querySelectorAll(SEL), isVisible);
  }
  function current() {
    var el = document.activeElement;
    if (!el || el === body || el === document.documentElement) return null;
    if (!layer().contains(el) || !isVisible(el)) return null;
    return el;
  }
  function focusEl(el, quiet) {
    if (!el) return;
    if (!el.matches('button, a, input, select, textarea, summary') && !el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
    if (el.closest('#village')) return; // the village always fits the screen; scrolling to a button would push the whole street upwards
    if (!quiet || !inView(el)) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function inView(el) {
    var r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight;
  }
  function defaultTarget(list) {
    var pick = function (sel) { for (var i = 0; i < list.length; i++) if (list[i].matches(sel)) return list[i]; return null; };
    return pick('.start-overlay button') || pick('.settings-modal .tab.active') || pick('#village .card.on') || pick('[data-start]') || pick('[data-again]') ||
      pick('.controls [data-act="next"]') || list[0];
  }

  // Remember what was focused so it can be found again after the screen redraws.
  var memory = null;
  function remember(el) {
    if (!el) return null;
    var t = el.matches('label') ? el.querySelector('input') || el : el;
    for (var i = 0; i < MEMORY_ATTRS.length; i++) {
      var a = MEMORY_ATTRS[i];
      if (t.hasAttribute(a)) return { sel: '[' + a + '="' + String(t.getAttribute(a)).replace(/["\\]/g, '\\$&') + '"]', label: t !== el };
    }
    return null;
  }
  document.addEventListener('focusin', function (e) {
    var old = document.querySelector('.tv-focus');
    if (old) old.classList.remove('tv-focus');
    if (e.target !== body) { e.target.classList.add('tv-focus'); memory = remember(e.target) || memory; }
  });
  document.addEventListener('focusout', function (e) { e.target.classList && e.target.classList.remove('tv-focus'); });
  var lastLayer = null;
  new MutationObserver(function () {
    var hintEl = document.querySelector('.start-row .hint');
    if (hintEl && !hintEl.dataset.tv) { hintEl.dataset.tv = '1'; hintEl.innerHTML = 'or press <kbd>⏩</kbd> on the remote'; }
    var pause = document.querySelector('.paused kbd, .pause kbd, [class*="pause"] kbd');
    if (pause && !pause.dataset.tv) { pause.dataset.tv = '1'; pause.parentNode.innerHTML = 'Press <kbd data-tv="1">⏯</kbd> on the remote to carry on'; }
    // A menu just opened (or closed): put the highlight in it.
    var l = layer();
    if (l !== lastLayer) {
      var opened = l !== document && lastLayer !== null;
      lastLayer = l;
      if (opened && lastKeyAt) { focusEl(defaultTarget(candidates())); return; }
      if (l === document && lastKeyAt && !current()) { // a menu closed: back to the village card it came from
        var card = document.querySelector('#village .card.on');
        if (card && isVisible(card)) { focusEl(card); return; }
      }
    }
    var again = l === document && document.querySelector('#village .s-final.won [data-again]');
    if (again && !current() && isVisible(again)) { focusEl(again); return; } // the winner is out: OK goes back to the village
    if (current() || !memory || !lastKeyAt || Date.now() - lastKeyAt > 15000) return;
    var t = layer().querySelector(memory.sel);
    if (t && memory.label) t = t.closest('label');
    if (t && isVisible(t)) focusEl(t, true);
  }).observe(body, { childList: true, subtree: true });

  // ---------------------------------------------------------------- moving around
  // Up and down go to the nearest row, even when it starts further along (a wide box beside its label), then to the nearest thing in that row.
  function sideways(a, b, overlap, off) {
    return overlap ? 0 : Math.max(b.left - a.right, a.left - b.right, 0) + Math.abs(off) * 0.02;
  }
  function move(dir) {
    var list = candidates();
    if (!list.length) return;
    var cur = current();
    if (!cur) { focusEl(defaultTarget(list)); return; }
    var a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    var best = null, bestScore = Infinity;
    list.forEach(function (el) {
      if (el === cur || el.contains(cur) || cur.contains(el)) return;
      var b = el.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
      var overlapV = b.top < a.bottom - 2 && b.bottom > a.top + 2, overlapH = b.left < a.right - 2 && b.right > a.left + 2;
      if ((dir === 'up' || dir === 'down') && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.height, b.height) / 2) return; // it's beside this one, not above or below
      var main, cross;
      if (dir === 'right') { if (bx <= ax + 2) return; main = Math.max(0, b.left - a.right) + (bx - ax) * 0.1; cross = overlapV ? 0 : Math.abs(by - ay); }
      else if (dir === 'left') { if (bx >= ax - 2) return; main = Math.max(0, a.left - b.right) + (ax - bx) * 0.1; cross = overlapV ? 0 : Math.abs(by - ay); }
      else if (dir === 'down') { if (by <= ay + 2) return; main = Math.max(0, b.top - a.bottom) + (by - ay) * 0.1; cross = sideways(a, b, overlapH, bx - ax); }
      else { if (by >= ay - 2) return; main = Math.max(0, a.top - b.bottom) + (ay - by) * 0.1; cross = sideways(a, b, overlapH, bx - ax); }
      var score = main + cross * 2;
      if (score < bestScore) { bestScore = score; best = el; }
    });
    if (!best && cur.matches('#village .card') && (dir === 'left' || dir === 'right')) { var row = list.filter(function (el) { return el.matches('#village .card'); }); best = row[dir === 'right' ? 0 : row.length - 1]; } // round the end, as on the laptop
    if (best) focusEl(best);
  }

  var rangeTimer = null;
  function stepRange(el, dir) {
    var step = Number(el.step) || 1, min = Number(el.min), max = Number(el.max);
    var v = Math.min(max, Math.max(min, Math.round((Number(el.value) + dir * step) / step) * step));
    el.value = String(Number(v.toFixed(4)));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    clearTimeout(rangeTimer);
    rangeTimer = setTimeout(function () { el.dispatchEvent(new Event('change', { bubbles: true })); }, 500);
  }

  function wake() {
    window.dispatchEvent(new MouseEvent('mousemove'));
  }

  var DIRS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  var synthetic = false, lastKeyAt = 0;

  window.addEventListener('keydown', function (e) {
    if (synthetic) return;
    lastKeyAt = Date.now();
    wake();
    var el = current();
    var dir = DIRS[e.key];
    if (dir) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if ((dir === 'up' || dir === 'down') && (!el || el.matches('#village .card')) && window.Village && Village.flick && Village.flick(dir === 'up' ? 1 : -1)) return;
      if (el && el.type === 'range' && (dir === 'left' || dir === 'right')) stepRange(el, dir === 'right' ? 1 : -1);
      else move(dir);
      return;
    }
    if (e.key === 'Enter') {
      if (!el) {
        e.preventDefault();
        e.stopImmediatePropagation();
        var t = defaultTarget(candidates()); focusEl(t);
        if (t && !e.repeat && t.matches('.start-overlay button, #village .card, [data-start]')) t.click(); // the first press counts
        return;
      }
      e.stopImmediatePropagation(); // OK selects the highlighted thing, it doesn't also mean "next"
      if (el.matches('label.switch, label.pack')) {
        e.preventDefault();
        var inp = el.querySelector('input');
        if (inp) inp.click();
      } else if (el.matches('input[type=checkbox], input[type=radio]')) {
        e.preventDefault();
        el.click();
      }
      // Buttons, links, drop-downs and text boxes: the browser's own OK handling.
    }
  }, true);

  // ---------------------------------------------------------------- the other remote buttons
  function press(key) {
    synthetic = true;
    try { body.dispatchEvent(new KeyboardEvent('keydown', { key: key, bubbles: true })); } finally { synthetic = false; }
  }

  var lastBack = 0;
  function back() {
    if (window.Settings && Settings.isOpen()) { Settings.close(); return; }
    if (window.MusicPicker && MusicPicker.isOpen()) { MusicPicker.close(); return; }
    var el = current();
    if (el && !el.closest('.start-overlay, #village .card')) { // a village card is always highlighted, so Back there means leave
      el.blur();
      if (controls) controls.classList.add('idle');
      return;
    }
    if (Date.now() - lastBack < 2500) { if (native) native.exit(); return; }
    lastBack = Date.now();
    if (window.Look) Look.toast('Press Back again to close the quiz', 2500);
  }

  window.FireTVKey = function (name) {
    lastKeyAt = Date.now();
    wake();
    var startBtn = document.querySelector('.start-overlay button');
    if (startBtn && name !== 'back') { startBtn.click(); return; }
    if (name === 'menu') { if (window.Settings && Settings.isOpen()) Settings.close(); else press('s'); }
    else if (name === 'playpause') press('p');
    else if (name === 'next') press(' ');
    else if (name === 'rewind') press('m');
    else if (name === 'back') back();
  };
})();
