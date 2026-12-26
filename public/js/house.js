// Everybody's house: how it's drawn, and everything you can do to it. The TV and the phones both use this file, so the house on
// your phone is exactly the one on the telly. A house is fourteen small numbers with dots between ("4.7.3.6.1.0.2.1.3.5.0.2.0.5"),
// one for each of PARTS, in this order. The servers only check that it looks like that.
// House.draw(design, { n: name, a: avatar, wins, decor(shape) }) → html, House.random(), House.clean(text), House.look(design)
window.House = (() => {
  const INK = '#2b2140', CREAM = '#fff4df', GOLD = '#ffcf6b', RED = '#d8443f', REDD = '#a8323a', GREEN = '#2f7a55', GREEND = '#1f5a4c', SNOW = '#f4f4fd', WOOD = '#6b4430', STEEL = '#cfd3ea', STEELD = '#9298bd', BULBS = ['#ffcf6b', '#ff7d6e', '#8fe0b0', '#8fd6ff'];
  const C = (x, y, r, f, o) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"${o ? ` opacity="${o}"` : ''}/>`;
  const E = (x, y, a, b, f, o) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}"${o ? ` opacity="${o}"` : ''}/>`;
  const D = (d, f, o) => `<path d="${d}" fill="${f}"${o ? ` opacity="${o}"` : ''}/>`;
  const L = (d, s, w, o) => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${o ? ` opacity="${o}"` : ''}/>`;
  const B = (x, y, w, h, r, f, o) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}"${o ? ` opacity="${o}"` : ''}/>`;
  const G = (t, s) => `<g transform="${t}">${s}</g>`;
  const star = (x, y, r, c = GOLD) => { let p = ''; for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? r * .44 : r; p += (i ? 'L' : 'M') + (x + Math.cos(a) * q).toFixed(1) + ' ' + (y + Math.sin(a) * q).toFixed(1); } return D(p + 'z', c); };
  const bulb = (x, y, c, r = 5.5) => C(x, y, r * 2, c, .28) + C(x, y, r, c);
  const hat = (x, y, k, r = 0) => G(`translate(${x} ${y}) rotate(${r}) scale(${k})`, D('M-20 0Q-18-40 10-42 30-40 36-20 22-28 18-18L20 0z', RED) + D('M-20 0Q-18-40 10-42-6-28-8 0z', REDD) + B(-25, -6, 50, 13, 6.5, '#fff') + C(37, -18, 8, '#fff'));

  // ---------------------------------------------------------------- the shapes. The first three are the village's own.
  // b: walls, r: roof, s: the snow on it, sh: its shady side, w: windows, d: door, f: face, c: chimney, t: top of the roof, l: how far in the walls start, a: where an aerial goes, e: the eaves, for lights
  const T = [
    { n: 'Cottage', b: 'M22 150H178V300H22z M22 152L100 62l78 90z', r: 'M6 164L100 52l94 112-14 10L100 78 20 174z', s: 'M100 46L4 160q-4 12 8 12 8 0 12-10 8 8 16-6 10 4 16-10l44-50 44 50q8 14 16 8 8 16 16 8 4 12 12 10 12-2 6-14z', sh: 'M100 300V90l78 90V300z', w: [[36, 196, 34, 42], [130, 196, 34, 42]], d: [82, 238], f: [70, 112], c: [138, 62], t: 46, l: 22, a: [44, 122], e: [[12, 172], [100, 70], [188, 172]] },
    { n: 'Town house', b: 'M34 118H166V300H34z M34 120V96H56V72H78V50H122V72H144V96H166V120z', r: 'M28 100h28V76h22V54h44v22h22v24h28v-12h-20V64h-22V40H70v24H48v24H28z', s: 'M66 42q4-14 34-13t34 13q0 8-34 6-34 2-34-6zM44 66q2-9 14-8 12 0 12 8zM130 66q0-8 12-8t14 8zM24 90q2-9 12-9t12 9zM152 90q0-9 12-9t12 9z', sh: 'M100 300V74l22 0V72H144V96H166V300z', w: [[50, 150, 32, 36], [118, 150, 32, 36], [50, 216, 28, 40], [122, 216, 28, 40]], d: [82, 238], f: [70, 72], c: null, t: 30, l: 34, a: [38, 84], e: [[30, 108], [62, 84], [84, 62], [116, 62], [138, 84], [170, 108]] },
    { n: 'Chalet', b: 'M14 186H186V300H14z M66 190V140L100 106l34 34V190z', r: 'M0 198L38 128H162L200 198z', s: 'M38 122H162q10 0 15 10l22 54q4 12-8 12-8 0-12-8-10 10-20 0-10 8-22 2l-37-44-37 44q-12 6-22-2-10 10-20 0-4 8-12 8-12 0-8-12l22-54q5-10 15-10z', sh: 'M100 300V154l0 90H186V300z', dorm: 'M72 196V154L100 124l28 30V196z', w: [[30, 220, 38, 40], [132, 220, 38, 40]], d: [82, 244], f: [70, 148], c: [146, 96], t: 110, l: 14, a: [46, 126], e: [[8, 204], [44, 142], [156, 142], [192, 204]] },
    { n: 'Castle', b: 'M46 128H154V300H46z M54 130V88H146V130z M12 98H52V300H12z M148 98H188V300H148z', r: 'M2 104L32 32 62 104zM138 104L168 32 198 104zM50 94V66h16v12h14V66h40v12h14V66h16v28z', s: 'M32 26Q46 58 50 72 40 82 32 70 24 82 14 72 18 58 32 26zM168 26Q182 58 186 72 176 82 168 70 160 82 150 72 154 58 168 26zM48 67q9-9 20 0zM78 67q22-11 44 0zM132 67q9-9 20 0z', sh: 'M100 300V94H146V128H154V104H188V300z', w: [[24, 134, 16, 36], [160, 134, 16, 36], [24, 206, 16, 36], [160, 206, 16, 36]], d: [82, 238], f: [70, 126], c: null, t: 56, l: 12, a: [32, 34], e: [[8, 110], [32, 60], [56, 110], [100, 104], [144, 110], [168, 60], [192, 110]] },
    { n: 'Toadstool', b: 'M44 300Q36 234 58 170H142Q164 234 156 300z', r: 'M4 180Q6 62 100 56 194 62 196 180 150 198 100 198 50 198 4 180z', x: C(38, 146, 13, '#fff', .9) + C(160, 150, 15, '#fff', .9) + C(144, 104, 10, '#fff', .9) + C(58, 102, 9, '#fff', .9), s: 'M44 92Q62 48 100 48 140 48 158 92 148 104 136 90 122 78 110 92 96 104 84 88 72 80 62 94 50 104 44 92z', sh: 'M100 300V198H146Q162 240 156 300z', w: [[52, 226, 20, 34], [128, 226, 20, 34]], d: [82, 242], f: [70, 116], c: [140, 52], t: 48, l: 44, a: [30, 104], e: [[8, 182], [52, 194], [100, 197], [148, 194], [192, 182]] },
    { n: 'Pudding', b: 'M12 214Q12 122 100 118 188 122 188 214 188 300 150 300H50Q12 300 12 214z', r: 'M14 202Q16 108 100 104 184 108 186 202 176 222 162 202 150 188 138 206 124 226 112 204 100 192 88 206 74 226 62 204 50 188 40 206 24 222 14 202z', x: D('M100 98q-34-6-38-28 30 0 38 28zM100 98q34-6 38-28-30 0-38 28z', GREEN) + C(94, 90, 9, RED) + C(108, 88, 9, RED) + C(100, 78, 8, RED), s: 'M48 128Q60 100 100 98 140 100 152 128 142 140 130 128 118 118 106 130 94 140 82 126 72 118 62 130 54 138 48 128z', sh: 'M100 300V118Q188 122 188 214 188 300 150 300z', w: [[34, 230, 28, 32], [138, 230, 28, 32]], d: [82, 242], f: [70, 138], c: null, t: 72, l: 22, a: [40, 134], e: [[16, 206], [62, 206], [100, 200], [138, 206], [184, 206]] },
    { n: 'Rocket', b: 'M58 300V140Q62 84 100 46 138 84 142 140V300z', r: 'M58 140Q64 80 100 34 136 80 142 140zM60 206L18 300H60zM140 206L182 300H140z', s: 'M82 70Q88 48 100 28 112 48 118 70 110 80 100 70 90 80 82 70zM60 200L34 258Q46 256 60 236zM140 200L166 258Q154 256 140 236z', sh: 'M100 300V60Q138 96 142 140V300z', w: [[88, 96, 24, 24]], d: [82, 246], f: [70, 146], c: null, t: 32, l: 46, a: [70, 108], e: [[56, 150], [68, 104], [100, 46], [132, 104], [144, 150]] },
  ];
  // The first six of each go together: they're the ready-made houses.
  const WALLS = ['#c4574f', '#e0a354', '#4f8a8b', '#d98b7d', '#7d79b8', '#e8d3b0', '#f1f0fa', '#f49ab8', '#4e9b62', '#5663c4', '#ffd24f', '#8fd3ea', '#e2653f', '#4a3a52'];
  const ROOFS = ['#5b2f4c', '#6a3c4a', '#38406f', '#4d3768', '#403463', '#81413f', '#d8443f', '#2f7a55', '#ffcf6b', '#ff7fae', '#4f9fd8', '#e9e6fb'];
  const DOORS = ['#2f6b5b', '#a33a44', '#e6b35a', '#3c5f8f', '#d98b52', '#38645c', '#d8443f', '#ff7fae', '#7a6cc0', '#2b2140', '#5fd0c0'];
  const GLOW = [['#ffd27a', '#ffb454', '#ffc766'], ['#ffb3d4', '#ff7fae', '#ffa3c8'], ['#b5e6ff', '#6fc0f5', '#9bd8ff'], ['#c2f5b5', '#7ddc86', '#a8eca0'], ['#d9c2ff', '#a98bf0', '#c5a9fb'], ['#ff9d8a', '#f0584c', '#ff8372']];
  const DISCO = [['#ffb3d4', '#ff7fae'], ['#b5e6ff', '#6fc0f5'], ['#ffd27a', '#ffb454'], ['#c2f5b5', '#7ddc86']];
  const LIGHTS = [null, BULBS, ['#ffe08a', '#ffcf6b'], ['#bfe6ff', '#8fd6ff', '#fff'], ['#ff5a4a', '#5fd08a'], ['#ff8fc4', '#c5a9fb', '#fff'], BULBS];

  // ---------------------------------------------------------------- wallpaper, but outside
  const grid = (dx, dy, f) => { let s = ''; for (let j = 0, y = 34; y < 304; y += dy, j++) for (let x = 6 + (j % 2) * dx / 2; x < 200; x += dx) s += f(x, y); return s; };
  const PATTERN = [
    ['Plain', () => ''],
    ['Stripes', () => { let s = ''; for (let x = 4; x < 200; x += 26) s += B(x, 0, 13, 304, 0, '#fff', .4); return s; }],
    ['Candy cane', () => { let s = ''; for (let x = -300; x < 220; x += 40) s += D(`M${x} 304L${x + 300} 4h20L${x + 20} 304z`, '#fff', .75); return s; }],
    ['Bricks', () => L('M0 60H200M0 82H200M0 104H200M0 126H200M0 148H200M0 170H200M0 192H200M0 214H200M0 236H200M0 258H200M0 280H200', '#fff', 2.2, .4) + grid(44, 22, (x, y) => L(`M${x} ${y + 4}v22`, '#fff', 2.2, .4))],
    ['Spots', () => grid(36, 24, (x, y) => C(x, y, 7, '#fff', .55))],
    ['Stars', () => grid(44, 30, (x, y) => star(x, y, 9, '#fff4c2'))],
    ['Tartan', () => { let s = ''; for (let x = 10; x < 200; x += 44) s += B(x, 0, 14, 304, 0, '#1f5a4c', .45) + B(x + 26, 0, 4, 304, 0, '#ffe08a', .7); for (let y = 44; y < 300; y += 44) s += B(0, y, 200, 14, 0, '#1f5a4c', .45) + B(0, y + 26, 200, 4, 0, '#ffe08a', .7); return s; }],
    ['Icing', () => { let s = ''; for (let y = 116; y < 300; y += 36) { let d = `M0 ${y}`; for (let x = 0; x < 200; x += 20) d += `q5 14 10 0t10 0`; s += L(d, '#fff', 5, .95); } return s; }],
    ['Hearts', () => grid(40, 30, (x, y) => D(`M${x} ${y + 8}q-14-10-8-16 6-4 8 3 2-7 8-3 6 6-8 16z`, '#ff5f7e', .85))],
  ];

  // ---------------------------------------------------------------- on the roof (standing on 0,0)
  const TOPS = [
    ['Nothing', ''],
    ['Blow-up Santa', E(0, -26, 27, 27, RED) + D('M-27-26a27 27 0 0 0 20 26q-8-26 0-52a27 27 0 0 0-20 26z', REDD) + L('M-27-22Q0-12 27-22', INK, 6) + B(-5, -23, 11, 9, 2, GOLD) + C(0, -60, 15, '#f6cba6') + D('M-15-58Q-13-36 0-36 14-36 15-58 0-48-15-58z', '#fff') + C(-5, -64, 2, INK) + C(6, -64, 2, INK) + C(1, -57, 3.2, '#e8957a') + hat(0, -70, .62) + L('M-24-38L-40-56M24-38L40-52', RED, 11) + C(-41, -58, 6, '#fff') + C(41, -54, 6, '#fff')],
    ['Flamingo', L('M-3 0V-26M7 0V-26', '#e8557f', 3.6) + E(2, -36, 24, 15, '#ff8fb4') + D('M-22-40q-14-8-18 2 8 0 10 8z', '#ff6f9f') + L('M22-40Q36-54 22-66 14-76 26-82', '#ff8fb4', 9) + C(29, -83, 8, '#ff8fb4') + D('M34-86q14 0 13 13-6-2-13-5z', CREAM) + D('M44-80q4 4 1 9l-6-5z', INK) + C(31, -85, 1.8, INK) + D('M-14-40Q2-52 14-36 2-24-14-30z', '#ff6f9f') + hat(26, -89, .34)],
    ['UFO', D('M-20-32L-40 6H40L20-32z', '#8fe0b0', .32) + E(0, -48, 20, 19, '#bfe6ff', .8) + C(0, -52, 8, '#8fd06a') + E(-3, -53, 2, 3, INK) + E(4, -53, 2, 3, INK) + E(0, -38, 44, 12, STEELD) + E(0, -41, 44, 10, STEEL) + [-30, -10, 10, 30].map((x, i) => bulb(x, -38, BULBS[i], 3.6)).join('')],
    ['Santa, stuck', B(-19, -26, 38, 28, 2, '#8a4a48') + B(-24, -32, 48, 10, 4, '#fff') + L('M-7-32L-15-62', RED, 14) + L('M8-32L18-60', RED, 14) + L('M-15-58l-1-5M18-56l1-5', '#fff', 15) + D('M-26-66q0-14 9-15 10 0 10 15zM11-64q0-15 10-15 12 1 14 15z', INK)],
    ['Rubber duck', D('M-32-24Q-42-44-24-34-8-30-2-38 26-36 28-16 26 2-2 2-28 2-32-24z', '#ffd24f') + C(12, -50, 18, '#ffd24f') + D('M26-54l18 2-3 8-16 2z', '#f08a34') + C(17, -55, 3, INK) + C(18, -56, 1, '#fff') + D('M-14-24Q4-30 8-16-4-6-14-12z', '#f0b53a') + hat(10, -64, .5, -8)],
    ['Disco ball', L('M0 0V-12', STEELD, 5) + C(0, -40, 40, '#fff', .13) + C(0, -40, 28, STEEL) + D('M0-68a28 28 0 0 1 0 56q16-28 0-56z', STEELD) + L('M-26-50H26M-28-40H28M-26-30H26M-9-66q-9 26 0 52M0-68V-12M10-66q9 26 0 52', '#fff', 1.6) + C(-12, -52, 4, '#ff9dbb') + C(14, -34, 4, '#8fd6ff') + C(-6, -28, 3.4, GOLD) + C(8, -56, 3, '#8fe0b0')],
    ['Giant star', C(0, -40, 46, GOLD, .25) + star(0, -38, 38) + C(-9, -42, 3.4, INK) + C(9, -42, 3.4, INK) + L('M-10-33q10 9 20 0', INK, 3) + C(-17, -35, 4, '#ff7d6e', .6) + C(17, -35, 4, '#ff7d6e', .6)],
    ['Dinosaur', D('M-36-4Q-54-30-34-26-24-38-10-34-6-70 14-72 38-72 38-58 36-50 18-50 22-20 14 0H2V-12H-10V0H-22V-14Q-30-14-36-4z', '#5fa05a') + D('M-26-34l3-10 7 7zM-12-40l0-11 8 5zM-6-54l-4-10 10 2z', '#f08a34') + C(20, -62, 3, INK) + L('M18-53h16', '#2f5a33', 2) + L('M12-36l10 3', '#3f7a45', 5) + hat(14, -72, .42, -6)],
    ['Sleigh crash', G('rotate(24)', D('M-38-40q0 32 30 32h36q16 0 18-26-8 8-20 6-26-2-38-10-10-14-26-2z', '#c4363a') + L('M-38-38q14 2 26 14', GOLD, 4) + L('M-34 2h64q16 0 16-12M-14-8v10M22-8v10', GOLD, 5)) + G('translate(-24 -26) rotate(-16)', B(-9, -9, 18, 18, 2, '#3f8a6d') + L('M0-9v18', GOLD, 4)) + G('translate(34 -4) rotate(22)', B(-8, -8, 16, 16, 2, '#5f9bc4') + L('M0-8v16', '#fff', 4))],
  ];
  // ---------------------------------------------------------------- aerials and that sort of thing (fixed on at 0,0)
  const dish = (x, y, k, r) => G(`translate(${x} ${y}) rotate(${r}) scale(${k})`, E(0, 0, 8, 19, STEELD) + E(-3, 0, 7, 18, STEEL) + L('M-5 0h-15', STEELD, 2.4) + C(-21, 0, 3, RED));
  const AERIALS = [
    ['Nothing', ''],
    ['TV aerial', L('M0 6V-50', STEELD, 4) + L('M-22-48H24M-18-58v20M-8-56v16M4-54v14M16-53v12', STEEL, 3)],
    ['Satellite dish', L('M0 6V-24', STEELD, 4) + dish(-2, -28, 1.1, 24)],
    ['Weathercock', L('M0 6V-34M-15-22H15M-10-27v10M10-27v10', INK, 3) + D('M-18-44q2-14 12-8 6 6 12-2 0-12 8-12 6 2 4 8l6 3-6 3q-2 16-14 16-14 0-22-8z', GOLD) + D('M8-66l3-6 3 4 4-3 0 7z', RED)],
    ['Radio mast', L('M-10 6L0-74 10 6M-8-8H8M-6-24H6M-4-40H4M-8-8L6-24M-6-24L4-40M-4-40L2-56', RED, 2.6) + bulb(0, -77, '#ff5a4a', 4.5) + L('M-12-86q-7 9 0 18M12-86q7 9 0 18M-19-91q-11 14 0 28M19-91q11 14 0 28', CREAM, 2.4, .8)],
    ['Pirate flag', L('M0 6V-62', WOOD, 4) + G('scale(-1 1)', D('M2-62Q18-70 28-60T50-58V-30Q38-24 28-32T2-34z', INK) + C(25, -50, 7, '#fff') + B(21, -46, 8, 6, 2, '#fff') + C(22.5, -50, 1.8, INK) + C(27.5, -50, 1.8, INK) + L('M16-37l18-4M16-41l18 4', '#fff', 2.4) + D('M18-55q7-9 14 0z', RED))],
    ['Wind turbine', L('M0 6V-54', '#fff', 5) + [0, 120, 240].map((a) => G(`translate(0 -54) rotate(${a + 14})`, D('M-3 0Q-7-22 0-36 6-20 3 0z', '#fff'))).join('') + C(0, -54, 4.5, STEELD)],
    ['Too many dishes', L('M0 6V-62M0-20H16M0-40H-14', STEELD, 4) + dish(-2, -62, 1, 30) + dish(18, -24, .8, -14) + dish(-18, -42, .75, 10) + dish(10, -46, .6, 160)],
    ['Bat signal', L('M0 6V-8', STEELD, 6) + D('M-8-14L-46-84H-2L8-20z', '#ffe9b0', .35) + G('rotate(-26 0 -16)', B(-10, -28, 20, 22, 4, INK) + E(0, -28, 11, 4, '#ffe9b0')) + E(-24, -84, 25, 13, '#ffe9b0', .85) + D('M-24-76q-3-6-8-4-4-4-9-1 1-8 6-11 3 4 6 4l1-5 4 3 4-3 1 5q3 0 6-4 5 3 6 11-5-3-9 1-5-2-8 4z', INK)],
  ];
  // ---------------------------------------------------------------- extensions (44 wide, standing at 0,300)
  const lit = (s) => `<g class="lit">${s}</g>`, dark = '#2d2a55';
  const EXTS = [
    ['Nothing', ''],
    ['Garage', (c) => B(-24, 224, 48, 78, 0, c.wall) + D('M-24 224h48v78h-20z', '#231a48', .15) + B(-18, 246, 36, 56, 2, CREAM) + L('M-16 258h32M-16 270h32M-16 282h32', '#c9bfae', 2) + B(-29, 216, 58, 11, 3, c.roof) + D('M-31 218q4-12 16-10 14-6 28 1 14-3 18 9-31 7-62 0z', SNOW) + lit(bulb(0, 236, GOLD, 4))],
    ['Greenhouse', () => D('M-25 300V244L0 220 25 244V300z', '#bfe9e4', .85) + lit(D('M-25 300V244L0 220 25 244V300z', '#ffe9a8', .5)) + D('M-12 296l-3-22 9-14 9 14-3 22z', GREEN) + D('M6 298V270q8-14 14 0V298z', '#4e9b62') + C(-6, 272, 3, RED) + C(-9, 284, 3, GOLD) + C(13, 276, 4, '#ff7fae') + L('M-25 300V244L0 220 25 244V300M-8 228V300M9 228V300M-25 262H25', '#fff', 3) + D('M-30 246Q-4 212 0 214 6 212 30 246 22 250 18 240L0 226-18 240Q-24 252-30 246z', SNOW)],
    ['Tower', (c) => B(-19, 150, 38, 152, 0, c.wall) + D('M2 150h17v152H2z', '#231a48', .17) + D('M-28 156L0 92 28 156z', c.roof) + D('M0 88Q14 118 19 134 9 144 0 132-9 144-19 134-14 118 0 88z', SNOW) + L('M0 90V66', WOOD, 3) + D('M1 66l22 7-22 8z', GOLD) + [172, 218, 262].map((y) => B(-9, y - 3, 18, 26, 9, CREAM) + B(-6, y, 12, 20, 6, dark) + lit(B(-6, y, 12, 20, 6, c.g[0]))).join('')],
    ['Tree house', () => D('M-8 302Q-4 260-7 220H8Q4 262 12 302z', WOOD) + C(-10, 176, 22, GREEND) + C(14, 172, 23, GREEN) + C(0, 154, 22, GREEN) + B(-19, 190, 38, 32, 2, '#a8714e') + D('M-26 194L0 170 26 194z', RED) + L('M-23 191L0 170 23 191', SNOW, 6) + B(-6, 198, 12, 13, 1, dark) + lit(B(-6, 198, 12, 13, 1, '#ffd27a')) + B(-24, 220, 48, 5, 2, WOOD) + L('M12 226V298M20 226V298M12 236h8M12 248h8M12 260h8M12 272h8M12 284h8', CREAM, 2.4)],
    ['Helter-skelter', () => D('M-20 302L-10 150H10L20 302z', '#ffcf6b') + D('M-12 176L12 162V174L-13 190zM-14 206L15 188V202L-15 222zM-16 238L18 216V232L-17 256zM-18 272L20 246V264L-19 292z', RED) + L('M12 170Q30 180 15 196T-18 230M18 226Q34 242 20 256T-24 298', '#8fd6ff', 6) + D('M-17 152L0 112 17 152z', RED) + D('M-6 152L0 112 6 152z', CREAM) + D('M0 108q8 16 10 24-10 8-20 0 2-10 10-24z', SNOW) + bulb(0, 106, GOLD, 4)],
    ['Lighthouse', () => lit(D('M0 142L-90 112V172z', '#ffe9a8', .4)) + D('M-18 302L-12 160H12L18 302z', '#fff') + D('M-13 186H13L14 214H-14zM-16 244H16L17 272H-17z', RED) + B(-17, 154, 34, 7, 2, INK) + B(-10, 130, 20, 25, 2, dark) + lit(B(-10, 130, 20, 25, 2, '#ffe9a8')) + D('M-14 132Q0 104 14 132z', RED) + D('M-13 128Q0 104 13 128 0 122-13 128z', SNOW) + D('M-6 302v-18q6-8 12 0v18z', INK)],
    ['Igloo', () => D('M-28 302Q-28 244 0 244 28 244 28 302z', '#e6f0ff') + L('M-26 282H26M-21 264H21M-8 246v18M8 246v18M-15 264v18M0 264v18M15 264v18M-22 282v18M22 282v18', '#a9bfe8', 2) + D('M-13 302V282q0-12 13-12t13 12V302z', '#a9bfe8') + D('M-9 302V284q0-9 9-9t9 9V302z', INK) + C(-3, 288, 1.8, '#ffe08a') + C(4, 288, 1.8, '#ffe08a')],
    ['Hot tub', () => L('M-10 246q-7-8 0-16t0-16M10 242q-7-8 0-16t0-16', '#fff', 4, .5) + E(0, 270, 27, 8, '#7ac6d8') + C(0, 252, 11, '#f6cba6') + D('M-11 252Q-9 270 0 270 10 270 11 252 0 260-11 252z', '#fff') + hat(0, 246, .48) + C(-4, 250, 1.6, INK) + C(4, 250, 1.6, INK) + D('M-27 270Q0 284 27 270L24 302H-24z', '#a8714e') + L('M-14 277V300M0 279V300M14 277V300', WOOD, 2.4) + L('M-26 284Q0 294 26 284', GOLD, 3)],
    ['Snow slide', () => D('M-24 302V172H-8Q0 240 24 288V302z', '#dfe3fa') + D('M-14 172H4Q8 240 28 296L18 302Q-10 250-14 172z', '#fff') + B(-26, 164, 32, 9, 3, RED) + L('M-26 164v-20M6 164v-20M-26 146H6', GOLD, 4) + L('M-26 300V172', WOOD, 4) + D('M2 240q12-2 16 10l-10 6z', '#5f9bc4') + C(6, 232, 6, '#f6cba6') + D('M0 229q6-12 13 0z', GREEN)],
  ];
  // ---------------------------------------------------------------- in the garden (standing at 0,0, about 50 wide)
  const penguin = (x, k) => G(`translate(${x} 0) scale(${k})`, E(0, -17, 11, 17, '#2b2748') + E(1, -15, 7, 13, '#fff') + C(-3, -28, 1.6, '#fff') + C(4, -28, 1.6, '#fff') + D('M-2-25h6l-3 4z', '#f2a03d') + E(-5, 0, 5, 2.4, '#f2a03d') + E(6, 0, 5, 2.4, '#f2a03d'));
  const GARDEN = [
    ['Nothing', ''],
    ['Snowman', C(0, -16, 18, '#fff') + D('M18-16a18 18 0 0 1-30 13q20-2 24-26 6 6 6 13z', '#cfd0ee') + C(0, -43, 13, '#fff') + B(-9, -68, 18, 14, 1, INK) + L('M-14-54H14', INK, 4) + L('M-10-33Q0-28 11-33', RED, 6) + C(-4, -46, 2, INK) + C(5, -46, 2, INK) + D('M0-42l13 3-13 3z', '#f08a34') + L('M-17-22l-12-12M17-22l12-10', WOOD, 3)],
    ['Gnomes', [-13, 14].map((x, i) => G(`translate(${x} 0) scale(${i ? 1 : .84})`, D('M-11 0q0-24 11-24T11 0z', i ? '#5f9bc4' : GREEN) + C(0, -28, 8, '#f6cba6') + D('M-9-28Q-8-10 0-8 8-10 9-28 0-20-9-28z', '#fff') + D('M-11-30L0-62 11-30Q0-36-11-30z', i ? RED : GOLD) + C(0, -26, 2.6, '#e8957a'))).join('')],
    ['Light-up deer', L('M-14 0L-12-26M-4 0V-24M10 0L8-26M17 0L14-24', '#fff', 3.6) + E(1, -31, 18, 9, '#fff') + L('M15-34L23-52', '#fff', 7) + E(28, -54, 8, 5, '#fff') + L('M22-58q-6-9-1-15M21-66l-6-2M25-59q2-9 9-11', '#fff', 2.4) + C(35, -54, 3.4, RED) + [-12, -4, 4, 12].map((x, i) => bulb(x, -31 + (i % 2) * 3, '#ffe08a', 2.6)).join('')],
    ['Penguins', penguin(-15, 1) + penguin(15, 1.2) + penguin(0, .7) + hat(16, -39, .28)],
    ['Post box', D('M-13 0V-52q0-9 13-9t13 9V0z', RED) + D('M3-61q10 1 10 9V0H5z', REDD) + B(-8, -46, 16, 5, 1, INK) + B(-8, -36, 16, 13, 1, '#fff') + B(-16, -4, 32, 6, 2, INK) + D('M-17-54q2-16 17-15 15-1 17 15-17 6-34 0z', '#fff') + G('translate(24 -2)', B(-8, -15, 16, 16, 1, '#3f8a6d') + L('M0-15V1M-8-8H8', GOLD, 3))],
    ['Flamingos', [[-14, 1], [13, .82]].map(([x, k]) => G(`translate(${x} 0) scale(${k})`, L('M0 0V-26', '#e8557f', 2.6) + E(0, -32, 14, 9, '#ff8fb4') + L('M11-35Q20-44 12-52', '#ff8fb4', 6) + C(14, -54, 5, '#ff8fb4') + D('M17-57q9 0 8 9l-8-4z', INK) + D('M-12-34l-8-5 2 9z', '#ff6f9f'))).join('')],
    ['Duck pond', E(0, -3, 30, 8, '#8fd3ea') + E(0, -4, 25, 6, '#5fb0d8') + D('M-12-6Q-16-20-6-16 6-14 12-6z', '#ffd24f') + C(6, -19, 6, '#ffd24f') + D('M11-20l7 1-6 3z', '#f08a34') + C(7, -20, 1.2, INK) + C(-20, -9, 5, '#fff') + C(24, -7, 4, '#fff')],
    ['Hedge dragon', D('M-28 0Q-30-26-12-24-2-24 0-14 4-34-2-46 2-62 20-60 32-58 32-48 26-42 14-44 20-20 18 0z', GREEN) + D('M-14-24l3-9 6 8zM-2-44l-9-4 9-6z', '#4e9b62') + C(18, -52, 2.4, '#ffe08a') + D('M32-50q12-2 14 6-8-2-14-1z', '#ff9d3a') + [[-18, -10], [-6, -14], [6, -8], [10, -28]].map(([x, y], i) => bulb(x, y, BULBS[i], 2.6)).join('')],
    ['Candy canes', [-18, 0, 18].map((x, i) => G(`translate(${x} 0) scale(${i === 1 ? 1.15 : .95})`, L('M0 0V-38q0-10 8-10t8 9', '#fff', 7) + `<path d="M0 0V-38q0-10 8-10t8 9" fill="none" stroke="${i === 1 ? GREEN : RED}" stroke-width="7" stroke-dasharray="6 7"/>`)).join('')],
  ];

  // ---------------------------------------------------------------- Christmas decorations: as many as you like at once
  const DECOR = [
    ['Giant bow', (t) => { const y = t.d[1] - 34, x = 100; return B(0, y - 9, 200, 18, 0, RED) + D(`M${x} ${y}Q${x - 44} ${y - 40} ${x - 50} ${y - 6} ${x - 44} ${y + 30} ${x} ${y}zM${x} ${y}Q${x + 44} ${y - 40} ${x + 50} ${y - 6} ${x + 44} ${y + 30} ${x} ${y}z`, '#ff6a5c') + D(`M${x - 6} ${y}l-24 46 16-4 6 12 14-50zM${x + 6} ${y}l24 46-16-4-6 12-14-50z`, REDD) + C(x, y, 10, RED); }, 1],
    ['Big candy canes', () => [[66, -1], [134, 1]].map(([x, f]) => `<g transform="translate(${x} 0) scale(${f} 1)"><path d="M0 302V236q0-15 13-15t13 13" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round"/><path d="M0 302V236q0-15 13-15t13 13" fill="none" stroke="#d8443f" stroke-width="10" stroke-dasharray="8 9"/></g>`).join('')],
    ['Icicles', (t) => { let s = ''; const p = t.e; for (let i = 1; i < p.length; i++) { const [a, b] = p[i - 1], [c, d] = p[i], n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 13)); for (let j = 0; j < n; j++) { const u = (j + .5) / n, x = a + (c - a) * u, y = b + (d - b) * u + 2, h = 14 + (i * 7 + j * 11) % 17; s += D(`M${(x - 4.5).toFixed(1)} ${y.toFixed(1)}h9l-4.5 ${h}z`, j % 2 ? '#d5efff' : '#fff'); } } return s; }],
    ['Stockings', (t) => (t.w.length > 1 ? t.w : [[56, 196, 14, 24], [130, 196, 14, 24]]).map(([x, y, w, h], i) => { const c = [RED, GREEN, GOLD, '#7a6cc0'][i], X = x + w / 2, Y = y + h + 9; return D(`M${X - 6} ${Y}h12v16l9 6q3 9-7 9-14-1-14-11z`, c) + B(X - 8, Y - 3, 16, 7, 2, '#fff'); }).join('')],
    ['Garland', (t) => { const y = t.d[1] - 34, l = t.l + 4, r = 196 - t.l, m = 100; return L(`M${l} ${y}Q${(l + m) / 2} ${y + 30} ${m} ${y}Q${(r + m) / 2} ${y + 30} ${r} ${y}`, GREEND, 13) + L(`M${l} ${y}Q${(l + m) / 2} ${y + 30} ${m} ${y}Q${(r + m) / 2} ${y + 30} ${r} ${y}`, '#3f8a5a', 7) + [.18, .38, .62, .82].map((u, i) => [l + (m - l) * u, m + (r - m) * u].map((x, j) => C(x, y + 60 * u * (1 - u), 5, [RED, GOLD, '#8fd6ff', '#fff'][(i + j) % 4])).join('')).join('') + [l, m, r].map((x) => D(`M${x} ${y}l-11-7v14zM${x} ${y}l11-7v14z`, RED) + C(x, y, 3.4, GOLD)).join(''); }],
    ['Santa on a rope', (t) => { const x = 164 - t.l * .3, y = t.e[t.e.length - 1][1]; return L(`M${x} ${y - 14}V262M${x + 15} ${y - 14}V262` + [0, 1, 2, 3, 4, 5, 6].filter((i) => y + i * 16 < 258).map((i) => `M${x} ${y + i * 16}h15`).join(''), CREAM, 2.6) + G(`translate(${x + 7} ${Math.min(236, y + 48)})`, L('M-6 12L-8 28M6 12L9 24', REDD, 8) + E(0, 0, 13, 16, RED) + L('M-9-8L-7-26M9-8L8-30', RED, 7) + C(-7, -28, 4, '#fff') + C(8, -32, 4, '#fff') + B(-13, 6, 26, 5, 1, INK) + C(0, -20, 9, '#fff') + D('M-10-21Q-9-40 4-42 12-40 14-32L10-22z', RED) + C(14, -31, 4, '#fff')); }],
  ];

  // [what it's called, how many, the names if it has them]
  const names = (l) => l.map((x) => x[0]);
  const PARTS = [
    { k: 'shape', n: 'Shape', e: '🏠', of: T.map((t) => t.n) }, { k: 'wall', n: 'Walls', e: '🎨', col: WALLS }, { k: 'pattern', n: 'Pattern', e: '🧶', of: names(PATTERN) }, { k: 'roof', n: 'Roof', e: '🔺', col: ROOFS },
    { k: 'door', n: 'Door', e: '🚪', col: DOORS }, { k: 'glow', n: 'Windows', e: '🪟', col: GLOW.map((g) => g[0]).concat('conic-gradient(#ff7fae 0 25%, #6fc0f5 0 50%, #ffb454 0 75%, #7ddc86 0)') }, { k: 'lights', n: 'Lights', e: '💡', of: ['Off', 'Rainbow', 'Gold', 'Icy', 'Red & green', 'Pink', 'WAY too many'] },
    { k: 'top', n: 'On top', e: '🎅', of: names(TOPS) }, { k: 'aerial', n: 'Aerial', e: '📡', of: names(AERIALS) }, { k: 'left', n: 'Left side', e: '⬅️', of: names(EXTS) }, { k: 'right', n: 'Right side', e: '➡️', of: names(EXTS) }, { k: 'garden', n: 'Garden', e: '⛄', of: names(GARDEN) },
    { k: 'windows', n: 'Window lights', e: '🌙', bits: ['Window 1', 'Window 2', 'Window 3', 'Window 4'] }, { k: 'decor', n: 'Decorations', e: '🎀', bits: names(DECOR) },
  ];
  const count = (p) => (p.bits ? 1 << p.bits.length : (p.of || p.col).length);
  const parse = (text, i = 0) => { const v = String(text || '').split('.').map(Number), ok = /^\d{1,2}(\.\d{1,2}){13}$/.test(text || ''); return PARTS.map((p, j) => (ok ? v[j] % count(p) : { shape: i % 3, wall: i % 6, roof: i % 6, door: i % 6 }[p.k] || 0)); };
  const random = () => { const r = (n) => Math.floor(Math.random() * n), some = (n, odds) => (Math.random() < odds ? 1 + r(n - 1) : 0); return PARTS.map((p) => ({ pattern: some(count(p), .55), glow: some(count(p), .4), lights: some(count(p), .8), top: some(count(p), .7), aerial: some(count(p), .6), left: some(count(p), .45), right: some(count(p), .45), garden: some(count(p), .75), windows: 0, decor: (1 << r(6)) | (r(2) ? 1 << r(6) : 0) }[p.k] ?? r(count(p)))).join('.'); };
  // where everything ends up once there's room made for the extensions
  function look(design, i) {
    const v = parse(design, i), o = {}; PARTS.forEach((p, j) => { o[p.k] = v[j]; });
    const t = T[o.shape], both = o.left && o.right, s = both ? .76 : o.left || o.right ? .86 : 1, dx = both ? 0 : o.left ? 15 : o.right ? -15 : 0;
    const Y = (y) => 300 + (y - 300) * s, X = (x) => 100 + dx + (x - 100) * s;
    return { ...o, t, s, dx, X, Y, roofTop: Y(t.t), top: o.top, colours: [WALLS[o.wall], ROOFS[o.roof], DOORS[o.door]] };
  }
  const win = (x, y, w, h, g) => [B(x - 4, y - 4, w + 8, h + 8, 3, CREAM) + B(x, y, w, h, 0, dark), B(x, y, w, h, 0, g[0]) + B(x, y + h * .55, w, h * .45, 0, g[1]), L(`M${x + w / 2} ${y}v${h}M${x} ${y + h * .48}h${w}`, CREAM, 4).replace(/stroke-linecap="round"/, '') + D(`M${x - 8} ${y + h + 7}q${w / 2 + 8}-9 ${w + 16} 0v5h-${w + 16}z`, '#eef0fb')];
  // a candle, a little tree, a stocking or a cat: every house has something different on its sills
  const SILL = [(x, y) => D(`M${x - 3} ${y}v-11h6v11z`, CREAM) + C(x, y - 15, 10, '#ff9d3a', .35) + D(`M${x} ${y - 22}q5 6 0 10-5-4 0-10z`, '#ff7a2e'), (x, y) => D(`M${x} ${y - 24}l10 22h-20z`, GREEND) + C(x - 3, y - 7, 2, '#ff7d6e') + C(x + 3, y - 12, 2, '#8fd6ff') + C(x, y - 25, 3, CREAM), (x, y) => D(`M${x - 8} ${y}q-2-13 5-14l0-7 4 4 4-4 1 9q-2 3-3 4 5 2 4 8z`, INK), (x, y) => D(`M${x - 5} ${y - 26}h9v13l7 5q2 6-5 6-11-1-11-8z`, RED) + D(`M${x - 7} ${y - 29}h13v6h-13z`, CREAM)];
  const door = (x, y, col) => D(`M${x - 5} 300v-${300 - y}q0-22 23-22t23 22v${300 - y}z`, CREAM) + D(`M${x} 300v-${298 - y}q0-18 18-18t18 18v${298 - y}z`, col) + `<circle cx="${x + 18}" cy="${y + 18}" r="9" fill="none" stroke="#2f7a55" stroke-width="6"/>` + C(x + 18, y + 27, 3.5, '#e2453f') + C(x + 30, y + 46, 2.6, GOLD);
  // n lights spread along a line of points
  function string(pts, n, max, r, cols = BULBS) {
    const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), len = seg.reduce((a, b) => a + b, 0);
    let out = '';
    for (let i = 0; i < Math.min(n, max); i++) {
      let d = len * (i + .5) / max, k = 0;
      while (k < seg.length - 1 && d > seg[k]) d -= seg[k++];
      const u = d / seg[k];
      out += bulb((pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u).toFixed(1), (pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u).toFixed(1), cols[i % cols.length], r);
    }
    return out;
  }
  let made = 0;
  // p.only / p.omit: draw just one part (a key of PARTS), or everything but. That's how a new decoration can bounce into place by itself.
  function draw(design, p = {}, i = 0) {
    const o = look(design, i), { t, s, dx } = o, [wall, roof, dc] = o.colours, g = GLOW[o.glow] || GLOW[0], disco = !GLOW[o.glow], id = 'hs' + ++made, seed = o.wall + o.shape + o.door;
    let sill = '', lits = '', bars = '';
    t.w.forEach((w, j) => { const q = win(...w, disco ? DISCO[j % 4] : g); sill += q[0]; if (!(o.windows >> j & 1)) lits += q[1]; bars += q[2]; });
    const [fx, fy] = t.f, is = (k, s) => (p.only ? p.only === k : p.omit !== k) && s ? s : '', base = !p.only, main = `translate(${(100 + dx - 100 * s).toFixed(2)} ${(300 - 300 * s).toFixed(2)}) scale(${s})`, ctx = { wall, roof, g };
    const ext = (n, side) => { const a = EXTS[n][1]; if (!a) return ''; const body = a(ctx), x = side < 0 ? o.X(t.l) - 17 : o.X(200 - t.l) + 17; return G(`translate(${x.toFixed(1)} 0)${side > 0 && (n === 9) ? ' scale(-1 1)' : ''}${side > 0 && n === 6 ? ' scale(-1 1)' : ''}`, body); };
    const ch = t.c ? D(`M${t.c[0]} ${t.c[1]}h28v70h-28z`, '#8a4a48') + D(`M${t.c[0] - 5} ${t.c[1] + 2}q2-14 19-14t19 14q-3 7-19 6-16 1-19-6z`, '#eef0fb') : '';
    const decor = p.decor ? p.decor(t) : '', cols = LIGHTS[o.lights];
    const lights = cols && !decor ? string(t.e, 14, 14, 5.5, cols) + (o.lights === 6 ? [214, 252, 288].map((y) => string([[t.l + 6, y], [194 - t.l, y]], 11, 11, 3.6, cols)).join('') + string(t.e.map(([x, y]) => [x, y + 17]), 18, 18, 4, cols) : '') : '';
    const roofTop = o.Y(t.t) - (o.top ? 92 * s : 0);
    const champ = p.wins ? `<g class="champ" transform="translate(${100 + dx} ${(roofTop - 14).toFixed(1)})"><circle r="38" fill="#ffcf6b" opacity=".22"/><path fill="#ffcf6b" d="M0-26l8 17 18 2-13 13 3 18-16-9-16 9 3-18-13-13 18-2z"/></g>` : '';
    const side = is('left', ext(o.left, -1)) + is('right', ext(o.right, 1)), on = is('top', o.top && G(`translate(100 ${t.t + 8})`, TOPS[o.top][1])), mast = is('aerial', o.aerial && G(`translate(${t.a[0]} ${t.a[1]})`, AERIALS[o.aerial][1]));
    const bits = is('decor', DECOR.map((d, j) => (o.decor >> j & 1 ? (d[2] ? `<g clip-path="url(#${id})">${d[1](t)}</g>` : d[1](t)) : '')).join('')), yard = is('garden', o.garden && G(`translate(${o.right ? 150 : 162} 308)`, GARDEN[o.garden][1]));
    const clip = (base && o.pattern) || (o.decor & 1) ? `<clipPath id="${id}"><path d="${t.b}"/></clipPath>` : '';
    const walls = base ? `<path d="${t.b}" fill="${wall}"/>${o.pattern ? `<g clip-path="url(#${id})">${PATTERN[o.pattern][1]()}</g>` : ''}<path d="${t.sh}" fill="#231a48" opacity=".17"/><path d="${t.r}" fill="${roof}"/>${t.dorm ? `<path d="${t.dorm}" fill="${wall}"/>` : ''}<path d="${t.s}" fill="#eef0fb"/>${t.x || ''}` : '';
    const front = base ? `${sill}<circle cx="${fx + 30}" cy="${fy + 30}" r="33" fill="#fff4df"/><circle cx="${fx + 30}" cy="${fy + 30}" r="28" fill="#2d2a55"/><g class="lit">${lits}<circle cx="${fx + 30}" cy="${fy + 30}" r="28" fill="${g[2]}"/></g>${t.w.map(([x, y, w, h], j) => (w < 20 || h < 30 ? '' : SILL[(seed + j * (j > 1 ? 1 : 2) + (j > 1 ? 1 : 0)) % 4](x + w * (j % 2 ? .7 : .3), y + h))).join('')}${bars}` : '';
    const svg = `<svg viewBox="0 0 200 360">${base ? '<g class="lit"><ellipse cx="100" cy="312" rx="112" ry="24" fill="#ffcf8a" opacity=".5"/></g>' : ''}${side}<g transform="${main}">${clip}${mast}${base ? ch : ''}${walls}${on}${front}${bits}${base ? door(t.d[0], t.d[1], dc) : ''}${base ? `<g class="fairy">${lights}</g>${decor}` : ''}</g>${base ? '<path d="M4 302q18-12 38-5 14-7 30 0h56q16-7 30 0 20-7 38 5 0 7-96 7T4 302z" fill="#f4f4fd"/>' : ''}${yard}${base ? champ : ''}</svg>`;
    if (p.only) return svg;
    const f = `left:${(o.X(fx + 30) - 30).toFixed(1)}px;top:${(o.Y(fy + 30) - 30).toFixed(1)}px${s < 1 ? `;font-size:${(42 * s).toFixed(1)}px` : ''}`, c = t.c && `left:${o.X(t.c[0] + 2).toFixed(0)}px;top:${o.Y(t.c[1] - 32).toFixed(0)}px`;
    return `<div class="rise" style="--roof:${roofTop.toFixed(0)}px">${svg}<div class="face1" style="${f}">${p.a || ''}</div>${c ? `<div class="puff" style="${c}"></div><div class="puff" style="${c}"></div>` : ''}<div class="plate"><em>${p.n || ''}</em>${p.wins ? `<i>★${p.wins}</i>` : ''}</div></div>`;
  }
  // A little picture of one choice, for the buttons on the phone.
  function thumb(k, i, design) {
    const at = PARTS.findIndex((p) => p.k === k), box = (v, s) => `<svg viewBox="${v}">${s}</svg>`, none = box('0 0 60 60', L('M18 18L42 42M42 18L18 42', 'currentColor', 5, .5));
    if (k === 'shape' || k === 'pattern' || k === 'lights') { const v = parse(design); v[at] = i; ['top', 'aerial', 'left', 'right', 'garden'].forEach((x) => { v[PARTS.findIndex((p) => p.k === x)] = 0; }); return draw(v.join('.')).match(/<svg[\s\S]*<\/svg>/)[0].replace('0 0 200 360', '0 20 200 290').replace(/<g class="lit">/g, '<g>'); }
    if (k === 'decor') { const v = parse(design); v[at] = 1 << i; ['pattern', 'lights', 'top', 'aerial', 'left', 'right', 'garden'].forEach((x) => { v[PARTS.findIndex((p) => p.k === x)] = 0; }); return draw(v.join('.')).match(/<svg[\s\S]*<\/svg>/)[0].replace('0 0 200 360', '0 20 200 290').replace(/<g class="lit">/g, '<g>'); }
    if (k === 'windows') return box('0 0 60 60', B(12, 8, 36, 44, 4, CREAM) + B(16, 12, 28, 36, 0, '#ffd27a') + L('M30 12V48M16 29H44', CREAM, 4));
    if (!i) return none;
    if (k === 'top') return box('-50 -96 100 104', TOPS[i][1]);
    if (k === 'aerial') return box('-52 -96 104 106', AERIALS[i][1]);
    if (k === 'garden') return box('-42 -78 90 86', GARDEN[i][1]);
    const c = look(design); return box(i === 3 || i === 5 || i === 6 ? '-64 62 128 244' : '-50 140 100 168', EXTS[i][1]({ wall: c.colours[0], roof: c.colours[1], g: GLOW[c.glow] || GLOW[0] }).replace(/<g class="lit">/g, '<g>'));
  }
  return { PARTS, count, parse, clean: (x) => (/^\d{1,2}(\.\d{1,2}){13}$/.test(x || '') ? x : ''), random, look, draw, thumb, string, bulb };
})();
