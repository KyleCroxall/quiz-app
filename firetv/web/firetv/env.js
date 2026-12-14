// Fire TV edition: tells the shared TV code what's different when the quiz runs on a Fire TV,
// adds the "App & updates" settings tab, and routes the backup voice through the Fire TV's own speech engine.
(function () {
  var native = window.FireTV || null; // Android bridge, only present inside the Fire TV app
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var status = null, pollTimer = null;

  function importUrl(state) {
    return state && state.joinUrl ? state.joinUrl.replace(/\/play$/, '/import') : '';
  }

  function statusHtml(s) {
    if (!s) return 'Checking…';
    if (s.error) return '⚠️ ' + esc(s.error);
    if (s.installing) return '📦 Installing version ' + esc(s.latest) + '… follow the prompts on screen.';
    if (s.downloading) return '⬇️ Downloading version ' + esc(s.latest) + '… ' + Math.round((s.progress || 0) * 100) + '%';
    if (s.checking) return '🔍 Looking for updates…';
    if (s.available) return '🎁 Version <b>' + esc(s.latest) + '</b> is available!' + (s.notes ? '<div style="opacity:.8;margin-top:.4rem;white-space:pre-line">' + esc(s.notes) + '</div>' : '');
    if (s.message) return esc(s.message);
    if (s.latest) return '✅ You’re up to date.';
    return 'Press “Check for updates” to look for a newer version.';
  }

  function paint() {
    var box = document.getElementById('app-status');
    if (!box) { stopPolling(); return; }
    box.innerHTML = statusHtml(status);
    var ver = document.getElementById('app-ver');
    if (ver && status) ver.textContent = status.version;
    var up = document.getElementById('app-update');
    if (up) up.classList.toggle('hidden', !(status && status.available && !status.downloading && !status.installing));
  }

  function refresh() {
    return fetch('/api/app').then(function (r) { return r.json(); }).then(function (s) { status = s; paint(); return s; }).catch(function () {});
  }
  function startPolling() { stopPolling(); refresh(); pollTimer = setInterval(refresh, 1000); }
  function stopPolling() { if (pollTimer) clearInterval(pollTimer); pollTimer = null; }

  window.QuizEnv = {
    device: 'Fire TV',
    tv: true,
    // Performance: the Fire TV's processor is far weaker than a laptop's.
    maxDpr: 1,             // draw snow/confetti at TV resolution, not 2x
    snowScale: 0.5,        // snow canvas at half resolution, stretched by CSS
    snowDensity: 0.45,     // fewer flakes
    snowSpeed: 1.6,        // the stick renders ~30fps, so flakes move further per frame
    confettiAmount: 0.5,
    audioLatency: 'playback', // larger audio buffer: no crackles when the screen is busy
    reverbSeconds: 1.6,    // shorter, mono echo for the music
    musicAhead: 3,         // schedule music further ahead
    liteSynth: true,       // fewer oscillators per note
    musicHelp: 'Music only plays on the TV.',
    connectHelp: 'Phones must be on the same Wi-Fi as the Fire TV.',
    shortcutsLabel: 'Remote control',
    shortcuts: '<b>Arrows + OK</b> move and select &nbsp; <b>☰</b> settings &nbsp; <b>⏯</b> pause &nbsp; <b>⏩</b> next &nbsp; <b>⏪</b> music on/off &nbsp; <b>↩</b> back',
    importHint: function (state) {
      var url = importUrl(state);
      return '<div class="field" style="margin-top:1rem"><label>Add your own packs</label><div>On a phone or computer on the same Wi-Fi, open<br><b style="font-size:1.3rem">' +
        esc(url) + '</b><br>and pick a JSON or CSV file. It appears here straight away.</div></div>';
    },
    tabs: location.pathname === '/host' ? [['app', '📲 App & updates']] : [],
    renderTab: function (id, state) {
      if (id !== 'app') return '';
      return '<div class="field"><label>Version</label><div id="app-ver">' + esc(status ? status.version : '…') + '</div></div>' +
        '<div class="field"><label>Updates</label><div><div id="app-status">' + statusHtml(status) + '</div>' +
        '<div class="row" style="margin-top:.8rem"><button class="btn ghost" data-act="app-check">🔄 Check for updates</button>' +
        '<button class="btn hidden" id="app-update" data-act="app-update">⬇️ Install update</button></div></div>' +
        '<small>Updates download straight to the Fire TV. Installing takes about a minute and the quiz reopens afterwards' +
        (status && status.repo ? ' (from github.com/' + esc(status.repo) + ')' : '') + '.</small></div>' +
        '<div class="field"><label>Question packs</label><div>Import packs from a phone or computer at <b>' + esc(importUrl(state)) + '</b></div></div>';
    },
    afterRender: function (tab) {
      if (tab === 'app') startPolling(); else stopPolling();
    },
    onAct: function (act) {
      if (act === 'app-check') fetch('/api/app/check', { method: 'POST' }).then(refresh);
      if (act === 'app-update') fetch('/api/app/update', { method: 'POST' }).then(refresh);
    },
  };

  // Look for an update shortly after starting, and mention it on screen if there is one.
  if (native) {
    setTimeout(function () {
      fetch('/api/app/check', { method: 'POST' }).catch(function () {});
      var tries = 0;
      var t = setInterval(function () {
        refresh().then(function (s) {
          if (++tries > 20 || (s && !s.checking)) clearInterval(t);
          if (s && !s.checking && s.available && window.Look) Look.toast('🎁 Update ' + s.latest + ' available – press ☰ then “App & updates”', 9000);
        });
      }, 1500);
    }, 5000);
  }

  // Backup voice: if the neural voice can't be reached, use the Fire TV's own speech engine.
  if (native && native.speak) {
    var pending = {}, n = 0;
    window.__nativeTtsDone = function (id) {
      var u = pending[id];
      delete pending[id];
      if (u && u.onend) u.onend();
    };
    var synth = {
      getVoices: function () { return []; },
      speak: function (u) {
        var id = 'u' + (++n);
        pending[id] = u;
        if (!native.speak(String(u.text || ''), Number(u.rate) || 1, id)) { delete pending[id]; if (u.onerror) u.onerror(); }
      },
      cancel: function () {
        var all = pending;
        pending = {};
        native.stopSpeaking();
        for (var k in all) if (all[k].onend) all[k].onend();
      },
    };
    try { Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true }); } catch (e) {}
    window.SpeechSynthesisUtterance = function (text) { this.text = text; this.rate = 1; this.voice = null; };
  }
})();
