// Phone admin page: a simple password, then the same settings screen as the TV.
// During a game the server refuses changes to the questions; the look and music can change any time.
(() => {
  const $ = (id) => document.getElementById(id);
  const KEY = 'quiz.adminPassword';
  const socket = io();
  let password = sessionStorage.getItem(KEY) || '';
  let unlocked = false, state = null;

  // Bits of the TV the settings screen calls: reset scores and "Test" the voice (played on this phone).
  window.Host = {
    emit: (e, d) => socket.emit(e, d),
    speak(text) {
      const st = state?.settings || {};
      new Audio(`/api/tts?text=${encodeURIComponent(text)}&voice=${encodeURIComponent(st.voice || '')}&rate=${encodeURIComponent(st.voiceRate || '+0%')}`).play().catch(() => {});
    },
  };

  Settings.init((patch) => socket.emit('host:settings', patch), () => show('closed'), { admin: true });

  function show(which) {
    $('login').classList.toggle('hidden', which !== 'login');
    $('closed').classList.toggle('hidden', which !== 'closed');
    if (which === 'settings') Settings.open(); else Settings.close();
  }

  function login(pw, quiet) {
    socket.emit('admin:login', { password: pw }, (r) => {
      if (r && r.ok) {
        password = pw; sessionStorage.setItem(KEY, pw);
        $('err').textContent = '';
        if (!unlocked) { unlocked = true; show('settings'); }
      } else {
        unlocked = false; sessionStorage.removeItem(KEY);
        show('login');
        if (!quiet) { $('err').textContent = 'That’s not the password 🎅'; $('pw').select(); }
      }
    });
  }

  $('form').onsubmit = (e) => { e.preventDefault(); login($('pw').value, false); };
  $('reopen').onclick = () => show('settings');
  $('lock').onclick = () => { unlocked = false; password = ''; sessionStorage.removeItem(KEY); location.reload(); };

  socket.on('connect', () => {
    $('offline').classList.add('hidden');
    // Log in again after a reconnect (or straight away if this tab already knows the password).
    if (password) login(password, true); else login('', true);
  });
  socket.on('disconnect', () => $('offline').classList.remove('hidden'));
  socket.on('state', (s) => {
    state = s;
    const st = s.settings;
    Look.apply({ theme: st.theme, headingFont: st.headingFont, bodyFont: st.bodyFont, snow: false, lights: false }, { scale: 1 });
    document.body.style.setProperty('--menu-scale', 1);
    Settings.update(s);
  });
})();
