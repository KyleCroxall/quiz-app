// The Christmas village: another way for the TV to look (Settings > Look > TV design).
// Everyone who joins gets a house. The scenery is painted once onto canvases; after that only transforms and fades move,
// which is what keeps it smooth on a Fire TV stick. Everything is drawn on a 1920x1080 stage, scaled to fit the screen.
window.Village = (() => {
  const { esc } = Look;
  const TV = document.body.classList.contains('tv');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let root, tv, api, S = null, active = false, sel = 0, screenName = '', timers = [];
  const $ = (s) => root.querySelector(s);
  const later = (f, ms) => { const t = setTimeout(f, ms); timers.push(t); return t; };
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
  const nf = (n) => Math.round(n).toLocaleString('en-GB');

  const CAP = 'M4 30C2 12 28 6 60 10 100 0 140 8 180 6s90-6 130 4c30-2 46 8 44 22-4 12-18 8-24 4-8 10-24 8-30 0-10 6-22 6-30 0-12 12-30 10-36-2-20 6-40 4-54 0-10 10-26 8-32 0-14 6-30 4-40 0-8 12-28 10-34 0-12 6-24 6-30 0-8 8-20 6-24-4z';
  const cap = (cls = 'cap') => `<svg class="${cls}" viewBox="0 0 358 44" preserveAspectRatio="none"><path fill="#eef0fb" d="${CAP}"/></svg>`;
  const HTML = `<div id="fit"><div id="tv">
 <canvas id="skyDusk" class="layer" data-w="1920" data-h="1080" data-q=".5" data-lq=".75"></canvas>
 <canvas id="skyNight" class="layer" data-w="1920" data-h="1080" data-q=".5" data-lq=".75"></canvas>
 <canvas id="aurora" class="layer" data-w="2080" data-h="560" data-q=".25" data-lq=".25"></canvas>
 <div id="santa"></div><div id="fw"></div><div id="folkSky" class="folk"></div>
 <div id="far" class="layer pan"><canvas class="day" data-w="2200" data-y="310" data-h="840" data-q=".6"></canvas><canvas class="night" data-w="2200" data-y="310" data-h="840" data-q=".6"></canvas><div id="crowdFar" class="folk"></div></div>
 <div id="mid" class="layer pan"><div id="mist"></div><div id="midBack" class="folk"></div><canvas class="day" data-w="2200" data-y="470" data-h="840" data-q=".75"></canvas><canvas class="night" data-w="2200" data-y="470" data-h="840" data-q=".75"></canvas><div id="midLife" class="folk"></div></div>
 <div id="folkBack" class="folk pan"></div>
 <div id="glory"></div>
 <canvas id="ground" class="layer pan" data-w="1920" data-y="700" data-h="1200" data-q=".5"></canvas>
 <div id="street" class="layer pan"><div id="crowdBack" class="folk"></div><div id="swag"></div><div id="pools"></div><div id="tree"></div><div id="stalls"></div><div id="houses"></div><div id="crowdDoor" class="folk"></div><div id="gifts"></div><div id="hush"></div><div id="lamps"></div><div id="things"></div><div id="spark"></div></div>
 <div id="place" class="pan"></div>
 <div id="dest" class="pan"><h2></h2><div id="bill"><div class="leg" style="left:150px"></div><div class="leg" style="right:150px"></div><div class="pic"></div>${cap()}</div><p></p></div>
 <div id="count"><small>Starting in</small><b></b></div>
 <div id="board" class="pan"><div class="post" style="left:44px"></div><div class="post" style="right:44px"></div>
  <div class="face">${cap()}<b>Scan to move in</b><div id="qr"><img alt="QR code"><span aria-hidden="true">🎅</span></div><div class="url"></div><div class="wifi"></div></div><div id="pop"><i></i><i></i><span>Population <b>0</b></span></div></div>
 <div id="crowd" class="folk"></div><div id="warm"></div>
 <div id="town" class="folk"></div>
 <div id="folkFront" class="folk"></div>
 <div class="fall snow"><div id="s2" style="--dx:-110px;animation-duration:14s"></div></div>
 ${TV ? '' : '<div class="fall snow"><div id="s1" style="--dx:-60px;animation-duration:26s"></div></div>'}
 <div class="fall rain"><div id="r1" style="--dx:-120px;animation-duration:1.5s"></div></div>
 <div id="race"><h2></h2><div id="lanes"></div><div id="restline"></div></div>
 <div id="fin"><h2></h2><p></p><div class="plaque" id="pl2"></div><div class="plaque" id="pl3"></div><div id="aw"></div><div id="finfoot"><span></span><button data-again tabindex="0">Back to the village</button></div></div>
 <div id="ui"><h1></h1><div id="wx"></div><div id="champ"></div></div>
 <div id="row"><div id="quiet"><b>The village is quiet. Scan the code to move in!</b></div><div id="cards"></div><div id="meter">✨ Christmas magic ✨<div><i></i></div></div><div id="foot"><span id="info"></span></div></div>
</div></div>`;

  // ---------------------------------------------------------------- painting (once)
  // Each canvas only covers the part that has something on it (y to h): on a TV stick, see-through pixels cost as much as painted ones.
  const C = (id) => {
    const e = $(id) || days[id], w = +e.dataset.w, y = +e.dataset.y || 0, h = +e.dataset.h - y, q = TV ? +e.dataset.q : +e.dataset.lq || 1;
    e.width = w * q; e.height = h * q; e.style.width = w + 'px'; e.style.height = h + 'px'; e.style.top = y + 'px';
    const c = e.getContext('2d', { alpha: !id.startsWith('#sky') }); c.scale(q, q); c.translate(0, -y); return c;
  };
  // After dark only the night pictures are kept: half the memory.
  let baked = false; const days = {}; // (kept, empty, in case the pictures ever have to be painted again)
  const late = () => { const h = new Date().getHours(); return h >= 18 || h < 7; };
  function bake() { baked = true; $('#skyDusk').width = 0; root.classList.add('baked'); ['#far', '#mid'].forEach((id) => { const c = $(id + ' .day'); if (c) { days[id + ' .day'] = c; c.width = 0; c.remove(); } }); }
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, R = (a, b) => a + rnd() * (b - a);
function paintSky(id,stops,stars,peaks){const c=C(id),g=c.createLinearGradient(0,0,0,800);stops.forEach(([p,k])=>g.addColorStop(p,k));c.fillStyle=g;c.fillRect(0,0,1920,1080);
 for(let i=0;i<stars;i++){const y=Math.pow(rnd(),1.7)*520;c.globalAlpha=R(.35,1)*(1-y/620);c.fillStyle='#fff3d9';c.beginPath();c.arc(R(0,1920),y,R(.8,2.4),0,7);c.fill()}c.globalAlpha=1;
 if(id==='#skyNight'){c.fillStyle='rgba(11,16,56,.34)';c.fillRect(0,0,1920,1080)}
 const m=c.createRadialGradient(1270,170,40,1270,170,240);m.addColorStop(0,'rgba(255,238,200,.42)');m.addColorStop(1,'rgba(255,238,200,0)');c.fillStyle=m;c.fillRect(1000,0,540,430);
 c.fillStyle='#fff0cd';c.beginPath();c.arc(1270,170,56,0,7);c.fill();c.fillStyle='rgba(222,190,160,.45)';[[1250,155,13],[1288,188,9],[1282,146,6]].forEach(q=>{c.beginPath();c.arc(...q,0,7);c.fill()});mountains(c,...peaks)}
const pine=(c,x,y,h,col,snow)=>{for(let i=0;i<4;i++){const t=y-h+h*.2*i,w=h*(.1+.075*i),b=t+h*.36;c.fillStyle=col;c.beginPath();c.moveTo(x,t);c.quadraticCurveTo(x+w*.35,b-h*.1,x+w,b);c.quadraticCurveTo(x,b+h*.05,x-w,b);c.quadraticCurveTo(x-w*.35,b-h*.1,x,t);c.fill();
 if(snow){c.fillStyle=snow;c.beginPath();c.moveTo(x,t);c.quadraticCurveTo(x+w*.3,t+h*.13,x+w*.62,t+h*.22);c.quadraticCurveTo(x+w*.1,t+h*.17,x-w*.12,t+h*.24);c.quadraticCurveTo(x-w*.2,t+h*.14,x,t);c.fill()}}};
const hill=(f)=>(c,col0,col1,top)=>{const g=c.createLinearGradient(0,top,0,1080);g.addColorStop(0,col0);g.addColorStop(1,col1);c.fillStyle=g;c.beginPath();c.moveTo(0,1080);for(let x=0;x<=2200;x+=10)c.lineTo(x,f(x));c.lineTo(2200,1080);c.fill()};
const tile=(w,h,d)=>{const k=document.createElement('canvas');k.width=w;k.height=h;d(k.getContext('2d'));return`url(${k.toDataURL()})`};
  function paintRain() { $('#r1').style.background=tile(440,1080,c=>{c.strokeStyle='#cfd8ff';c.lineWidth=2;for(let i=0;i<60;i++){c.globalAlpha=R(.2,.5);const x=R(8,430),y=R(0,1030);c.beginPath();c.moveTo(x,y);c.lineTo(x-5,y+45);c.stroke()}}); }
  // ---- the lie of the land. Everything that stands on it or runs along it (village-land.js, the train in village-crowd.js) uses the same lines.
  const bump = (x, m, w) => Math.exp(-(((x - m) / w) ** 2));
  const LAND = {
    ridge: (x) => 474 + Math.sin(x / 170 + 1) * 34 + Math.sin(x / 61) * 13 + Math.sin(x / 420) * 46 - 96 * bump(x, 1335, 150),
    hill: (x) => railY(x) + 13 + Math.sin(x / 170) * 4 + 92 * bump(x, 1240, 118), // the railway runs along the top of this one, but for a dip
    mid: (x) => 672 + Math.sin(x / 260 + .6) * 24 + Math.sin(x / 75) * 6,
    toy: (x) => Math.min(686 + Math.sin(x / 260 + .6) * 24 + Math.sin(x / 75) * 6, 706), // the present train's little line (village-folk.js drives it)
    // The railway is one long, very gentle curve: part of a circle, so a train that turns about its middle is always exactly on the rails.
    rail: { x: 960, y: 508, r: 20000 }, halt: 300, panes: {}, trees: [], smoke: [],
    lift: [[1000, 490], [1318, 382]], // the cable car
    piste: [[1326, 384], [1286, 404], [1312, 424], [1252, 443], [1270, 464], [1200, 484], [1212, 504], [1170, 534]],
  };
  const railY = (x) => { const { x: m, y, r } = LAND.rail; return y + r - Math.sqrt(r * r - (x - m) ** 2); };
  // Lit things are painted with the day, then again (with a glow round them) on top of the night.
  // Short of memory, a browser quietly hands back empty pictures. So look at one spot on each, and if it's bare, paint them all again in a little while (a plain sky and plain snow stand in till then).
  let looking = 0, tries = 0;
  function bare(e) {
    if (!e || !e.width) return false; const k = document.createElement('canvas'); k.width = k.height = 1; const c = k.getContext('2d', { willReadFrequently: true }); if (!c) return true;
    try { c.drawImage(e, e.width / 2, e.height - 6, 2, 2, 0, 0, 1, 1); const p = c.getImageData(0, 0, 1, 1).data; return p[3] < 200 || p[0] + p[1] + p[2] < 3; } catch (x) { return true; }
  }
  function inspect(ms) {
    clearTimeout(looking); looking = setTimeout(() => {
      const bad = ['#skyNight', '#far .night', '#mid .night', '#ground'].concat(baked ? [] : ['#skyDusk', '#far .day', '#mid .day']).some((q) => bare($(q)));
      root.classList.toggle('unpainted', bad); if (!bad) { tries = 0; return; }
      if (++tries > 8) return; const was = baked; LAND.trees = []; LAND.smoke = [];
      try { paint(); } catch (x) { console.warn('village', x); } if (was) bake(); inspect(tries * 2500);
    }, ms);
  }
  let lit = [];
  const glow = (c, x, y, r, col, a) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(.35, `rgba(${col},${a * .42})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
  const pane = (c, x, y, w, h, r = 13, arch) => { lit.push([x, y, w, h, r, arch]); shine(c, x, y, w, h, arch); };
  const shine = (c, x, y, w, h, arch) => { c.fillStyle = '#ffd98a'; c.beginPath(); if (arch) { c.moveTo(x, y + h); c.lineTo(x, y + w / 2); c.quadraticCurveTo(x, y, x + w / 2, y - 1); c.quadraticCurveTo(x + w, y, x + w, y + w / 2); c.lineTo(x + w, y + h); } else c.rect(x, y, w, h); c.fill(); };
  const poly = (c, col, ...p) => { c.fillStyle = col; c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.fill(); };
  const line = (c, col, w, f, a = 0, b = 2200, step = 10) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let x = a; x <= b; x += step) c.lineTo(x, f(x)); c.stroke(); };
  // a cottage, standing on (x, y), s times the size of a small one
  function cottage(c, x, y, s, wall = '#6b5a96', n = 2) {
    const w = 13 * s, h = 13 * s;
    c.fillStyle = '#4b4286'; c.fillRect(x + w * .38, y - h * 2.05, 4 * s, 9 * s); c.fillStyle = '#f1efff'; c.fillRect(x + w * .38 - s * .6, y - h * 2.05 - 1.6 * s, 5.2 * s, 2.4 * s);
    c.fillStyle = wall; c.fillRect(x - w, y - h, w * 2, h); poly(c, wall, [x - w, y - h], [x, y - h * 1.9], [x + w, y - h]);
    c.fillStyle = 'rgba(35,26,72,.22)'; c.fillRect(x, y - h, w, h);
    c.strokeStyle = '#f1efff'; c.lineWidth = 4.4 * s; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(x - w - 3 * s, y - h + 1.5 * s); c.lineTo(x, y - h * 2); c.lineTo(x + w + 3 * s, y - h + 1.5 * s); c.stroke();
    if (n > 1) pane(c, x - 9 * s, y - 9.5 * s, 5 * s, 5.5 * s, 15 * s); pane(c, x + 4 * s, y - 9.5 * s, 5 * s, 5.5 * s, 15 * s); if (n > 2) pane(c, x - 2.2 * s, y - 18.5 * s, 4.4 * s, 4.4 * s, 10 * s);
    c.fillStyle = '#3a2f66'; c.fillRect(x - 2.4 * s, y - 8.5 * s, 4.8 * s, 8.5 * s); c.fillStyle = '#e9e6fb'; c.beginPath(); c.ellipse(x, y + s, w * 1.35, 2.6 * s, 0, 0, 7); c.fill();
  }
  function church(c, x, y) { // tower on the left, so its spire looks out between the rooftops
    const W = '#5a4d8c', S = '#f1efff', D = 'rgba(35,26,72,.24)';
    c.fillStyle = W; c.fillRect(x, y - 92, 34, 94); c.fillStyle = D; c.fillRect(x + 17, y - 92, 17, 94);
    poly(c, '#463b78', [x - 5, y - 90], [x + 17, y - 152], [x + 39, y - 90]); poly(c, S, [x - 5, y - 90], [x + 17, y - 152], [x + 19, y - 140], [x + 6, y - 96], [x + 12, y - 88]);
    c.strokeStyle = '#ffcf6b'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x + 17, y - 152); c.lineTo(x + 17, y - 168); c.moveTo(x + 12, y - 162); c.lineTo(x + 22, y - 162); c.stroke();
    c.fillStyle = W; c.fillRect(x + 34, y - 44, 78, 46); poly(c, W, [x + 34, y - 44], [x + 73, y - 74], [x + 112, y - 44]); c.fillStyle = D; c.fillRect(x + 34, y - 12, 78, 14);
    c.strokeStyle = S; c.lineWidth = 8; c.lineJoin = c.lineCap = 'round'; c.beginPath(); c.moveTo(x + 40, y - 48); c.lineTo(x + 73, y - 74); c.lineTo(x + 116, y - 42); c.stroke();
    c.fillStyle = '#fff4df'; c.beginPath(); c.arc(x + 17, y - 72, 8, 0, 7); c.fill(); c.strokeStyle = '#2b2140'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(x + 17, y - 78); c.lineTo(x + 17, y - 72); c.lineTo(x + 21, y - 70); c.stroke();
    pane(c, x + 12.5, y - 54, 9, 17, 20, 1); [46, 64, 82].forEach((d) => pane(c, x + d, y - 36, 9, 20, 22, 1)); pane(c, x + 12, y - 19, 10, 21, 24, 1);
    c.fillStyle = S; c.beginPath(); c.ellipse(x + 56, y + 3, 72, 6, 0, 0, 7); c.fill();
  }
  // The railway: a high snowy bank, a stone viaduct over the dip, a dark bed with sleepers across it, and two bright rails (the train's wheels are on the near one).
  function rails(c, near = '#ffffff', far = '#c9cff2') { line(c, far, 3.4, (x) => railY(x) - 9.5); line(c, near, 5, (x) => railY(x) + 2.5); }
  function railway(c) {
    const deep = (x) => LAND.hill(x) - railY(x), N = 46; let a = 1240, b = 1240;
    while (deep(a) > 24) a -= 4; while (deep(b) > 24) b += 4;
    const n = Math.round((b - a) / N), w = (b - a) / n, T = 19;
    // the bank: bright on top, falling away in long scoops of shade
    const g = c.createLinearGradient(0, LAND.rail.y + 8, 0, LAND.rail.y + 84); g.addColorStop(0, '#fbfaff'); g.addColorStop(.45, '#d9d3f0'); g.addColorStop(1, 'rgba(164,147,207,0)');
    [[0, a + 4], [b - 4, 2200]].forEach(([p, q]) => { c.fillStyle = g; c.beginPath(); c.moveTo(p, railY(p) + 4); for (let x = p; x <= q; x += 8) c.lineTo(x, railY(x) + 4); for (let x = q; x >= p; x -= 8) c.lineTo(x, railY(x) + 76 + Math.sin(x / 31) * 7 + Math.sin(x / 11) * 2); c.fill(); });
    c.strokeStyle = 'rgba(120,106,176,.28)'; c.lineWidth = 3; c.lineCap = 'round'; for (let x = 12; x < 2200; x += 34) if (x < a - 10 || x > b + 10) { const y = railY(x) + 27; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x - 3, y + 9, x - 11, y + 17); c.stroke(); }
    // the viaduct
    c.fillStyle = '#8b7db9'; c.beginPath(); c.moveTo(a - 8, railY(a) + 4); c.lineTo(b + 8, railY(b) + 4); c.lineTo(b + 8, LAND.hill(b) + 8);
    for (let i = n - 1; i >= 0; i--) { const x0 = a + i * w + 5, x1 = a + (i + 1) * w - 5, m = (x0 + x1) / 2, r = (x1 - x0) / 2, t = railY(m) + T + 5, f = (x) => Math.max(LAND.hill(x) + 6, t + 2); c.lineTo(x1, f(x1)); c.lineTo(x1, Math.min(f(x1), t + r)); c.arc(m, t + r, r, 0, Math.PI, true); c.lineTo(x0, f(x0)); }
    c.lineTo(a - 8, LAND.hill(a) + 8); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(241,239,255,.7)'; c.lineWidth = 2.4; for (let i = 0; i < n; i++) { const m = a + (i + .5) * w, r = w / 2 - 5; c.beginPath(); c.arc(m, railY(m) + T + 5 + r, r + 2.5, Math.PI * 1.06, Math.PI * 1.94); c.stroke(); }
    line(c, '#fbfaff', 6, (x) => railY(x) + 17, a - 10, b + 10); // snow along the parapet
    // the bed, the sleepers and the rails
    c.lineCap = 'butt'; line(c, '#fdfcff', 11, (x) => railY(x) + 13); line(c, '#b3a9d8', 24, (x) => railY(x) - 2);
    c.fillStyle = '#3d2c4a'; for (let x = 4; x < 2200; x += 19) { const y = railY(x); c.beginPath(); c.moveTo(x + 2, y - 13); c.lineTo(x + 10, y - 13); c.lineTo(x + 9, y + 9.5); c.lineTo(x - 1, y + 9.5); c.fill(); }
    rails(c);
    // telegraph poles, on the far side
    const poles = []; for (let x = 40; x < 2200; x += 148) if (Math.abs(x - LAND.halt) > 150) poles.push(x);
    c.strokeStyle = '#4b3f78'; poles.forEach((x) => { const y = railY(x) - 13; c.lineWidth = 3.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 64); c.stroke(); c.lineWidth = 2.4; c.beginPath(); c.moveTo(x - 9, y - 58); c.lineTo(x + 9, y - 58); c.moveTo(x - 7, y - 50); c.lineTo(x + 7, y - 50); c.stroke(); });
    c.lineWidth = 1.3; c.strokeStyle = 'rgba(75,63,120,.8)'; c.beginPath(); poles.forEach((x, i) => { const q = poles[i + 1]; if (q) [68, 60].forEach((h) => { c.moveTo(x, railY(x) - h); c.quadraticCurveTo((x + q) / 2, railY((x + q) / 2) - h + 15, q, railY(q) - h); }); }); c.stroke();
    // the halt, behind the line: a platform, a waiting room with the fire lit, and a lamp at each end
    const h = LAND.halt, y = railY(h) - 12, k = 1.3; c.fillStyle = '#6c5f9f'; c.fillRect(h - 134, y - 9, 268, 10); c.fillStyle = '#fbfaff'; c.fillRect(h - 138, y - 13, 276, 6);
    c.fillStyle = '#a3566a'; c.fillRect(h - 40 * k, y - 12 - 33 * k, 80 * k, 33 * k); c.fillStyle = 'rgba(35,26,72,.2)'; c.fillRect(h, y - 12 - 33 * k, 40 * k, 33 * k); poly(c, '#fbfaff', [h - 54 * k, y - 10 - 31 * k], [h - 40 * k, y - 10 - 51 * k], [h + 40 * k, y - 10 - 51 * k], [h + 54 * k, y - 10 - 31 * k]); c.fillStyle = '#6b4430'; c.fillRect(h - 54 * k, y - 10 - 32 * k, 108 * k, 4);
    [-33, -19, 12, 26].forEach((d) => pane(c, h + d * k, y - 13 - 23 * k, 8.5 * k, 12 * k, 22)); c.fillStyle = '#3a2f66'; c.fillRect(h - 6 * k, y - 13 - 22 * k, 12 * k, 22 * k);
    [-118, 118].forEach((d) => { c.strokeStyle = '#2b2140'; c.lineWidth = 3; c.beginPath(); c.moveTo(h + d, y - 11); c.lineTo(h + d, y - 48); c.stroke(); pane(c, h + d - 4.5, y - 58, 9, 10, 30); });
    // signals, one each way
    [[1000, 1], [520, -1]].forEach(([x, d]) => { const t = railY(x) - 12; c.strokeStyle = '#f4f2ff'; c.lineWidth = 3.6; c.beginPath(); c.moveTo(x, t); c.lineTo(x, t - 58); c.stroke(); c.save(); c.translate(x, t - 56); c.rotate(-.35 * d); c.fillStyle = '#d8443f'; c.fillRect(d > 0 ? 0 : -23, -4, 23, 8); c.fillStyle = '#fff'; c.fillRect(d > 0 ? 14 : -18, -4, 4, 8); c.restore(); c.fillStyle = '#ff6a5e'; c.beginPath(); c.arc(x, t - 43, 3.6, 0, 7); c.fill(); });
  }
  function paintFar(c) {
    hill(LAND.ridge)(c, '#b3a0d3', '#6f5fa3', 420);
    // moonlight along the tops, and snowfields catching it
    line(c, 'rgba(255,246,230,.55)', 3, (x) => LAND.ridge(x) + 1.5); for (let i = 0; i < 26; i++) { const x = R(0, 2200), y = LAND.ridge(x) + R(14, 60); c.fillStyle = 'rgba(255,255,255,.13)'; c.beginPath(); c.ellipse(x, y, R(30, 90), R(3, 8), .12, 0, 7); c.fill(); }
    // the ski run, its flags, and the cable car's pylons
    const p = LAND.piste; c.strokeStyle = 'rgba(255,255,255,.34)'; c.lineCap = c.lineJoin = 'round'; c.lineWidth = 17; c.beginPath(); p.forEach((q, i) => { const n = p[i + 1]; if (!i) c.moveTo(q[0], q[1]); else if (n) c.quadraticCurveTo(q[0], q[1], (q[0] + n[0]) / 2, (q[1] + n[1]) / 2); else c.lineTo(q[0], q[1]); }); c.stroke();
    p.slice(1, -1).forEach((q, i) => { c.strokeStyle = '#4a3f74'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(q[0], q[1] + 3); c.lineTo(q[0], q[1] - 9); c.stroke(); c.fillStyle = i % 2 ? '#e2504c' : '#4f9fe0'; c.fillRect(q[0], q[1] - 9, 7, 4.5); });
    for (let i = 0; i < 60; i++) { const x = R(0, 2200), y = LAND.ridge(x) + R(6, 34); if (Math.abs(x - 1220) > 150) pine(c, x, y, R(16, 30), '#63549a', 'rgba(240,238,255,.45)'); }
    const [[ax, ay], [bx, by]] = LAND.lift; c.strokeStyle = '#3a2f66';
    for (const t of [.34, .68]) { const x = ax + (bx - ax) * t, y = ay + (by - ay) * t; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y - 14); c.lineTo(x, LAND.ridge(x) + 10); c.moveTo(x - 6, y - 14); c.lineTo(x + 6, y - 14); c.stroke(); }
    c.lineWidth = 1.5; c.beginPath(); c.moveTo(ax, ay - 16); c.lineTo(bx, by - 16); c.stroke();
    c.fillStyle = '#5a4d8c'; c.fillRect(bx - 6, by - 22, 28, 24); poly(c, '#f1efff', [bx - 12, by - 21], [bx + 8, by - 34], [bx + 28, by - 21]); pane(c, bx + 6, by - 15, 10, 8, 24);
    [[190, .75], [226, .62], [700, .7], [742, .6], [1015, .7], [1700, .75], [1744, .62], [1888, .75], [2060, .7]].forEach(([x, s]) => { if (LAND.ridge(x) < railY(x) - 34) cottage(c, x, LAND.ridge(x) + 16, s, '#75639f', 1); });
    hill(LAND.hill)(c, '#a493cf', '#5f55a0', 545);
    line(c, 'rgba(255,248,235,.5)', 3, (x) => LAND.hill(x) + 1.5);
    for (let i = 0; i < 80; i++) { const x = R(0, 2200), y = LAND.hill(x); if (Math.abs(x - 1240) > 190 && Math.abs(x - 700) > 90 && Math.abs(x - LAND.halt) > 70) pine(c, x, y + 10, R(30, 62), '#4b4286', 'rgba(226,222,250,.5)'); }
    railway(c); church(c, 650, 592);
    [[466, 0, 1], [502, 8, .9], [826, 10, .9], [866, 2, 1.05], [1610, 8, 1], [1660, 2, .9], [1930, 6, 1], [1970, 0, 1]].forEach(([x, d, s], i) => cottage(c, x, railY(x) + 76 + d, s, ['#7d5b8f', '#6b5a96', '#5f6aa6'][i % 3]));
    [[1190, .9], [1262, 1]].forEach(([x, s], i) => cottage(c, x, LAND.hill(x) + 26, s, ['#7d5b8f', '#5f6aa6'][i % 2]));
  }
  function paintMid(c) {
    hill(LAND.mid)(c, '#c3b8e2', '#8a86c6', 640); line(c, 'rgba(255,252,245,.7)', 3.4, (x) => LAND.mid(x) + 1.7);
    // Woods with clearings in them, so there's something to see through the gaps
    const thick = (x) => .5 + .5 * Math.sin(x / 118 + 2.4) + .3 * Math.sin(x / 47); const xs = [];
    while (xs.length < 62) { const x = R(0, 2200); if (rnd() < thick(x)) xs.push(x); } xs.sort((a, b) => a - b);
    xs.forEach((x) => { const h = R(54, 84) + 26 * Math.max(0, thick(x) - .5); LAND.trees.push([x, h]); pine(c, x, LAND.mid(x) + 12, h, rnd() < .5 ? '#2f3b6e' : '#38457c', '#c9c7ee'); });
    [[262, 1.35], [612, 1.3], [1072, 1.45], [1470, 1.35], [1756, 1.4]].forEach(([x, s], i) => { cottage(c, x, LAND.mid(x) + 11, s, ['#8d4f62', '#4f6a96', '#7d5b8f'][i % 3], 3); LAND.smoke.push([x + 7 * s, LAND.mid(x) + 11 - 29 * s]); });
    // the present train's own little line
    c.fillStyle = '#5a4a6e'; for (let x = 3; x < 2200; x += 11) c.fillRect(x, LAND.toy(x) + 1.5, 6, 3); line(c, '#f6f4ff', 2.6, (x) => LAND.toy(x) + 1.2, 0, 2200, 6);
  }
  // Each hill is a pair of pictures, day and night, so dusk can fall by fading one over the other. (After dark a TV only needs the second.)
  function paintPair(id, draw, sheen) {
    lit = []; const day = C(`#${id} .day`); draw(day);
    const c = C(`#${id} .night`), d = day.canvas; c.drawImage(d, 0, +d.dataset.y || 0, d.dataset.w, d.dataset.h - (d.dataset.y || 0));
    c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(11,16,56,.4)'; c.fillRect(0, 0, 2200, 1200);
    for (const [x, w, col, a] of sheen) { const g = c.createRadialGradient(x, 480, 0, x, 480, w); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x - w, 300, w * 2, 600); } // the northern lights on the snow
    for (const [x, y, w, h, r] of lit) glow(c, x + w / 2, y + h / 2, r * 1.5, '255,190,92', .62);
    c.globalCompositeOperation = 'source-over'; for (const [x, y, w, h, , arch] of lit) shine(c, x, y, w, h, arch);
    if (id === 'far') rails(c, '#f3f1ff', '#a3a6dc'); // moonlight on the rails
    LAND.panes[id] = lit.filter((q) => !q[5]);
  }
  // Faraway mountains, part of the sky itself.
  function mountains(c, far, near, snow) {
    [[470, 120, 250, 1.1, far], [510, 92, 178, 4, near]].forEach(([base, high, wide, ph, col], k) => {
      const saw = (x, w, p) => 1 - Math.abs(Math.sin(x / w + p)), f = (x) => base + 40 - high * saw(x, wide, ph) - 34 * saw(x, 83, ph * 2) - 9 * saw(x, 19, ph);
      c.fillStyle = col; c.beginPath(); c.moveTo(0, 1080); for (let x = 0; x <= 1920; x += 4) c.lineTo(x, f(x)); c.lineTo(1920, 1080); c.fill();
      // snow on the tops only, running down in fingers, and shade on the side away from the moon
      c.fillStyle = snow; c.beginPath(); for (let x = 0; x <= 1920; x += 4) c.lineTo(x, f(x)); for (let x = 1920; x >= 0; x -= 4) c.lineTo(x, f(x) + Math.max(0, (base - high * .42 - f(x)) * .62 + Math.sin(x / 7) * 5 + Math.sin(x / 17) * 7)); c.fill();
    });
  }
  function paint() {
paintSky('#skyDusk',[[0,'#1a1f52'],[.3,'#3b3478'],[.55,'#83508f'],[.75,'#d97b80'],[.92,'#f9b678']],110,['#9a6aa0','#8a6aa8','rgba(255,232,220,.55)']);
paintSky('#skyNight',[[0,'#070a26'],[.45,'#131a4b'],[.8,'#2b3473'],[1,'#4a4f8c']],260,['#222a63','#2a2f6c','rgba(205,214,255,.34)']);
paintPair('far', paintFar, [[420, 520, '90,240,180', .17], [1050, 420, '120,140,255', .15], [1600, 520, '190,110,230', .15]]);
paintPair('mid', paintMid, [[300, 480, '90,240,180', .13], [1250, 520, '130,130,255', .12]]);
{const c=C('#ground'),g=c.createLinearGradient(0,700,0,1200);g.addColorStop(0,'#cfcbee');g.addColorStop(.25,'#e4e3f8');g.addColorStop(1,'#c3c4ec');c.fillStyle=g;c.beginPath();c.moveTo(0,1200);for(let x=0;x<=1920;x+=10)c.lineTo(x,716+Math.sin(x/330)*9);c.lineTo(1920,1200);c.fill();
 c.fillStyle='rgba(120,116,190,.16)';for(let i=0;i<9;i++){c.beginPath();c.ellipse(R(0,1920),R(800,1060),R(140,330),R(7,16),0,0,7);c.fill()}
 /* the road: packed snow with tyre tracks and a kerb (the lobby lifts this picture by 45px) */
 c.fillStyle='rgba(96,90,160,.24)';c.beginPath();c.moveTo(0,846);c.quadraticCurveTo(960,838,1920,846);c.lineTo(1920,930);c.quadraticCurveTo(960,924,0,930);c.fill();c.strokeStyle='rgba(255,255,255,.75)';c.lineWidth=7;c.beginPath();c.moveTo(0,846);c.quadraticCurveTo(960,838,1920,846);c.stroke();
 c.lineWidth=5;c.strokeStyle='rgba(70,64,140,.2)';[868,884,906,920].forEach(y=>{c.beginPath();c.moveTo(0,y);for(let x=0;x<=1920;x+=60)c.lineTo(x,y+Math.sin(x/210+y)*2.5);c.stroke()});
 for(let i=0;i<150;i++){c.globalAlpha=R(.35,.9);c.fillStyle='#fff';const x=R(0,1920),y=R(735,1190),s=R(1,2.6);c.beginPath();c.moveTo(x,y-s*2);c.lineTo(x+s*.6,y);c.lineTo(x,y+s*2);c.lineTo(x-s*.6,y);c.fill()}c.globalAlpha=1}
{const k=document.createElement('canvas');k.width=640;k.height=44;const c=k.getContext('2d');for(let i=0;i<26;i++){const x=R(40,600),y=R(14,30),w=R(40,110),g=c.createRadialGradient(0,0,0,0,0,w);g.addColorStop(0,'rgba(214,220,255,.2)');g.addColorStop(1,'rgba(214,220,255,0)');c.save();c.translate(x,y);c.scale(1,.13);c.fillStyle=g;c.fillRect(-w,-w,w*2,w*2);c.restore()}$('#mist').append(k)}
if (!TV) $('#s1').style.background=tile(550,1080,c=>{c.fillStyle='#fff';for(let i=0;i<44;i++){c.globalAlpha=R(.35,.75);c.beginPath();c.arc(R(6,544),R(6,1074),R(1.6,3.2),0,7);c.fill()}});
$('#s2').style.background=tile(733,1080,c=>{c.fillStyle='#fff';for(let i=0;i<24;i++){c.globalAlpha=R(.6,.95);c.beginPath();c.arc(R(8,725),R(8,1072),R(3.4,6),0,7);c.fill()}});
{const c=C('#aurora');c.globalCompositeOperation='lighter';[[250,'60,240,170',1],[190,'110,130,255',2.1],[320,'190,90,220',3.4]].forEach(([y0,col,ph])=>{for(let x=0;x<2080;x+=4){const y=y0+Math.sin(x/260+ph)*62+Math.sin(x/97+ph*2)*20,h=170+Math.sin(x/41+ph)*38+Math.sin(x/23)*9,k=(.5+.5*Math.sin(x/190+ph*3))*Math.min(1,x/300,(2080-x)/300);const g=c.createLinearGradient(0,y-h,0,y+26);g.addColorStop(0,`rgba(${col},0)`);g.addColorStop(.8,`rgba(${col},${.34*k})`);g.addColorStop(1,`rgba(${col},0)`);c.fillStyle=g;c.fillRect(x,y-h,4,h+26)}})}
  }
const deer=(x,c,nose)=>`<g transform="translate(${x} 14)" stroke="${c}" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M22 42Q38 48 54 40" stroke-width="20"/><path d="M56 38L68 20" stroke-width="12"/><path d="M68 18l15 5" stroke-width="10"/><path d="M66 12Q58 4 61-6M61 2l-9-3M71 11Q72 1 80-3M75 3l9 2" stroke-width="3.6"/><path d="M18 48L6 58 1 72M25 51l-5 13 7 10M54 48l12 9 13-3M58 44l15 4 9-9" stroke-width="5.4"/><path d="M12 36l-7-5" stroke-width="6"/>${nose?`<circle cx="90" cy="25" r="5" fill="#ff5148" stroke="none"/><circle cx="90" cy="25" r="11" fill="#ff5148" opacity=".3" stroke="none"/>`:''}</g>`;
const sled=(col,run,c,nose)=>`<svg viewBox="0 0 330 104"><path d="M112 52Q150 60 178 50T268 48" stroke="${run}" stroke-width="3" fill="none"/><path d="M8 34q0 44 34 44h50q20 0 22-34-10 10-26 8-34-2-46-10Q28 22 8 20z" fill="${col}"/><path d="M8 24q18 2 32 20" stroke="${run}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M12 96h86q24 0 24-18M38 78v18M82 78v18" stroke="${run}" stroke-width="6" fill="none" stroke-linecap="round"/>${deer(150,c)}${deer(236,c,nose)}</svg>`;
  let burstUrls = null;
  const burstImages = () => burstUrls || (burstUrls = [['#ffe9a8','#ffb63d'],['#ffd0dc','#ff5d80'],['#c9f7ff','#49b8ff'],['#d9ffd2','#54d68a']].map(([a,b])=>{const k=document.createElement('canvas');k.width=k.height=520;const c=k.getContext('2d');c.lineCap='round';for(let ring=0;ring<3;ring++){const n=[34,24,14][ring],R0=[245,170,95][ring];for(let i=0;i<n;i++){const t=i/n*6.283+ring*.1,q=R0*R(.86,1),X=260+Math.cos(t)*q,Y=260+Math.sin(t)*q;const g=c.createLinearGradient(260+Math.cos(t)*q*.45,260+Math.sin(t)*q*.45,X,Y);g.addColorStop(0,'rgba(255,255,255,0)');g.addColorStop(1,b);c.strokeStyle=g;c.lineWidth=4.5-ring;c.beginPath();c.moveTo(260+Math.cos(t)*q*.45,260+Math.sin(t)*q*.45);c.lineTo(X,Y);c.stroke();c.fillStyle=a;c.beginPath();c.arc(X,Y,5.5-ring,0,7);c.fill()}}return k.toDataURL()}));
  function paintFireworks() {
    const cols = burstImages();
    $('#fw').innerHTML=[[60,120,0],[1360,60,.5],[420,-60,1.1],[1040,-90,1.6],[-90,330,2],[1480,340,2.5],[700,60,2.9]].map(([x,y,d],i)=>`<img alt="" src="${cols[i%4]}" style="left:${x}px;top:${y}px;animation-delay:${d+.9}s">`).join('')
  }
  // Twinkling lights sit in two pictures of their own, so fading them never means redrawing what's behind.
  const svgs = (box, base, a, b) => { const [, y, w, h] = box.split(' '); return [['', base], ['a', a], ['b', b]].map(([c, x]) => `<svg ${c && `class="${c}"`} viewBox="${box}" style="position:absolute;left:0;top:${y}px;width:${w}px;height:${h}px;overflow:visible">${x}</svg>`).join(''); };
  function drawTree() {
{let s='<defs><radialGradient id="tg"><stop offset="0" stop-color="#ffdf96" stop-opacity=".55"/><stop offset=".4" stop-color="#ffcf6b" stop-opacity=".2"/><stop offset="1" stop-color="#ffcf6b" stop-opacity="0"/></radialGradient></defs><ellipse cx="160" cy="436" rx="250" ry="42" fill="url(#tg)"/><circle cx="160" cy="8" r="120" fill="url(#tg)"/><ellipse cx="160" cy="432" rx="120" ry="14" fill="#6f68a8" opacity=".35"/><path d="M142 380h36v50h-36z" fill="#4a2d22"/>',a='',b='';const tiers=[[16,150,62],[88,232,88],[164,316,116],[244,398,142]];
 tiers.reverse().forEach(([t,bm,w])=>{s+=`<path fill="#1f5a4c" d="M160 ${t}Q${160+w*.35} ${bm-46} ${160+w} ${bm}Q${160+w*.72} ${bm+16} ${160+w*.45} ${bm+3}Q${160+w*.2} ${bm+20} 160 ${bm+5}Q${160-w*.2} ${bm+20} ${160-w*.45} ${bm+3}Q${160-w*.72} ${bm+16} ${160-w} ${bm}Q${160-w*.35} ${bm-46} 160 ${t}z"/><path fill="#17463f" d="M160 ${t}Q${160+w*.35} ${bm-46} ${160+w} ${bm}Q${160+w*.72} ${bm+16} ${160+w*.45} ${bm+3}Q${160+w*.3} ${bm-50} 160 ${t}z"/><path fill="none" stroke="#eef0fb" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" d="M${160-w+3} ${bm-1}Q${160-w*.72} ${bm+13} ${160-w*.45} ${bm}Q${160-w*.2} ${bm+17} 160 ${bm+2}Q${160+w*.2} ${bm+17} ${160+w*.45} ${bm}Q${160+w*.72} ${bm+13} ${160+w-3} ${bm-1}"/>`;
 const n=Math.round(w/17);for(let i=0;i<=n;i++){const u=i/n*2-1,x=160+u*w*.7,y=bm-26+(1-u*u)*18,col=['#ffcf6b','#ff7d6e','#8fd6ff','#fff4df'][(i+bm)%4],m=`<circle cx="${x}" cy="${y}" r="11" fill="${col}" opacity=".28"/><circle cx="${x}" cy="${y}" r="5.5" fill="${col}"/>`;i%2?a+=m:b+=m}
 /* tinsel, and baubles hanging from the tips */
 s+=`<path d="M${160-w*.5} ${bm-52}Q160 ${bm-14} ${160+w*.55} ${bm-58}" stroke="#ffcf6b" stroke-width="5" fill="none" stroke-linecap="round" stroke-dasharray="1 9" opacity=".9"/>`;[-.72,-.2,.42,.86].forEach((u,i)=>{const x=160+u*w*.92,y=bm+15+(i%2)*3,col=['#d8443f','#ffcf6b','#5f9bc4','#e58dbb'][(i+bm)%4];s+=`<path d="M${x} ${y-12}v6" stroke="#fff4df" stroke-width="2"/><circle cx="${x}" cy="${y}" r="9" fill="${col}"/><path d="M${x-5} ${y-2}q1-4 5-5" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".8"/>`})});
 $('#tree').innerHTML=svgs('0 0 320 450', s+'<path fill="#ffcf6b" d="M160-18l9 21 23 2-17 15 5 22-20-12-20 12 5-22-17-15 23-2z"/>', a, b)}
  }

  // ---------------------------------------------------------------- houses
const PAL=[['#c4574f','#5b2f4c','#2f6b5b'],['#e0a354','#6a3c4a','#a33a44'],['#4f8a8b','#38406f','#e6b35a'],['#d98b7d','#4d3768','#3c5f8f'],['#7d79b8','#403463','#d98b52'],['#e8d3b0','#81413f','#38645c']];
  // (how a house is drawn, and everything you can do to it: house.js, which the phones use too)

  // Every right answer adds a light to your house, and the garden fills up as you go. It stays up until the next game.
  const BULBS = ['#ffcf6b', '#ff7d6e', '#8fe0b0', '#8fd6ff'];
  const bulb = (x, y, i, r = 5.5) => `<circle cx="${x}" cy="${y}" r="${r * 2}" fill="${BULBS[i % 4]}" opacity=".28"/><circle cx="${x}" cy="${y}" r="${r}" fill="${BULBS[i % 4]}"/>`;
  const cane = (x, f) => `<g transform="translate(${x} 0) scale(${f} 1)"><path d="M0 302V262q0-13 11-13t11 11" fill="none" stroke="#fff4df" stroke-width="8" stroke-linecap="round"/><path d="M0 302V262q0-13 11-13t11 11" fill="none" stroke="#d8443f" stroke-width="8" stroke-dasharray="7 8"/></g>`;
  function decorate(t, right, total) {
    if (!right) return '';
    const f = right / Math.max(total, 4);
    return House.string(t.e, right, 14)
      + (f >= .2 ? cane(64, -1) + cane(136, 1) : '')
      + (f >= .35 ? '<g transform="translate(14 0)"><circle cx="0" cy="286" r="19" fill="#fff"/><circle cx="0" cy="258" r="13" fill="#fff"/><path d="M-9 247h18v-13H-9z" fill="#2b2140"/><path d="M-14 248h28" stroke="#2b2140" stroke-width="4" stroke-linecap="round"/><path d="M-11 268q11 6 22 0" stroke="#d8443f" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="-4" cy="256" r="2" fill="#2b2140"/><circle cx="5" cy="256" r="2" fill="#2b2140"/><path d="M0 260l11 3-11 2z" fill="#f08a34"/></g>' : '')
      + (f >= .5 ? `<g transform="translate(186 0)"><path d="M0 226l24 42h-10l16 32h-60l16-32h-10z" fill="#1f5a4c"/>${bulb(-4, 256, 0, 3.5)}${bulb(7, 272, 1, 3.5)}${bulb(-11, 282, 2, 3.5)}${bulb(10, 291, 3, 3.5)}<circle cx="0" cy="224" r="6" fill="#ffcf6b"/></g>` : '')
      + (f >= .7 ? House.string([[74, 300], [74, 236], [100, 212], [126, 236], [126, 300]], 11, 11, 4) : '');
  }
  const here = []; // { id, i, el, gift, p, x }
  let built = 0;
  // Everyone gets the same width of street. With more people the houses shrink, but the names never do:
  // they take turns on two levels instead, so they can always be read from the sofa.
  let zoom = 1;
  const BASE = 700; // the houses stand on this line, with the road in front of them
  const MX = 745; // the tree stands here, so the whole street fits to the left of the signpost
  function layout() {
    const n = here.length, per = Math.max(3, Math.ceil(n / 2)), slot = Math.min(200, 575 / per), k = zoom = Math.min(1, slot / 182);
    here.forEach((h, i) => {
      const side = i % 2 ? 1 : -1, j = Math.floor(i / 2), x = MX + side * (125 + slot * (j + .5));
      h.x = x;
      h.el.style.transform = `translate(${x - 100 * k}px,${BASE - 300 * k}px) scale(${k})`;
      const levels = per > 4 ? 3 : 2, low = j % levels, plate = h.el.querySelector('.plate');
      plate.style.maxWidth = (slot * levels - 12) + 'px';
      plate.classList.toggle('bare', per > 6);
      const half = plate.offsetWidth / 2, nudge = Math.max(0, 20 - (x - half)) - Math.max(0, x + half - 1440); // keep the end ones on screen
      plate.style.transform = `translate(-50%,0) translate(${nudge / k}px,${low * 39 / k}px) scale(${1 / k})`;
      h.el.style.zIndex = low + 1;
    });
    $('#quiet').style.opacity = n ? 0 : 1;
    swag(k); stalls(n, slot); lamps(per, slot);
    const pop = $('#pop b'); if (pop.textContent !== String(n)) { pop.textContent = n; if (n && !calm) $('#pop span').animate([{ transform: 'rotate(0)' }, { transform: 'rotate(5deg)', offset: .2 }, { transform: 'rotate(-4deg)', offset: .5 }, { transform: 'rotate(2deg)', offset: .75 }, { transform: 'none' }], { duration: 1100 }); }
  }

  // ---------------------------------------------------------------- lamp posts, pools of light, and the Christmas market
  const LAMP = `<svg viewBox="-60 -230 120 240"><defs><radialGradient id="lg"><stop offset="0" stop-color="#ffe6ad" stop-opacity=".95"/><stop offset=".22" stop-color="#ffc766" stop-opacity=".5"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient></defs><ellipse cx="0" cy="1" rx="17" ry="4" fill="#5a5296" opacity=".35"/><path d="M-3.500-22V-172H3.500V-22z" fill="#2b2748"/><path d="M-10 0q0-8 5-11l1-24h8l1 24q5 3 5 11z" fill="#2b2748"/><path d="M-7-36h14M-6-120h12M-6-160h12" stroke="#4a4470" stroke-width="4" stroke-linecap="round"/><path d="M-19-150Q-10-143 0-150 10-143 19-150" stroke="#2b2748" stroke-width="3.500" fill="none" stroke-linecap="round"/><path d="M-10-172L-14-201H14L10-172z" fill="#48426c"/><path d="M-17-201Q0-224 17-201z" fill="#2b2748"/><path d="M-19-201q2-7 9-9 3-9 10-9t10 9q7 2 9 9-5 4-9 1-6 4-10 0-5 4-10 0-5 3-9-1z" fill="#f4f5ff"/><path d="M-9-3q9-7 18 0 5 3 7 5h-32q2-3 7-5z" fill="#f4f5ff"/><g class="on"><circle cx="0" cy="-187" r="58" fill="url(#lg)"/><path d="M-8.500-174L-11.500-199H11.500L8.500-174z" fill="#ffe9b0"/><path d="M0-196q6 8 0 17-6-9 0-17z" fill="#fffdf2"/></g><path d="M-10-172L-14-201M10-172L14-201M0-201v29" stroke="#2b2748" stroke-width="2"/><circle cx="0" cy="-133" r="13" fill="none" stroke="#2f7a55" stroke-width="7.500"/><path d="M-9-141l3 3M8-142l-3 4M-11-128l4-2M11-127l-4-2" stroke="#1f5a4c" stroke-width="2"/><circle cx="-9" cy="-137" r="2.200" fill="#e2453f"/><circle cx="10" cy="-131" r="2.200" fill="#e2453f"/><circle cx="1" cy="-146" r="2.200" fill="#e2453f"/><path d="M0-121l-11-5 1 10zM0-121l11-5-1 10zM-1-121l-6 15 4-1 3-10 3 10 4 1-6-15z" fill="#d8443f"/><circle cx="0" cy="-121" r="3" fill="#a8323a"/></svg>`;
  const KERB = 792; // where the lamps stand: the far side of the road
  const posts = []; // { el, pool, warm, x }
  function lamps(per, slot) {
    const step = Math.max(1, Math.round(191 / slot)), xs = [-1, 1].flatMap((d) => [step, per].map((j) => MX + d * (125 + slot * j))).sort((a, b) => a - b);
    xs[0] = Math.max(34, xs[0] - 6); xs[3] = Math.min(1440, xs[3] + 2);
    // never in front of a name: that lamp waits for a gap
    const names = here.map((h) => { const p = h.el.querySelector('.plate'); return p ? [h.x, p.offsetWidth / 2 + 14] : [-999, 0]; });
    xs.forEach((x, i) => {
      let p = posts[i];
      if (!p) { const mk = (id, cls) => { const e = document.createElement('div'); e.className = cls; e.style.setProperty('--i', i); $(id).append(e); return e; }; p = posts[i] = { el: mk('#lamps', 'lamp'), pool: mk('#pools', 'pool'), warm: mk('#warm', 'pool') }; p.el.innerHTML = LAMP; }
      p.x = x; const t = `translate(${x}px,${KERB}px)`; p.el.style.transform = p.pool.style.transform = p.warm.style.transform = t;
      p.el.classList.toggle('away', names.some(([m, w]) => Math.abs(m - x) < w));
    });
  }
  // They come on one after another when the lobby opens, and the nearest one stutters when somebody moves in.
  function flicker(x) {
    const p = x == null ? posts : [posts.slice().sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0]];
    p.forEach((q) => q && [q.el, q.pool, q.warm].forEach((e) => { e.classList.remove('flick'); e.offsetWidth; e.style.setProperty('--w', x == null ? 1 : 0); e.classList.add('flick'); }));
  }
  // Nobody at home yet? The market has the plot: six stalls that pack up, middle ones first, as people move in.
  const STALL = (() => {
    const awn = (a, b) => { let s = ''; for (let i = 0; i < 7; i++) s += `<path d="M${18 + i * 23.500} 62h23.500l${(i - 3) * 2} 32q-12 13-24 0z" fill="${i % 2 ? b : a}"/>`; return s + '<path d="M16 64q2-14 20-15 12-9 28-5 14-9 34-3 18-6 32 2 18-3 28 7 18-1 24 14-12 8-24 2-12 9-26 1-16 9-32 0-14 9-30 1-12 7-26 0-16 6-28-4z" fill="#f4f5ff"/>'; };
    const keep = (x, skin, hat, coat, hair) => `<path d="M${x - 19} 146q0-32 19-32t19 32z" fill="${coat}"/><circle cx="${x}" cy="104" r="15" fill="${skin}"/><path d="M${x - 15} 103q0-17 15-17t15 17q-15-8-30 0z" fill="${hat}"/><path d="M${x - 16} 101q16-7 32 0" stroke="#fff4df" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="${x}" cy="85" r="5" fill="#fff4df"/><circle cx="${x - 5}" cy="106" r="2" fill="#2b2140"/><circle cx="${x + 6}" cy="106" r="2" fill="#2b2140"/><path d="M${x - 4} 111q5 4 9 0" stroke="#2b2140" stroke-width="1.800" fill="none" stroke-linecap="round"/><circle cx="${x - 9}" cy="110" r="2.800" fill="#e8605c" opacity=".5"/><circle cx="${x + 10}" cy="110" r="2.800" fill="#e8605c" opacity=".5"/>${hair || ''}`;
    const steam = (x, y) => `<path d="M${x} ${y}q-6-7 0-14t0-14M${x + 12} ${y - 2}q-5-6 0-12t0-12" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>`;
    const nuts = (x, y) => `<path d="M${x} ${y}q0-9 7-10 7 1 7 10-7 4-14 0z" fill="#7a3f26"/><path d="M${x + 1} ${y - 1}q6 3 12 0" stroke="#e8c79a" stroke-width="2" fill="none"/>`;
    const mug = (x, c) => `<path d="M${x} 134h15v16h-15z" fill="${c}"/><path d="M${x + 15} 138q7 0 6 5t-6 4" stroke="${c}" stroke-width="3" fill="none"/><path d="M${x} 134h15v4h-15z" fill="#fff4df"/>`;
    const tree = (x, y, h) => `<path d="M${x} ${y - h}l${h * .3} ${h * .5}h-${h * .1}l${h * .16} ${h * .42}h-${h * .72}l${h * .16}-${h * .42}h-${h * .1}z" fill="#2f7a55"/><path d="M${x - h * .2} ${y - h * .5}q${h * .2} 6 ${h * .4} 0" stroke="#ffcf6b" stroke-width="2.600" fill="none"/><path d="M${x - 3} ${y - h * .1}h6v${h * .1}h-6z" fill="#4a2d22"/>`;
    return [
      { a: '#d8443f', b: '#fff4df', w: '#6b4430', k: keep(62, '#7a4e33', '#d8443f', '#fff4df'), g: `<path d="M92 141h78l-5 9H97z" fill="#cfd3ea"/>${[104, 122, 140, 158].map((x) => `<path d="M${x - 8} 134h16l-3 8h-10z" fill="#c98a4b"/><ellipse cx="${x}" cy="134" rx="9" ry="3.500" fill="#e9bd7a"/>`).join('')}${steam(116, 124)}` },
      { a: '#3f8a6d', b: '#fff4df', w: '#5b3225', k: keep(138, '#f6cba6', '#3f8a6d', '#c4574f'), g: tree(38, 152, 46) + tree(66, 152, 56) + tree(94, 152, 44) },
      { a: '#7a6cc0', b: '#ffe3a6', w: '#6b4430', k: keep(100, '#e5b087', '#7a6cc0', '#e0a354'), g: `${[[34, '#d8443f'], [54, '#5f9bc4'], [136, '#ffcf6b'], [156, '#e58dbb']].map(([x, c], i) => `<path d="M${x} 94v${10 + i % 2 * 7}" stroke="#fff4df" stroke-width="1.600"/><circle cx="${x}" cy="${112 + i % 2 * 7}" r="9" fill="${c}"/><path d="M${x - 4} ${109 + i % 2 * 7}q1-3 4-4" stroke="#fff" stroke-width="2" fill="none"/>`).join('')}<circle cx="42" cy="142" r="9" fill="none" stroke="#2f7a55" stroke-width="6"/><circle cx="154" cy="142" r="9" fill="none" stroke="#2f7a55" stroke-width="6"/><circle cx="66" cy="144" r="7" fill="#d8443f"/><circle cx="132" cy="144" r="7" fill="#ffcf6b"/>` },
      { a: '#5f9bc4', b: '#fff4df', w: '#5b3225', k: keep(56, '#c58a5c', '#ffcf6b', '#7a6cc0'), g: `<circle cx="98" cy="126" r="9" fill="#c98b52"/><circle cx="91" cy="118" r="4" fill="#c98b52"/><circle cx="105" cy="118" r="4" fill="#c98b52"/><path d="M87 150q0-17 11-17t11 17z" fill="#c98b52"/><circle cx="95" cy="125" r="1.600" fill="#2b2140"/><circle cx="101" cy="125" r="1.600" fill="#2b2140"/><ellipse cx="98" cy="129" rx="3.500" ry="2.600" fill="#f0d9bd"/><path d="M118 134h24v16h-24z" fill="#d8443f"/><path d="M118 134l12 16 12-16M118 150h24" stroke="#ffcf6b" stroke-width="2" fill="none"/><path d="M150 150v-22h12v22z" fill="#3c5f8f"/><circle cx="156" cy="122" r="6" fill="#f6cba6"/><path d="M150 118v-9h12v9z" fill="#2b2140"/>` },
      { a: '#c4574f', b: '#ffcf6b', w: '#4a2d22', k: keep(136, '#f9d6b8', '#38406f', '#5f86b8', '<path d="M125 112q11 15 23 0-2 15-12 15t-11-15z" fill="#d3cfe2"/>'), g: `<path d="M30 138h62l-6 14H36z" fill="#2b2140"/><ellipse cx="61" cy="138" rx="32" ry="7" fill="#ff8a3a"/><ellipse cx="61" cy="138" rx="24" ry="5" fill="#ffc45c"/>${nuts(38, 138)}${nuts(54, 136)}${nuts(70, 138)}${nuts(47, 143)}${nuts(62, 143)}${steam(52, 124)}` },
      { a: '#8a2f4a', b: '#f2d3a0', w: '#6b4430', k: keep(56, '#9c6642', '#8a2f4a', '#3f8a6d'), g: `<path d="M84 128h52q3 22-10 24H94q-13-2-10-24z" fill="#c9793a"/><ellipse cx="110" cy="128" rx="27" ry="6" fill="#7c1f33"/><circle cx="102" cy="127" r="4" fill="#f2a03d"/><circle cx="116" cy="129" r="3.500" fill="#f2a03d"/><path d="M124 128l12-24" stroke="#cfd3ea" stroke-width="4" stroke-linecap="round"/>${steam(104, 118)}${mug(148, '#d8443f')}` },
    ].map((s) => `<svg viewBox="0 0 200 220"><g class="lit"><ellipse cx="100" cy="204" rx="118" ry="22" fill="#ffc46b" opacity=".42"/></g><path d="M22 60h7v142h-7zM171 60h7v142h-7z" fill="${s.w}"/><path d="M29 84h142v70H29z" fill="#3a2450"/><path class="lit" d="M29 84h142v70H29z" fill="rgba(255,177,78,.5)"/>${s.k}${s.g}<path d="M14 150h172v11H14z" fill="#a8714e"/><path d="M18 161h164v41H18z" fill="${s.w}"/><path d="M52 161v41M86 161v41M120 161v41M154 161v41" stroke="#231a48" stroke-width="3" opacity=".25"/><path d="M18 170q16 14 32 0t33 0 33 0 33 0 33 0" stroke="#2f7a55" stroke-width="6" fill="none"/>${[34, 67, 100, 133, 166].map((x, i) => bulb(x, 179, i, 3.600)).join('')}${awn(s.a, s.b)}${[29, 53, 76, 100, 124, 147, 171].map((x, i) => bulb(x, 106 - Math.abs(3 - i), i, 3.800)).join('')}<path d="M4 204q18-9 38-4 14-6 30 0h56q16-6 30 0 20-6 38 4-90 9-192 0z" fill="#f4f4fd"/></svg>`);
  })();
  const market = [];
  function stalls(n, slot) {
    for (let i = 0; i < 6; i++) {
      const open = n <= 6 && i >= n; let e = market[i];
      if (!e) { if (!open) continue; e = market[i] = document.createElement('div'); e.className = 'stall'; e.innerHTML = STALL[i]; $('#stalls').append(e); e.style.setProperty('--x', `${MX + (i % 2 ? 1 : -1) * (125 + slot * (Math.floor(i / 2) + .5)) - 94}px`); }
      e.classList.toggle('shut', !open);
    }
  }
