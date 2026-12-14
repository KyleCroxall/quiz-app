// Occasional cute background critters for the TV page. Emoji + CSS only; see css/critters.css.
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { window.Critters = { play: function () {} }; return; }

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

  window.Critters = { play: play };
  schedule();
})();
