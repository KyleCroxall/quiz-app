/* Village places: the frozen pond, Santa's workshop and the reindeer barn.
   The lobby camera pans to one of these now and then, stays about 25 seconds, and pans back.

   Everything is drawn from one tiny set of shapes (P, L, C, E, T below). Scenery is painted once on a canvas.
   A character is a handful of small <svg> parts sharing one drawing space with the feet at 0,0, and only
   whole parts move (transform and opacity, see village-places.css), which a Fire TV stick can manage. */
window.Places = (() => {
  const INK = '#2b2140', CREAM = '#fff4df', GOLD = '#ffcf6b', SNOW = '#eef0fb', DUSK = '#231a48', WOOD = '#6b4430', DARK = '#4a2d22';
  let tv = false;

  /* ---- shapes: each is a plain object, so the same drawing can go on the canvas or into an svg ---- */
  const P = (d, f, a = 1) => ({ d, f, a });
  const L = (d, s, w, a = 1) => ({ d, s, w, a });
  const E = (x, y, rx, ry, f, a = 1) => P(`M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0z`, f, a);
  const C = (x, y, r, f, a = 1) => E(x, y, r, r, f, a);
  const B = (x, y, w, h, f, a = 1) => P(`M${x} ${y}h${w}v${h}h${-w}z`, f, a);
  const T = (x, y, r, sx, sy, ...k) => ({ t: [x, y, r, sx, sy], k });
  const shade = (d, a = .17) => P(d, DUSK, a);

  const str = o => !o ? '' : Array.isArray(o) ? o.map(str).join('')
    : o.t ? `<g transform="translate(${o.t[0]} ${o.t[1]}) rotate(${o.t[2]}) scale(${o.t[3]} ${o.t[4]})">${str(o.k)}</g>`
    : `<path d="${o.d}"${o.f ? ` fill="${o.f}"` : ` fill="none" stroke="${o.s}" stroke-width="${o.w}" stroke-linecap="round" stroke-linejoin="round"`}${o.a < 1 ? ` opacity="${o.a}"` : ''}/>`;
  const paint = (c, o) => {
    if (!o) return;
    if (Array.isArray(o)) return o.forEach(k => paint(c, k));
    if (o.t) { c.save(); c.translate(o.t[0], o.t[1]); c.rotate(o.t[2] * Math.PI / 180); c.scale(o.t[3], o.t[4]); paint(c, o.k); c.restore(); return; }
    const p = new Path2D(o.d); c.globalAlpha = o.a;
    if (o.f) { c.fillStyle = o.f; c.fill(p); } else { c.strokeStyle = o.s; c.lineWidth = o.w; c.lineCap = c.lineJoin = 'round'; c.stroke(p); }
    c.globalAlpha = 1;
  };

  /* ---- moving parts ---- o: {an: css animation, at: [joint x, y], st: resting pose,
     lo: 1 = stands still on the TV stick, 2 = left out there} */
  const move = (o, x, y) => (o.at ? `transform-origin:${o.at[0] - x}px ${o.at[1] - y}px;` : '') + (o.an && !(tv && o.lo) ? `animation:${o.an.split(',').map(a => 'pl-' + a.trim()).join(',')};` : '') + (o.st || '');
  const part = ([x, y, w, h], art, o = {}) => tv && o.lo == 2 ? '' : `<svg class="pl-p" viewBox="${x} ${y} ${w} ${h}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;${move(o, x, y)}">${str(art)}</svg>`;
  const group = (kids, o = {}) => `<div class="pl-g" style="${move(o, 0, 0)}">${kids.join('')}</div>`;
  const put = (x, y, s, ...kids) => `<div class="pl-g" style="transform:translate(${x}px,${y}px) scale(${s})">${kids.join('')}</div>`;
  const glow = (x, y, r, rgb, o = {}) => `<div class="pl-glow" style="left:${x - r}px;top:${y - r}px;width:${r * 2}px;height:${r * 2}px;background:radial-gradient(closest-side,rgba(${rgb},.75),rgba(${rgb},.28) 45%,rgba(${rgb},0));${move(o, 0, 0)}"></div>`;

  /* ---- scenery helpers ---- */
  let seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, R = (a, b) => a + rnd() * (b - a);
  const down = (c, y0, y1, ...cols) => { const g = c.createLinearGradient(0, y0, 0, y1); cols.forEach((k, i) => g.addColorStop(i / (cols.length - 1), k)); return g; };
  const light = (c, x, y, r, rgb, a = .5, sy = 1) => { c.save(); c.translate(x, y); c.scale(1, sy); const g = c.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(.45, `rgba(${rgb},${a * .38})`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(-r, -r, r * 2, r * 2); c.restore(); };
  const pine = (c, x, y, h, col = '#24594f', dark = '#1b4642', snow = SNOW) => {
    paint(c, [E(x, y, h * .3, h * .04, '#6f68a8', .3), B(x - h * .035, y - h * .1, h * .07, h * .1, DARK)]);
    for (let i = 3; i >= 0; i--) {
      const t = y - h + h * .19 * i, w = h * (.12 + .068 * i), b = t + h * .36;
      paint(c, [P(`M${x} ${t}Q${x + w * .35} ${b - h * .12} ${x + w} ${b}Q${x + w * .5} ${b + h * .05} ${x} ${b + h * .02}Q${x - w * .5} ${b + h * .05} ${x - w} ${b}Q${x - w * .35} ${b - h * .12} ${x} ${t}z`, col),
        P(`M${x} ${t}Q${x + w * .35} ${b - h * .12} ${x + w} ${b}Q${x + w * .6} ${b + h * .04} ${x + w * .3} ${b + h * .02}Q${x + w * .22} ${b - h * .14} ${x} ${t}z`, dark),
        P(`M${x} ${t}Q${x + w * .3} ${t + h * .14} ${x + w * .66} ${t + h * .235}Q${x + w * .2} ${t + h * .18} ${x - w * .1} ${t + h * .25}Q${x - w * .3} ${t + h * .2} ${x - w * .5} ${t + h * .24}Q${x - w * .2} ${t + h * .12} ${x} ${t}z`, snow)]);
    }
  };
  /* a hand-piled strip of snow lying on top of something, from x to x+w */
  const cap = (x, y, w, h) => { const n = Math.max(2, Math.round(w / 46)), s = w / n; let d = `M${x - 6} ${y + h * .35}Q${x - 4} ${y - h * .7} ${x + s * .5} ${y - h * .75}`; for (let i = 1; i < n; i++) d += `Q${x + s * i} ${y - h * (i % 2 ? 1.05 : .8)} ${x + s * (i + .5)} ${y - h * .8}`; d += `Q${x + w + 4} ${y - h * .7} ${x + w + 6} ${y + h * .35}`; for (let i = n; i > 0; i--) d += `Q${x + s * (i - .3)} ${y + h * (i % 3 ? .95 : .5)} ${x + s * (i - .72)} ${y + h * .25}T${x + s * (i - 1) - (i == 1 ? 6 : 0)} ${y + h * .3}`; return P(d + 'z', SNOW); };
  const lamp = (c, x, y, h) => { light(c, x, y - h, 120, '255,207,107', .55); paint(c, [E(x, y, 18, 5, '#6f68a8', .35), L(`M${x} ${y}V${y - h + 20}`, INK, 7), P(`M${x - 15} ${y - h + 20}l-4-34h38l-4 34z`, INK), P(`M${x - 11} ${y - h + 16}l-3-26h28l-3 26z`, '#ffd98a'), P(`M${x - 24} ${y - h - 12}L${x} ${y - h - 32}l24 20z`, INK), P(`M${x - 25} ${y - h - 12}Q${x - 12} ${y - h - 34} ${x} ${y - h - 38}q14 6 25 26-12-10-25-10t-25 10z`, SNOW)]); };
  const bulbs = (c, pts) => { const cols = [GOLD, '#ff7d6e', '#8fe0b0', '#8fd6ff']; let n = 0; for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], cx = (x0 + x1) / 2, cy = Math.max(y0, y1) + 62; paint(c, L(`M${x0} ${y0}Q${cx} ${cy} ${x1} ${y1}`, INK, 3)); const N = Math.round((x1 - x0) / 34); for (let j = 1; j < N; j++) { const t = j / N, u = 1 - t, x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1 + 8; paint(c, [C(x, y, 14, cols[n % 4], .25), C(x, y, 6.5, cols[n++ % 4])]); } } };
  /* raise the snowy ground into a stage: level at y between x0 and x1, easing back down to the shared ground */
  const bank = (c, y, x0, x1) => { c.fillStyle = down(c, y, 1080, '#d3cff0', '#e4e3f8', '#d9d9f4', '#c3c4ec'); const p = new Path2D(`M0 1080V716C${x0 * .4} 722 ${x0 * .55} ${y + 6} ${x0} ${y}Q${(x0 + x1) / 2} ${y - 16} ${x1} ${y}C${x1 + (1920 - x1) * .5} ${y + 8} ${x1 + (1920 - x1) * .7} 706 1920 706V1080z`); c.fill(p); };

  /* ---- people ---- the head is drawn around 0,0 looking right */
  const SKIN = [['#f5cda9', '#e3a67f'], ['#c98d63', '#aa6d46'], ['#8a5a3c', '#6c4129'], ['#eebb91', '#d6946a']];
  const EYES = { open: [E(4, -3, 2.7, 3.5, INK), E(16, -3, 2.4, 3.4, INK)], wide: [C(3, -4, 6, '#fff'), C(16, -4, 5.6, '#fff'), C(4.5, -4, 2.7, INK), C(17, -4, 2.6, INK)], shut: [L('M0-3q4 4 8 0M12-3q4 4 8 0', INK, 2.4)], happy: [L('M0-1q4-6 8 0M12-1q4-6 8 0', INK, 2.6)], wince: [L('M0-7l6 4-6 4M20-7l-6 4 6 4', INK, 2.6)] };
  const MOUTH = { smile: [L('M4 10Q10 16 16 9', '#8a2f3f', 2.6)], grin: [P('M2 8h17q-1 11-9 11T2 8z', '#8a2f3f'), P('M4 8h13v3H4z', '#fff')], oh: [E(11, 12, 4.4, 5.6, '#8a2f3f')], hm: [L('M6 12h9', '#8a2f3f', 2.6)], wobble: [L('M3 12q3-4 6 0t6 0 4-1', '#8a2f3f', 2.6)] };
  const face = (s, eyes = 'open', mouth = 'smile') => [C(0, 0, 23, SKIN[s][0]), shade('M-10 20.700A23 23 0 0 1-21-9Q-18 8-4 14 6 18 14 18 4 25-10 20.700z', .1), C(11 - 11, 8, 5.5, '#ef6f63', .42), C(20, 7, 4, '#ef6f63', .42), ...EYES[eyes], E(12, 3, 3.8, 3, SKIN[s][1]), ...MOUTH[mouth]];
  const bobble = (a, b) => [C(-3, -33, 9, b), P('M-22-8Q-26-34 0-34 25-34 23-10z', a), P('M-24-15q24-9 48-1l0 10q-24-8-48 1z', b), L('M-14-14v7M-6-16v7M2-17v7M10-17v7M18-15v7', DUSK, 1.8, .22)];
  const scarf = (a, b) => [P('M-19-101q19 9 38 0l2 12q-21 9-42 0z', a), L('M-9-96l1 9M4-95l0 9M15-98l2 8', b, 4)];
  const coat = (col, trim, w = 27) => [P(`M-15-100Q0-105 15-100Q22-84 ${w}-44Q0-36-${w}-44Q-22-84-15-100z`, col), shade(`M2-103Q9-102 15-100Q22-84 ${w}-44Q16-40 6-40Q14-70 2-103z`), trim && P(`M-${w}-46Q0-38 ${w}-46l1 8Q0-29-${w + 1}-38z`, trim)];
  const leg = (col, boot, x = 0) => [L(`M${x}-50V-14`, col, 13), P(`M${x - 8}-20h15v7q8 1 9 9h-24z`, boot)];
  const skate = (x = 0) => [L(`M${x - 8}-1h26q3 0 4-3`, '#7f8fc4', 3.4), L(`M${x - 4}-2v-3M${x + 9}-2v-3`, '#7f8fc4', 3)];
  /* an arm hanging from its shoulder at x,y */
  const arm = (x, y, col, mitt, len = 34, bend = 0) => [L(`M${x} ${y}Q${x + bend} ${y + len * .55} ${x} ${y + len}`, col, 13), C(x, y + len + 5, 8.5, mitt)];
  const shadow = (rx = 34, a = .3) => part([-rx, -6, rx * 2, 12], E(0, 0, rx, 6, '#55509a', a));

  /* ==================================================================== pond */
  function pond(c) {
    seed = 11;
    light(c, 760, 600, 620, '255,196,120', .3, .45);
    bank(c, 606, 300, 1330);
    [[36, 742, 250], [352, 628, 168], [430, 612, 214], [540, 614, 150], [742, 606, 176], [812, 604, 128], [1070, 612, 160], [1490, 640, 230], [1600, 670, 280], [1730, 700, 220], [1850, 730, 300]].forEach(q => pine(c, ...q));
    lamp(c, 604, 640, 176); lamp(c, 930, 634, 176); lamp(c, 300, 662, 184);
    bulbs(c, [[-10, 440], [300, 466], [604, 452], [930, 446], [1196, 440]]);
    /* the ice sits a little below the snow */
    paint(c, [E(800, 734, 584, 116, '#f6f6ff'), E(800, 733, 566, 105, '#8a8cc8')]);
    c.save(); c.clip(new Path2D(E(800, 733, 566, 105, '#000').d));
    c.fillStyle = down(c, 636, 838, '#8fb2e2', '#b3d2f3', '#d3e8fb'); c.fill(new Path2D(E(800, 740, 566, 105, '#000').d));
    [[604, 700, 80], [930, 700, 80], [300, 736, 110], [1290, 716, 170], [250, 780, 220]].forEach(([x, y, r]) => light(c, x, y, r, '255,214,140', .75, .55));
    c.globalAlpha = .5; [[520, 690, 120], [860, 676, 90], [700, 772, 170], [1040, 752, 120], [440, 762, 90], [980, 806, 110]].forEach(([x, y, w]) => paint(c, L(`M${x - w} ${y}q${w} ${w * .16} ${w * 2} ${-w * .06}`, '#fff', 3, .55)));
    paint(c, [L('M640 716a90 17 0 1 0 170-8M660 730a70 12 0 1 0 150-14M1010 700a60 11 0 1 1-70 12', '#fff', 2.6, .6), L('M380 728l60 10 34 22M440 738l44-8M1180 772l-52 10-22 18', '#fff', 2.4, .5)]);
    c.restore();
    for (let i = 0; i < 15; i++) { const a = i / 15 * 6.28 + .15, x = 800 + Math.cos(a) * 574, y = 734 + Math.sin(a) * 110; paint(c, [E(x, y + 3, R(26, 44), R(7, 11), '#a9a6da', .5), E(x, y - 2, R(24, 42), R(7, 12), '#f8f8ff')]); }
    /* cocoa stall */
    light(c, 1296, 580, 250, '255,196,110', .6);
    const S = [E(1300, 676, 150, 14, '#6f68a8', .32), B(1188, 470, 224, 200, '#8a4a34'), B(1200, 480, 200, 120, '#ffce7c'), B(1200, 556, 200, 50, '#f3a852'), B(1210, 520, 90, 7, WOOD),
      ...[1220, 1242, 1264, 1284].map((x, i) => [B(x, 502, 14, 18, ['#c4574f', '#4f8a8b', CREAM, '#c4574f'][i]), L(`M${x + 14} 507q6 3 0 8`, ['#c4574f', '#4f8a8b', CREAM, '#c4574f'][i], 3)]),
      B(1182, 470, 14, 204, DARK), B(1404, 470, 14, 204, DARK)];
    for (let i = 0; i < 8; i++) { const x = 1168 + i * 33.5; S.push(P(`M${x + 14 - i * 1.2} 420h${29}l${i < 4 ? -8 + i * 2 : (i - 4) * 2 + 1} 0L${x + 33.5} 474q-16.700 22-33.5 0z`, i % 2 ? CREAM : '#d8443f')); }
    S.push(shade('M1168 466h268v8q-16 20-33 0-17 20-33 0-17 20-34 0-17 20-33 0-17 20-34 0-17 20-33 0-17 20-34 0-17 20-34 0z', .13), cap(1180, 424, 246, 15));
    paint(c, S);
    paint(c, [C(1300, 386, 38, WOOD), C(1300, 386, 32, '#24594f'), P('M1284 374h28v20q0 9-9 9h-10q-9 0-9-9z', CREAM), L('M1312 379q12 1 9 11-2 6-9 5', CREAM, 4), L('M1291 368q-4-5 0-9M1304 368q-4-5 0-9', CREAM, 3), cap(1272, 352, 56, 9)]);
    /* a snowman who has come to watch */
    paint(c, T(466, 640, 0, .92, .92, E(0, 0, 58, 9, '#6f68a8', .3), C(0, -38, 42, '#f8f8ff'), shade('M14-78A42 42 0 0 1 20-2 38 38 0 0 0 14-78z', .1), C(0, -100, 30, '#f8f8ff'), P('M-26-82q26 14 52 0l3 11q-29 15-58 0z', '#d8443f'), P('M14-74l16 34-14 4-12-38z', '#d8443f'), C(-10, -106, 3.4, INK), C(6, -106, 3.4, INK), P('M-3-101l-26 7 26 3z', '#f0873c'), L('M-12-90q9 7 18-1', INK, 2.6), P('M-30-122h60v-7h-12v-32h-36v32h-12z', INK), B(-18, -138, 36, 9, '#d8443f'), L('M-38-52l-34-22M-60-67l-14 4M-60-67l-2-14M38-54l30-12', DARK, 5), C(0, -52, 3.6, INK), C(0, -36, 3.6, INK), cap(-16, -160, 32, 6)));
    /* log seat and fire logs */
    paint(c, [E(140, 806, 104, 12, '#6f68a8', .32), P('M52 768h150q16 0 16 18t-16 18H52q-16 0-16-18t16-18z', '#7a4f38'), shade('M52 790h166q-2 14-16 14H52q-12 0-15-14z'), E(202, 786, 15, 18, '#d9a878'), E(202, 786, 8, 10, '#b98154'), cap(44, 772, 40, 6)]);
    light(c, 330, 800, 210, '255,160,70', .75, .42);
    paint(c, [E(330, 806, 78, 13, '#7d5d86', .5), L('M280 804l92-22M382 804l-92-22', DARK, 17), L('M284 802l86-20', '#7a4f38', 6), ...[-62, -40, -14, 14, 40, 62].map((x, i) => E(330 + x, 812 - (i % 2) * 2, 15, 9, i % 2 ? '#8f8bbd' : '#7975ab'))]);
  }

  function pondLife() {
    const H = [];
    /* cocoa seller, behind the counter */
    H.push(put(1348, 672, .92, group([part([-40, -150, 80, 80], [T(0, 0, 0, 1, 1, P('M-24-72Q-26-100 0-102 26-100 26-72z', '#255d4c'), P('M-13-72v-22h28v22z', CREAM)), T(0, -122, 0, 1, 1, P('M-24 4Q-30-26 0-27 28-26 23 6q-2-16-10-18-24 6-30 0-6 4-7 16z', '#d9d2ea'), ...face(1, 'happy', 'grin'), P('M-20-14q20-14 42 0l2-12q-24-14-46 0z', '#d8443f'), P('M-22-24q-4-16 14-14 16-8 26 2 12 2 6 13-22-10-46-1z', CREAM))])], { an: 'nod 3.4s ease-in-out infinite', at: [0, -72], lo: 1 })));
    H.push(part([1176, 598, 248, 80], [B(1186, 604, 228, 72, WOOD), B(1176, 598, 248, 14, '#8a5a40'), shade('M1186 612h228v10h-228z'), L('M1232 626v46M1280 626v46M1328 626v46M1376 626v46', DARK, 3, .6), T(1218, 598, 0, 1, 1, P('M-13-20h26v14q0 6-6 6H-7q-6 0-6-6z', '#d8443f'), E(0, -20, 13, 5, CREAM)), T(1262, 598, 0, 1, 1, P('M-13-20h26v14q0 6-6 6H-7q-6 0-6-6z', '#4f8a8b'), E(0, -20, 13, 5, CREAM)), P('M1184 676q24-12 52-3 40-9 74 1 40-8 106 3v4h-232z', '#f4f4fd')]));
    H.push(part([1200, 540, 34, 34], C(1217, 557, 11, '#fff', .8), { an: 'steam 3.4s linear infinite', lo: 2 }));

    /* the graceful one */
    const RED = '#c9333f';
    H.push(group([put(0, 0, .88, shadow(30), group([
      part([-22, -96, 20, 50], arm(-9, -92, '#a62733', CREAM, 32, -5), { an: 'gl-armb 24s ease-in-out infinite', at: [-9, -92], lo: 1, st: 'transform:rotate(82deg)' }),
      part([-14, -60, 34, 62], [leg('#f3e6e6', '#fff', 0), skate(0)], { an: 'gl-free 24s ease-in-out infinite', at: [0, -54] }),
      part([-34, -160, 72, 162], [leg('#fbf1ee', '#fff', 2), skate(2), P('M-13-100Q0-104 13-100Q12-84 15-74Q30-56 36-46Q18-34 0-40-18-34-34-46-24-62-14-74-11-88-13-100z', RED), shade('M3-102l10 2Q12-84 15-74 30-56 36-46 24-38 12-39 16-70 3-102z'), P('M-34-49q17 10 34 5 18 6 36-5l2 6Q20-30 0-37-18-29-36-43z', CREAM), P('M-14-102q14 8 28 0l1 8q-15 7-30 0z', CREAM),
        T(1, -122, 0, .92, .92, P('M-10-20Q-34-16-26 6-22 18-34 26-14 28-8 12z', '#5a3323'), ...face(3, 'happy'), P('M-22 6Q-28-26 2-26 24-24 22-4 8-18-4-14-16-12-22 6z', '#5a3323'), C(-20, -2, 7.5, CREAM), L('M-19-6Q-16-28 4-28', CREAM, 4))]),
      part([0, -96, 20, 50], arm(9, -92, RED, CREAM, 32, 5), { an: 'gl-armf 24s ease-in-out infinite', at: [9, -92] })
    ], { an: 'gl-turn 24s linear infinite', at: [0, 0] }))], { an: 'gl-path 24s ease-in-out infinite' }));

    /* the penguin, spinning until it is dizzy */
    H.push(group([put(0, 0, 1, shadow(32), group([
      part([-46, -108, 92, 110], [P('M-24-6q-14 6-20 4 2-8 18-14zM24-6q14 6 20 4-2-8-18-14z', '#f0873c'), P('M-26-62Q-44-50-45-30-34-34-24-42zM26-62Q44-50 45-30 34-34 24-42z', '#262a52'), P('M0-106Q30-106 32-62 38-4 0-4T-32-62Q-30-106 0-106z', '#343a6b'), P('M-30-66q30 14 60 0l2 11q-32 14-64 0z', '#e2453f'), P('M-10-56l-20 30 11 6 20-26z', '#c9333f'), L('M-22-60l-1 8M-6-57v8M10-57v8M24-60l1 8', CREAM, 4)], { an: 'pen-back 9s linear infinite', at: [0, 0] }),
      part([-46, -108, 92, 110], [P('M-26-62Q-44-50-45-30-34-34-24-42zM26-62Q44-50 45-30 34-34 24-42z', '#262a52'), P('M0-106Q30-106 32-62 38-4 0-4T-32-62Q-30-106 0-106z', '#343a6b'), P('M0-58Q24-60 24-36 24-8 0-8T-24-36Q-24-60 0-58z', '#fdfaf2'), P('M0-90Q8-100 17-94 26-84 18-72 10-62 0-62T-18-72Q-26-84-17-94-8-100 0-90z', '#fdfaf2'), C(-9, -83, 3.6, INK), C(9, -83, 3.6, INK), P('M-8-76h16L0-66z', '#f0873c'), C(-16, -74, 4, '#ef6f63', .4), C(16, -74, 4, '#ef6f63', .4), P('M-30-66q30 14 60 0l2 11q-32 14-64 0z', '#e2453f'), P('M12-54l12 26-11 5-10-28z', '#e2453f'), L('M-14-56v8M0-55v8M14-56v8', CREAM, 4), P('M-24-6q-8 6-4 8h22q2-8-8-10zM24-6q8 6 4 8H6q-2-8 8-10z', '#f0873c')], { an: 'pen-front 9s linear infinite', at: [0, 0] })
    ], { an: 'pen-dizzy 9s ease-in-out infinite', at: [0, 0], lo: 1 }))], { an: 'pen-path 24s ease-in-out infinite' }));

    /* small person with a big seal to hold on to */
    H.push(group([put(0, 0, .82, shadow(36), part([44, -8, 116, 14], E(100, 0, 56, 6, '#55509a', .3)),
      part([-12, -56, 34, 58], [leg('#3c4a80', '#7a3340'), skate()], { an: 'push-b .9s ease-in-out infinite alternate', at: [0, -50], lo: 1, st: 'transform:rotate(20deg)' }),
      part([-12, -56, 34, 58], [leg('#4c5c98', '#8f3f4d'), skate()], { an: 'push-a .9s ease-in-out infinite alternate', at: [0, -50], lo: 1, st: 'transform:rotate(-14deg)' }),
      group([part([44, -90, 118, 92], [P('M52-14Q40-30 38-46 50-46 60-34q-2-10 6-16 8 14 2 30z', '#7487b4'), P('M54-14Q56-44 92-52 106-56 110-66 118-90 138-86 160-80 156-56 152-30 142-14 136 0 100 0 58 2 54-14z', '#93a6cf'), shade('M54-14Q80 0 144-18 136 0 100 0 58 2 54-14z', .14), E(146, -60, 13, 10, '#c5d1ea'), C(132, -70, 3.8, INK), C(150, -71, 3.6, INK), E(147, -65, 4.4, 3.2, INK), L('M141-57q6 5 12 0', INK, 2.4), L('M138-60l-14-2M138-56l-13 3', '#fff', 1.8), C(127, -60, 4.5, '#ef6f63', .4), P('M112-14q-4 14 14 15 12-1 6-14z', '#7487b4'), P('M116-56q14 14 34 12l2 9q-26 4-42-14z', GOLD)]),
        part([-30, -170, 100, 134], [L('M6-88Q26-70 56-58', '#c98434', 12), T(4, 0, 6, 1, 1, ...coat('#e0a354', '#c98434', 25), ...scarf('#4f8a8b', CREAM), T(3, -124, 0, 1.06, 1.06, ...face(0, 'open', 'grin'), ...bobble('#2f6b5b', CREAM))), L('M10-86Q32-74 62-60', '#f0b566', 12), C(64, -58, 8, '#4f8a8b')])
      ]))], { an: 'push-path 24s ease-in-out infinite' }));

    /* the wobbler: a dad who said he used to be good at this */
    H.push(group([put(0, 0, 1.06, shadow(40), group([
      part([-22, -56, 36, 58], [leg('#40376a', '#35294f', -6), skate(-6)], { an: 'wob-lb 6s ease-in-out infinite', at: [-6, -50], lo: 1, st: 'transform:rotate(12deg)' }),
      part([-6, -56, 36, 58], [leg('#4e447e', '#453666', 7), skate(7)], { an: 'wob-lf 6s ease-in-out infinite', at: [7, -50], lo: 1, st: 'transform:rotate(-12deg)' }),
      part([-24, -100, 24, 58], arm(-13, -92, '#2c5f7d', CREAM), { an: 'wob-ab 6s linear infinite', at: [-13, -92] }),
      part([-60, -168, 100, 134], [...coat('#3b7a9e', '#2c5f7d', 26), C(3, -84, 2.8, CREAM), C(4, -68, 2.8, CREAM), C(5, -54, 2.8, CREAM), P('M-14-98Q-34-104-56-92l0 12q22-10 44-6z', '#d8443f'), ...scarf('#d8443f', CREAM), T(0, -122, 0, 1.04, 1.04, ...face(3, 'wide', 'wobble'), P('M4 6q7-5 14 0 1 5-7 4-8 1-7-4z', '#5a3323'), P('M-23 4Q-24-14-10-18l-6 20z', '#5a3323'), P('M-23-8Q-24-30 0-31 24-30 23-11l8 5q-10 4-20-2Q-6-13-23-8z', '#7a5a86'), L('M-16-11q16-6 32-2', '#5d4068', 4), C(0, -31, 3, '#5d4068'))]),
      part([2, -100, 24, 58], arm(14, -92, '#3b7a9e', CREAM), { an: 'wob-af 6s linear infinite', at: [14, -92] })
    ], { an: 'wob-tilt 6s ease-in-out infinite', at: [2, 0] }))], { an: 'wob-path 24s ease-in-out infinite', lo: 1, st: 'transform:translate(560px,803px)' }));

    /* down, up, triumph, down */
    H.push(put(1010, 802, 1.04, shadow(52), group([
      part([-10, -54, 34, 56], [leg('#7a3b55', '#4a2d4f'), skate()], { an: 'fall-a 12s ease-in-out infinite', at: [0, -46] }),
      part([-10, -54, 34, 56], [leg('#8f4766', '#5a3860'), skate()], { an: 'fall-b 12s ease-in-out infinite', at: [0, -46] }),
      part([-24, -100, 24, 54], arm(-13, -92, '#5b4a93', GOLD, 32, -4), { an: 'fall-armb 12s ease-in-out infinite', at: [-13, -92], lo: 1, st: 'transform:rotate(60deg)' }),
      part([-40, -168, 80, 132], [...coat('#7d6bbd', '#5b4a93', 26), ...scarf(GOLD, '#c98434'), T(0, -122, 0, 1.02, 1.02, P('M-14-10Q-34 0-27 26l10 2Q-22 8-8 6z', '#2b1c22'), ...face(2, 'open', 'grin'), P('M-23 2Q-24-14-8-20 10-22 18-12L-10-10z', '#2b1c22'), ...bobble('#d98b7d', CREAM))]),
      part([2, -100, 24, 54], arm(14, -92, '#7d6bbd', GOLD, 32, 4), { an: 'fall-armf 12s ease-in-out infinite', at: [14, -92] }),
      part([-44, -190, 88, 34], [[-30, 4, 1], [2, -5, 1.25], [32, 5, .95]].map(([x, y, s]) => T(x, y - 170, 0, s, s, P('M0-9l2.700 6 6.300.7-4.700 4.500 1.300 6.300L0 5.300-5.600 8.500l1.300-6.300L-9-2.300l6.300-.7z', GOLD))), { an: 'fall-stars 12s linear infinite', at: [0, -170], lo: 2 })
    ], { an: 'fall-body 12s ease-in-out infinite', at: [0, -46] })));

    /* fireside: a grandad and one marshmallow at a time */
    H.push(put(128, 806, 1.08,
      part([-46, -146, 112, 148], [P('M-8-48Q26-52 34-40L36-6 22-6 18-26-10-24z', '#3a4274'), P('M20-12h18v5q10 1 11 8H20z', DARK), P('M-24-100Q0-108 18-98 30-70 26-34L-32-34Q-34-76-24-100z', '#2f6b5b'), shade('M6-102l12 4Q30-70 26-34L8-34Q14-70 6-102z'), T(0, -116, 0, 1.02, 1.02, P('M-22-6q-6 16 2 22l8-4z', '#efeaf5'), ...face(0, 'open'), P('M-10 8Q0 4 6 8q6-4 12 0 6-3 6 0 0 26-18 27T-10 8z', '#efeaf5'), L('M5 14q6 4 11 0', '#8a2f3f', 2.6), ...bobble('#c4574f', CREAM)), P('M-24-98q18 11 40 2l2 10q-22 9-44-1z', GOLD)]),
      group([part([-14, -96, 200, 40], [L('M36-64Q100-78 158-88', '#7a4f38', 4.5), L('M-4-84Q14-58 38-64', '#3d8270', 14), C(40, -64, 9, GOLD)]),
        part([144, -104, 30, 28], [T(160, -89, -8, 1, 1, P('M-11-8q0-3 3-3H8q3 0 3 3V8q0 3-3 3H-8q-3 0-3-3z', '#fffaf0'), shade('M-11 2q11 5 22 0v6q0 3-3 3H-8q-3 0-3-3z', .2))]),
        part([140, -128, 40, 52], [T(160, -89, -8, 1, 1, P('M-11-8q0-3 3-3H8q3 0 3 3V8q0 3-3 3H-8q-3 0-3-3z', '#4a2d22')), P('M160-126q4 14 11 20 6 8 2 18-5 10-13 10t-13-10q-3-10 4-16 2 6 5 6-2-14 4-28z', '#ff8a3a'), P('M160-104q8 10 6 18-3 6-7 6-7-1-6-10 3 2 4 0-1-6 3-14z', '#ffe08a')], { an: 'mallow 12s linear infinite' })
      ], { an: 'toast 12s ease-in-out infinite', at: [-4, -84] })));
    H.push(part([278, 690, 104, 108], P('M330 692q8 26 28 44 26 26 14 46-8 16-42 16t-42-16q-12-22 10-42 2 12 10 14-4-34 22-62z', '#f2703a'), { an: 'flameA 1.1s ease-in-out infinite', at: [330, 796] }));
    H.push(part([296, 722, 70, 76], P('M332 724q4 20 18 34 16 18 8 30-6 10-28 10t-28-10q-8-14 8-28 2 8 7 9-2-24 15-45z', '#ffb03f'), { an: 'flameB .83s ease-in-out infinite', at: [330, 796], lo: 1 }));
    H.push(part([310, 752, 42, 46], P('M331 754q4 14 12 22 10 12 4 18-6 4-16 4t-16-5q-5-9 5-17 1 5 5 5-2-14 6-27z', '#ffe9a0')));
    H.push(part([290, 600, 84, 90], [C(306, 676, 3.4, GOLD), C(338, 652, 2.8, '#ff9a4a'), C(326, 620, 2.4, GOLD), C(356, 668, 3, '#ff9a4a')], { an: 'spark 2.6s linear infinite', lo: 2 }));
    return H.join('');
  }

  /* ---- elves ---- */
  const elfHead = (s, hat, band, eyes, mouth, extra) => [P('M-12-4Q-26-18-42-16-38 6-14 10z', SKIN[s][0]), P('M-16-2Q-26-11-36-11-32 2-16 6z', SKIN[s][1]), ...face(s, eyes, mouth), extra, P('M-24-9Q-22-48 0-62 22-44 24-9z', hat), shade('M4-58Q22-44 24-9H10Q14-38 4-58z'), P('M1-62Q-20-74-40-48-22-54-9-43z', hat), C(-41, -44, 6.5, GOLD), P('M-26-16q26-12 51 0l1 11q-26-11-53 0z', band)];
  const tunic = (a, b) => [...coat(a, 0, 25), P('M-26-46Q0-38 26-46l1 7-9 11-9-8-9 11-9-11-9 8-9-11z', a), shade('M12-41l14-5 1 7-9 11-6-6z'), P('M-18-101q18 8 36 0l4 9-9 10-6-7-8 10-8-10-6 7-9-10z', b), L('M-21-62Q0-54 21-62', DARK, 7), P('M-5-65h11v10H-5z', GOLD)];
  const gear = (r, n, f, hub) => { let d = ''; for (let i = 0; i < n * 4; i++) { const a = i / (n * 4) * 6.2832, q = i % 4 < 2 ? r : r * .8; d += (i ? 'L' : 'M') + (Math.cos(a) * q).toFixed(1) + ' ' + (Math.sin(a) * q).toFixed(1); } return [P(d + 'z', f), C(0, 0, r * .5, hub), C(0, 0, r * .16, f), ...[0, 1, 2].map(i => C(Math.cos(i * 2.09) * r * .33, Math.sin(i * 2.09) * r * .33, r * .09, f))]; };
  /* a wrapped present standing on x,y */
  const gift = (x, y, w, h, a, b) => [B(x - w / 2, y - h, w, h, a), shade(`M${x + w * .14} ${y - h}h${w * .36}v${h}h${-w * .36}z`), B(x - w * .1, y - h, w * .2, h, b), B(x - w / 2, y - h * .62, w, Math.min(9, h * .16), b), P(`M${x} ${y - h}q${-w * .1}-${w * .34} ${-w * .3}-${w * .26} ${-w * .12} ${w * .16} ${w * .3} ${w * .26}q${w * .1}-${w * .34} ${w * .3}-${w * .26} ${w * .12} ${w * .16} ${-w * .3} ${w * .26}z`, b)];

  /* ==================================================================== workshop */
  function workshop(c) {
    seed = 23;
    [[24, 768, 270], [1500, 760, 250], [1640, 744, 300], [1790, 752, 240], [1890, 770, 290]].forEach(q => pine(c, ...q));
    /* chimney, behind the roof */
    paint(c, [B(1338, 262, 66, 190, '#8a4a48'), shade('M1378 262h26v190h-26z'), ...[...Array(9)].map((_, i) => L(`M1338 ${282 + i * 19}h66M${1354 + i % 2 * 18} ${282 + i * 19}v-19`, '#6f373b', 2.5, .7)), B(1330, 254, 82, 14, '#6f373b'), cap(1334, 256, 74, 13)]);
    /* the open front: back wall, then everything hung on it */
    paint(c, [E(745, 812, 720, 16, '#6f68a8', .35), P('M84 440L745 352 1406 440V806H84z', '#a8623c')]);
    c.save(); c.clip(new Path2D('M84 440L745 352 1406 440V806H84z'));
    c.fillStyle = down(c, 360, 770, '#6f3b2c', '#a8623c', '#bb7748'); c.fillRect(84, 340, 1330, 430);
    for (let x = 84; x < 1410; x += 47) paint(c, L(`M${x} 350V770`, '#7d4430', 2.5, .5));
    light(c, 470, 560, 330, '255,206,120', .7); light(c, 1010, 560, 300, '255,206,120', .62); light(c, 1312, 730, 260, '255,150,70', .75);
    c.fillStyle = down(c, 762, 806, '#7a4a34', '#8d5a3e'); c.fillRect(84, 762, 1330, 46);
    paint(c, [B(84, 756, 1330, 8, '#5b3326'), ...[...Array(16)].map((_, i) => L(`M${120 + i * 86} 764l${(i - 8) * 5} 44`, '#5f3828', 2.5, .6))]);
    light(c, 1312, 800, 200, '255,170,80', .7, .3);
    /* windows on to the dusk */
    [[196, 572], [905, 566]].forEach(([x, y]) => { paint(c, [C(x, y, 62, '#fff4df'), C(x, y, 53, '#2f2c66')]); c.save(); c.clip(new Path2D(C(x, y, 53, INK).d)); c.fillStyle = down(c, y - 53, y + 53, '#1f2457', '#5a4590', '#c0708a'); c.fillRect(x - 60, y - 60, 120, 120); paint(c, [P(`M${x - 60} ${y + 34}q50-26 120 2v40h-120z`, '#b9b2e0'), ...[[-30, -28], [12, -34], [30, -6], [-12, 2], [-40, 8], [22, 18]].map(([a, b]) => C(x + a, y + b, 2.8, '#fff', .85))]); pine(c, x + 20, y + 44, 56, '#3a4a86', '#303c70'); c.restore(); paint(c, [L(`M${x} ${y - 53}v106M${x - 53} ${y}h106`, '#fff4df', 6), cap(x - 44, y + 58, 88, 9)]); });
    /* tools on pegs */
    paint(c, [B(388, 518, 226, 62, '#8a5236'), L('M412 528v38M404 528h18', DARK, 7), L('M446 528l24 36M470 528l-24 36', '#cfd3ea', 5), C(446, 568, 6, '#d8443f'), C(470, 568, 6, '#d8443f'), P('M500 528h52l-6 26h-34z', '#cfd3ea'), L('M556 532l10 4', '#d8443f', 11), L('M590 530v36', '#d8443f', 8), L('M590 526v-4', '#cfd3ea', 6)]);
    /* sleigh drawing pinned to the wall */
    paint(c, T(1092, 562, -3, 1, 1, B(-56, -40, 112, 82, '#3d6ba0'), L('M-38 4q2 16 18 16h36q14 0 16-18 -12 6-24 4-26 0-32-14M-42 30h72q14 0 14-12', '#dcebff', 3.5), L('M-46-28h40M-46-20h26', '#dcebff', 2.5, .7), C(0, -38, 4, '#d8443f')));
    /* railway shelf all the way round */
    paint(c, [B(84, 494, 1330, 11, '#5b3326'), B(84, 490, 1330, 4, '#c9a27c'), shade('M84 505h1330v9H84z', .2), ...[...Array(8)].map((_, i) => P(`M${150 + i * 174} 505h16l-16 20z`, '#5b3326'))]);
    c.restore();
    /* fireplace */
    paint(c, [B(1236, 634, 152, 172, '#9b5148'), ...[...Array(8)].map((_, i) => L(`M1236 ${654 + i * 20}h152M${1256 + i % 2 * 20} ${654 + i * 20}v-20M${1330 + i % 2 * 20} ${654 + i * 20}v-20`, '#7c3d3b', 2.5, .75)), P('M1262 806v-82q0-34 50-34t50 34v82z', '#2a1630'), B(1224, 622, 176, 16, '#5b3326'), P('M1230 622q12-20 28-12 14-16 30-4 14-14 28-2 14-14 30 0 16-10 24 2 14-6 22 16z', '#2f6b5b'), ...[[1252, '#d8443f'], [1282, GOLD], [1312, '#d8443f'], [1342, GOLD], [1372, '#d8443f']].map(([x, k]) => C(x, 618, 5.5, k)),
      ...[[1252, '#c4574f'], [1372, '#4f8a8b']].map(([x, k]) => [P(`M${x - 9} 638h18v28q12 4 10 14-4 6-16 4-12-2-12-14z`, k), B(x - 11, 636, 22, 9, CREAM)]), L('M1282 800l58-12M1342 800l-58-12', '#7a4f38', 12)]);
    /* the frame of the house: beams, striped posts, snowy roof */
    paint(c, [P('M20 436L745 330l725 106v28L745 366 20 464z', '#5b3326'), P('M20 456L745 358l725 98v8L745 366 20 464z', '#4a2d22'), B(64, 452, 26, 356, CREAM), B(1400, 452, 26, 356, CREAM)]);
    [64, 1400].forEach(x => { for (let i = 0; i < 8; i++) paint(c, P(`M${x} ${476 + i * 44}l26-20v20l-26 20z`, '#d8443f')); paint(c, shade(`M${x + 16} 452h10v356h-10z`, .14)); });
    paint(c, [P('M6 448Q4 424 30 418L745 306l715 112q26 6 24 30-10 12-26 4-16 12-34-2-18 8-34-8-20 10-40-8L745 336 130 434q-20 16-38 6-14 16-34 8-14 14-30 4-14 8-22-4z', SNOW), P('M745 306l715 112q26 6 24 30l-14 6Q1462 432 1436 430L745 324z', '#cfcbee', .7)]);
    [150, 236, 330, 1060, 1180, 1290].forEach((x, i) => { const y = 436 - (x < 745 ? x - 130 : 1360 - x) * .1455; paint(c, P(`M${x - 6} ${y - 6}h12l-6 ${22 + i % 3 * 8}z`, '#e3ecff')); });
    /* strings of lights under the eaves */
    bulbs(c, [[90, 458], [420, 408], [745, 366], [1070, 408], [1400, 458]]);
    /* belt */
    paint(c, [E(660, 804, 330, 8, DUSK, .25), B(392, 748, 12, 56, '#3f3560'), B(520, 748, 12, 56, '#3f3560'), B(660, 748, 12, 56, '#3f3560'), B(800, 748, 12, 56, '#3f3560'), P('M372 716h596q17 0 17 17t-17 17H372q-17 0-17-17t17-17z', '#3a3158'), P('M372 716h596v7H372z', '#5a4d80'), ...[...Array(10)].map((_, i) => [C(374 + i * 65.5, 734, 10, '#8580b5'), C(374 + i * 65.5, 734, 4, '#3a3158')])]);
    /* a heap of presents with room on top for a nap */
    paint(c, [E(192, 808, 112, 10, DUSK, .28), ...gift(130, 806, 70, 58, '#4f8a8b', CREAM), ...gift(256, 806, 68, 50, '#7d6bbd', GOLD), ...gift(194, 806, 78, 66, '#d8443f', GOLD), B(108, 726, 172, 26, '#2f6b5b'), B(182, 726, 22, 26, GOLD), shade('M108 744h172v8H108z')]);
    paint(c, [B(312, 746, 62, 60, '#e0a354'), shade('M352 746h22v60h-22z'), P('M343 758l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z', '#d8443f'), L('M374 746l20-32', '#c98434', 7), B(308, 742, 70, 7, '#c98434')]);
    paint(c, P('M0 1080V790q30-6 56 8 30 12 90 8H1370q70 6 110-8 50-12 110-2l330-8v298z', down(c, 790, 1080, '#eeecfc', '#dedef6', '#c3c4ec')));
    light(c, 745, 812, 640, '255,200,130', .5, .06);
  }

  function workshopLife() {
    const H = [], RED = '#c9333f';
    /* smoke, then the little train on its shelf */
    [0, 1, 2].forEach(i => H.push(part([1346, 206, 48, 48], [C(1370, 230, 21, '#d9cfe6'), C(1362, 224, 10, '#efeaf5')], { an: `smoke 6s ${-i * 2}s linear infinite`, lo: i && 2 })));
    H.push(`<div class="pl-clip" style="left:90px;top:400px;width:1310px;height:92px">` + part([0, 0, 262, 92], T(0, 90, 0, 1, 1,
      ...[[4, '#4f8a8b'], [82, '#e0a354']].map(([x, k], i) => [P(`M${x} -40h68v28h-68z`, k), i ? [C(x + 20, -46, 12, '#b07a4c'), C(x + 12, -56, 5, '#b07a4c'), C(x + 28, -56, 5, '#b07a4c'), C(x + 16, -48, 2, INK), C(x + 25, -48, 2, INK), C(x + 48, -44, 11, '#d8443f')] : gift(x + 34, -40, 34, 24, '#d8443f', CREAM), B(x, -40, 68, 6, CREAM), C(x + 16, -8, 9, INK), C(x + 52, -8, 9, INK), C(x + 16, -8, 3.5, GOLD), C(x + 52, -8, 3.5, GOLD), L(`M${x + 70}-14h10`, INK, 4)]),
      P('M162-58h34v46h-34z', '#d8443f'), B(156, -66, 46, 9, INK), B(170, -52, 18, 18, '#ffd98a'), P('M196-40h36q16 2 16 14t-16 14h-36z', '#d8443f'), shade('M162-22h86q-2 10-16 10h-70z'), P('M216-60h16l-3 20h-10z', INK), L('M206-41q4-10 9 0', GOLD, 4), P('M246-14l14 12h-22z', INK), C(178, -10, 11, INK), C(178, -10, 4, GOLD), C(208, -8, 9, INK), C(230, -8, 9, INK), C(208, -8, 3.5, GOLD), C(230, -8, 3.5, GOLD)), { an: 'train 17s -3s linear infinite' }) + '</div>');
    /* hanging lamps */
    [[560, 394, 4], [980, 400, 4]].forEach(([x, y, h], i) => H.push(part([x - 36, y, 72, h + 50], [L(`M${x} ${y}v${h}`, INK, 4), P(`M${x - 34} ${y + h + 26}q4-28 34-30 30 2 34 30z`, '#2f6b5b'), E(x, y + h + 26, 20, 9, '#ffe9a0'), C(x, y + h + 30, 9, '#fff6d8')], { an: `nod ${5 + i}s ease-in-out infinite`, at: [x, y], lo: 1 })));

    /* the hammering elf and the painting elf stand behind the belt, toys roll out past them, their tools reach over */
    H.push(put(536, 752, 1.12, part([-34, -108, 68, 80], [L('M-14-92Q-34-82-26-58', '#a62733', 13), ...tunic(RED, CREAM), C(-25, -54, 8, SKIN[0][0]), P('M-40-54h26l-3 20h-20z', '#cfd3ea'), E(-27, -54, 13, 4, '#4f9bd0')]),
      part([-46, -192, 74, 98], T(0, -122, 0, 1, 1, elfHead(0, RED, CREAM, 'happy', 'smile', [C(-8, 12, 4, '#4f9bd0'), C(-13, 5, 2.4, '#4f9bd0'), C(17, 14, 2.6, GOLD)])), { an: 'nod 3s ease-in-out infinite', at: [0, -100], lo: 1 })));
    const TOYS = [
      [C(-13, -62, 8, '#b07a4c'), C(13, -62, 8, '#b07a4c'), E(0, -18, 21, 19, '#b07a4c'), E(0, -16, 12, 12, '#e0b98a'), C(0, -47, 19, '#b07a4c'), E(0, -41, 9, 7, '#e0b98a'), C(-7, -51, 2.6, INK), C(7, -51, 2.6, INK), E(0, -44, 3.4, 2.4, INK), E(-15, -5, 9, 6, '#96643c'), E(15, -5, 9, 6, '#96643c'), P('M-12-31l12 5 12-5v10l-12-5-12 5z', '#d8443f')],
      [P('M-30-34q-12-10-6-14 14 6 26 6 0-22 18-22 16 0 16 16 0 8-6 14 10 22-14 24h-20q-16 0-14-24z', '#ffcf4f'), shade('M-32-22q24 12 50 4-2 12-14 12h-20q-14 0-16-16z', .14), P('M22-52l16 4-15 7z', '#f0873c'), C(12, -50, 3, INK), P('M-22-26q14 10 26-2-2 14-14 13-10-1-12-11z', '#f0b030'), C(-14, -6, 7, '#d8443f'), C(12, -6, 7, '#d8443f'), C(-14, -6, 2.6, CREAM), C(12, -6, 2.6, CREAM)],
      [B(-20, -40, 40, 28, '#8fa3d6'), B(-16, -64, 32, 22, '#aebde8'), L('M0-64v-8', INK, 3), C(0, -73, 4, '#d8443f'), C(-7, -54, 4, '#ffd98a'), C(7, -54, 4, '#ffd98a'), L('M-6-47h12', INK, 2.6), B(-11, -34, 22, 14, '#3f3560'), C(-5, -27, 3, '#d8443f'), C(4, -27, 3, '#8fe0b0'), L('M-22-36l-8 14M22-36l8 14', '#6f7fb5', 7), B(-16, -12, 12, 12, '#6f7fb5'), B(4, -12, 12, 12, '#6f7fb5')],
      [P('M-26-40h52v36h-52z', '#d8443f'), E(0, -4, 26, 7, '#d8443f'), L('M-24-34l12 26 12-26 12 26 12-26', GOLD, 3.4), E(0, -40, 27, 8, CREAM), L('M-24-7q24 10 48 0', GOLD, 5), L('M-18-62l18 18M20-62L4-44', '#c98434', 5), C(0, -44, 4.5, '#c98434'), C(4, -44, 4.5, '#c98434')]];
    const strip = (left, w, n, first, draw, shift) => `<div class="pl-clip" style="left:${left}px;top:630px;width:${w}px;height:88px">` + part([-480, 0, n * 120, 88], [...Array(n)].map((_, i) => T(-480 + first + i * 120, 86, 0, 1, 1, ...draw(i))), { an: 'belt 12s ease-in-out infinite' }) + '</div>';
    H.push(strip(398, 294, 7, 82, i => TOYS[i % 4]));
    H.push(put(402, 752, 1.12, part([-34, -108, 68, 80], [L('M-14-92Q-32-78-22-52', '#24594f', 13), ...tunic('#2f6b5b', GOLD), C(-20, -50, 8, SKIN[2][0])]),
      part([-46, -192, 74, 98], T(0, -122, 0, 1, 1, elfHead(2, '#2f6b5b', GOLD, 'open', 'hm')), { an: 'bang-head 3s ease-in-out infinite', at: [0, -100], lo: 1 })));
    H.push(strip(790, 200, 6, 10, i => { const g = [['#4f8a8b', CREAM, 58, 50], ['#7d6bbd', GOLD, 50, 60], [GOLD, '#c4574f', 62, 44], ['#2f6b5b', '#ff9d7a', 54, 54]][i % 4]; return gift(0, 0, g[2], g[3], g[0], g[1]); }));
    H.push(put(402, 752, 1.12, group([part([4, -124, 92, 50], [L('M14-92Q28-84 40-100', '#3d8270', 13), L('M32-99L78-106', '#7a4f38', 6), P('M69-122h17l2 32H71z', '#aeb4d6'), P('M70.5-97h17l.5 8h-17z', '#8388b4'), C(42, -101, 8.5, SKIN[2][0])], { an: 'bang 3s linear infinite', at: [14, -92] })])));
    H.push(put(536, 752, 1.12, part([4, -100, 76, 64], [L('M14-92Q30-70 48-68', '#d8525c', 13), L('M46-68l22 14', '#7a4f38', 5), P('M63-61l9 6q4 8-3 12-9-4-12-10z', '#4f9bd0'), C(50, -67, 8.5, SKIN[0][0])], { an: 'daub 3s ease-in-out infinite', at: [14, -92] })));

    /* the wrapping machine */
    H.push(part([700, 520, 60, 70], [B(722, 536, 16, 54, '#8388b4'), P('M702 520h56q6 0 6 8v10q0 6-6 6h-56q-6 0-6-6v-10q0-8 6-8z', '#d8443f'), P('M702 520h56q6 0 6 8h-68q0-8 6-8z', '#ee7a6c')], { an: 'press 3s linear infinite' }));
    H.push(part([786, 520, 50, 50], [C(810, 548, 15, '#efeaf5'), C(822, 540, 11, '#fff')], { an: 'whoosh 3s linear infinite', lo: 2 }));
    H.push(part([632, 560, 210, 246], [P('M646 584h184q8 0 8 8v212H638V592q0-8 8-8z', '#4f8a8b'), shade('M784 584h46q8 0 8 8v212h-54z'), P('M640 580h196q6 0 6 6v10H634v-10q0-6 6-6z', '#3a6c70'), B(700, 566, 60, 18, '#3a6c70'), P('M638 668h22q8 0 8 8v40h-30z', '#26233f'), P('M838 668h-22q-8 0-8 8v40h30z', '#26233f'), P('M804 580v-22h12v22z', '#3a6c70'), B(684, 724, 108, 62, '#3a6c70'), ...[0, 1, 2].map(i => C(706 + i * 32, 742, 8, [GOLD, '#ff7d6e', '#8fe0b0'][i])), L('M700 768h76', '#26233f', 6), C(716, 768, 8, '#d8443f'), B(638, 716, 200, 5, '#3a6c70')]));
    H.push(part([692, 610, 72, 72], T(728, 646, 0, 1, 1, gear(36, 10, GOLD, '#c98434')), { an: 'cog 6s linear infinite', at: [728, 646] }));
    H.push(part([754, 648, 48, 48], T(778, 672, 0, 1, 1, gear(23, 8, '#ff9d7a', '#c4574f')), { an: 'cog-back 4.2s linear infinite', at: [778, 672], lo: 1 }));
    H.push(part([752, 594, 44, 44], T(774, 616, 0, 1, 1, gear(20, 8, CREAM, '#aeb4d6')), { an: 'cog-back 3.6s linear infinite', at: [774, 616], lo: 1 }));
    /* the sack at the end of the line */
    H.push(part([918, 640, 140, 170], [E(990, 806, 66, 8, DUSK, .28), ...gift(972, 700, 40, 40, '#4f8a8b', GOLD), T(1018, 698, 14, .8, .8, ...TOYS[0]), P('M940 696Q990 676 1040 696q-8 18 2 34 24 50 4 70-8 8-56 8t-58-8q-20-22 6-70 10-16 2-34z', '#b5834e'), shade('M1006 686q20 2 34 10-8 18 2 34 24 50 4 70-8 8-36 8 26-52-4-122z'), P('M938 694q52-20 104 0l-2 12q-50-18-100 0z', '#d3a468'), L('M940 722q50 14 100 0', '#d8443f', 6), P('M984 760l6-12 6 12 13 2-9 9 2 13-12-6-12 6 2-13-9-9z', '#d8443f')]));

    /* asleep on the job, until the jack-in-the-box goes off */
    H.push(`<div class="pl-clip" style="left:290px;top:590px;width:108px;height:152px">` + part([0, 0, 108, 160], [L('M54 160L42 148 66 138 42 126 66 116 42 104 66 94 46 86', '#cfd3ea', 6), P('M26 84q28 18 56 0l6 20-14-6-8 12-12-10-12 10-8-12-14 6z', GOLD), T(54, 52, 0, 1.1, 1.1, C(0, 0, 25, '#f7ead9'), P('M-24-6Q-44-8-34 12-26 20-20 8zM24-6Q44-8 34 12 26 20 20 8z', '#ff7d3c'), C(-9, -5, 3.4, INK), C(9, -5, 3.4, INK), P('M-14 6q14 6 28 0-2 14-14 14T-14 6z', '#8a2f3f'), C(0, 1, 6, '#d8443f'), P('M-20-16L0-50 20-16q-20-8-40 0z', '#7d6bbd'), C(0, -48, 6, CREAM))], { an: 'jack 12s linear infinite', at: [54, 160] }) + '</div>');
    H.push(put(182, 772, 1.08, group([
      part([-34, -108, 74, 100], [L('M-8-48Q18-50 26-28L28-14', '#d9c3ae', 13), L('M2-48Q30-50 38-30L40-14', CREAM, 13), P('M20-18h15v8q10 0 12 10H20zM33-18h15v8q10 0 12 10H33z', '#e0a354'), ...tunic('#7d6bbd', GOLD)]),
      part([-24, -100, 48, 56], [L('M-14-92Q-24-74-14-58', '#5b4a93', 13), C(-12, -54, 8, SKIN[3][0]), L('M14-92Q26-74 14-58', '#9384cf', 13), C(12, -54, 8, SKIN[3][0])], { an: 'arms-down 12s step-end infinite' }),
      part([-52, -144, 104, 56], [L('M-14-92Q-36-100-38-122', '#5b4a93', 13), C(-39, -128, 8.5, SKIN[3][0]), L('M14-92Q36-100 38-122', '#9384cf', 13), C(39, -128, 8.5, SKIN[3][0])], { an: 'arms-up 12s step-end infinite', at: [0, -92] }),
      part([-46, -192, 74, 98], T(0, -122, 0, 1, 1, elfHead(3, '#7d6bbd', GOLD, 'shut', 'oh')), { an: 'doze 12s ease-in-out infinite', at: [0, -100] }),
      part([-46, -192, 74, 98], T(0, -122, 0, 1, 1, elfHead(3, '#7d6bbd', GOLD, 'wide', 'oh')), { an: 'awake 12s linear infinite', at: [0, -100] })
    ], { an: 'startle 12s linear infinite', at: [0, 0] })));
    const Z = P('M0 0h20v5L8 20h12v6H-1v-5L11 6H0z', CREAM);
    [0, 1].forEach(i => H.push(part([222, 590, 24, 30], T(224, 592, 0, 1, 1, Z), { an: `zed 12s ${i * -10.6}s linear infinite`, lo: i && 2 })));

    /* Santa, twice */
    H.push(part([1254, 690, 116, 112], P('M1312 696q8 24 26 40 20 24 10 44-8 16-36 16t-36-16q-10-20 10-42 2 12 8 14-4-32 18-56z', '#f2703a'), { an: 'flameA 1.2s ease-in-out infinite', at: [1312, 796] }));
    H.push(part([1280, 724, 64, 74], P('M1314 728q4 18 16 32 14 16 6 28-6 8-24 8t-24-8q-8-12 8-26 2 6 6 8-2-22 12-42z', '#ffc04f'), { an: 'flameB .9s ease-in-out infinite', at: [1312, 796], lo: 1 }));
    H.push(put(1152, 806, 1, shadow(66, .4), `<div class="pl-g" style="transform:scaleX(-1)">` +
      part([-74, -146, 150, 148], [P('M-34-26h26v20h12q6 2 6 8h-46zM6-26h26v20h12q6 2 6 8H6z', '#2a2036'), P('M-30-142Q0-154 30-142 66-112 62-26 0-10-62-26-66-112-30-142z', '#d8443f'), shade('M14-148l16 6Q66-112 62-26q-18 5-34 6 16-60-14-128z'), P('M-63-34Q0-16 63-34l1 14Q0-2-64-20z', '#fdfaf2'), P('M-65-70Q0-50 65-70v15Q0-35-65-55z', '#2a2036'), P('M-6-64h28v20H-6z', GOLD), P('M1-58h14v8H1z', '#2a2036'), P('M2-146h16l2 90H6z', '#fdfaf2', .95), L('M-30-128Q-62-112-46-84-30-74-8-86', '#b83138', 24), C(-6, -87, 11, '#2f6b5b')]) +
      part([48, -116, 66, 130], [P('M52-110q26-8 50 0l2 96q-2 22-20 22-22-4-20-24-2-40-12-94z', '#fffaf0'), P('M64-16q0 20 20 24 18 0 20-22-6 14-18 12-14-2-12-16z', '#e2d3bd'), P('M50-113q28-10 54 0v8q-26-10-54 0z', '#e2d3bd'), L('M66-92h26M67-80h22M68-68h26M69-56h20M70-44h24M71-32h20', '#8a7f9e', 3), L('M59-92l2 3 4-6M60-80l2 3 4-6M61-68l2 3 4-6', '#2f6b5b', 2.6)]) +
      part([-40, -216, 86, 116], T(4, -156, 0, 1, 1, P('M-24-6Q-34 22-18 36-4 58 14 48 34 36 28 4z', '#fdfaf2'), ...face(0, 'open', 'smile'), P('M-24 4Q-10 6 0 10q8-5 13 0 6-5 12-2 6 26-10 38-16 10-30-4Q-28 28-24 4z', '#fdfaf2'), P('M1 11q7-6 12 0 6-6 12-1-4 9-12 4-8 5-12-3z', '#e8e3f2'), L('M8 19q5 4 10 0', '#8a2f3f', 2.6), L('M-4 0h5M9-1h3', '#c98434', 2.4), L('M-2 1a7 6 0 1 0 12 0a7 6 0 1 0-12 0M12 1a7 6 0 1 0 12 0a7 6 0 1 0-12 0', '#c98434', 2.2), L('M-1-12q5-4 10-1M13-13q5-3 9 1', '#fdfaf2', 4.5), P('M-25-10Q-22-48 2-54-18-60-38-40-52-22-46-6-38-20-26-24z', '#d8443f'), P('M-25-10Q-22-48 2-54 26-44 25-12z', '#d8443f'), C(-46, -2, 9, '#fdfaf2'), P('M-28-18q28-12 55-2 5 6 0 12-28-9-54 2-6-6-1-12z', '#fdfaf2')), { an: 'santa-head 6s ease-in-out infinite', at: [2, -138] }) +
      part([18, -140, 84, 72], [L('M30-126Q58-108 62-92', '#e25a55', 24), C(66, -84, 11, '#2f6b5b'), L('M70-84L84-122', '#8a7f9e', 3), P('M80-108Q78-132 94-140 98-120 84-104z', '#fff')], { an: 'tick 6s ease-in-out infinite', at: [32, -124] }) + '</div>'));
    return H.join('');
  }

  /* ---- reindeer ---- drawn about 200 tall to the tip of the antlers, looking right; the neck joint is at 42,-92 */
  const FUR = [['#a8714e', '#8a583c', '#d9ab80'], ['#8d5a40', '#70442f', '#c3936c'], ['#b98056', '#976341', '#e6bd92'], ['#7c5244', '#614036', '#b58a72']];
  const HOOF = '#33233f';
  const deerLeg = (x, back, col) => [L(back ? `M${x} -62Q${x - 10}-42 ${x - 3}-28L${x}-8` : `M${x} -62V-8`, col, 11), P(`M${x - 6.5}-11h13l2 11h-17z`, HOOF)];
  const deerBody = f => [P('M-54-96q-12-14-20-2 0 12 18 12z', CREAM), P('M-58-78Q-62-104-34-104-8-98 10-101 38-106 48-90 56-68 40-54 22-44-2-46-26-44-42-50-56-58-58-78z', f[0]), shade('M-57-70Q-30-54 0-58 30-58 50-74 50-60 40-54 22-44-2-46-26-44-42-50-54-56-57-70z', .15), E(-40, -72, 18, 22, f[0]), ...[[-30, -92], [-18, -86], [-6, -93], [6, -86], [-40, -84]].map(([x, y]) => C(x, y, 2.8, f[2], .8))];
  const deerHead = (f, nose, eyes, extra) => [
    L('M70-154Q74-176 88-190M75-172q12 1 20-9', '#cdab7c', 6), P('M24-94Q38-118 48-142L76-130Q68-104 56-74 34-62 24-94z', f[0]), P('M36-72Q50-78 62-92 60-72 50-58 38-56 36-72z', CREAM), shade('M58-110L73-122Q66-100 56-74 44-68 36-72 54-84 58-110z', .12),
    P('M50-146Q26-166 18-148 28-134 54-136z', f[0]), P('M47-146Q32-156 25-147 33-139 50-140z', '#e8a79a'), C(63, -139, 20, f[0]), E(84, -128, 18, 13, f[2]), P('M56-124Q70-114 88-116 70-108 56-116z', f[1], .5),
    L('M56-156Q48-178 54-198M50-176q-13-4-18-17M52-186q9-2 15-13', '#e8cfa5', 6.5), ...(eyes == 'shut' ? [L('M66-143q5 5 10 0', INK, 2.8)] : eyes == 'wide' ? [C(70, -145, 8, '#fff'), C(73, -145, 3.6, INK)] : [E(71, -144, 3.2, 4.4, INK), C(72.4, -146, 1.2, '#fff')]),
    C(62, -130, 5.5, '#ef6f63', .32), L('M84-120q7 3 12-3', '#5d3a30', 2.6), nose ? C(99, -134, 9, '#ff4a40') : E(99, -134, 7, 5.6, INK), C(97, -137, 2, '#fff', nose ? .85 : .4), extra];
  const collar = (a, b) => [L('M31-108Q48-94 67-104', a, 9), C(43, -98, 5, b), C(56, -97, 5, b)];

  /* ==================================================================== stable */
  function stable(c) {
    seed = 31;
    bank(c, 690, 560, 1420);
    [[20, 742, 250], [120, 726, 190], [212, 722, 146], [560, 706, 210], [1150, 700, 236], [1236, 694, 180], [1330, 700, 260], [1500, 712, 230], [1630, 724, 290], [1770, 720, 220], [1880, 738, 300]].forEach(q => pine(c, ...q));
    /* paddock fence */
    for (let i = 0; i < 6; i++) { const x = 40 + i * 92; paint(c, [B(x, 690, 13, 62, '#6b4430'), cap(x - 1, 691, 15, 5)]); }
    paint(c, [P('M20 706h510v11H20zM20 730h510v11H20z', '#7a4f38'), shade('M20 713h510v4H20zM20 737h510v4H20z'), cap(60, 707, 66, 4), cap(160, 707, 62, 4), cap(346, 707, 60, 4)]);
    /* barn */
    light(c, 860, 600, 330, '255,196,110', .5);
    paint(c, [E(865, 722, 270, 14, '#6f68a8', .35), P('M640 722V520L692 418 865 346 1038 418 1090 520V722z', '#a83f43')]);
    c.save(); c.clip(new Path2D('M640 722V520L692 418 865 346 1038 418 1090 520V722z'));
    for (let x = 668; x < 1090; x += 30) paint(c, L(`M${x} 340V724`, '#8a2f3a', 3, .6));
    paint(c, shade('M980 340h120v390H980z', .15));
    c.restore();
    /* hayloft with an owl, then the big lit doorway */
    paint(c, [P('M826 446v-34q0-30 39-30t39 30v34z', CREAM), P('M834 440v-28q0-22 31-22t31 22v28z', '#ffc766'), P('M834 440q10-16 24-10 12-10 38 10z', '#d9a441'), E(872, 418, 13, 16, '#7a5a86'), P('M861 406l2-10 9 6 9-6 2 10z', '#7a5a86'), C(867, 412, 5, '#fff'), C(877, 412, 5, '#fff'), C(867, 412, 2.4, INK), C(877, 412, 2.4, INK), P('M869 416h6l-3 6z', '#f0873c'), E(872, 426, 7, 6, '#a98bb5')]);
    paint(c, [B(728, 474, 274, 248, CREAM), B(738, 484, 254, 238, '#7a4433')]);
    c.save(); c.clip(new Path2D('M738 484h254v238H738z'));
    c.fillStyle = down(c, 484, 722, '#8d4a34', '#c97f45', '#e8a557'); c.fillRect(738, 484, 254, 238);
    for (let x = 758; x < 990; x += 34) paint(c, L(`M${x} 484V722`, '#7d4430', 2.5, .45));
    light(c, 865, 545, 210, '255,225,150', .9);
    paint(c, [P('M738 560h254v9H738z', '#7d4430'), P('M738 560q20-34 52-22 20-26 48-4 16-14 30 0 22-20 46 2 26-14 78 24z', '#dcab4c'), L('M760 552l16-20M800 548l-8-18M842 550l12-20M886 552l-10-22M930 552l14-18M964 554l-8-14', '#f2cd74', 3)]);
    c.restore();
    paint(c, [P('M632 530L684 412 865 338 1046 412 1098 530 1074 536 1026 430 865 364 704 430 656 536z', DARK), P('M622 534Q650 440 676 406 770 358 865 326 962 358 1054 406 1084 444 1108 534q-8 12-20 2-10 4-14-10L1028 426 865 362 702 426 656 526q-4 14-16 10-12 10-18-2z', SNOW), P('M865 326Q962 358 1054 406q30 38 54 128-8 12-20 2L1040 418 865 344z', '#cfcbee', .8)]);
    /* doors folded back, wreath over the door */
    [[668, 0], [1006, 1]].forEach(([x, r]) => paint(c, [B(x, 500, 56, 222, '#8a2f3a'), L(`M${x + 5} 505h46v212h-46zM${x + 5} 505l46 212M${x + 51} 505l-46 212`, CREAM, 5), r && shade(`M${x} 500h56v222h-56z`, .14)]));
    paint(c, [C(865, 470, 25, '#2f6b5b', 1), C(865, 470, 13, '#a83f43'), ...[0, 1, 2, 3, 4, 5].map(i => C(865 + Math.cos(i * 1.05) * 19, 470 + Math.sin(i * 1.05) * 19, 3.6, i % 2 ? '#d8443f' : GOLD)), P('M865 490l-14-7v14l14-7 14 7v-14z', '#d8443f')]);
    light(c, 865, 740, 260, '255,190,100', .75, .22);
    c.fillStyle = 'rgba(120,116,190,.16)'; [[300, 800, 280, 10], [1240, 806, 240, 12]].forEach(([x, y, w, h]) => paint(c, E(x, y, w, h, '#7874be', .18)));
    /* runway: hoofprints, lamps, ramp */
    for (let i = 0; i < 9; i++) paint(c, E(70 + i * 24, 806 - (i % 2) * 7, 6, 2.6, '#8f8bc4', .6));
    [[52, 772], [148, 772], [244, 772]].forEach(([x, y]) => { light(c, x, y - 12, 46, '255,150,90', .8); paint(c, [B(x - 2, y - 8, 4, 10, INK), C(x, y - 12, 6, '#ff9a4a')]); });
    paint(c, [E(312, 808, 62, 8, '#6f68a8', .35), P('M250 806L358 752V806z', '#7a4f38'), P('M244 802L358 744l4 9-112 57z', '#c98b52'), L('M284 800v-10M320 800v-28', DARK, 5), P('M330 758l28-14 4 9-28 14z', '#d8443f'), P('M274 787l28-15 4 9-28 14z', '#d8443f')]);
    /* wind sock */
    paint(c, [T(-404, 0, 0, 1, 1, L('M468 742V566', '#6b4430', 7), P('M470 566l22-3v30l-22 4z', '#d8443f'), P('M492 563l20 3v24l-20 3z', CREAM), P('M512 566l20 4v17l-20 3z', '#d8443f'), P('M532 570l16 4v9l-16 4z', CREAM), C(468, 562, 6, GOLD))]);
    /* bales for the judge */
    const bale = (x, y, w, h) => [P(`M${x + 6} ${y}h${w - 12}q6 0 6 6v${h - 6}H${x}v${6 - h}q0-6 6-6z`, '#d9a441'), shade(`M${x} ${y + h * .7}h${w}v${h * .3}h${-w}z`), L(`M${x + w * .28} ${y + 2}v${h - 4}M${x + w * .72} ${y + 2}v${h - 4}`, '#a8702e', 4), L(`M${x + 10} ${y + 12}l14 4M${x + w * .42} ${y + 10}l16 3M${x + w * .5} ${y + h * .55}l-14 4M${x + w - 22} ${y + 16}l12-3M${x + 12} ${y + h * .6}l10-3`, '#f2cd74', 3)];
    paint(c, [E(742, 808, 74, 9, '#6f68a8', .35), ...bale(676, 762, 128, 44), ]);
  }

  function stableLife() {
    const H = [], rope = '#d8443f';
    /* supper in the barn */
    H.push(put(748, 750, .86, group([part([14, -204, 100, 150], [deerHead(FUR[1], 0, 'open'), collar('#4f8a8b', GOLD), L('M94-122l16 7M93-120l18-2M92-118l14 12', '#f2cd74', 3)])], { an: 'munch 2.6s ease-in-out infinite', at: [36, -84] })));
    H.push(put(938, 752, .84, '<div class="pl-g" style="transform:scaleX(-1)">' + group([part([14, -204, 100, 150], [deerHead(FUR[3], 0, 'shut'), collar('#7d6bbd', GOLD)])], { an: 'drowse 7s ease-in-out infinite', at: [36, -84] }) + '</div>'));
    H.push(part([738, 660, 254, 64], [B(738, 664, 254, 58, '#8a5236'), B(738, 658, 254, 11, '#b0704a'), shade('M738 669h254v7H738z'), L('M790 676v44M842 676v44M894 676v44M946 676v44', DARK, 3, .5), P('M826 664q8-24 24-14 12-14 24 0 18-8 24 14z', '#dcab4c'), L('M840 656l-6-14M862 654l4-16M880 656l10-12', '#f2cd74', 3)]));

    /* a calf who thinks this is the best thing ever */
    H.push(put(404, 768, .62, shadow(50), group([part([-80, -112, 146, 114], [deerLeg(22, 0, FUR[2][1]), deerLeg(-30, 1, FUR[2][1]), deerBody(FUR[2]), deerLeg(36, 0, FUR[2][0]), deerLeg(-44, 1, FUR[2][0])]),
      part([14, -180, 100, 130], [P('M24-94Q38-118 48-142L76-130Q68-104 56-74 34-62 24-94z', FUR[2][0]), P('M46-148Q18-166 10-144 24-130 50-134z', FUR[2][0]), P('M43-147Q26-156 18-144 30-136 46-138z', '#e8a79a'), C(62, -140, 25, FUR[2][0]), E(84, -128, 17, 13, FUR[2][2]), E(70, -146, 4.4, 6, INK), C(72, -149, 1.8, '#fff'), C(60, -128, 6, '#ef6f63', .4), P('M80-122h14q-2 9-8 8t-6-8z', '#8a2f3f'), E(99, -134, 6, 5, INK), L('M54-164l-4-12M68-165l2-12', '#e8cfa5', 7), collar(GOLD, '#d8443f')], { an: 'calf-look 16s ease-in-out infinite', at: [42, -92], lo: 1 })
    ], { an: 'hop 16s linear infinite' })));

    /* flying lessons */
    const F = FUR[0];
    H.push(part([-56, 798, 112, 12], E(0, 804, 56, 6, '#55509a', .3), { an: 'fly-shade 16s linear infinite', lo: 2 }));
    H.push('<div class="pl-clip" style="left:0;top:330px;width:900px;height:484px"><div class="pl-g" style="transform:translateY(-330px)">' + group([put(0, 0, .86,
      group([part([4, -66, 50, 68], [deerLeg(20, 0, F[1])]), part([14, -66, 50, 68], [deerLeg(36, 0, F[0])])], { an: 'fly-front 16s linear infinite', at: [30, -62] }),
      group([part([-56, -66, 50, 68], [deerLeg(-30, 1, F[1])]), part([-70, -66, 50, 68], [deerLeg(-44, 1, F[0])])], { an: 'fly-back 16s linear infinite', at: [-38, -62] }),
      part([-80, -112, 146, 74], [deerBody(F), P('M-22-103Q0-98 20-103l4 30q-14 8-28 0z', '#d8443f'), L('M-22-103Q0-98 20-103', GOLD, 4)]),
      group([part([-16, -204, 134, 154], [P('M34-112Q4-124-14-104l4 13Q10-104 36-96z', rope), ...deerHead(F, 0, 'none', [L('M44-146L58-144', '#4a2d22', 6), C(70, -144, 11, '#4a2d22'), C(70, -144, 7.5, '#bfe6ff'), C(70, -144, 3, INK), L('M66-149l3-3', '#fff', 2)]), L('M31-108Q48-94 67-104', rope, 11)]),
        part([34, -178, 70, 36], [P('M40-150q4-14 16-14 6-10 18-4 14-2 12 14 4 6-8 6H46q-10 2-6-2z', '#f8f8ff'), E(98, -140, 8, 4, '#f8f8ff')], { an: 'snowhat 16s linear infinite', lo: 2 })], { an: 'fly-head 16s ease-in-out infinite', at: [42, -92] })
    )], { an: 'fly-path 16s linear infinite', at: [0, -60] }) + '</div></div>');
    /* the drift he always finds */
    H.push(part([486, 706, 208, 110], [E(592, 814, 116, 8, '#6f68a8', .3), P('M486 816Q496 776 526 768 536 730 572 728 602 706 630 732 660 738 664 770 692 782 700 816z', '#f8f8ff'), P('M630 732q30 6 34 38 26 12 30 38h-70q26-30 6-76z', '#cfcbee', .75), P('M624 806h73l3 10h-86z', '#dbd8f4'), P('M526 768q14-8 28-4M572 728q10-2 20 6', '#cfcbee')]));
    H.push(part([500, 660, 180, 90], [C(520, 734, 13, '#fff'), C(552, 704, 17, '#fff'), C(592, 690, 20, '#fff'), C(632, 702, 17, '#fff'), C(662, 732, 13, '#fff'), C(576, 726, 18, '#fff'), C(614, 726, 18, '#fff')], { an: 'poof 16s linear infinite', at: [592, 770] }));

    /* the judge */
    H.push(put(736, 768, .92, part([-36, -108, 84, 110], [L('M-8-46V-14M10-46V-14', '#e8d3b0', 12), P('M-14-42h12v7h-12zM4-42h12v7H4zM-14-28h12v7h-12zM4-28h12v7H4z', '#d8443f'), P('M-16-16h15v16h-15zM2-16h15v16H2z', '#24594f'), L('M-14-92Q-30-78-22-56', '#5b4a93', 13), ...tunic('#7d6bbd', CREAM), C(-20, -52, 8, SKIN[1][0])]),
      part([-46, -192, 74, 98], T(0, -122, 0, -1, 1, elfHead(1, '#7d6bbd', CREAM, 'open', 'hm')), { an: 'judge-head 16s ease-in-out infinite', at: [0, -100], lo: 1 }),
      part([2, -100, 30, 56], [L('M13-92Q28-76 18-56', '#9384cf', 13), C(16, -52, 8.5, SKIN[1][0])], { an: 'score-rest 16s step-end infinite' }),
      group([part([4, -176, 84, 98], [L('M13-92Q30-96 42-112', '#9384cf', 13), L('M44-112L52-140', '#7a4f38', 5), P('M28-176h46q5 0 5 5v40q0 5-5 5H28q-5 0-5-5v-40q0-5 5-5z', CREAM), L('M43-159q1-9 9-9 10 0 9 9-1 6-18 18h19', '#d8443f', 6), C(43, -113, 8.5, SKIN[1][0])])], { an: 'score 16s linear infinite', at: [13, -92] })));

    /* the famous one, having his back brushed */
    H.push(put(1088, 802, 1, part([-34, -26, 66, 28], [P('M-26-24h52v8h-52z', '#8a5a40'), L('M-18-16l-5 14M18-16l5 14', DARK, 6)]),
      group([part([-34, -132, 68, 110], T(0, -22, 0, 1, 1, L('M-8-46V-14M9-46V-14', '#40376a', 12), P('M-24-12h20v12h-20zM-6-12h20v12H-6z', '#5b3326'), ...tunic('#4f8a8b', '#d8443f'))),
        part([-36, -216, 74, 98], T(0, -144, 0, -1, 1, elfHead(3, '#4f8a8b', '#d8443f', 'happy', 'smile')), { an: 'nod 4s ease-in-out infinite', at: [0, -122], lo: 1 })])));
    H.push(put(996, 804, .96, '<div class="pl-g" style="transform:scaleX(-1)">' + shadow(66) + part([-80, -112, 146, 114], [deerLeg(20, 0, FUR[2][1]), deerLeg(-30, 1, FUR[2][1]), deerBody(FUR[2]), deerLeg(36, 0, FUR[2][0]), deerLeg(-44, 1, FUR[2][0]), P('M-28-104Q0-98 24-103l5 36q-16 8-32 6-16 2-26-4z', '#2f6b5b'), L('M-23-65q12 6 26 4 16 0 26-6', GOLD, 5), P('M0-92l3.5 7 7.5 1-5.5 5.5 1.300 7.5L0-74.5-6.800-71l1.300-7.5L-11-84l7.5-1z', GOLD)]) +
      group([part([12, -204, 104, 150], [deerHead(FUR[2], 1, 'open'), collar('#d8443f', GOLD)]), glow(99, -134, 62, '255,80,64', { an: 'nose 2.8s ease-in-out infinite' })], { an: 'proud 8s ease-in-out infinite', at: [40, -90] }) + '</div>'));
    H.push(put(1088, 802, 1, part([-74, -138, 88, 60], [L('M-13-114Q-36-118-50-104', '#6fa9aa', 13), P('M-70-104h30q4 0 4 5v6h-38v-6q0-5 4-5z', '#c98434'), L('M-68-91v7M-61-91v7M-54-91v7M-47-91v7M-41-91v7', CREAM, 3.4), C(-52, -106, 8.5, SKIN[3][0])], { an: 'brush 1.8s ease-in-out infinite', at: [-13, -114] })));

    /* a sleigh you can see your face in, and the elf who saw to it */
    H.push(put(1318, 752, 1, part([-36, -108, 72, 80], [L('M-14-92Q-36-86-44-66', '#24594f', 13), ...tunic('#2f6b5b', GOLD), C(-46, -62, 8, SKIN[0][0])]),
      part([-46, -192, 74, 98], T(0, -122, 0, 1, 1, elfHead(0, '#2f6b5b', GOLD, 'open', 'smile')), { an: 'nod 2.4s ease-in-out infinite', at: [0, -100], lo: 1 })));
    H.push(part([1176, 612, 276, 200], T(16, 0, 0, 1, 1, E(1300, 806, 140, 9, '#55509a', .3), L('M1182 800H1392q34 0 32-30M1222 762v36M1352 762v36', GOLD, 8), P('M1206 640Q1170 640 1176 676 1178 762 1232 768H1366Q1410 764 1418 690 1424 660 1404 652 1392 690 1348 690 1290 694 1268 664 1246 638 1206 640z', '#d8443f'), shade('M1176 706q36 26 120 24 80 0 120-20-12 54-50 58H1232q-46-6-56-62z', .18), L('M1206 640Q1246 638 1268 664 1290 694 1348 690 1392 690 1404 652', GOLD, 7), L('M1404 652q10-20 22-8 6 12-8 14', GOLD, 6), L('M1204 736q26-32 54 0M1356 734q18-26 40-6', GOLD, 5), C(1231, 744, 5, GOLD), C(1376, 744, 5, GOLD), L('M1192 664q-6 24 0 48', '#ff9a8c', 6, .8))));
    H.push(put(1318, 752, 1, group([part([4, -104, 88, 60], [L('M14-92Q40-94 62-80', '#3d8270', 13), P('M58-90q18-6 26 4 6 14-4 26-14 8-26 0-6-16 4-30z', CREAM), P('M62-68q8 6 18 2l-2 6q-8 4-16 0z', '#d9cfe6'), C(64, -78, 8.5, SKIN[0][0])], { an: 'polish 1.5s linear infinite', at: [14, -92] })], { st: 'transform:rotate(44deg)', at: [14, -92] })));
    const TW = P('M0-22Q2-3 22 0 2 3 0 22-2 3-22 0-2-3 0-22z', '#fff6d8');
    [[1236, 704, 0], [1414, 716, 1]].forEach(([x, y, i]) => H.push(part([x - 22, y - 22, 44, 44], T(x, y, 0, 1, 1, TW), { an: `twinkle 3s ${-i * 1.5}s linear infinite`, lo: i && 2 })));
    H.push(part([1048, 540, 40, 74], [L('M1068 540v18', INK, 4), P('M1054 562l14-12 14 12z', INK), P('M1056 562h24l3 32h-30z', '#ffd98a'), L('M1056 562l-3 32h30l-3-32z', INK, 4), E(1068, 584, 5, 8, '#ff9a4a')], { an: 'nod 4.6s ease-in-out infinite', at: [1068, 540], lo: 1 }));
    return H.join('');
  }

  const PLACES = {
    pond: { title: 'Meanwhile, on the frozen pond', scene: pond, life: pondLife },
    workshop: { title: 'Meanwhile, at the workshop', scene: workshop, life: workshopLife },
    stable: { title: 'Meanwhile, flying lessons are going well', scene: stable, life: stableLife }
  };

  function build(name, opts) {
    const p = PLACES[name] || PLACES.pond;
    tv = !!(opts && opts.tv);
    const el = document.createElement('div');
    el.className = 'pl-place pl-' + name;
    el.innerHTML = p.life();
    const ready = tv && pics[PLACES[name] ? name : 'pond'];
    const k = ready && ready.ok ? ready.cloneNode() : canvas(p);
    k.className = 'pl-scene';
    el.insertBefore(k, el.firstChild);
    return el;
  }
  function canvas(p) { const k = document.createElement('canvas'); k.width = 1920; k.height = 1080; p.scene(k.getContext('2d')); return k; }
  /* Drawing a scene holds a Fire TV up for a good third of a second, so it shows ready-made pictures of them instead, fetched before anybody asks.
     After changing a scene, save a new picture: picture(name) gives it as a data address, for public/places/<name>.webp */
  const pics = {};
  const ready = () => Object.keys(PLACES).forEach((n, k) => { if (pics[n]) return; const i = pics[n] = new Image(); i.src = `/places/${n}.webp`; i.decode().then(() => { i.ok = true; setTimeout(() => build(n, { tv: true }), 400 * k); }, () => {}); }); // (the first go at building one is slow as well, so that's done early too)
  const picture = n => canvas(PLACES[n]).toDataURL('image/webp', .92);
  /* there are no timers, so holding the animations where they are is all it takes */
  const stop = el => { if (el) el.classList.add('pl-stop'); };
  return { names: Object.keys(PLACES), build, stop, ready, picture, title: n => (PLACES[n] || PLACES.pond).title };
})();