function swag(k){let a='',b='',line='',c=0;const top=here.map((h,i)=>({x:h.x,y:BASE-300*k+(h.look.roofTop+6)*k}));
 [-1,1].forEach(side=>{const pts=[{x:MX,y:433},...top.filter(q=>(q.x-MX)*side>0).sort((m,n)=>(m.x-n.x)*side)];for(let i=1;i<pts.length;i++){const m=pts[i-1],n=pts[i],cx=(m.x+n.x)/2,cy=Math.max(m.y,n.y)+(i==1?34:52);line+=`M${m.x} ${m.y}Q${cx} ${cy} ${n.x} ${n.y}`;const N=Math.max(4,Math.round(Math.abs(n.x-m.x)/30));for(let j=1;j<N;j++){const t=j/N,u=1-t,x=u*u*m.x+2*u*t*cx+t*t*n.x,y=u*u*m.y+2*u*t*cy+t*t*n.y+7,col=['#ffcf6b','#ff7d6e','#8fe0b0','#8fd6ff'][c++%4],g=`<circle cx="${x}" cy="${y}" r="13" fill="${col}" opacity=".25"/><circle cx="${x}" cy="${y}" r="6" fill="${col}"/>`;c%2?a+=g:b+=g}}});
 const html=svgs('0 380 1480 340',`<path d="${line}" stroke="#1c1840" stroke-width="3" fill="none"/>`,a,b);if(html!==swag.now)$('#swag').innerHTML=swag.now=html}
