// Shared look & feel: themes, fonts, snow, fairy lights, scenery and confetti.
window.Look = (() => {
  const THEMES = [
    { id: 'classic', name: 'Classic Christmas', bg: 'linear-gradient(135deg,#7a1420,#2b0609)', accent: '#f6c453' },
    { id: 'snowy', name: 'Snowy Night', bg: 'linear-gradient(135deg,#15315e,#040b1d)', accent: '#bfe6ff' },
    { id: 'forest', name: 'Nordic Forest', bg: 'linear-gradient(135deg,#134d39,#031a12)', accent: '#f2e8cf' },
    { id: 'gingerbread', name: 'Gingerbread', bg: 'linear-gradient(135deg,#7a4528,#2e170b)', accent: '#ffd8a8' },
    { id: 'candy', name: 'Candy Cane', bg: 'linear-gradient(135deg,#fff7f7,#ffb3ba)', accent: '#d90429' },
    { id: 'midnight', name: 'Midnight Gold', bg: 'linear-gradient(135deg,#24164f,#06030f)', accent: '#ffd700' },
  ];
  const HEADING_FONTS = ['Mountains of Christmas', 'Grandstander', 'Emilys Candy', 'Cherry Bomb One', 'Berkshire Swash', 'Lobster', 'Pacifico', 'Fredoka', 'Playfair Display', 'Lexend', 'Atkinson Hyperlegible'];
  const BODY_FONTS = ['Nunito', 'Baloo 2', 'Grandstander', 'Lexend', 'Atkinson Hyperlegible', 'Fredoka', 'Poppins', 'Merriweather', 'Comic Neue', 'Arial'];
  const FALLBACK = { Grandstander: 'cursive', 'Emilys Candy': 'cursive', 'Cherry Bomb One': 'cursive', 'Mountains of Christmas': 'cursive', 'Berkshire Swash': 'cursive', Lobster: 'cursive', Pacifico: 'cursive', Merriweather: 'Georgia, serif', 'Playfair Display': 'Georgia, serif', 'Comic Neue': '"Comic Sans MS", cursive' };
  const fontStack = (f) => `'${f}', ${FALLBACK[f] || 'system-ui, sans-serif'}`;

  // ---------- fonts (Google Fonts, falls back to system fonts when offline)
  const FONT_QUERY = { Grandstander: 'Grandstander:wght@700;900', 'Emilys Candy': 'Emilys+Candy', 'Cherry Bomb One': 'Cherry+Bomb+One', 'Baloo 2': 'Baloo+2:wght@500;700;800', 'Mountains of Christmas': 'Mountains+of+Christmas:wght@400;700', 'Berkshire Swash': 'Berkshire+Swash', Lobster: 'Lobster', Pacifico: 'Pacifico',
    Fredoka: 'Fredoka:wght@400;600;700', 'Playfair Display': 'Playfair+Display:wght@700;900', Nunito: 'Nunito:wght@400;600;800;900', Lexend: 'Lexend:wght@400;600;800',
    'Atkinson Hyperlegible': 'Atkinson+Hyperlegible:wght@400;700', Poppins: 'Poppins:wght@400;600;800', Merriweather: 'Merriweather:wght@400;700;900', 'Comic Neue': 'Comic+Neue:wght@400;700' };
  const fontLoaded = new Set();
  function loadFont(f) { // one <link> per family, only ever added once (used on TV, where loading all 12 is slow)
    if (!FONT_QUERY[f] || fontLoaded.has(f)) return;
    fontLoaded.add(f);
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = `https://fonts.googleapis.com/css2?family=${FONT_QUERY[f]}&display=swap`;
    document.head.appendChild(l);
  }
  if (!(window.QuizEnv && window.QuizEnv.tv)) {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = `https://fonts.googleapis.com/css2?${Object.values(FONT_QUERY).map((f) => 'family=' + f).join('&')}&display=swap`;
    document.head.appendChild(l);
  }

  function apply(look, opts = {}) {
    if (!look) return;
    const b = document.body;
    b.dataset.theme = look.theme || 'classic';
    if (opts.contrast) b.dataset.contrast = opts.contrast; else delete b.dataset.contrast;
    const hf = opts.headingFont || look.headingFont || HEADING_FONTS[0], bf = opts.bodyFont || look.bodyFont || BODY_FONTS[0];
    if (window.QuizEnv && window.QuizEnv.tv) { loadFont(hf); loadFont(bf); }
    b.style.setProperty('--heading-font', fontStack(hf));
    b.style.setProperty('--body-font', fontStack(bf));
    b.style.setProperty('--scale', String(opts.scale ?? 1));
    Snow.enable(opts.snow ?? look.snow !== false);
    Snow.themeChanged();
    Lights.enable(look.lights !== false);
  }

  // Pixel ratio for canvases. Low-power devices (Fire TV) cap it, since a TV page scaled to
  // 1920 wide can otherwise report 2 and draw 4x the pixels the screen shows.
  const ENV = window.QuizEnv || {};
  const dpr = () => Math.min(devicePixelRatio || 1, ENV.maxDpr || 4);

  // ---------- snow
  const Snow = (() => {
    let canvas, ctx, flakes = [], on = false, raf, w, h, density = ENV.snowDensity || 1, rgb = '255,255,255', d = 1, sc = 1;
    function resize() { sc = ENV.snowScale || 1; d = dpr() * sc; canvas.style.width = canvas.style.height = '100%'; w = canvas.width = Math.round(innerWidth * d); h = canvas.height = Math.round(innerHeight * d); ctx.fillStyle = `rgb(${rgb})`; }
    function make(initial) {
      const r = (Math.random() * 2.6 + .8) * d;
      return { x: Math.random() * w, y: initial ? Math.random() * h : -10 * sc, r, vy: (r * .35 + Math.random() * .6 * sc) * (ENV.snowSpeed || 1), phase: Math.random() * 6.28, sway: (Math.random() * .8 + .2) * sc, o: Math.random() * .6 + .35 };
    }
    function recolour() { rgb = getComputedStyle(document.body).getPropertyValue('--snow').trim() || '255,255,255'; }
    let resting = false;
    function frame() {
      // Fire TV: no snow during questions (the stick needs its power for the picture and timer); it carries on after.
      if (ENV.tv && document.body.dataset.screen === 'q') {
        if (!resting) { resting = true; ctx.clearRect(0, 0, w, h); canvas.style.visibility = 'hidden'; }
        raf = requestAnimationFrame(frame);
        return;
      }
      if (resting) { resting = false; canvas.style.visibility = ''; }
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        f.y += f.vy; f.phase += .01; f.x += Math.sin(f.phase) * f.sway;
        if (f.y > h + 10 * sc) Object.assign(f, make(false));
        ctx.globalAlpha = f.o;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, 6.283);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      raf = document.hidden ? 0 : requestAnimationFrame(frame);
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden && on && !raf && ctx) frame(); });
    function enable(v) {
      if (v === on) return;
      on = v;
      if (!canvas) { canvas = document.getElementById('snow'); if (!canvas) return; ctx = canvas.getContext('2d'); addEventListener('resize', resize); }
      if (on) {
        recolour(); resize();
        const n = Math.round((innerWidth * innerHeight) / 9000 * density);
        flakes = Array.from({ length: Math.min(260, n) }, () => make(true));
        canvas.style.display = '';
        cancelAnimationFrame(raf); raf = 0; frame();
      } else { cancelAnimationFrame(raf); raf = 0; canvas.style.display = 'none'; }
    }
    function themeChanged() { if (!ctx) return; recolour(); ctx.fillStyle = `rgb(${rgb})`; }
    return { enable, themeChanged, setDensity: (v) => (density = v) };
  })();

  // ---------- fairy lights garland
  const Lights = (() => {
    let el, on = null;
    const COLORS = ['#ff3b3b', '#ffd23f', '#3bff7a', '#3bb3ff', '#ff6ee7', '#ff9a3b'];
    function build() {
      el = document.querySelector('.lights');
      if (!el) return;
      const n = Math.max(8, Math.round(innerWidth / 70));
      let path = 'M0,8 ';
      const pts = [];
      for (let i = 0; i < n; i++) {
        const x0 = (i / n) * 100, x1 = ((i + 1) / n) * 100, mid = (x0 + x1) / 2;
        path += `Q${mid},44 ${x1},8 `;
        pts.push({ x: mid, y: 26 });
      }
      el.innerHTML = `<svg viewBox="0 0 100 60" preserveAspectRatio="none"><path d="${path}" fill="none" stroke="#1b2a1b" stroke-width="0.35" vector-effect="non-scaling-stroke" style="stroke-width:2.5px"/></svg>` +
        pts.map((p, i) => `<div class="bulb" style="left:${p.x}%;top:${p.y}px;--c:${COLORS[i % COLORS.length]};--delay:${(i * 0.37) % 2.4}s;--d:${2 + (i % 3) * .6}s;--rot:${(i % 2 ? 8 : -8)}deg"></div>`).join('');
    }
    function enable(v) {
      if (on === v) return;
      on = v;
      if (!el) { build(); addEventListener('resize', () => on && build()); }
      if (el) el.style.display = v ? '' : 'none';
    }
    return { enable };
  })();

  // ---------- snowy hills & pine tree silhouette
  function scenery(target) {
    const trees = [];
    for (let i = 0; i < 26; i++) {
      const x = (i / 26) * 1600 + Math.random() * 40, s = 0.55 + Math.random() * 0.4, base = 210 - Math.random() * 30; // kept short enough to fit the strip on a widescreen TV
      trees.push(`<g transform="translate(${x},${base}) scale(${s})"><polygon points="0,-120 -34,-50 -18,-50 -46,0 46,0 18,-50 34,-50" fill="var(--trees)"/><polygon points="0,-120 -14,-92 14,-92" fill="var(--hills)" opacity=".85"/><rect x="-6" y="0" width="12" height="16" fill="var(--trees)"/></g>`);
    }
    target.innerHTML = `<svg viewBox="0 0 1600 300" preserveAspectRatio="xMidYMax slice">
      <path d="M0,210 C200,150 380,190 560,170 C760,145 900,200 1100,175 C1300,150 1450,185 1600,165 L1600,300 L0,300Z" fill="var(--hills)" opacity=".35"/>
      ${trees.join('')}
      <path d="M0,240 C240,205 420,250 640,230 C860,210 1040,255 1260,235 C1420,222 1520,240 1600,232 L1600,300 L0,300Z" fill="var(--hills)"/>
    </svg>`;
  }

  // ---------- confetti
  const Confetti = (() => {
    let canvas, ctx, parts = [], raf = null;
    const COLORS = ['#ff3b3b', '#ffd23f', '#2fd37a', '#3bb3ff', '#ffffff', '#ff7ad9', '#f6c453'];
    function ensure() {
      if (canvas) return;
      canvas = document.getElementById('confetti');
      if (!canvas) { canvas = document.createElement('canvas'); canvas.id = 'confetti'; document.body.appendChild(canvas); }
      ctx = canvas.getContext('2d');
    }
    function burst({ x = .5, y = .4, count = 160, spread = 1, shapes = ['rect', 'circle', 'star'] } = {}) {
      ensure();
      const D = dpr() * (ENV.tv ? .6 : 1), w = Math.round(innerWidth * D), h = Math.round(innerHeight * D);
      canvas.style.display = '';
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      count = Math.round(count * (ENV.confettiAmount || 1));
      const cx = x * canvas.width, cy = y * canvas.height;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, v = (Math.random() * 14 + 6) * D * spread;
        parts.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 8 * D, r: (Math.random() * 6 + 4) * D, g: .35 * D,
          c: COLORS[i % COLORS.length], rot: Math.random() * 6, vr: (Math.random() - .5) * .3, life: 1, shape: shapes[i % shapes.length] });
      }
      if (!raf) loop();
    }
    function star(ctx, r) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * .45 : r; const a = (i * Math.PI) / 5; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
    }
    function loop() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      parts = parts.filter((p) => p.life > 0 && p.y < canvas.height + 50);
      for (const p of parts) {
        p.vy += p.g; p.vx *= .985; p.vy *= .985; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= .004;
        const co = Math.cos(p.rot), si = Math.sin(p.rot);
        ctx.setTransform(co, si, -si, co, p.x, p.y); ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillStyle = p.c;
        if (p.shape === 'circle') { ctx.beginPath(); ctx.arc(0, 0, p.r / 2, 0, 6.28); ctx.fill(); }
        else if (p.shape === 'star') star(ctx, p.r * .7);
        else ctx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      raf = parts.length ? requestAnimationFrame(loop) : (canvas.style.display = 'none', null);
    }
    return { burst };
  })();

  function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function toast(msg, ms = 2500) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), ms);
  }

  const AVATARS = ['🎅', '🤶', '🦌', '⛄', '🎄', '🧝', '🍪', '🔔', '🎁', '❄️', '🐧', '🧸', '🍫', '🌟', '🕯️', '🧦', '🐻‍❄️', '🦊', '🥧', '🎶', '🐶', '🐱', '🦉', '👼'];

  return { THEMES, HEADING_FONTS, BODY_FONTS, apply, Snow, Lights, Confetti, scenery, esc, toast, AVATARS, fontStack };
})();