const GX=[[848,742],[1032,744],[890,756],[990,758],[938,764],[812,760],[1072,762],[866,772],[1012,774],[958,778]];
function gift(g,i){if(!GX[g])return null;const[x,y]=GX[g],[c1,,c2]=PAL[i%6],d=document.createElement('div');d.className='gift';d.style.cssText=`left:${x-960+MX}px;top:${y-88}px`;d.innerHTML=`<svg viewBox="0 0 44 44" width="44" height="44" overflow="visible"><path d="M3 14h38v30H3z" fill="${c1}"/><path d="M0 8h44v10H0z" fill="${c1}"/><path d="M0 18h44v4H0z" fill="#231a48" opacity=".25"/><path d="M18 8h8v36h-8z" fill="${c2}"/><path d="M22 8Q6 4 10-4 18-8 22 8 26-8 34-4 38 4 22 8z" fill="none" stroke="${c2}" stroke-width="5"/></svg>`;$('#gifts').append(d);return d}

  function syncHouses() {
    const wins = new Map(((S.fame && S.fame.top) || []).map((f) => [f.name, f.wins]));
    let moved = false;
    for (let i = here.length - 1; i >= 0; i--) {
      if (S.players.some((p) => p.id === here[i].id)) continue;
      const h = here.splice(i, 1)[0]; h.left = true;
      h.el.classList.add('gone'); if (h.gift) h.gift.remove();
      setTimeout(() => h.el.remove(), 500);
      moved = true;
    }
    for (const p of S.players) {
      let h = here.find((x) => x.id === p.id);
      const w = wins.get(p.name) || (h && !S.fame && S.phase !== 'lobby' ? h.wins : 0) || 0, right = S.phase === 'lobby' && !p.correctCount ? 0 : p.correctCount || 0, sig = [p.name, p.avatar, w, right].join('|'), want = p.house || '';
      if (!h) {
        const el = document.createElement('div');
        el.className = 'house'; el.style.transition = 'none';
        if (!TV) { el.title = `Remove ${p.name}`; el.onclick = () => S.phase === 'lobby' && confirm(`Remove ${p.name} from the game?`) && api.emit('host:kick', { id: p.id }); }
        $('#houses').append(el);
        h = { id: p.id, i: built++, el, sig: '', design: want }; h.look = House.look(want, h.i);
        const used = new Set(here.map((x) => x.g)); let g = 0; while (used.has(g)) g++;
        h.g = g; h.gift = gift(g, h.i);
        here.push(h); moved = true;
      }
      h.want = want; h.p = p; h.wins = w; h.right = right;
      const alter = want !== h.design && !h.busy;
      if (alter && screenName === 'lobby' && !calm && !document.hidden && h.sig === sig) { renovate(h); continue; } // (somebody's decorating: that's worth watching)
      if (h.sig !== sig || alter) { if (alter) h.design = want; redraw(h); if (h.sig) h.el.classList.add('built'); h.sig = sig; moved = true; }
    }
    here.forEach((h) => h.el.classList.toggle('off', !h.p.connected));
    if (moved) { clearTimeout(settle); settle = setTimeout(() => root.querySelectorAll('.house, .gift').forEach((e) => e.classList.add('set')), 2600); // built: stop holding its animations
      layout(); root.offsetWidth; here.forEach((h) => { h.el.style.transition = ''; }); }
    return moved;
  }

  function redraw(h, omit) {
    h.look = House.look(h.design, h.i);
    h.el.innerHTML = House.draw(h.design, { n: esc(h.p.name), a: esc(h.p.avatar), wins: h.wins, decor: h.right ? () => decorate(h.look.t, h.right, S.total) : null, omit }, h.i);
  }
  // Somebody has changed their house from their phone. Lights and paint just happen, with a bounce. Anything that has to be put up
  // is put up properly: an elf comes out of the front door, there's a cloud of snow and some banging, and the new thing drops into place.
  const BITS = ['top', 'left', 'right', 'garden', 'aerial', 'decor'];
  let builders = 0;
  const squash = (h, much = 1) => { const r = h.el.querySelector('.rise'); if (r) r.animate([{ transform: 'none' }, { transform: `scale(${1 + .08 * much},${1 - .12 * much})`, offset: .25 }, { transform: `scale(${1 - .04 * much},${1 + .07 * much})`, offset: .55 }, { transform: 'none' }], { duration: 480, easing: 'ease-out' }); };
  // On the Fire TV it's one house at a time: the others wait their turn, and then jump straight to whatever they've been changed to by now.
  let queue = [], turnAt = 0, turnT = 0;
  function renovate(h) { if (!TV) return build(h); if (!queue.includes(h)) queue.push(h); if (!turnT) nextTurn(); }
  function nextTurn() {
    turnT = 0; queue = screenName === 'lobby' ? queue.filter((h) => !h.left && !h.busy && h.want !== h.design) : []; if (!queue.length) return;
    const ms = turnAt - Date.now(); if (ms > 0) { turnT = setTimeout(nextTurn, ms); return; }
    turnAt = Date.now() + 1000; build(queue.shift()); if (queue.length) turnT = setTimeout(nextTurn, 1000);
  }
  // Nobody's moved, so there's no need to measure the whole street again: the name stays where it was.
  function touchUp(h, omit) {
    const plate = h.el.querySelector('.plate'), css = plate && plate.style.cssText, bare = plate && plate.classList.contains('bare'), roof = h.look.roofTop;
    redraw(h, omit); h.el.classList.add('built');
    const now = h.el.querySelector('.plate'); if (!css || !now) return layout(); now.style.cssText = css; now.classList.toggle('bare', bare);
    if (h.look.roofTop !== roof) swag(zoom);
  }
  function build(h) {
    const was = House.look(h.design, h.i), to = House.look(h.want, h.i), bit = BITS.find((k) => to[k] && to[k] !== was[k] && (k !== 'decor' || (to[k] & ~was[k])));
    const swap = (omit) => { h.design = h.want; touchUp(h, omit); if ((omit && !TV) || ['glow', 'lights', 'windows'].some((k) => was[k] !== to[k])) { h.el.classList.add('relit'); later(() => h.el.classList.remove('relit'), 900); } };
    const again = () => { h.busy = false; if (!h.left && h.want !== h.design) { if (screenName === 'lobby') renovate(h); else { swap(); } } };
    if (!bit) { swap(); squash(h); api.sfx('answered'); return; }
    h.busy = true;
    const L = to, z = zoom, X = { left: L.X(L.t.l) - 17, right: L.X(200 - L.t.l) + 17, garden: 156, aerial: L.X(L.t.a[0]) }[bit] || 100 + L.dx, Y = { top: L.Y(L.t.t) + 8, aerial: L.Y(L.t.a[1]), garden: 306, decor: 220 }[bit] || 300;
    const place = () => {
      if (h.left) return; if (screenName !== 'lobby') return again();
      // more than one thing may have changed since: the elf only carries one, the rest is done under cover of the cloud
      const now = House.look(h.want, h.i); if (!now[bit]) { swap(); squash(h); return again(); }
      cloud(h.x + (X - 100) * z, BASE - 300 * z + (Y - (bit === 'left' || bit === 'right' ? 45 : 15)) * z, z); swap(bit);
      const d = document.createElement('div'); d.className = 'newbit'; d.innerHTML = House.draw(h.design, { only: bit }, h.i); d.style.transformOrigin = `${X}px ${Y}px`;
      const r = h.el.querySelector('.rise'); if (bit === 'left' || bit === 'right' || bit === 'aerial') r.prepend(d); else r.insertBefore(d, r.querySelector('.face1'));
      const f = bit === 'left' || bit === 'right' ? ['scale(1,0)', 'scale(.9,1.2)', 'scale(1.06,.9)'] : bit === 'decor' ? ['scale(.1)', 'scale(1.15)', 'scale(.95)'] : ['translateY(-190px) scale(.9)', 'translateY(0) scale(1.18,.78)', 'translateY(-16px) scale(.95,1.08)'];
      wait(d.animate([{ transform: f[0], opacity: .3 }, { transform: f[1], opacity: 1, offset: .5 }, { transform: f[2], opacity: 1, offset: .75 }, { transform: 'none', opacity: 1 }], { duration: 620, easing: 'ease-out', fill: 'both' })).then(() => { if (h.left) return; if (h.el.contains(d)) { d.style.willChange = 'auto'; d.getAnimations().forEach((a) => a.cancel()); } again(); }); // (it can stay as it is until the next change)
      later(() => { squash(h, .7); api.sfx('answered'); if (window.Magic) Magic.glitter(h.x + (X - 100) * z, BASE - 300 * z + Y * z - 20, 8, 80); }, 300);
    };
    if (!window.Crowd || !Crowd.actor || builders > (TV ? 0 : 1) || visiting || queue.length) return place();
    builders++;
    let up = false; const giveUp = setTimeout(() => { if (!up) { up = true; builders--; place(); } }, 2500); // (the elf is busy: it goes up without)
    Crowd.actor(['Pip the elf', 'Juniper the elf'][h.i % 2], .62 * Math.max(.8, z), $('#crowdDoor'), (e) => {
      if (up || h.left || screenName !== 'lobby') { e.end(); if (!up) { up = true; clearTimeout(giveUp); builders--; again(); } return; }
      up = true; clearTimeout(giveUp); let done = false; e.done = () => { if (!done) { done = true; builders--; if (h.busy && !placed) again(); } }; let placed = false;
      const door = h.x + (L.dx) * z, side = bit === 'left' ? -1 : bit === 'right' || bit === 'garden' ? 1 : h.i % 2 ? 1 : -1, spot = door + side * (bit === 'garden' ? 26 : 74) * z;
      e.el.style.zIndex = 9; e.at(door, 704); e.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
      e.to(spot, () => { e.face(-side); e.clip('cheer'); // bang bang bang
        [0, 260, 520].forEach((ms) => e.wait(ms, () => squash(h, .25)));
        e.wait(760, () => { placed = true; place(); });
        e.wait(1700, () => { e.clip('wave'); });
        e.wait(2500, () => e.to(door, () => { e.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }); e.wait(220, e.end); }, 1.9));
      }, 1.9);
    });
  }
  const PUFF = '<svg viewBox="0 0 100 100"><path fill="#fff" d="M24 78Q4 78 6 60 8 46 22 46 20 24 40 22 54 8 68 24 88 22 86 44 98 52 92 66 86 80 72 76 60 90 46 80 34 88 24 78z"/><path fill="#cfd0ee" d="M24 78Q4 78 6 60q20 14 44 10 26 4 42-10 0 20-20 16-12 14-26 4-12 8-22-2z"/></svg>';
  function cloud(x, y, z = 1) {
    for (let i = 0; i < (TV ? 3 : 5); i++) { const s = (90 + i * 14) * z, d = thing(PUFF, x + (i - (TV ? 1 : 2)) * 30 * z, y + (i % 2) * 18 * z, s);
      wait(d.animate([{ transform: 'scale(.1)', opacity: 1 }, { transform: `scale(1.1) rotate(${i * 20 - 30}deg)`, opacity: 1, offset: .35 }, { transform: `translate(${(i - 1.5) * 26}px,-34px) scale(1.35) rotate(${i * 30 - 40}deg)`, opacity: 0 }], { duration: 900 + i * 60, easing: 'ease-out', fill: 'both' })).then(() => d.remove()); }
  }

  // ---------------------------------------------------------------- the menu
  const ART = [
    `<path fill="#1d6a6b" d="M0 0h268v134H0z"/><path d="M134 66L60-20H110zM134 66L170-20h50zM134 66L290 0v50zM134 66L-20 10v44z" fill="#2b8582"/><g transform="rotate(-9 134 84)"><path d="M88 62h92v46H88z" fill="#d8443f"/><path d="M88 62L44 52l10 12-12 10 12 11-12 11 12 9-10 12 44-9zM180 62l44-10-10 12 12 10-12 11 12 11-12 9 10 12-44-9z" fill="#ffcf6b"/><path d="M104 62h13v46h-13zM151 62h13v46h-13z" fill="#fff4df"/></g><path d="M60 26l5 11 12 1-9 8 3 12-11-6-10 6 3-12-9-8 12-1z" fill="#ffcf6b"/><circle cx="206" cy="30" r="8" fill="#ff9d7a"/><circle cx="134" cy="22" r="6" fill="#fff4df"/><path d="M168 18l14 7-13 9z" fill="#8fd6ff"/><path d="M90 20h11v11H90z" fill="#ff9d7a" transform="rotate(20 95 25)"/>`,
    `<path fill="#255d4c" d="M0 0h268v134H0z"/><path d="M0 0h268v10q-22 14-45 0-22 16-45 0-22 14-44 0-22 16-45 0-22 14-44 0Q22 24 0 10z" fill="#174337"/><path d="M62 0V40" stroke="#fff4df" stroke-width="2.5"/><rect x="56" y="33" width="12" height="9" fill="#ffcf6b"/><circle cx="62" cy="64" r="24" fill="#ffcf6b"/><path d="M47.6 59.2q2.4000000000000004-9.600000000000001 12-12" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".6"/><path d="M206 0V34" stroke="#fff4df" stroke-width="2.5"/><rect x="200" y="27" width="12" height="9" fill="#ffcf6b"/><circle cx="206" cy="58" r="24" fill="#8fd6ff"/><path d="M191.6 53.2q2.4000000000000004-9.600000000000001 12-12" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".6"/><path d="M134 0V37" stroke="#fff4df" stroke-width="2.5"/><rect x="128" y="30" width="12" height="9" fill="#ffcf6b"/><circle cx="134" cy="78" r="41" fill="#d8443f"/><path d="M109.4 69.8q4.1000000000000005-16.400000000000002 20.5-20.5" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".6"/><text x="134" y="99" text-anchor="middle" font-family="Mountains of Christmas, serif" font-weight="700" font-size="66" fill="#fff4df">?</text>`,
    `<path fill="#63306b" d="M0 0h268v134H0z"/><path d="M0 40q134-26 268 0M0 60q134-26 268 0M0 80q134-26 268 0M0 100q134-26 268 0" stroke="#a066a4" stroke-width="3" fill="none"/><path d="M31 96q6-6 6-18 0-14 11-14t11 14q0 12 6 18z" fill="#ffcf6b"/><circle cx="48" cy="99" r="5" fill="#ffcf6b"/><path d="M63 92V40" stroke="#ffcf6b" stroke-width="4"/><path d="M91 74q6-6 6-18 0-14 11-14t11 14q0 12 6 18z" fill="#fff4df"/><circle cx="108" cy="77" r="5" fill="#fff4df"/><path d="M123 70V18" stroke="#fff4df" stroke-width="4"/><path d="M149 90q6-6 6-18 0-14 11-14t11 14q0 12 6 18z" fill="#ff9d7a"/><circle cx="166" cy="93" r="5" fill="#ff9d7a"/><path d="M181 86V34" stroke="#ff9d7a" stroke-width="4"/><path d="M205 68q6-6 6-18 0-14 11-14t11 14q0 12 6 18z" fill="#ffcf6b"/><circle cx="222" cy="71" r="5" fill="#ffcf6b"/><path d="M237 64V12" stroke="#ffcf6b" stroke-width="4"/>`,
    `<path fill="#c98434" d="M0 0h268v134H0z"/><path d="M0 24q134 24 268 0" stroke="#fff4df" stroke-width="3" fill="none"/><g transform="translate(54 34) rotate(-6)"><rect x="-29" y="0" width="58" height="70" rx="2" fill="#fff4df"/><rect x="-23" y="6" width="46" height="46" fill="#4f8a8b"/><path d="M-17 52q2-19 17-19t17 19z" fill="#1f3f4a"/><circle cy="23" r="10" fill="#1f3f4a"/><rect x="-4" y="-8" width="8" height="18" rx="2" fill="#c98b52"/></g><g transform="translate(134 38) rotate(3)"><rect x="-29" y="0" width="58" height="70" rx="2" fill="#fff4df"/><rect x="-23" y="6" width="46" height="46" fill="#d8443f"/><path d="M-17 52q2-19 17-19t17 19z" fill="#651d2e"/><circle cy="23" r="10" fill="#651d2e"/><rect x="-4" y="-8" width="8" height="18" rx="2" fill="#c98b52"/></g><g transform="translate(214 33) rotate(7)"><rect x="-29" y="0" width="58" height="70" rx="2" fill="#fff4df"/><rect x="-23" y="6" width="46" height="46" fill="#63306b"/><path d="M-17 52q2-19 17-19t17 19z" fill="#331640"/><circle cy="23" r="10" fill="#331640"/><rect x="-4" y="-8" width="8" height="18" rx="2" fill="#c98b52"/></g>`,
    `<path fill="#31508f" d="M0 0h268v134H0z"/><path d="M0 22q134 30 268 0M0 76q134 30 268 0" stroke="#fff4df" stroke-width="3" fill="none"/><g transform="translate(16 26)"><path d="M0 0h13v32H0z" fill="#2446a0"/><path d="M13 0h13v32H13z" fill="#fff"/><path d="M26 0h13v32H26z" fill="#d8343a"/></g><g transform="translate(76 33)"><path d="M0 0h39v32H0z" fill="#fff"/><circle cx="19" cy="16" r="9" fill="#d8343a"/></g><g transform="translate(150 33)"><path d="M0 0h13v32H0z" fill="#2c8a53"/><path d="M13 0h13v32H13z" fill="#fff"/><path d="M26 0h13v32H26z" fill="#f08a34"/></g><g transform="translate(212 26)"><path d="M0 0h39v32H0z" fill="#1f62a8"/><path d="M11 0h7v32h-7zM0 12h39v7H0z" fill="#ffcf3d"/></g><g transform="translate(36 83)"><path d="M0 0h39v32H0z" fill="#d8343a"/><path d="M11 0h7v32h-7zM0 12h39v7H0z" fill="#fff"/></g><g transform="translate(112 87)"><path d="M0 0h13v32H0z" fill="#2c8a53"/><path d="M13 0h13v32H13z" fill="#fff"/><path d="M26 0h13v32H26z" fill="#d8343a"/></g><g transform="translate(190 83)"><path d="M0 0h39v32H0z" fill="#fff"/><path d="M0 0h39v16H0z" fill="#d8343a"/></g>`,
    `<path fill="#a8374a" d="M0 0h268v134H0z"/><g transform="translate(58 78) rotate(-10)"><path d="M0-34q-8-14 6-30" stroke="#fff4df" stroke-width="3" fill="none"/><path d="M-25-20L-10-38H10L25-20V38H-25z" fill="#ffcf6b"/><circle cy="-26" r="4.5" fill="#8d2d3d"/><circle cy="10" r="14" fill="#a8374a"/><circle cy="10" r="6" fill="#ffcf6b"/></g><g transform="translate(134 80) rotate(4)"><path d="M0-34q-8-14 6-30" stroke="#fff4df" stroke-width="3" fill="none"/><path d="M-25-20L-10-38H10L25-20V38H-25z" fill="#fff4df"/><circle cy="-26" r="4.5" fill="#8d2d3d"/><path d="M-15 24L0-8l15 32z" fill="#255d4c"/></g><g transform="translate(210 78) rotate(11)"><path d="M0-34q-8-14 6-30" stroke="#fff4df" stroke-width="3" fill="none"/><path d="M-25-20L-10-38H10L25-20V38H-25z" fill="#8fd6ff"/><circle cy="-26" r="4.5" fill="#8d2d3d"/><path d="M-14-4h12v12h-12zM2-4h12v12H2zM-14 12h12v12h-12zM2 12h12v12H2z" fill="#31508f"/></g>`,
    `<path fill="#403463" d="M0 0h268v134H0z"/><path d="M52 36h164M52 67h164M52 98h164" stroke="#7d79b8" stroke-width="7" stroke-linecap="round"/><circle cx="92" cy="36" r="15" fill="#ffcf6b"/><circle cx="172" cy="67" r="15" fill="#ff7d6e"/><circle cx="118" cy="98" r="15" fill="#8fe0b0"/>`,
    `<path fill="#7c2338" d="M0 0h268v134H0z"/><path d="M45 0v134M90 0v134M178 0v134M223 0v134" stroke="#6c1c30" stroke-width="22"/><path d="M84 134l22-122M184 134L162 12" stroke="#8a5a3c" stroke-width="8" stroke-linecap="round"/><path fill="#e3b455" d="M74 12h120v96H74z"/><path fill="#fffdf6" d="M83 21h102v78H83z"/><circle cx="134" cy="66" r="17" fill="none" stroke="#2b2140" stroke-width="4"/><path d="M116 60q2-28 30-26l16 10-10 2 0 14" fill="none" stroke="#d8362f" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M118 74q4 21 17 18 14 1 16-18" fill="none" stroke="#3a86e0" stroke-width="4" stroke-linecap="round"/><path d="M128 64v3M140 64v3" stroke="#2b2140" stroke-width="5" stroke-linecap="round"/><path d="M228 122l-34-50" stroke="#c98f58" stroke-width="9" stroke-linecap="round"/><path d="M198 78l-11-7-9-17q16 0 23 13z" fill="#2f9e57"/><path d="M14 104c0-19 52-21 52 2 0 15-52 17-52-2z" fill="#c98f58"/><circle cx="28" cy="101" r="5" fill="#d8362f"/><circle cx="41" cy="97" r="5" fill="#ffcc33"/><circle cx="53" cy="104" r="5" fill="#3a86e0"/>`,
  ];
  const flagsOnly = (st) => { const p = st.picturePacks || []; return p.length > 0 && p.every((id) => id.startsWith('flags-of-')); };
  const packNames = (st) => S.packs.filter((p) => (st.selectedPacks || []).includes(p.id)).map((p) => p.name);
  const list2 = (a) => (a.length > 3 ? `${a.slice(0, 3).join(', ')} and ${a.length - 3} more` : a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || 'No question packs ticked yet');
  const CARDS = [
    { key: 'quiz', n: 'Quiz', art: 1, go: () => api.start(), info: (st) => `${list2(packNames(st))}. ${st.questionCount} questions` },
    { key: 'mix', n: 'Party mix', art: 0, go: () => api.start('mix'), info: (st) => `Questions, songs, pictures and logos, all shuffled together. ${st.questionCount} questions` },
    { key: 'music', n: 'Music', art: 2, go: () => api.openPicker('music'), info: () => 'Name that tune. Choose your decades next' },
    { key: 'pictures', n: 'Pictures', art: 3, go: () => api.openPicker('faces'), info: () => 'Whose face is this? Choose who to include next' },
    { key: 'flags', n: 'Flags', art: 4, go: () => api.openPicker('flags'), info: () => 'Every flag in the world. Choose your continents next' },
    { key: 'logos', n: 'Logos', art: 5, go: () => api.openPicker('logos'), info: () => 'Whose logo is this? Choose the categories next' },
    { key: 'sketch', n: 'Sketchy Santa', art: 7, go: () => api.start('sketch'), info: () => 'Not a quiz! Draw something daft on your phone, then fool everybody with fake titles. 3 players or more' },
    { key: 'settings', n: 'Settings', art: 6, go: () => api.openSettings(), info: () => 'Questions, voice, music, weather and how it all looks' },
  ];
  const art = (i) => `<svg viewBox="0 0 268 134" preserveAspectRatio="xMidYMid slice">${ART[i]}</svg>`;
  function pick(i) {
    sel = (i + CARDS.length) % CARDS.length;
    root.querySelectorAll('.card').forEach((c, j) => c.classList.toggle('on', j === sel));
    if (S) $('#info').textContent = CARDS[sel].info(S.settings);
  }
  const press = () => { if (visiting && !held) goHome(); CARDS[sel].go(); };
  const blocked = () => document.querySelector('.settings-modal, #start');
  const holdFocus = () => { if (TV && active && screenName === 'lobby' && !blocked()) { const c = root.querySelectorAll('.card')[sel]; if (document.activeElement !== c) c.focus({ preventScroll: true }); } };

  // ---------------------------------------------------------------- lobby
  function sleeps() {
    const d = new Date();
    if (d.getMonth() !== 11 || d.getDate() > 25) return '';
    const n = 25 - d.getDate();
    return n === 0 ? 'Merry Christmas!' : n === 1 ? 'One more sleep!' : `${n} sleeps to go`;
  }
  let titleSig = '', settle = 0;
  function lobby() {
    const st = S.settings, w = S.weather;
    const h1 = $('h1'), sig = st.title + st.headingFont, scan = $('#board b');
    if (scan.dataset.f !== st.headingFont) { scan.dataset.f = st.headingFont; const go = () => { scan.style.fontSize = ''; let f = parseFloat(getComputedStyle(scan).fontSize); while (f > 30 && scan.scrollWidth > scan.clientWidth) scan.style.fontSize = --f + 'px'; }; go(); if (document.fonts) document.fonts.load(`700 40px ${JSON.stringify(st.headingFont)}`).then(go, () => {}); }
    if (titleSig !== sig) {
      titleSig = sig; h1.textContent = st.title;
      const fitTitle = () => { let f = 124; do { f -= 4; h1.style.fontSize = f + 'px'; } while (f > 52 && (h1.offsetHeight > 250 || h1.scrollWidth > h1.clientWidth)); };
      fitTitle(); if (document.fonts) document.fonts.ready.then(fitTitle);
    }
    const wx = w && w.icon ? `${w.text}, ${w.temp}°C in ${w.place}` : '';
    if (!visiting) $('#wx').textContent = [wx, sleeps()].filter(Boolean).join('. ');
    const top = S.fame && S.fame.top[0];
    if (!visiting) $('#champ').textContent = top ? `Reigning champion: ${top.name}, ${top.wins} ${top.wins === 1 ? 'win' : 'wins'}` : '';
    const img = $('#qr img');
    if (S.qr && img.src !== S.qr) img.src = S.qr;
    $('#board .url').textContent = S.joinUrl.replace(/^http:\/\//, '');
    $('#board .wifi').textContent = S.wifi ? `Wi-Fi: ${S.wifi}` : 'On the home Wi-Fi';
    $('#info').textContent = CARDS[sel].info(st);
    if (syncHouses()) { quietSince = Date.now(); if (visiting && !held) goHome(); if (window.Town) Town.react('join'); if (here.length) flicker(here[here.length - 1].x); if (window.Crowd && here.length) Crowd.greet(here[here.length - 1].p.name); }
    holdFocus();
  }
  function sky() {
    const st = S.settings, text = (S.weather && S.weather.text) || '';
    const rain = /rain|drizzle|shower|storm|thunder/i.test(text) && !/snow|sleet/i.test(text);
    // Rain only in the lobby (it's the real weather outside); the show itself always gets snow.
    const inLobby = screenName === 'lobby';
    tv.classList.toggle('raining', rain && inLobby);
    tv.classList.toggle('snowing', st.snow !== false && !(rain && inLobby));
    if (rain && !$('#r1').style.background) paintRain();
    tv.classList.toggle('night', baked || !inLobby || late());
    tv.classList.toggle('nolights', st.lights === false);
  }

  // Every few minutes, when nobody's busy, the camera wanders off to see what's going on elsewhere.
  let visiting = false, quietSince = Date.now(), nextVisit = Date.now() + 75000, placeNo = Math.floor(Math.random() * 3), placeEl = null, placeName = '', hint = 0, held = ''; // held: the view somebody chose with Up and Down, which then stays
  function visit(name) {
    if (!window.Places || visiting || screenName !== 'lobby') return false;
    const n = name || Places.names[placeNo++ % Places.names.length];
    visiting = true; placeName = n;
    placeEl = Places.build(n, { tv: TV });
    $('#place').replaceChildren(placeEl);
    root.offsetWidth;
    folk('off');
    $('#wx').textContent = Places.title(n); $('#champ').textContent = '';
    requestAnimationFrame(() => requestAnimationFrame(() => visiting && tv.classList.add('visit')));
    later(() => { if (!held) goHome(); }, 27000);
    return true;
  }
  if (TV) setTimeout(() => window.Places && Places.ready(), 4000);
  // Up and Down on the lobby's buttons: the village, then each of the other places, round and round.
  function flick(d) {
    if (!active || !window.Places || screenName !== 'lobby' || blocked()) return false;
    const all = ['home', ...Places.names], n = all[(all.indexOf(visiting ? placeName : 'home') + d + all.length) % all.length];
    held = n;
    if (n === 'home') goHome();
    else if (!visiting) visit(n);
    else {
      const old = placeEl; placeName = n; placeEl = Places.build(n, { tv: TV }); Places.stop(old);
      $('#place').replaceChildren(placeEl); placeEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350 });
      $('#wx').textContent = Places.title(n);
    }
    $('#info').textContent = 'Press Up or Down to change the view'; clearTimeout(hint); hint = setTimeout(() => pick(sel), 5000);
    return true;
  }
  function goHome() {
    if (!visiting) return;
    visiting = false; nextVisit = Date.now() + 150000 + Math.random() * 60000;
    tv.classList.remove('visit');
    const el = placeEl; placeEl = null;
    setTimeout(() => { if (el) { if (window.Places) Places.stop(el); el.remove(); } }, 1700);
    if (screenName === 'lobby') { folk('lobby'); if (S) lobby(); }
  }
  setInterval(() => {
    if (!active || calm || screenName !== 'lobby' || document.hidden) return;
    if (blocked()) { quietSince = Date.now(); return; }
    if (held) { if (held !== 'home' && !visiting && Date.now() - quietSince > 1500) visit(held); return; }
    if (!visiting && Date.now() > nextVisit && Date.now() - quietSince > 25000 && !round && !builders && !(window.Magic && Magic.on())) visit();
  }, 3000);
  // On a slow TV, thin the crowd out rather than let it stutter: time the frames now and then and ease off (or back up) a step.
  // The TV starts with a smaller crowd and earns the rest; once it has struggled, it waits a few minutes before trying more again.
  let level = TV ? 1 : 2, slow = 0, quick = 0, most = 2, retry = 0;
  const crowd = () => { if (window.Folk && Folk.limit) Folk.limit(level); if (window.Town && Town.limit) Town.limit(level); if (window.Crowd) Crowd.limit(Math.max(1, level)); /* (never an empty street) */ if (window.Land) Land.limit(level); if (window.Magic) Magic.limit(level); root.classList.toggle('lite', level < 1); };
  // Questions keep their villagers too, unless a Fire TV can barely keep up (twice running): then the street empties
  // for the questions, so the song or picture gets the power, and fills again on every other screen and in the next lobby.
  let tired = 0;
  function gauge() {
    const asking = TV && screenName === 'q' && tired < 2;
    if (!active || !(asking || screenName === 'lobby') || document.hidden || blocked()) return;
    const was = screenName;
    let n = 0; const t0 = performance.now();
    requestAnimationFrame(function f(t) {
      n++;
      if (t - t0 < 2000) return requestAnimationFrame(f);
      const fps = n * 1000 / (t - t0);
      if (screenName !== was) return; // (changing screens is always a bit slow: that doesn't count)
      if (asking) { tired = fps < 20 ? tired + 1 : 0; if (tired > 1) folk('question'); return; }
      slow = fps < (TV ? 46 : 36) ? slow + 1 : 0; quick = fps > 54 ? quick + 1 : 0;
      if (level > 0 && (slow >= (TV ? 1 : 2) || fps < 22)) { level--; most = level; slow = quick = 0; clearTimeout(retry); retry = setTimeout(() => { most = Math.min(2, most + 1); }, 180000); }
      else if (quick >= 3 && level < most) { level++; quick = 0; }
      crowd();
    });
  }
  if (!calm) { setInterval(gauge, 10000); if (TV) setTimeout(gauge, 5000); }
  const sceneOf = () => ({ lobby: 'lobby', q: 'question', scores: 'scores', final: 'final' }[screenName] || 'off');
  const folk = (scene) => { if (scene === 'question' && tired > 1) scene = 'off'; if (scene === 'lobby') tired = 0; if (window.Folk) Folk.scene(scene); if (window.Town) Town.scene(scene === 'lobby' ? 'lobby' : 'off'); if (window.Crowd) Crowd.scene(scene); if (window.Land) Land.scene(scene); if (window.Magic) Magic.scene(scene); };

  // Stickers from the phones do things in the village: snowballs, fireworks, presents. The rest puff out of your chimney.
  const wait = (a) => new Promise((r) => { a.onfinish = a.oncancel = r; });
  function thing(html, x, y, size) {
    const d = document.createElement('div');
    d.className = 'thing'; d.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;margin:-${size / 2}px;font-size:${size * .8}px;line-height:${size}px`;
    d.innerHTML = `<div>${html}</div>`;
    $('#things').append(d);
    return d;
  }
  // Fly in an arc: the outer box slides sideways, the inner one goes up and down.
  function arc(d, dx, dy, high, ms, spin = 360) {
    d.firstChild.animate([{ transform: 'translateY(0) rotate(0)', easing: 'cubic-bezier(.2,.7,.5,1)' }, { transform: `translateY(${-high}px) rotate(${spin / 2}deg)`, offset: .5, easing: 'cubic-bezier(.5,0,.8,.3)' }, { transform: `translateY(${dy}px) rotate(${spin}deg)` }], { duration: ms, fill: 'forwards' });
    return wait(d.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${dx}px)` }], { duration: ms, fill: 'forwards' }));
  }
  const roofY = (h) => BASE - 300 * zoom + (h.look.roofTop + 30) * zoom;
  const shake = (h) => { const r = h.el.querySelector('.rise'); if (r) r.animate([0, -3, 3, -2, 2, 0].map((a) => ({ transform: `rotate(${a}deg)` })), { duration: 420 }); };
  const SPLAT = '<svg viewBox="0 0 100 100"><path fill="#fff" d="M50 14c9 0 11 12 18 14s17-6 21 2-6 14-5 21 13 12 8 20-17 1-23 6-6 17-16 17-9-13-16-16-18 6-23-2 7-13 6-20S7 44 11 36s16 0 23-5 7-17 16-17z"/><circle cx="14" cy="80" r="6" fill="#fff"/><circle cx="90" cy="16" r="7" fill="#fff"/><circle cx="84" cy="88" r="5" fill="#fff"/></svg>';
  const present = (i) => { const [c1, , c2] = PAL[i % 6]; return `<svg viewBox="0 -10 44 56" overflow="visible"><path d="M3 14h38v30H3z" fill="${c1}"/><path d="M0 8h44v10H0z" fill="${c1}"/><path d="M0 18h44v4H0z" fill="#231a48" opacity=".25"/><path d="M18 8h8v36h-8z" fill="${c2}"/><path d="M22 8Q6 4 10-4 18-8 22 8 26-8 34-4 38 4 22 8z" fill="none" stroke="${c2}" stroke-width="5"/></svg>`; };
  let bangs = null;
  function bang(x, y, size = 420) {
    if (!bangs) bangs = burstImages();
    const d = thing(`<img alt="" src="${bangs[Math.floor(Math.random() * bangs.length)]}">`, x, y, size);
    wait(d.animate([{ transform: 'scale(.05)', opacity: 1, easing: 'cubic-bezier(.1,.7,.3,1)' }, { transform: 'scale(1)', opacity: 1, offset: .45 }, { transform: 'translateY(30px) scale(1.06)', opacity: 0 }], { duration: 2000, fill: 'both' })).then(() => d.remove());
  }
  async function snowball(h, target) {
    const y = roofY(h), others = here.filter((x) => x !== h), t = target || others[Math.floor(Math.random() * others.length)];
    const tx = t ? t.x : MX, ty = t ? BASE - 110 * zoom : 520;
    const ball = thing('<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="#fff"/><path d="M8 27q12 12 27-2-4 13-15 13-8 0-12-11z" fill="#c9c8ea"/></svg>', h.x, y, 46);
    api.sfx('whoosh');
    await arc(ball, tx - h.x, ty - y, 170 + Math.abs(tx - h.x) * .18, 900);
    ball.remove();
    if (t) shake(t);
    const s = thing(SPLAT, tx, ty, 130);
    wait(s.animate([{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(1.1)', opacity: 1, offset: .08 }, { transform: 'scale(1)', opacity: 1, offset: .7 }, { transform: 'translateY(26px) scale(1,1.15)', opacity: 0 }], { duration: 2600, fill: 'both' })).then(() => s.remove());
  }
  async function rocket(h) {
    const y = roofY(h), up = 190 + Math.random() * 130, r = thing('<svg viewBox="0 0 40 40"><path d="M20 2l7 12v14H13V14z" fill="#d8443f"/><path d="M13 20h14v5H13z" fill="#fff4df"/><path d="M15 29h10l-5 11z" fill="#ffcf6b"/></svg>', h.x, y, 46);
    api.sfx('whoosh');
    await wait(r.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${up - y}px)` }], { duration: 750, easing: 'cubic-bezier(.3,.6,.6,1)', fill: 'both' }));
    r.remove(); bang(h.x, up);
  }
  async function sticker(fx) {
    if (screenName !== 'lobby' || calm) return false;
    const h = here.find((x) => x.p.name === fx.name);
    if (!h || (visiting && held)) return false;
    if (visiting) goHome();
    if ($('#things').children.length > (TV ? 5 : 10)) return true; // busy enough already
    const y = roofY(h);
    if (fx.sticker === '❄️' || fx.sticker === '⛄') await snowball(h, null);
    else if (['🥳', '🔥', '👏'].includes(fx.sticker)) await rocket(h);
    else if (fx.sticker === '🎁') {
      const x = MX - 110 + Math.random() * 220, g = thing(`<svg class="chute" viewBox="0 0 60 60"><path d="M2 32Q4 4 30 4t28 28q-7-6-14 0-7-6-14 0-7-6-14 0-7-6-14 0z" fill="#d8443f"/><path d="M16 32L30 58 44 32" stroke="#fff4df" stroke-width="2" fill="none"/></svg>${present(h.i)}`, x, 90, 70);
      await wait(g.animate([{ transform: 'translate(-60px,-160px) rotate(8deg)' }, { transform: 'translate(40px,150px) rotate(-8deg)', offset: .35, easing: 'ease-in-out' }, { transform: 'translate(-30px,420px) rotate(6deg)', offset: .75, easing: 'ease-in-out' }, { transform: 'translate(0,608px) rotate(0)' }], { duration: 3600, fill: 'both' }));
      wait(g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1200, delay: 1500, fill: 'both' })).then(() => g.remove());
    } else {
      const e = thing(esc(fx.sticker), h.x + 30 * zoom, y, 110);
      if (fx.sticker === '🎄' || fx.sticker === '❤️') shake(h);
      await wait(e.animate([{ transform: 'translate(0,20px) scale(.2)', opacity: 0 }, { transform: 'translate(8px,-60px) scale(1)', opacity: 1, offset: .22 }, { transform: 'translate(-14px,-190px) scale(1.05)', opacity: 1, offset: .7 }, { transform: 'translate(16px,-300px) scale(1.15)', opacity: 0 }], { duration: 3200, fill: 'both' }));
      e.remove();
    }
    return true;
  }

  // Messages from the phones pop up as a speech bubble from that person's house.
  function chat(fx) {
    if (fx.sticker) { if (screenName !== 'lobby' || calm || !here.some((x) => x.p.name === fx.name)) return false; sticker(fx); if (!fx.text) return true; }
    if (screenName !== 'lobby' || !fx.text) return false;
    const h = here.find((x) => x.p.name === fx.name);
    if (!h || (visiting && held)) return false;
    if (visiting) goHome();
    const old = h.el.querySelector('.say'); if (old) old.remove();
    const d = document.createElement('div');
    d.className = 'say' + (h.x > MX ? ' left' : '');
    d.style.setProperty('--z', 1 / zoom);
    d.textContent = fx.text;
    h.el.style.zIndex = 5; h.el.firstChild.append(d);
    const high = 404 - (roofY(h) - 22 * zoom - d.offsetHeight); // keep clear of the title and the champion's name
    if (high > 0) d.style.bottom = `calc(360px - var(--roof) + ${22 - high / zoom}px)`;
    d.onanimationend = (e) => { if (e.target === d) { d.remove(); layout(); } };
    return true;
  }

  // ---------------------------------------------------------------- what the phones' own buttons do (home.js)
  const byId = (id) => here.find((x) => x.id === id), crowded = () => $('#things').children.length > (TV ? 5 : 10);
  function news(fx) {
    if (fx.type === 'meter') return meter(fx.v);
    if (screenName !== 'lobby' || calm || (visiting && held)) return;
    if (visiting) goHome();
    const h = byId(fx.from || fx.id);
    if (fx.type === 'throw') { const to = byId(fx.to); if (h && to && !crowded()) snowball(h, to); }
    if (fx.type === 'do' && h) {
      if (fx.what === 'firework' && !crowded()) rocket(h);
      if (fx.what === 'dance') dance(h);
      if (fx.what === 'snow' && window.Magic) Magic.play('blizzard');
    }
    if (fx.type === 'magic' && window.Magic) { meter(0); Magic.treat(); api.sfx('fanfare'); }
    if (fx.type === 'gold') { chat({ name: fx.name, text: `I caught a golden ${fx.who}!` }); if (h && window.Magic) { Magic.glitter(h.x, roofY(h), 16, 200, ['#ffcf6b', '#fff4c2', '#ffe08a']); Magic.play('dance'); } if (window.Crowd) Crowd.cheer(true); api.sfx('fanfare'); }
  }
  function dance(h) {
    const r = h.el.querySelector('.rise'); if (!r || !window.Magic) return;
    Magic.boogie(r);
    if (!crowded()) ['♪', '♫'].forEach((n, i) => { const e = thing(`<b style="color:${['#ffcf6b', '#ff9dcc'][i]}">${n}</b>`, h.x + (i ? 40 : -40), roofY(h), 70); wait(e.animate([{ transform: 'translateY(20px) rotate(-14deg) scale(.4)', opacity: 0 }, { transform: 'translateY(-40px) rotate(12deg)', opacity: 1, offset: .3 }, { transform: 'translateY(-150px) rotate(-12deg)', opacity: 0 }], { duration: 2400, delay: i * 700, fill: 'both' })).then(() => e.remove()); });
  }
  // The Christmas magic everybody is making together. When it's full, something wonderful happens.
  let shown = 0;
  function meter(v) { v = Math.max(0, Math.min(1, v || 0)); if (v === shown) return; shown = v; const m = $('#meter'); m.classList.toggle('on', v > 0); m.querySelector('i').style.transform = `scaleX(${v})`; }

  // Postie Paula. Nobody can read a letter until she has actually posted it: posted() is what tells the server.
  const LETTER = '<svg viewBox="0 0 60 44"><path d="M2 4h56v36H2z" fill="#fff4df"/><path d="M2 4l28 22L58 4M2 40l20-20M58 40L38 20" stroke="#c9b48c" stroke-width="2.500" fill="none"/><circle cx="30" cy="25" r="7" fill="#d8443f"/></svg>';
  let round = null;
  function post(fx, posted) {
    const h = byId(fx.to); if (screenName !== 'lobby' || !h || round) return false;
    if (calm || !window.Crowd || !Crowd.actor) { Look.toast(`📮 A letter for ${fx.name}!`); posted(); return true; }
    if (visiting) { if (held) return false; goHome(); }
    const from = h.x > MX ? 1500 : -70, k = .74 * Math.max(.85, zoom), free = () => { round = null; };
    round = setTimeout(free, 30000);
    Crowd.actor('Postie Paula', k, $('#crowdDoor'), (p) => {
      if (screenName !== 'lobby' || !byId(fx.to)) { clearTimeout(round); free(); return p.end(); }
      let gave = false; p.done = () => { clearTimeout(round); free(); };
      const door = () => h.x + h.look.dx * zoom, side = from < h.x ? -1 : 1, brisk = (to) => Math.max(1.5, Math.abs(to - p.x) / (p.s.loops.walk.v * 6)), stride = (v) => { if (p.flick) p.flick.playbackRate = Math.min(2, v * .8); };
      p.el.style.zIndex = 10; p.at(from, 706);
      let to = door() + side * 46 * zoom, v = brisk(to);
      p.to(to, () => {
        p.clip('wave'); p.say(['Post!', `Letter for ${fx.name}!`, 'Ooh, this one’s heavy!', 'Sign here. Only joking.', 'It came by sledge!'][Math.floor(Math.random() * 5)], 2300);
        p.wait(900, () => {
          const e = thing(LETTER, p.x - side * 20 * zoom, 706 - 52 * k, 54);
          arc(e, door() - p.x + side * 20 * zoom, 14, 46, 620, -side * 20).then(() => {
            e.remove(); if (gave || h.left) return; gave = true; posted(); shake(h); api.sfx('reveal');
            const m = thing(LETTER, h.x, roofY(h) - 20, 96); // and up it pops, so the whole room can see who's got mail
            wait(m.animate([{ transform: 'translateY(40px) scale(.1)', opacity: 0 }, { transform: 'translateY(-34px) scale(1.15) rotate(-8deg)', opacity: 1, offset: .2 }, { transform: 'translateY(-26px) scale(1) rotate(7deg)', opacity: 1, offset: .5 }, { transform: 'translateY(-34px) scale(1) rotate(-6deg)', opacity: 1, offset: .8 }, { transform: 'translateY(-90px) scale(.6)', opacity: 0 }], { duration: 3000, fill: 'both' })).then(() => m.remove());
          });
        });
        p.wait(2700, () => { v = brisk(from); p.to(from, p.end, v); stride(v); });
      }, v); stride(v);
    });
    return true;
  }

  // The runaway elf, back from the phones.
  const elf = (fx) => active && window.Crowd && Crowd.elf(fx);

  // ---------------------------------------------------------------- the billboard at the start of a game
  const MODE_CARD = { quiz: 'quiz', mix: 'mix', music: 'music', pictures: 'pictures', logos: 'logos' };
  const GEE = { quiz: 'Phones at the ready', mix: 'Hats on, here we go', music: 'Ears at the ready', pictures: 'Eyes on the telly', flags: 'Around the world we go', logos: 'Shopping done yet?' };
  function intro() {
    const key = S.mode === 'pictures' && flagsOnly(S.settings) ? 'flags' : MODE_CARD[S.mode] || 'quiz';
    const card = CARDS.find((c) => c.key === key), unit = { music: 'songs', pictures: 'pictures', flags: 'flags', logos: 'logos' }[key] || 'questions';
    $('#dest h2').textContent = card.n;
    $('#dest p').textContent = `${S.total} ${unit}. ${GEE[key]}!`;
    $('#bill .pic').innerHTML = art(card.art);
    const b = $('#count b');
    let shown = 99;
    b.textContent = '';
    (function tick() {
      if (!active || !S || S.phase !== 'intro') return;
      const n = Math.max(1, Math.min(shown, Math.ceil((S.deadline - api.now()) / 1000)));
      if (S.deadline && n !== shown) {
        shown = n; b.textContent = n;
        b.classList.remove('hit'); b.offsetWidth; b.classList.add('hit');
        if (n <= 3) api.sfx('tick');
      }
      later(tick, 100);
    })();
  }

  // ---------------------------------------------------------------- question screens (built by host.js, dressed up here)
  function dress(app) {
    const q = S.question, prog = app.querySelector('.qprog'), text = app.querySelector('.qtext');
    if (q.total <= 30) {
      const cols = ['#ffcf6b', '#ff7d6e', '#8fe0b0', '#8fd6ff'];
      prog.className = 'qbulbs';
      prog.innerHTML = Array.from({ length: q.total }, (_, i) => `<i class="${i < q.index ? 'lit' : i === q.index ? 'lit now' : ''}" style="background:${cols[i % 4]}"></i>`).join('');
    }
    if (text) text.insertAdjacentHTML('beforeend', cap('qcap'));
    app.querySelectorAll('.option').forEach((o) => { o.classList.add('cracker'); o.insertAdjacentHTML('afterbegin', '<i class="ck l"></i><i class="ck r"></i>'); });
    fitQuestion(app);
    if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => app.querySelector('.question') && fitQuestion(app));
  }
  // Long questions and big text settings: shrink a little until it all fits above the houses.
  function fitQuestion(app, again) { // again: the fun fact has just arrived, so carry on from the size it already is
    const el = app.querySelector('.question'), last = app.querySelector('[data-fact]');
    const from = again ? parseFloat(app.style.getPropertyValue('--fit')) || 1 : 1;
    const least = .55 / Math.max(1, S.settings.tvScale || 1);
    if (!again) app.style.setProperty('--fit', 1);
    const fits = () => last.offsetTop + last.offsetHeight <= el.clientHeight + 2;
    if (from <= least || fits()) return;
    // The biggest size that fits, a step of .03 at a time, found by halving: each try makes the browser lay the page out again.
    const size = (n) => app.style.setProperty('--fit', (from - .03 * n).toFixed(2));
    let lo = 1, hi = Math.max(1, Math.ceil((from - least) / .03 - 1e-9));
    while (lo < hi) { const n = (lo + hi) >> 1; size(n); if (fits()) hi = n; else lo = n + 1; }
    size(lo);
  }
  // Every player has a little house along the bottom. The lights come on when they've answered.
  const mini = (p) => { const h = here.find((x) => x.id === p.id), [wall, roof] = h ? h.look.colours : PAL[0];
    return `<svg viewBox="0 0 120 112"><path d="M18 56L60 16l42 40v52H18z" fill="${wall}"/><path d="M60 16l42 40v52H60z" fill="#231a48" opacity=".15"/><path d="M4 58L60 8l56 50-8 8L60 26 12 66z" fill="${roof}"/><path d="M60 2L2 58q-2 9 6 8 6 0 8-7 6 5 11-4l33-30 33 30q5 9 11 4 2 7 8 7 8 1 6-8z" fill="#eef0fb"/><g class="bulbs"></g><circle cx="60" cy="74" r="29" fill="#fff4df"/><circle cx="60" cy="74" r="25" fill="#2d2a55"/></svg><svg class="glow" viewBox="0 0 120 112"><circle cx="60" cy="74" r="25" fill="#ffc766"/><ellipse cx="60" cy="109" rx="56" ry="6" fill="#ffcf8a" opacity=".7"/></svg>`; };
  const STAR = '<svg viewBox="0 0 100 100"><path fill="#ffcf6b" d="M50 0l7 28 18-22-5 28 27-9-20 20 23 5-23 6 20 19-27-8 5 27-18-21-7 27-7-27-18 21 5-27-27 8 20-19-23-6 23-5L3 25l27 9-5-28 18 22z"/><path fill="#fff4df" d="M50 24l4 17 13-9-7 14 17 4-17 4 7 14-13-9-4 17-4-17-13 9 7-14-17-4 17-4-7-14 13 9z"/></svg>';
  function pull() { // the right cracker goes bang
    const o = document.querySelector('.options.revealed .option.correct');
    if (!o || o.classList.contains('pulled')) return;
    o.classList.add('pulled');
    if (calm) return;
    const b = document.createElement('span');
    b.className = 'ck-bang'; b.innerHTML = STAR; o.append(b);
    b.animate([{ transform: 'scale(.1) rotate(-30deg)', opacity: 1 }, { transform: 'scale(1.25) rotate(8deg)', opacity: 1, offset: .35 }, { transform: 'scale(1.5) rotate(20deg)', opacity: 0 }], { duration: 750, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'both' });
    setTimeout(() => b.remove(), 800);
  }
  function strip(el, reveal) {
    if (reveal) { requestAnimationFrame(() => { const a = el.closest('.app'); if (a) fitQuestion(a, true); }); setTimeout(pull, TV ? 260 : 30); }
    const list = S.players.filter((p) => p.connected || p.answered).sort((a, b) => place(a) - place(b));
    el.style.setProperty('--n', Math.max(7, list.length));
    el.classList.toggle('many', list.length > 7);
    const ids = new Set(list.map((p) => p.id));
    [...el.children].forEach((c) => { if (!ids.has(c.dataset.id)) c.remove(); });
    for (const p of list) {
      let c = [...el.children].find((x) => x.dataset.id === p.id);
      if (!c) {
        c = document.createElement('div'); c.dataset.id = p.id;
        c.innerHTML = `${mini(p)}<span class="av">${esc(p.avatar)}</span><span class="nm">${esc(p.name)}</span>`;
        el.append(c);
      }
      const cls = 'vh' + (p.answered ? ' done' : '') + (reveal ? (p.correct ? ' right' : ' wrong') : '');
      if (c.className !== cls) c.className = cls;
      if (c.dataset.r !== String(p.correctCount)) { c.dataset.r = p.correctCount; c.querySelector('.bulbs').innerHTML = House.string([[9, 66], [60, 15], [111, 66]], p.correctCount, 12, 4); }
      if (reveal && p.gain && !c.querySelector('.gain')) c.insertAdjacentHTML('beforeend', `<span class="gain">+${nf(p.gain)}</span>`);
    }
    if (reveal && list.some((p) => p.correct)) { if (window.Folk) Folk.cheer(); if (window.Crowd) Crowd.cheer(); }
  }
  const place = (p) => { const i = here.findIndex((h) => h.id === p.id); return i < 0 ? 99 : i; };

  // ---------------------------------------------------------------- score race: everyone's sleigh flies as far as their score
  const TRAIL = ['255,207,107', '255,125,110', '143,214,255', '143,224,176', '214,150,255', '255,177,102', '255,150,190'];
  function race(state, before) {
    const was = (p) => before.get(p.id) || 0;
    const show = S.players.length > 7 ? 6 : 7;
    const flying = S.players.slice(0, show).sort((a, b) => was(b) - was(a)), n = flying.length;
    const top = Math.max(1, ...S.players.map((p) => p.score)), X = (v) => 570 + v / top * 910;
    const gap = Math.min(150, 800 / n), y0 = 190 + (800 - gap * n) / 2;
    const q = S.question, leaders = S.players.filter((p) => p.score === S.players[0].score);
    const lead0 = S.players.length ? Math.max(...S.players.map(was)) : 0;
    $('#race h2').textContent = q ? `After question ${q.index + 1}` : 'The scores so far';
    $('#lanes').innerHTML = flying.map((p, i) => {
      const h = here.find((x) => x.id === p.id), c = h ? h.look.colours[0] : PAL[i % 6][0];
      return `<div class="lane ${lead0 && was(p) === lead0 ? 'lead' : ''}" data-id="${p.id}" style="top:${y0 + i * gap}px;transform:translateX(${X(was(p))}px)"><div class="trail" style="background:linear-gradient(90deg,rgba(${TRAIL[i % 7]},0) 10%,rgba(${TRAIL[i % 7]},.62))"></div><div class="who"><span>${esc(p.name)}</span><b>${nf(was(p))}</b></div><div class="bob" style="animation-delay:-${i * .37}s">${sled(c, '#ffcf6b', '#a8714e', 1)}<i>${esc(p.avatar)}</i></div><svg class="crown" viewBox="0 0 44 36"><path d="M2 8l10 9L22 0l10 17 10-9-5 27H7z" fill="#ffcf6b"/></svg></div>`;
    }).join('');
    $('#restline').textContent = S.players.slice(show).map((p) => `${p.rank}. ${p.name} ${nf(p.score)}`).join('   ');
    const lanes = flying.map((p) => ({ p, el: $(`.lane[data-id="${p.id}"]`), from: was(p) }));
    later(() => {
      const t0 = performance.now(), ms = 2600;
      lanes.forEach((l) => { l.el.style.transform = `translateX(${X(l.p.score)}px)`; });
      api.sfx('whoosh');
      (function up() {
        const t = Math.min(1, (performance.now() - t0) / ms), e = 1 - Math.pow(1 - t, 3);
        lanes.forEach((l) => { l.el.querySelector('b').textContent = nf(l.from + (l.p.score - l.from) * e); });
        if (t < 1) later(up, TV ? 140 : 70);
      })();
      later(() => {
        if (!leaders.length || !leaders[0].score) return;
        lanes.forEach((l) => l.el.classList.toggle('lead', leaders.includes(l.p)));
        const wasLeader = lead0 && was(leaders[0]) === lead0;
        $('#race h2').textContent = leaders.length > 1 ? "It's neck and neck!" : wasLeader ? `${leaders[0].name} is still in front` : `${leaders[0].name} takes the lead!`;
        api.sfx('reveal');
      }, 1500);
    }, 1100);
  }

  // ---------------------------------------------------------------- finale
  function awards(stats) {
    const P = S.players;
    if (P.length < 2) return [];
    const best = (f, min) => { const l = P.map((p) => [p, f(stats.get(p.id) || { first: 0, wrong: 0, best: 0, low: 0 }, p)]).sort((a, b) => b[1] - a[1])[0]; return l && l[1] >= min ? l : null; };
    const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
    const all = [
      ['Biggest fibber', best((x) => x.fibs || 0, 1), (n) => `fooled ${n} ${n === 1 ? 'person' : 'people'}`],
      ['Actual artist', best((x) => x.art || 0, 1), (n) => `understood ${times(n)}`],
      ['Falls for anything', best((x) => x.had || 0, 1), (n) => `fooled ${times(n)}`],
      ['Fastest fingers', best((x) => x.first, 1), (n) => `first ${times(n)}`],
      ['Elf catcher', best((x, p) => p.catches || 0, 1), (n) => `caught him ${times(n)}`],
      ['Best comeback', best((x, p) => x.low - p.rank, 2), (n) => `up ${n} places`],
      ['Hottest streak', best((x) => x.best, 3), (n) => `${n} in a row`],
      ['Most confidently wrong', best((x) => x.wrong, 1), (n) => times(n)],
    ].filter((a) => a[1]);
    // One each first, so the same person doesn't scoop the lot.
    const seen = new Set(), out = [], spare = [];
    for (const a of all.reverse()) (seen.has(a[1][0].id) ? spare : (seen.add(a[1][0].id), out)).push(a);
    return out.concat(spare).slice(0, 3).reverse();
  }
  function finale(state, stats, spoken) {
    syncHouses();
    const P = S.players, winners = P.filter((p) => p.score === P[0].score), done = new Set();
    const pts = (p) => `${nf(p.score)} ${p.score === 1 ? 'point' : 'points'}`;
    if (!$('#fw').children.length) paintFireworks();
    tv.classList.remove('won');
    $('#fin').querySelectorAll('.thing').forEach((e) => e.remove());
    $('#fin h2').textContent = 'And the winner is…'; $('#fin p').textContent = '';
    $('#aw').innerHTML = awards(stats).map(([t, [p, n], say]) => `<div><i>${esc(p.avatar)}</i><span>${t}<br><b>${esc(p.name)}</b> <small>${say(n)}</small></span></div>`).join('');
    $('#finfoot span').textContent = P.slice(3).map((p) => `${p.rank}. ${p.name} ${nf(p.score)}`).join('   ');
    const plaque = (el, p, n) => { el.innerHTML = p ? `${cap()}<i>${esc(p.avatar)}</i><span>${n === 2 ? 'Second' : 'Third'} place<b>${esc(p.name)}</b>${pts(p)}</span>` : ''; el.className = 'plaque'; };
    const tied = winners.length > 1;
    plaque($('#pl2'), tied ? null : P[1], 2); plaque($('#pl3'), tied && winners.length > 2 ? null : P[2], 3);
    const show = (n) => {
      if (done.has(n) || screenName !== 'final') return;
      done.add(n);
      if (n > 1) { const el = $('#pl' + n); if (el.innerHTML) { el.classList.add('in'); api.sfx('reveal'); } return; }
      show(3); show(2);
      if (!P.length) return;
      const w = here.find((h) => h.id === P[0].id), high = w ? parseFloat(w.el.querySelector('.rise').style.getPropertyValue('--roof')) || 0 : 0, z = tied || !w ? 1.12 : Math.min(1.35, 510 / (372 - high)) / zoom, /* (room for the crown, even on top of a flamingo) */ x = tied || !w ? MX : w.x;
      $('#fin h2').textContent = tied ? "It's a tie!" : `${P[0].name} wins!`;
      fitWinner();
      $('#fin p').textContent = tied ? `${winners.map((p) => p.name).join(' and ')}, on ${pts(P[0])}` : pts(P[0]);
      tv.style.setProperty('--tz', tied || !w ? 1 : zoom);
      tv.classList.add('won');
      if (w && !tied) { w.el.classList.add('star'); coronation(w); }
      $('#street').style.transform = `translate(${960 - x * z}px,${800 - BASE * z}px) scale(${z})`;
      api.sfx('fanfare'); if (window.Crowd) Crowd.cheer(true);
      Look.Confetti.burst({ x: .5, y: .35, count: TV ? 140 : 260, spread: 1.2 });
      if (w && !tied) later(() => delivery(w), 4200);
      later(() => Look.Confetti.burst({ x: .2, y: .3, count: TV ? 80 : 150 }), 1500);
      later(() => Look.Confetti.burst({ x: .8, y: .3, count: TV ? 80 : 150 }), 2100);
    };
    // Each place appears as the quizmaster names it (or on a timer, if the voice is off or slow).
    [[3, 2500], [2, 5500], [1, 9000]].forEach(([n, ms]) => later(() => show(n), spoken ? ms + 16000 : ms));
    return (cue) => show(Number(cue[1]));
  }
  // Rays of golden light, painted once and used by both big moments below.
  let raysUrl = '';
  function rays() {
    if (raysUrl) return raysUrl; const k = document.createElement('canvas'), c = k.getContext('2d'), N = 18; k.width = k.height = 512; c.translate(256, 256);
    const g = c.createRadialGradient(0, 0, 10, 0, 0, 256); g.addColorStop(0, 'rgba(255,240,196,1)'); g.addColorStop(.3, 'rgba(255,207,107,.62)'); g.addColorStop(1, 'rgba(255,190,90,0)'); c.fillStyle = g;
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, w = i % 2 ? .1 : .055; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 256, a - w, a + w); c.fill(); }
    raysUrl = k.toDataURL(); k.width = 0; return raysUrl;
  }
  const TWINKLE = (fill) => `<svg viewBox="-26 -28 52 54"><path fill="${fill}" d="M0-26l8 17 18 2-13 13 3 18-16-9-16 9 3-18-13-13 18-2z"/></svg>`;
  // A spray of stars from (x, y), falling as they fade.
  function spray(into, x, y, n, far) {
    for (let i = 0; i < n; i++) {
      const s = document.createElement('div'), a = -Math.PI / 2 + (i / (n - 1) - .5) * 4.6, d = far * (.62 + (i * 7 % 5) * .1), X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d, t = 260 * (i % 2 ? 1 : -1);
      s.className = 'spray'; s.innerHTML = TWINKLE(['#ffcf6b', '#fff4df', '#ff9d8a', '#8fe0b0', '#8fd6ff'][i % 5]); into.append(s);
      wait(s.animate([{ transform: `translate(${x}px,${y}px) scale(.2)`, opacity: 1, easing: 'cubic-bezier(.1,.7,.4,1)' }, { transform: `translate(${X}px,${Y}px) rotate(${t}deg) scale(${.7 + (i % 3) * .25})`, opacity: 1, offset: .45, easing: 'cubic-bezier(.5,0,.9,.6)' }, { transform: `translate(${X + Math.cos(a) * 40}px,${Y + 210}px) rotate(${t * 2}deg) scale(.5)`, opacity: 0 }], { duration: 1900 + (i % 4) * 160, fill: 'both' })).then(() => s.remove());
    }
  }
  // When the lobby opens: the village in the dark, the lamps come on one by one, a spark climbs round and round the tree, and at the star everything lights up.
  function switchOn() {
    if (calm || TV || root.classList.contains('lite')) return flicker(); // (too much at once for a Fire TV stick)
    const hush = $('#hush'), sp = $('#spark'), top = [MX, 401], el = (cls, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; sp.append(e); return e; };
    tv.classList.add('hushed'); hush.style.display = 'block'; flicker();
    const N = 44, path = [], turns = 3.25; for (let i = 0; i <= N; i++) { const t = i / N, a = t * turns * 2 * Math.PI; path.push({ transform: `translate(${(MX + Math.sin(a) * (128 * (1 - t) + 2)).toFixed(1)}px,${(700 - (700 - top[1]) * t + Math.cos(a) * 14 * (1 - t)).toFixed(1)}px)`, opacity: 1 }); }
    const T0 = 1900, D = 1900, tail = TV ? 5 : 14;
    for (let i = 0; i < tail; i++) el('comet', `<i style="transform:scale(${1 - i / tail * .75});opacity:${1 - i / tail * .8}"></i>`).animate(path, { duration: D, delay: T0 + i * (TV ? 45 : 24), easing: 'cubic-bezier(.45,.05,.7,.9)', fill: 'forwards' });
    later(() => {
      sp.textContent = ''; tv.classList.remove('hushed');
      wait(hush.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 750, easing: 'ease-out', fill: 'both' })).then(() => { hush.style.display = 'none'; });
      const at = `translate(${top[0]}px,${top[1]}px)`, flare = el('flare', `<img alt="" src="${rays()}">`), ring = el('ring');
      wait(flare.animate([{ transform: at + ' scale(.1) rotate(0deg)', opacity: 1, easing: 'cubic-bezier(.1,.8,.3,1)' }, { transform: at + ' scale(1.5) rotate(26deg)', opacity: 1, offset: .3 }, { transform: at + ' scale(1.75) rotate(70deg)', opacity: 0 }], { duration: 3600, fill: 'both' })).then(() => flare.remove());
      wait(ring.animate([{ transform: at + ' scale(.05)', opacity: 1 }, { transform: at + ' scale(5)', opacity: 0 }], { duration: 1300, easing: 'cubic-bezier(.15,.7,.4,1)', fill: 'both' })).then(() => ring.remove());
      spray(sp, top[0], top[1], TV ? 9 : 18, 330); if (window.Crowd) Crowd.cheer();
    }, T0 + D);
  }
  function showOver() { tv.classList.remove('hushed'); $('#spark').textContent = ''; $('#glory').textContent = ''; const h = $('#hush'); h.style.display = 'none'; if (h.getAnimations) h.getAnimations().forEach((a) => a.cancel()); }
  // The winner's house: a crown drops out of the sky onto the roof, light bursts up behind it, and searchlights sweep the clouds.
  function coronation(w) {
    if (calm) return;
    const g = $('#glory'), spin = (e, f, ms) => e.animate(f, { duration: ms, iterations: Infinity, direction: 'alternate', easing: 'ease-in-out' });
    if (!TV) { // the crown is enough for a Fire TV stick
    g.innerHTML = `<div class="sun"><img alt="" src="${rays()}"></div><div class="beam" style="left:300px"><i></i></div><div class="beam" style="left:1620px"><i></i></div>`;
    const [sun, a, b] = g.children; sun.firstChild.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], { duration: 90000, iterations: Infinity });
    sun.animate([{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 1400, delay: 1500, easing: 'cubic-bezier(.2,.9,.3,1)', fill: 'both' });
    [a, b].forEach((e, i) => { e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 500, fill: 'both' }); spin(e.firstChild, [{ transform: `rotate(${i ? -42 : 6}deg)` }, { transform: `rotate(${i ? -4 : 44}deg)` }], 5200 + i * 700); });
    }
    const c = document.createElement('div'); c.className = 'crowned';
    c.innerHTML = '<svg viewBox="0 0 120 92"><path d="M10 78L2 24l27 24L44 8l16 30L76 8l15 40 27-24-8 54z" fill="#ffcf6b"/><path d="M60 38L76 8l15 40 27-24-8 54H60z" fill="#e0a03a" opacity=".5"/><path d="M9 70h102l-2 16q-49 9-98 0z" fill="#fff4df"/><circle cx="2" cy="22" r="6" fill="#ff7d6e"/><circle cx="44" cy="7" r="6.500" fill="#8fe0b0"/><circle cx="76" cy="7" r="6.500" fill="#8fd6ff"/><circle cx="118" cy="22" r="6" fill="#ff7d6e"/><circle cx="60" cy="62" r="7" fill="#d8443f"/><circle cx="32" cy="63" r="5" fill="#5f9bc4"/><circle cx="88" cy="63" r="5" fill="#3f8a6d"/><path d="M20 58l-4-20" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".7"/></svg>'; w.el.querySelector('.rise').append(c);
    c.animate([{ transform: 'translateY(-620px) rotate(-26deg)', easing: 'cubic-bezier(.5,0,.9,.55)' }, { transform: 'translateY(0) rotate(5deg)', offset: .5, easing: 'cubic-bezier(.2,.7,.4,1)' }, { transform: 'translateY(-46px) rotate(-7deg)', offset: .68, easing: 'cubic-bezier(.6,0,.9,.5)' }, { transform: 'translateY(0) rotate(3deg)', offset: .84, easing: 'ease-out' }, { transform: 'translateY(-9px)', offset: .92 }, { transform: 'none' }], { duration: 1500, delay: 900, fill: 'both' });
    later(() => { // the house ducks, and stars fly off the roof
      if (!c.isConnected) return;
      c.parentNode.animate([{ transform: 'none' }, { transform: 'scale(1.07,.9)', offset: .25 }, { transform: 'scale(.97,1.04)', offset: .6 }, { transform: 'none' }], { duration: 460, easing: 'ease-out' });
      spray($('#fin'), 960, 470, TV ? 8 : 16, 300); api.sfx('reveal');
    }, 1650);
  }
  // Santa flies over and drops the winner's presents off in person.
  function delivery(w) {
    if (screenName !== 'final' || calm) return;
    const d = document.createElement('div');
    d.id = 'delivery';
    d.innerHTML = sled('#c4574f', '#ffcf6b', '#a8714e', 1).replace('</svg>', '<path d="M34 34q2-26 18-26t20 26z" fill="#d8443f"/><circle cx="53" cy="8" r="13" fill="#f6cfa8"/><path d="M41 12q12 20 25 0-3 21-13 21T41 12z" fill="#fff"/><path d="M39 3Q48-20 70-10l-4 12z" fill="#d8443f"/><path d="M38 4h29" stroke="#fff" stroke-width="7" stroke-linecap="round"/><circle cx="71" cy="-9" r="5" fill="#fff"/><path d="M8 36q-4-24 13-24t14 24z" fill="#8a5a3c"/></svg>');
    $('#fin').append(d);
    wait(d.animate([{ transform: 'translate(-700px,390px) rotate(-3deg) scale(1.5)' }, { transform: 'translate(900px,370px) rotate(2deg) scale(1.5)', offset: .5 }, { transform: 'translate(2400px,250px) rotate(-6deg) scale(1.5)' }], { duration: 6500, fill: 'both' })).then(() => d.remove());
    [0, 1, 2, 3, 4].forEach((i) => later(() => {
      const g = document.createElement('div');
      g.className = 'thing'; g.style.cssText = `left:${760 + i * 90}px;top:450px;width:74px;height:74px`;
      g.innerHTML = `<div>${present(i + 1)}</div>`;
      $('#fin').append(g);
      const end = 300 + (i % 2) * 26;
      g.firstChild.animate([{ transform: 'rotate(-30deg)' }, { transform: 'rotate(18deg)', offset: .7 }, { transform: 'rotate(0)' }], { duration: 1300, fill: 'both' });
      g.animate([{ transform: 'translateY(0)', opacity: 0 }, { opacity: 1, offset: .1 }, { transform: `translateY(${end}px)`, offset: .72, easing: 'ease-out' }, { transform: `translateY(${end - 46}px)`, offset: .85, easing: 'ease-in' }, { transform: `translateY(${end}px)`, opacity: 1 }], { duration: 1300, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'both' });
    }, 2500 + i * 330));
  }
  function fitWinner() { const h = $('#fin h2'); let f = 168; h.style.fontSize = f + 'px'; while (f > 70 && h.scrollWidth > h.clientWidth) { f -= 8; h.style.fontSize = f + 'px'; } }

  // ---------------------------------------------------------------- changing screens
  function screen(state, fresh) {
    S = state;
    const name = ['reading', 'answering', 'reveal'].includes(S.phase) ? 'q' : S.phase;
    if (name !== screenName) {
      clearTimers();
      if (visiting) goHome();
      if (name !== 'scores') $('#lanes').textContent = '';
      screenName = name;
      nextVisit = Date.now() + 75000; quietSince = Date.now();
      $('#street').style.transform = '';
      here.forEach((h) => h.el.classList.remove('star'));
      tv.className = 's-' + name;
      showOver(); root.querySelectorAll('.crowned').forEach((e) => e.remove());
      folk(sceneOf()); if (name === 'lobby') { switchOn(); inspect(5000); }
    }
    sky();
    if (name === 'lobby') lobby(); else if (fresh) syncHouses();
  }

  function fit() {
    const s = Math.min(innerWidth / 1920, innerHeight / 1080), x = (innerWidth - 1920 * s) / 2, y = (innerHeight - 1080 * s) / 2;
    $('#fit').style.transform = `translate(${x}px,${y}px) scale(${s})`;
    const st = document.body.style;
    if (window.Crowd) Crowd.size(s);
    st.setProperty('--s', s); st.setProperty('--ox', x + 'px'); st.setProperty('--oy', y + 'px');
  }

  function init(a) {
    api = a;
    root = document.createElement('div'); root.id = 'village'; root.innerHTML = HTML; root.style.display = 'none';
    document.body.insertBefore(root, document.getElementById('app'));
    tv = $('#tv');
    paint(); drawTree(); if (late()) bake(); layout();
    inspect(1500); document.addEventListener('visibilitychange', () => { if (!document.hidden) inspect(400); });
    root.querySelectorAll('canvas').forEach((e) => e.addEventListener('contextrestored', () => inspect(300)));
    root.addEventListener('error', (e) => { const i = e.target; if (i.tagName !== 'IMG') return; i.style.visibility = 'hidden'; if (i.dataset.again) return; i.dataset.again = 1; setTimeout(() => { i.onload = () => { i.style.visibility = ''; }; i.src = i.src; }, 4000); }, true); // never a broken picture
    if (!calm) setTimeout(() => { if (!$('#fw').children.length) paintFireworks(); }, 9000); // ready long before the finale, not during it
    $('#santa').innerHTML = sled('#17143a', '#17143a', '#17143a', 1).replace('<svg', '<svg width="420" height="132"').replace('</svg>', '<circle cx="52" cy="26" r="17" fill="#17143a"/><path d="M36 20Q46-10 74 6l-8 16z" fill="#17143a"/><circle cx="16" cy="26" r="18" fill="#17143a"/></svg>');
    $('#cards').innerHTML = CARDS.map((c, i) => `<button class="card" ${i ? '' : 'data-start'} data-card="${c.key}" tabindex="-1" style="left:${74 + i * 224}px" data-i="${i}">${art(c.art)}<span>${c.n}</span></button>`).join('');
    $('#cards').addEventListener('click', (e) => { const b = e.target.closest('.card'); if (b) { pick(+b.dataset.i); press(); } });
    $('#cards').addEventListener('focusin', (e) => { const b = e.target.closest('.card'); if (b) pick(+b.dataset.i); });
    $('[data-again]').onclick = () => api.emit('host:end');
    document.addEventListener('click', () => setTimeout(holdFocus, 60));
    // Laptop keys: left and right choose, Enter (or Space) goes. On the Fire TV, remote.js moves the highlight itself.
    addEventListener('keydown', (e) => {
      quietSince = Date.now();
      if (!active || screenName !== 'lobby' || blocked() || e.target.matches('input, select, textarea')) return;
      const up = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (up) { e.preventDefault(); e.stopImmediatePropagation(); flick(up); return; }
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!d && e.key !== 'Enter') return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (visiting && !held) goHome();
      if (d) pick(sel + d); else press();
    }, true);
    addEventListener('resize', fit); fit(); pick(0);
    const cr = document.createElement('link'); cr.rel = 'stylesheet'; cr.href = '/css/crackers.css'; document.head.append(cr);
    // The characters and places are extras: the village works without them.
    if (!calm) for (const n of ['folk', 'town', 'cast', 'crowd', 'places', 'land', 'magic']) {
      if (n !== 'cast' && n !== 'land') { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `/css/village-${n}.css`; document.head.append(l); }
      const s = document.createElement('script'); s.async = false; s.src = `/js/village-${n}.js`; document.head.append(s); // (in order: the crowd needs the first two)
      if (n === 'crowd') { s.onload = () => { Crowd.init({ far: $('#crowdFar'), back: $('#crowdBack'), door: $('#crowdDoor'), front: $('#crowd') }, { tv: TV, rail: LAND.rail, halt: LAND.halt, ctx: () => ({ names: here.map((h) => h.p.name), busy: blocked() || !!root.querySelector('.say') || !!(window.Magic && Magic.on()) }) }).then(() => { fit(); crowd(); if (active && screenName) folk(sceneOf()); }); }; continue; }
      if (n === 'land') s.onload = () => { Land.init({ far: $('#crowdFar'), mid: $('#midLife'), hide: $('#midBack'), sky: $('#folkSky'), front: $('#folkFront'), board: $('#board') }, { tv: TV, land: LAND, busy: () => blocked() || !!(window.Magic && Magic.on()) }); crowd(); if (active && screenName) Land.scene(sceneOf()); };
      if (n === 'magic') s.onload = () => { Magic.init({ sky: $('#folkSky'), far: $('#crowdFar'), hide: $('#midBack'), back: $('#folkBack'), front: $('#folkFront') }, { tv: TV, ctx: () => ({ names: here.map((h) => h.p.name), houses: here.map((h) => ({ x: h.x, top: roofY(h) - 24 * zoom, el: h.el.querySelector('.rise') })), tree: $('#tree'), font: getComputedStyle($('h1')).fontFamily, sfx: api.sfx, scale: Math.min(innerWidth / 1920, innerHeight / 1080), busy: blocked() || visiting || !!round || !!builders }) }); crowd(); if (active && screenName) Magic.scene(sceneOf()); };
      if (n === 'folk' || n === 'town') s.onload = () => { if (n === 'folk') Folk.init({ back: $('#folkBack'), front: $('#folkFront'), sky: $('#folkSky') }, { tv: TV }); else Town.init($('#town'), { tv: TV, doors: () => here.map((h) => ({ x: h.x, k: zoom })) }); if (active && screenName) folk(sceneOf()); crowd(); };
    }
  }
  function on(yes) {
    active = yes;
    root.style.display = yes ? '' : 'none';
    clearTimers(); if (visiting) goHome();
    screenName = '';
    if (!yes) folk('off');
  }

  return { init, on, screen, chat, elf, news, post, meter, intro, dress, strip, race, finale, press, visit, flick, home: goHome };
})();
