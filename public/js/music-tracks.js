// The band. music.js runs this file in a background worker (or, if it can't, in slices on the page): it makes its own
// instruments from scratch, arranges public-domain carols for them and hands back a few finished seconds of stereo at a time.
// Nothing here touches the screen or plays sound. Every repeat is arranged afresh, so no two times round are the same.
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function rng(seed) { // mulberry32: repeatable, so a take can be measured and played again
    let a = seed >>> 0;
    const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    r.pick = (list) => list[Math.floor(r() * list.length)];
    r.bell = () => (r() + r() + r() - 1.5) / 1.5; // -1..1, mostly near 0
    r.shuffle = (list) => { const a2 = list.slice(); for (let i = a2.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a2[i], a2[j]] = [a2[j], a2[i]]; } return a2; };
    return r;
  }

  // ================================================================ the tunes
  // All traditional, or by composers who died over 100 years ago. A bar is "notes | chords"; lengths are in beats (1 if left out).
  // = holds the note from the bar before. up = the notes before the first bar line; they borrow the end of the bar before.
  const SONGS = {
    deck: { name: 'Deck the Halls', key: 'C', beats: 4, form: 'ABC', parts: { // Welsh, 16th century
      A: ['G5:1.5 F5:.5 E5 D5 | C', 'C5 D5 E5 C5 | C Am', 'D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 | G7 C', 'C5 B4 C5:2 | C/G:1 G7:1 C:2',
        'G5:1.5 F5:.5 E5 D5 | C', 'C5 D5 E5 C5 | C Am', 'D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 | G7 C', 'C5 B4 C5:2 | C/G:1 G7:1 C:2'],
      B: ['D5:1.5 E5:.5 F5 D5 | G7', 'E5:1.5 F5:.5 G5 D5 | C:3 G:1', 'E5:.5 F#5:.5 G5 A5:.5 B5:.5 C6 | C Am', 'B5 A5 G5:2 | G/D:1 D7:1 G:2'],
      C: ['G5:1.5 F5:.5 E5 D5 | C', 'C5 D5 E5 C5 | C Am', 'A5:.5 A5:.5 A5:.5 A5:.5 G5:1.5 F5:.5 | F C', 'E5 D5 C5:2 | C/G:1 G7:1 C:2'] } },
    godrest: { name: 'God Rest Ye Merry, Gentlemen', key: 'Em', beats: 4, form: 'AAB', parts: { // English, 16th century
      A: { up: 'E4', bars: ['E4 B4 B4 A4 | Em', 'G4 F#4 E4 D4 | Em:2 C:1 G:1', 'E4 F#4 G4 A4 | C:1 B7:1 Em:1 Am:1', 'B4:3 | B7'] },
      B: { up: 'B4', bars: ['C5 A4 B4 C5 | Am', 'D5 E5 B4 A4 | G Em', 'G4 E4 F#4 G4 | Em A7', 'A4:2 G4 A4 | D D7', 'B4:2 C5 B4 | G:2 C:1 G:1', 'B4 A4 G4 F#4 | Em:1 Am:1 Em/B:1 B7:1',
        'E4:2 G4:.5 F#4:.5 E4 | Em', 'A4:2 G4 A4 | D D7', 'B4 C5 D5 E5 | G:3 Em:1', 'B4 A4 G4 F#4 | Em:1 Am:1 Em/B:1 B7:1', 'E4:3 | Em'] } } },
    wewish: { name: 'We Wish You a Merry Christmas', key: 'C', beats: 3, form: 'ABA', parts: { // English
      A: { up: 'G4', bars: ['C5 C5:.5 D5:.5 C5:.5 B4:.5 | C', 'A4 A4 A4 | F', 'D5 D5:.5 E5:.5 D5:.5 C5:.5 | D7', 'B4 G4 G4 | G', 'E5 E5:.5 F5:.5 E5:.5 D5:.5 | E7', 'C5 A4 G4:.5 G4:.5 | Am', 'A4 D5 B4 | Dm:2 G7:1', 'C5:2 | C'] },
      B: { up: 'G4', bars: ['C5 C5 C5 | C', 'B4:2 B4 | G', 'C5 B4 A4 | Am:2 F:1', 'G4:2 D5 | G', 'E5 D5 C5 | C', 'G5 G4 G4:.5 G4:.5 | G7', 'A4 D5 B4 | Dm:2 G7:1', 'C5:2 | C'] } } },
    tannenbaum: { name: 'O Christmas Tree', key: 'G', beats: 3, form: 'AABA', parts: { // German, 16th century
      A: { up: 'D4', bars: ['G4:.75 G4:.25 G4 A4 | G:2 D7:1', 'B4:.75 B4:.25 B4:1.5 B4:.5 | G:1 Em:2', 'A4:.5 B4:.5 C5 F#4 | Am:2 D7:1', 'A4 G4 | D7:1 G:2'] },
      B: { up: 'D5:.5', bars: ['D5:.5 B4:.5 E5:1.5 D5:.5 | G:1 C:2', 'D5:.5 C5:.5 C5:1.5 C5:.5 | Am:3', 'C5:.5 A4:.5 D5:1.5 C5:.5 | D7', 'C5:.5 B4:.5 B4 | G'] } } },
    jingle: { name: 'Jingle Bells', key: 'C', beats: 4, form: 'VRR', parts: { // James Pierpont, d. 1893
      V: ['G4 E5 D5 C5 | C', 'G4:3 G4:.5 G4:.5 | C', 'G4 E5 D5 C5 | C', 'A4:4 | F', 'A4 F5 E5 D5 | Dm', 'B4:4 | G7', 'G5 G5 F5 D5 | G7', 'E5:4 | C',
        'G4 E5 D5 C5 | C', 'G4:4 | C', 'G4 E5 D5 C5 | C', 'A4:3 A4 | F', 'A4 F5 E5 D5 | Dm', 'G5 G5 G5 G5 | C/G G7', 'A5 G5 F5 D5 | G7', 'C5:2 G5:2 | C G7'],
      R: ['E5 E5 E5:2 | C', 'E5 E5 E5:2 | C', 'E5 G5 C5:1.5 D5:.5 | C', 'E5:4 | C', 'F5 F5 F5:1.5 F5:.5 | F', 'F5 E5 E5 E5:.5 E5:.5 | F:1 C:3', 'E5 D5 D5 E5 | D7', 'D5:2 G5:2 | G7',
        'E5 E5 E5:2 | C', 'E5 E5 E5:2 | C', 'E5 G5 C5:1.5 D5:.5 | C', 'E5:4 | C', 'F5 F5 F5:1.5 F5:.5 | F', 'F5 E5 E5 E5:.5 E5:.5 | F:1 C:3', 'G5 G5 F5 D5 | G7', 'C5:4 | C'] } },
    dingdong: { name: 'Ding Dong Merrily on High', key: 'G', beats: 4, form: 'AAB', parts: { // Arbeau's dance book, 1589
      A: ['G4 G4 A4:.5 G4:.5 F#4:.5 E4:.5 | G Am', 'D4:3 D4 | D', 'E4 G4 G4 F#4 | C:2 G/D:1 D7:1', 'G4:2 G4:2 | G'],
      B: ['D5:1.5 C5:.5 B4:.5 C5:.5 D5:.5 B4:.5 | G', 'C5:1.5 B4:.5 A4:.5 B4:.5 C5:.5 A4:.5 | Am', 'B4:1.5 A4:.5 G4:.5 A4:.5 B4:.5 G4:.5 | Em', 'A4:1.5 G4:.5 F#4:.5 G4:.5 A4:.5 F#4:.5 | D',
        'G4:1.5 F#4:.5 E4:.5 F#4:.5 G4:.5 E4:.5 | Em C', 'F#4:1.5 E4:.5 D4 D4 | D', 'E4 G4 G4 F#4 | C:2 G/D:1 D7:1', 'G4:2 G4:2 | G'] } },
    wenceslas: { name: 'Good King Wenceslas', key: 'G', beats: 4, form: 'AB', parts: { // Piae Cantiones, 1582
      A: ['G4 G4 G4 A4 | G:3 D7:1', 'G4 G4 D4:2 | G D', 'E4 D4 E4 F#4 | C:1 G:1 C:1 D7:1', 'G4:2 G4:2 | G', 'G4 G4 G4 A4 | G:3 D7:1', 'G4 G4 D4:2 | G D', 'E4 D4 E4 F#4 | C:1 G:1 C:1 D7:1', 'G4:2 G4:2 | G'],
      B: ['D5 C5 B4 A4 | G:1 D7:1 G:1 D7:1', 'B4 A4 G4:2 | G:1 D7:1 Em:2', 'E4 D4 E4 F#4 | C:1 G:1 C:1 D7:1', 'G4:2 G4:2 | G', 'D4 D4 E4 F#4 | G:2 C:1 B7:1', 'G4 G4 A4:2 | Em D7', 'D5 C5 B4 A4 | G:1 C:1 G:1 D7:1', 'G4:2 C5:2 | Em C', 'G4:4 | G'] } },
    holly: { name: 'The Holly and the Ivy', key: 'G', beats: 3, form: 'AA', parts: { // English
      A: { up: 'G4', bars: ['G4:.5 G4:.5 G4 E5 | G:2 C:1', 'D5 B4:1.5 G4:.5 | G', 'G4:.5 G4:.5 G4 E5 | G:2 C:1', 'D5:2 D5:.5 C5:.5 | D7', 'B4:.5 A4:.5 G4 B4 | G', 'E4:.5 E4:.5 D4 G4:.5 A4:.5 | C:1 G:2', 'B4:.5 C5:.5 B4 A4 | G:2 D7:1', 'G4:2 | G'] } } },
    threeships: { name: 'I Saw Three Ships', key: 'D', beats: 3, pulse: 1.5, form: 'AA', parts: { // English
      A: { up: 'A4:.5', bars: ['D5 D5:.5 E5 F#5:.5 | D A', 'A5 F#5:.5 E5 G5:.5 | D A7', 'F#5 D5:.5 D5 F#5:.5 | D', 'E5 C#5:.5 A4 A4:.5 | A7', 'D5 D5:.5 E5 F#5:.5 | D A', 'A5 F#5:.5 E5 G5:.5 | D A7', 'F#5 D5:.5 D5:.5 E5:.5 F#5:.5 | D Bm', 'E5:1.5 D5 | A7 D'] } } },
    greensleeves: { name: 'Greensleeves', key: 'Am', beats: 3, pulse: 1.5, form: 'AB', parts: { // English, 16th century
      A: { up: 'A4:.5', bars: ['C5 D5:.5 E5:.75 F#5:.25 E5:.5 | Am', 'D5 B4:.5 G4:.75 A4:.25 B4:.5 | G', 'C5 A4:.5 A4:.75 G#4:.25 A4:.5 | Am', 'B4 G#4:.5 E4 A4:.5 | E', 'C5 D5:.5 E5:.75 F#5:.25 E5:.5 | Am', 'D5 B4:.5 G4:.75 A4:.25 B4:.5 | G', 'C5:.75 B4:.25 A4:.5 G#4:.75 F#4:.25 G#4:.5 | Am E7', 'A4:2.5 | Am'] },
      B: ['G5:1.5 G5:.75 F#5:.25 E5:.5 | C', 'D5 B4:.5 G4:.75 A4:.25 B4:.5 | G', 'C5 A4:.5 A4:.75 G#4:.25 A4:.5 | Am', 'B4 G#4:.5 E4:1.5 | E', 'G5:1.5 G5:.75 F#5:.25 E5:.5 | C', 'D5 B4:.5 G4:.75 A4:.25 B4:.5 | G', 'C5:.75 B4:.25 A4:.5 G#4:.75 F#4:.25 G#4:.5 | Am E7', 'A4:2.5 | Am'] } },
    noel: { name: 'The First Noel', key: 'C', beats: 3, form: 'AAB', parts: { // English
      A: { up: 'E4:.5 D4:.5', bars: ['C4:1.5 D4:.5 E4:.5 F4:.5 | C', 'G4:2 A4:.5 B4:.5 | C:2 G:1', 'C5 B4 A4 | Am:1 Em:1 F:1', 'G4:2 A4:.5 B4:.5 | C:2 G:1', 'C5 B4 A4 | Am:1 Em:1 F:1', 'G4 A4 B4 | C:1 F:1 G7:1', 'C5 G4 F4 | C:2 G7:1', 'E4:2 | C'] },
      B: { up: 'E4:.5 D4:.5', bars: ['C4:1.5 D4:.5 E4:.5 F4:.5 | C', 'G4:2 C5:.5 B4:.5 | C', 'A4:2 A4 | F', 'G4:3 | C', 'C5 B4 A4 | Am:1 Em:1 F:1', 'G4 A4 B4 | C:1 F:1 G7:1', 'C5 G4 F4 | C:2 G7:1', 'E4:2 | C'] } } },
    faithful: { name: 'O Come, All Ye Faithful', key: 'G', beats: 4, form: 'A', parts: { // J. F. Wade, d. 1786
      A: { up: 'G4', bars: ['G4:2 D4 G4 | G', 'A4:2 D4:2 | D', 'B4 A4 B4 C5 | G:1 D:1 G:1 C:1', 'B4:2 A4 G4 | G:2 D:1 G:1', 'G4:2 F#4 E4 | Em:2 D:1 A7:1', 'F#4 G4 A4 B4 | D:1 G:1 D:1 G:1', 'F#4:2 E4:1.5 D4:.5 | D A7', 'D4:4 | D',
        'D5:2 C5 B4 | G:2 D7:1 G:1', 'C5:2 B4:2 | C G', 'A4 B4 G4 A4 | D:1 G:1 Em:1 Am:1', 'F#4:1.5 E4:.5 D4 G4 | D:3 G:1', 'G4 F#4 G4 A4 | G:1 D:1 G:1 D:1', 'G4:2 D4 B4 | G', 'B4 A4 B4 C5 | G:1 D:1 G:1 C:1', 'B4:2 A4 B4 | G:2 D:1 G:1',
        'C5 B4 A4 G4 | Am:1 Em:1 D:1 Em:1', 'F#4:2 G4 C5 | D:2 G:1 C:1', 'B4:2 A4:1.5 G4:.5 | G/D D7', 'G4:3 | G'] } } },
    hark: { name: 'Hark! the Herald Angels Sing', key: 'G', beats: 4, form: 'ABC', parts: { // Mendelssohn, d. 1847
      A: ['D4 G4 G4:1.5 F#4:.5 | G', 'G4 B4 B4 A4 | G:3 D:1', 'D5 D5 D5:1.5 C5:.5 | G D7', 'B4 A4 B4:2 | G:1 D:1 G:2', 'D4 G4 G4:1.5 F#4:.5 | G', 'G4 B4 B4 A4 | G:3 D:1', 'D5 A4 A4 F#4 | D', 'F#4 E4 D4:2 | D:1 A7:1 D:2'],
      B: ['D5 D5 D5 G4 | G', 'C5 B4 B4 A4 | D7:1 G:2 D:1', 'D5 D5 D5 G4 | G', 'C5 B4 B4 A4 | D7:1 G:2 D:1'],
      C: ['E5 E5 E5 D5 | C:3 G:1', 'C5 B4 C5:2 | Am:1 E7:1 Am:2', 'A4 B4:.5 C5:.5 D5:1.5 G4:.5 | D7 G', 'G4 A4 B4:2 | G:1 D:1 G:2', 'E5:1.5 E5:.5 E5 D5 | C:3 G:1', 'C5 B4 C5:2 | Am:1 E7:1 Am:2', 'A4 B4:.5 C5:.5 D5:1.5 G4:.5 | D7 G', 'G4 A4 G4:2 | G/D:1 D7:1 G:2'] } },
    joy: { name: 'Joy to the World', key: 'D', beats: 2, form: 'A', parts: { // Lowell Mason, d. 1872, after Handel
      A: ['D5 C#5:.75 B4:.25 | D:1 A:1', 'A4:1.5 G4:.5 | D:1 A7:1', 'F#4 E4 | D:1 A7:1', 'D4:1.5 A4:.5 | D', 'B4:1.5 B4:.5 | G', 'C#5:1.5 C#5:.5 | A7', 'D5:2 | D', '=:1.5 D5:.5 | D',
        'D5:.5 C#5:.5 B4:.5 A4:.5 | D', 'A4:.75 G4:.25 F#4:.5 D5:.5 | D', 'D5:.5 C#5:.5 B4:.5 A4:.5 | D', 'A4:.75 G4:.25 F#4:.5 F#4:.5 | D', 'F#4:.5 F#4:.5 F#4:.5 F#4:.25 G4:.25 | D', 'A4:1.5 G4:.25 F#4:.25 | D', 'E4:.5 E4:.5 E4:.5 E4:.25 F#4:.25 | A7', 'G4:1.5 F#4:.25 E4:.25 | A7',
        'D4:.5 D5 B4:.5 | D:1.5 G:.5', 'A4:.75 G4:.25 F#4:.5 G4:.5 | D:1.5 Em:.5', 'F#4 E4 | D/A:1 A7:1', 'D4:2 | D'] } },
    silent: { name: 'Silent Night', key: 'C', beats: 3, form: 'A', parts: { // Franz Gruber, d. 1863
      A: ['G4:1.5 A4:.5 G4 | C', 'E4:3 | C', 'G4:1.5 A4:.5 G4 | C', 'E4:3 | C', 'D5:2 D5 | G7', 'B4:3 | G7', 'C5:2 C5 | C', 'G4:3 | C', 'A4:2 A4 | F', 'C5:1.5 B4:.5 A4 | F', 'G4:1.5 A4:.5 G4 | C', 'E4:3 | C',
        'A4:2 A4 | F', 'C5:1.5 B4:.5 A4 | F', 'G4:1.5 A4:.5 G4 | C', 'E4:3 | C', 'D5:2 D5 | G7', 'F5:1.5 D5:.5 B4 | G7', 'C5:3 | C', 'E5:3 | C', 'C5 G4 E4 | C/G', 'G4:1.5 F4:.5 D4 | G7', 'C4:3 | C', 'R:3 | C'] } },
    royal: { name: "Once in Royal David's City", key: 'D', beats: 4, form: 'AB', parts: { // Henry Gauntlett, d. 1876
      A: ['A4 C#5 D5:1.5 D5:.5 | A7 D', 'D5:.5 C#5:.5 D5:.5 E5:.5 E5 D5 | D:1 A7:2 D:1', 'D5 F#5 A5:1.5 F#5:.5 | Bm F#m', 'F#5:.5 E5:.5 D5:.5 C#5:.5 D5:2 | G:1 A7:1 D:2', 'A4 C#5 D5:1.5 D5:.5 | A7 D', 'D5:.5 C#5:.5 D5:.5 E5:.5 E5 D5 | D:1 A7:2 D:1', 'D5 F#5 A5:1.5 F#5:.5 | Bm F#m', 'F#5:.5 E5:.5 D5:.5 C#5:.5 D5:2 | G:1 A7:1 D:2'],
      B: ['B5 B5 A5:1.5 D5:.5 | G D', 'G5 G5 F#5:2 | Em:1 A7:1 D:2', 'B5 B5 A5:1.5 F#5:.5 | G D', 'F#5:.5 E5:.5 D5:.5 C#5:.5 D5:2 | G:1 A7:1 D:2'] } },
    angels: { name: 'Angels We Have Heard on High', key: 'D', beats: 4, form: 'AB', parts: { // French
      A: ['F#4 F#4 F#4 A4 | D', 'A4:1.5 G4:.5 F#4:2 | A7 D', 'F#4 E4 F#4 A4 | D:1 A:1 D:2', 'F#4:1.5 E4:.5 D4:2 | D/A:1 A7:1 D:2', 'F#4 F#4 F#4 A4 | Bm:3 D:1', 'A4:1.5 G4:.5 F#4:2 | A7 D', 'F#4 E4 F#4 A4 | D:1 A:1 D:2', 'F#4:1.5 E4:.5 D4:2 | D/A:1 A7:1 D:2'],
      B: ['A4:2 B4:.5 A4:.5 G4:.5 F#4:.5 | D Bm', 'G4:2 A4:.5 G4:.5 F#4:.5 E4:.5 | Em A7', 'F#4:2 G4:.5 F#4:.5 E4:.5 D4:.5 | D G', 'E4:1.5 A3:.5 A3:2 | A7', 'D4 E4 F#4 G4 | D:1 A:1 D:1 G:1', 'F#4:2 E4:2 | D/A A7',
        'A4:2 B4:.5 A4:.5 G4:.5 F#4:.5 | D Bm', 'G4:2 A4:.5 G4:.5 F#4:.5 E4:.5 | Em A7', 'F#4:2 G4:.5 F#4:.5 E4:.5 D4:.5 | D G', 'E4:1.5 A3:.5 A3:2 | A7', 'D4 E4 F#4 G4 | D:1 A:1 D:1 G:1', 'F#4:2 E4:2 | D/A A7', 'D4:4 | D'] } },
    coventry: { name: 'Coventry Carol', key: 'Am', beats: 3, form: 'AB', parts: { // English, 16th century
      A: ['A4 A4 G#4 | Am:2 E:1', 'A4:2 C5 | Am', 'B4:2 A4 | E:2 Am:1', 'G#4:3 | E', 'A4 B4 C5 | Am:1 E:1 Am:1', 'D5:2 B4 | Dm:2 E:1', 'A4:3 | A', 'A4:2 E5 | Am'],
      B: ['D5:2 C5 | G:2 Am:1', 'B4:2 C5 | E:2 Am:1', 'B4:2 A4 | E:2 Am:1', 'G#4:3 | E', 'A4 G#4 A4 | Am:1 E:1 F:1', 'D5:2 B4 | Dm:2 E:1', 'C#5:3 | A', 'C#5:3 | A'] } },
    shchedryk: { name: 'Carol of the Bells', key: 'Gm', beats: 3, form: 'IABACDAC', parts: { // Mykola Leontovych, d. 1921
      I: ['Bb4 A4:.5 Bb4:.5 G4 | Gm', 'Bb4 A4:.5 Bb4:.5 G4 | Gm', 'Bb4 A4:.5 Bb4:.5 G4 | Gm', 'Bb4 A4:.5 Bb4:.5 G4 | Gm'],
      A: ['Bb4 A4:.5 Bb4:.5 G4 | Gm', 'Bb4 A4:.5 Bb4:.5 G4 | Gm/F', 'Bb4 A4:.5 Bb4:.5 G4 | Eb', 'Bb4 A4:.5 Bb4:.5 G4 | Gm/D', 'Bb4 A4:.5 Bb4:.5 G4 | Gm', 'Bb4 A4:.5 Bb4:.5 G4 | Gm/F', 'Bb4 A4:.5 Bb4:.5 G4 | Eb', 'Bb4 A4:.5 Bb4:.5 G4 | Gm/D'],
      B: ['D5 C5:.5 D5:.5 Bb4 | Gm', 'D5 C5:.5 D5:.5 Bb4 | Bb/F', 'D5 C5:.5 D5:.5 Bb4 | Eb', 'D5 C5:.5 D5:.5 Bb4 | Bb/D'],
      C: ['G5 G5:.5 G5:.5 F5:.5 Eb5:.5 | Eb', 'D5 D5:.5 D5:.5 C5:.5 Bb4:.5 | Gm', 'C5 C5:.5 C5:.5 D5:.5 C5:.5 | Cm', 'Bb4 A4:.5 Bb4:.5 G4 | Gm'],
      D: ['D4:.5 E4:.5 F#4:.5 G4:.5 A4:.5 Bb4:.5 | D7', 'C5:.5 D5:.5 C5 Bb4 | D7', 'D4:.5 E4:.5 F#4:.5 G4:.5 A4:.5 Bb4:.5 | D7', 'C5:.5 D5:.5 C5 Bb4 | D7'] } },
  };

  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const pcOf = (n) => (PC[n[0]] + (n[1] === '#' ? 1 : n[1] === 'b' ? 11 : 0)) % 12;
  function midiOf(n) { const m = /^([A-G])(#|b)?(\d)$/.exec(n); if (!m) throw new Error('note? ' + n); return 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); }
  function chordOf(name) {
    const m = /^([A-G][#b]?)(maj7|m7|m|dim|sus4|7|6)?(?:\/([A-G][#b]?))?$/.exec(name);
    if (!m) throw new Error('chord? ' + name);
    const q = m[2] || '', iv = { '': [0, 4, 7], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], m: [0, 3, 7], dim: [0, 3, 6], sus4: [0, 5, 7], 7: [0, 4, 7, 10], 6: [0, 4, 7, 9] }[q];
    return { name, root: pcOf(m[1]), iv, minor: q === 'm' || q === 'm7', dom: q === '7', bass: pcOf(m[3] || m[1]) };
  }
  const notesOf = (s) => { let b = 0; return s.trim().split(/\s+/).map((x) => { const [p, d] = x.split(':'), n = { b, d: d ? Number(d) : 1, m: p === 'R' ? null : p === '=' ? p : midiOf(p) }; b += n.d; return n; }); };
  function barOf(text, beats) {
    const [l, r] = text.split('|'), mel = notesOf(l), names = r.trim().split(/\s+/), chords = [];
    let b = 0;
    for (const c of names) { const [n, d] = c.split(':'), len = d ? Number(d) : beats / names.length; chords.push(Object.assign({ b, len }, chordOf(n))); b += len; }
    return { mel: mel.filter((n) => n.m != null), len: mel.reduce((a, n) => a + n.d, 0), chords, chordLen: b };
  }
  // A whole time round, as bars, with each part's up-beat tucked into the bar before it.
  function barsOf(song) {
    const out = [];
    let up = null;
    const tuck = (notes, bar) => {
      const from = song.beats - notes.reduce((a, n) => a + n.d, 0);
      bar.mel = bar.mel.filter((n) => n.b < from - 1e-6).map((n) => (n.b + n.d > from ? Object.assign({}, n, { d: from - n.b }) : n))
        .concat(notes.filter((n) => n.m != null).map((n) => Object.assign({}, n, { b: n.b + from, up: true })));
    };
    song.form.split('').forEach((k, i) => {
      const part = song.parts[k], rows = part.bars || part, bars = rows.map((r) => barOf(r, song.beats));
      bars.forEach((b, j) => { if (b.mel[0] && b.mel[0].m === '=') { const l = bars[j - 1].mel; l[l.length - 1].d += b.mel.shift().d; } });
      if (part.up) { const n = notesOf(part.up); if (i) tuck(n, out[out.length - 1]); else up = n; }
      bars.forEach((b, j) => { b.part = k; b.first = !j; b.last = j === bars.length - 1; b.fresh = !!part.up && !j; out.push(b); });
    });
    return { bars: out, up, tuck };
  }

  // ================================================================ the instruments
  // Every sound is worked out once, as a short mono recording at a few pitches, then played back like a sampler.
  // Struck and plucked things: each partial rings and dies away by itself. parts = [[times the note, loudness, seconds to fade]...]
  function ring(SR, f, secs, parts, attack) {
    const n = Math.round(secs * SR), out = new Float32Array(n);
    for (const [mult, amp, tau] of parts) {
      const w = TAU * f * mult / SR;
      if (w > 2.8) continue; // above what this rate can hold
      const d = Math.exp(-1 / (tau * SR)), c = 2 * Math.cos(w) * d, d2 = d * d, end = Math.min(n, Math.round(tau * SR * 8));
      let y2 = 0, y1 = amp * d * Math.sin(w);
      for (let i = 1; i < end; i++) { out[i] += y1; const y = c * y1 - d2 * y2; y2 = y1; y1 = y; }
    }
    const a = Math.max(8, Math.round((attack || 0.001) * SR)), z = Math.round(0.03 * SR);
    for (let i = 0; i < a; i++) out[i] *= i / a;
    for (let i = 0; i < z; i++) out[n - 1 - i] *= i / z;
    return out;
  }
  // Bowed, blown and sung things: a loop that joins up perfectly, because every partial fits it a whole number of times.
  // Several slightly different voices together sound like a section, not a buzzer.
  function hum(SR, f, secs, voices, spread, amp, R) {
    const n = Math.round(secs * SR), T = n / SR, base = Math.max(1, Math.round(f * T)), out = new Float32Array(n + 1), dv = Math.max(voices > 1 ? 1 : 0, Math.round(base * spread));
    for (let v = 0; v < voices; v++) {
      const b = base + dv * [0, 1, -1][v];
      for (let h = 1; h < 40; h++) {
        const fh = b * h / T;
        if (fh > SR * 0.42 || fh > 7500) break;
        const a = amp(h, fh);
        if (a < 0.0008) continue;
        const w = TAU * b * h / n, c = 2 * Math.cos(w), ph = R() * TAU;
        let y2 = a * Math.sin(ph - w), y1 = a * Math.sin(ph);
        for (let i = 0; i < n; i++) { out[i] += y1; const y = c * y1 - y2; y2 = y1; y1 = y; }
      }
    }
    let e = 0; for (let i = 0; i < n; i++) e += out[i] * out[i];
    const g = 0.2 / Math.sqrt(e / n); for (let i = 0; i < n; i++) out[i] *= g;
    out[n] = out[0];
    return { data: out, loop: n, f: (base + (voices === 2 ? dv / 2 : 0)) / T };
  }
  function peak1(d) { let p = 0; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > p) p = a; } if (p) for (let i = 0; i < d.length; i++) d[i] /= p; return d; }
  // Standard two-pole filter, run over a buffer in place.
  function biquad(d, SR, type, f, q, dB, n) {
    const w = TAU * Math.min(f, SR * 0.45) / SR, cs = Math.cos(w), al = Math.sin(w) / (2 * (q || 0.7)), A = Math.pow(10, (dB || 0) / 40);
    let b0, b1, b2, a0 = 1 + al, a1 = -2 * cs, a2 = 1 - al;
    if (type === 'lp') { b1 = 1 - cs; b0 = b2 = b1 / 2; } else if (type === 'hp') { b1 = -(1 + cs); b0 = b2 = -b1 / 2; } else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; } else { b0 = 1 + al * A; b1 = a1; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0, N = n || d.length; i < N; i++) { const x = d[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y; }
    return d;
  }
  function hiss(SR, secs, R, env) { const n = Math.round(secs * SR), d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = (R() * 2 - 1) * env(i / SR); return d; }
  const bump = (x, at, w) => Math.exp(-((x - at) * (x - at)) / (2 * w * w));
  function add(a, b, g, at) { const o = at || 0; for (let i = 0; i < b.length && i + o < a.length; i++) a[i + o] += b[i] * g; return a; }
  const harm = (n, tilt, tau, damp, stiff) => Array.from({ length: n }, (_, i) => { const k = i + 1; return [k * Math.sqrt(1 + (stiff || 0) * k * k), Math.pow(k, -tilt), tau / (1 + damp * i)]; });

  // make(SR, hz, R, lite) -> samples. step: a fresh recording every so many semitones. g: loudness. send: how much echo. pan: -1 left, 1 right.
  // damp = seconds to stop once let go (others ring on). soft = gentler playing is also duller.
  // Looped ones also have a/r = seconds to swell and fade, lp = brightness (times the note's pitch), vib = [depth, speed].
  const INST = {
    piano: { step: 4, g: 0.5, damp: 0.2, soft: 1, send: 0.22, pan: 0, make: (SR, f, R) => { // felt-soft upright
      const long = clamp(3.4 - Math.log2(f / 65) * 0.55, 1, 3.4), n = f < 200 ? 12 : f < 500 ? 8 : 5;
      const d = ring(SR, f, Math.min(3, long * 1.3), harm(n, 1.5, long * 0.5, 0.5, 0.0004).map(([m, a, t], i) => [m, a * (i === 6 ? 0.3 : 1), t]).concat([[1.0012, 0.5, long * 0.9], [2.003, 0.12, long * 0.5]]), 0.002);
      return peak1(add(d, biquad(hiss(SR, 0.05, R, (t) => Math.exp(-t * 90)), SR, 'lp', 700, 0.7), 0.5)); } },
    ep: { step: 4, g: 0.42, damp: 0.25, send: 0.25, pan: 0, make: (SR, f) => peak1(ring(SR, f, 2.6, [[1, 1, 1.1], [2, 0.16, 0.6], [3, 0.1, 0.35], [4, 0.03, 0.3], [7.02, 0.07, 0.05], [1.002, 0.35, 1.3]], 0.003)) },
    vibes: { step: 4, g: 0.4, send: 0.35, pan: 0.3, make: (SR, f) => peak1(ring(SR, f, 2.6, [[1, 1, 1], [4, 0.14, 0.25], [9.9, 0.03, 0.05], [1.0015, 0.3, 1.1]], 0.002)) },
    box: { step: 4, g: 0.36, send: 0.4, pan: 0.05, make: (SR, f) => peak1(ring(SR, f, 2.2, [[1, 1, 0.65], [2, 0.24, 0.35], [3.01, 0.1, 0.18], [5.4, 0.05, 0.07], [8.9, 0.025, 0.03]], 0.001)) },
    celesta: { step: 4, g: 0.36, send: 0.42, pan: 0.2, make: (SR, f, R) => peak1(add(ring(SR, f, 2, [[1, 1, 0.6], [2, 0.08, 0.4], [4.02, 0.16, 0.16], [7.9, 0.03, 0.04]], 0.0015), biquad(hiss(SR, 0.03, R, (t) => Math.exp(-t * 160)), SR, 'bp', 900, 1), 0.25)) },
    glock: { step: 5, g: 0.2, send: 0.45, pan: -0.3, make: (SR, f) => peak1(ring(SR, f, 1.6, [[1, 1, 0.5], [2.76, 0.22, 0.2], [5.4, 0.08, 0.08]], 0.001)) },
    chime: { step: 5, g: 0.3, send: 0.6, pan: -0.15, make: (SR, f) => peak1(ring(SR, f, 3, [[0.5, 0.35, 1.5], [1, 1, 1.1], [1.19, 0.3, 0.8], [1.5, 0.25, 0.7], [2, 0.55, 0.7], [2.67, 0.14, 0.4], [3.01, 0.1, 0.3]], 0.004)) },
    harp: { step: 4, g: 0.34, damp: 0.45, send: 0.35, pan: -0.25, make: (SR, f) => { const t = clamp(2.2 - Math.log2(f / 65) * 0.3, 0.7, 2.2); return peak1(ring(SR, f, Math.min(2.6, t * 1.4), harm(f < 300 ? 9 : 5, 1.6, t * 0.55, 0.6, 0.0001), 0.002)); } },
    guitar: { step: 4, g: 0.36, damp: 0.3, soft: 1, send: 0.2, pan: 0.3, make: (SR, f, R) => { const p = harm(11, 1.15, 0.75, 0.55, 0.00008).map(([m, a, t], i) => [m, a * Math.abs(Math.sin((i + 1) * 0.62)), t]); return biquad(peak1(add(ring(SR, f, 1.8, p, 0.002), biquad(hiss(SR, 0.02, R, (t) => Math.exp(-t * 200)), SR, 'bp', 1500, 1), 0.12)), SR, 'pk', 2400, 0.8, -4); } },
    pizz: { step: 4, g: 0.42, send: 0.32, pan: 0.1, make: (SR, f, R) => peak1(add(ring(SR, f, 0.8, harm(7, 1.5, clamp(0.3 - Math.log2(f / 130) * 0.05, 0.09, 0.32), 0.7), 0.002), biquad(hiss(SR, 0.03, R, (t) => Math.exp(-t * 150)), SR, 'lp', 900, 0.7), 0.35)) },
    bass: { step: 4, g: 0.46, damp: 0.08, send: 0.08, pan: 0, make: (SR, f, R) => peak1(add(ring(SR, f, 1.5, [[1, 1, 0.6], [2, 0.62, 0.42], [3, 0.3, 0.25], [4, 0.14, 0.16], [5, 0.08, 0.1], [6, 0.04, 0.07]], 0.006), biquad(hiss(SR, 0.04, R, (t) => Math.exp(-t * 110)), SR, 'lp', 500, 0.7), 0.5)) },
    sub: { step: 5, g: 0.51, damp: 0.08, send: 0, pan: 0, make: (SR, f) => peak1(ring(SR, f, 1.6, [[1, 1, 0.8], [2, 0.3, 0.45], [3, 0.09, 0.25]], 0.012)) },
    timp: { step: 5, g: 0.45, send: 0.35, pan: -0.2, make: (SR, f, R) => peak1(add(ring(SR, f, 1.4, [[1, 1, 0.45], [1.5, 0.5, 0.35], [1.98, 0.3, 0.25], [2.44, 0.15, 0.2]], 0.003), biquad(hiss(SR, 0.05, R, (t) => Math.exp(-t * 80)), SR, 'lp', 500, 0.7), 0.4)) },

    strings: { step: 4, g: 0.80, send: 0.4, pan: -0.2, a: 0.16, r: 0.4, lp: 10, make: (SR, f, R, lite) => hum(SR, f, lite ? 1.2 : 1.6, lite ? 2 : 3, 0.0035, (h, x) => Math.pow(h, -1.25) * (1 + 0.5 * bump(x, 450, 160)) / (1 + Math.pow(x / 2600, 3)), R) },
    low: { step: 5, g: 0.68, send: 0.3, pan: 0.2, a: 0.14, r: 0.35, lp: 8, make: (SR, f, R, lite) => hum(SR, f, lite ? 1.2 : 1.6, 2, 0.003, (h, x) => Math.pow(h, -1.2) / (1 + Math.pow(x / 1100, 3)), R) }, // cellos and basses
    choir: { step: 3, g: 0.64, send: 0.55, pan: 0, a: 0.22, r: 0.5, lp: 0, vib: [0.0035, 5], make: (SR, f, R, lite) => hum(SR, f, lite ? 1.2 : 1.6, lite ? 2 : 3, 0.0045, (h, x) => Math.pow(h, -0.7) * (1.1 * bump(x, 420, 210) + 0.42 * bump(x, 880, 170) + 0.05 * bump(x, 2700, 300) + (h === 1 ? 0.35 : 0.01)), R) }, // "ooh"
    organ: { step: 5, g: 0.48, send: 0.4, pan: 0, a: 0.09, r: 0.25, lp: 0, make: (SR, f, R) => hum(SR, f, 1.2, 2, 0.0015, (h) => [0, 1, 0.5, 0.12, 0.22, 0, 0.05, 0, 0.05][h] || 0, R) },
    horn: { step: 4, g: 0.69, send: 0.4, pan: 0.25, a: 0.07, r: 0.22, lp: 7, swell: 1, make: (SR, f, R, lite) => hum(SR, f, 1.2, lite ? 1 : 2, 0.0015, (h, x) => Math.pow(h, -0.9) * (0.6 + bump(x, 450, 250)) / (1 + Math.pow(x / 1300, 3)), R) },
    cornet: { step: 4, g: 0.55, send: 0.34, pan: -0.15, a: 0.045, r: 0.16, lp: 9, swell: 1, vib: [0.0022, 5.2], make: (SR, f, R, lite) => hum(SR, f, 1.2, lite ? 1 : 2, 0.0012, (h, x) => Math.pow(h, -0.55) * (0.5 + bump(x, 1000, 500)) / (1 + Math.pow(x / 2300, 3)), R) },
    tuba: { step: 5, g: 0.59, send: 0.22, pan: 0.1, a: 0.04, r: 0.14, lp: 8, swell: 1, make: (SR, f, R) => hum(SR, f, 1.2, 1, 0, (h, x) => Math.pow(h, -0.85) / (1 + Math.pow(x / 600, 2)), R) },
    flute: { step: 4, g: 0.72, send: 0.45, pan: 0.25, a: 0.06, r: 0.14, lp: 0, vib: [0.0045, 5], make: (SR, f, R) => hum(SR, f, 1.2, 1, 0, (h) => [0, 1, 0.3, 0.13, 0.04, 0.02][h] || 0, R) },
    whistle: { step: 4, g: 0.78, send: 0.4, pan: -0.15, a: 0.03, r: 0.08, lp: 0, vib: [0.003, 5.5], make: (SR, f, R) => hum(SR, f, 1.2, 1, 0, (h) => [0, 1, 0.12, 0.16, 0.03, 0.05][h] || 0, R) },

    // percussion: a few takes of each, so no two hits are quite alike
    kick: { drum: 1, takes: 1, g: 0.55, send: 0.03, pan: 0, make: (SR) => { const n = Math.round(0.3 * SR), d = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / SR; p += TAU * (48 + 70 * Math.exp(-t * 45)) / SR; d[i] = Math.sin(p) * Math.exp(-t * 14) * Math.min(1, i / 40); } return d; } },
    drum: { drum: 1, takes: 2, g: 0.5, send: 0.25, pan: 0.1, make: (SR, k, R) => peak1(add(ring(SR, 82 + k * 6, 0.5, [[1, 1, 0.12], [1.6, 0.5, 0.08], [2.3, 0.3, 0.05]], 0.003), biquad(hiss(SR, 0.05, R, (t) => Math.exp(-t * 90)), SR, 'lp', 800, 0.7), 0.6)) }, // frame drum
    brush: { drum: 1, takes: 3, g: 0.25, send: 0.12, pan: -0.25, make: (SR, k, R) => peak1(biquad(biquad(hiss(SR, 0.22, R, (t) => Math.min(1, t * 90) * Math.exp(-t * 24)), SR, 'hp', 900, 0.6), SR, 'lp', 5200, 0.6)) },
    swish: { drum: 1, takes: 3, g: 0.099, send: 0.1, pan: -0.2, make: (SR, k, R) => peak1(biquad(biquad(hiss(SR, 0.42, R, (t) => Math.pow(Math.sin(Math.PI * Math.min(1, t / 0.42)), 1.6)), SR, 'hp', 1500, 0.6), SR, 'lp', 6000, 0.6)) },
    ride: { drum: 1, takes: 2, g: 0.11, send: 0.15, pan: 0.35, make: (SR, k, R) => peak1(add(ring(SR, 3400 + k * 90, 0.9, [[1, 0.6, 0.2], [1.34, 0.5, 0.25], [1.71, 0.45, 0.2], [2.13, 0.4, 0.15], [2.6, 0.3, 0.12]], 0.001), biquad(hiss(SR, 0.5, R, (t) => Math.exp(-t * 9)), SR, 'hp', 6000, 0.7), 0.5)) },
    hat: { drum: 1, takes: 3, g: 0.18, send: 0.05, pan: 0.25, make: (SR, k, R) => peak1(biquad(hiss(SR, 0.07, R, (t) => Math.exp(-t * 70)), SR, 'hp', 6500, 0.7)) },
    snare: { drum: 1, takes: 2, g: 0.24, send: 0.14, pan: 0, make: (SR, k, R) => peak1(add(ring(SR, 178, 0.25, [[1, 0.8, 0.05], [1.52, 0.4, 0.035]], 0.002), biquad(biquad(hiss(SR, 0.22, R, (t) => Math.exp(-t * 26)), SR, 'hp', 700, 0.6), SR, 'lp', 4200, 0.6), 0.7)) },
    side: { drum: 1, takes: 3, g: 0.19, send: 0.2, pan: 0.2, make: (SR, k, R) => peak1(add(ring(SR, 240, 0.12, [[1, 0.6, 0.03], [1.7, 0.4, 0.02]], 0.001), biquad(hiss(SR, 0.13, R, (t) => Math.exp(-t * 45)), SR, 'hp', 1800, 0.6), 0.6)) },
    sleigh: { drum: 1, takes: 4, g: 0.27, send: 0.25, pan: 0.3, make: (SR, k, R) => { const d = new Float32Array(Math.round(0.34 * SR)); for (let j = 0; j < 7; j++) add(d, ring(SR, 4600 + R() * 2600, 0.26, [[1, 0.6, 0.05], [1.27 + R() * 0.1, 0.5, 0.04], [1.62, 0.35, 0.03]], 0.001), 0.5 + R() * 0.5, Math.round(R() * R() * 0.055 * SR)); return peak1(add(d, biquad(hiss(SR, 0.12, R, (t) => Math.exp(-t * 32)), SR, 'hp', 6000, 0.7), 0.18)); } },
    tamb: { drum: 1, takes: 3, g: 0.22, send: 0.2, pan: -0.35, make: (SR, k, R) => { const d = biquad(hiss(SR, 0.2, R, (t) => Math.exp(-t * 26)), SR, 'hp', 5500, 0.7); for (let j = 0; j < 4; j++) add(d, ring(SR, 5200 + R() * 2400, 0.16, [[1, 0.5, 0.03], [1.4, 0.4, 0.02]], 0.001), 0.5, Math.round(R() * 0.02 * SR)); return peak1(d); } },
    tri: { drum: 1, takes: 1, g: 0.078, send: 0.4, pan: -0.4, make: (SR) => peak1(ring(SR, 2950, 1.6, [[1, 0.35, 0.5], [1.52, 0.8, 0.45], [2.21, 0.6, 0.35], [3.1, 0.3, 0.2]], 0.001)) },
    wood: { drum: 1, takes: 2, g: 0.24, send: 0.35, pan: 0.3, make: (SR, k) => peak1(ring(SR, k ? 610 : 760, 0.15, [[1, 1, 0.02], [2.6, 0.25, 0.01]], 0.001)) },
    pop: { drum: 1, takes: 6, g: 0.16, send: 0.06, pan: 0, make: (SR, k, R) => peak1(biquad(hiss(SR, 0.05, R, (t) => Math.exp(-t * (110 + k * 60))), SR, 'bp', 900 + k * 420, 1.2)) }, // a log on the fire
  };

  // ================================================================ arranging: what a bar function can ask for
  const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
  const mod = (a, n) => ((a % n) + n) % n;
  class Bar {
    constructor(piece, i, at, out, R) { Object.assign(this, piece.bars[i]); this.p = piece; this.i = i; this.at = at; this.out = out; this.R = R; this.next = piece.bars[i + 1]; this.beats = piece.song.beats; this.mem = piece.mem; this.key = piece.key + (this.tr === undefined ? 0 : this.tr - piece.tr); }
    // Swing, then a human's few milliseconds either way.
    time(beat, loose) { const f = Math.floor(beat), r = beat - f, s = this.p.style.swing || 0.5, q = r < 0.5 ? r * 2 * s : s + (r - 0.5) * 2 * (1 - s); return this.at + (f + q) * this.spb + this.R.bell() * loose; }
    note(k, m, beat, len, v, o) { this.out.push({ k, m, t: this.time(beat, (o && o.tight ? 0.003 : 0.009) * (this.p.style.loose || 1)) + ((o && o.late) || 0), d: len * this.spb, v: v * (1 + this.R.bell() * 0.09), o }); }
    hit(k, beat, v, o) { this.out.push({ k, m: this.R(), t: this.time(beat, 0.005), d: 0, v: v * (1 + this.R.bell() * 0.12), o }); }
    chordAt(b) { const c = this.chords; let i = c.length - 1; while (i && c[i].b > b + 1e-6) i--; return c[i]; }
    inScale(m) { return SCALE[this.p.minor ? 'minor' : 'major'].includes(mod(m - this.key, 12)); }
    step(m, dir) { do m += dir; while (!this.inScale(m)); return m; }
    tones(c, lo, hi, iv) { const pcs = (iv || c.iv).map((x) => mod(c.root + x, 12)), r = []; for (let m = lo; m <= hi; m++) if (pcs.includes(mod(m, 12))) r.push(m); return r; }
    near(pc, m) { const d = mod(pc - m, 12); return m + (d > 6 ? d - 12 : d); }
    tuneAt(b, d) { return this.mel.filter((n) => n.d > 0.6 && n.b < b + d - 0.05 && n.b + n.d > b + 0.05).map((n) => n.m); }
    // Sevenths, sixths and ninths for the jazz and lo-fi bands, without the root (the bass has it).
    rich(c) {
      const deg = mod(c.root - this.key, 12);
      if (c.minor) return [3, 7, 10, 0];
      if (c.dom) { const n = this.inScale(c.root + 2 + 12) && this.inScale(c.root + 9); return n ? [4, 10, 2, 9] : [4, 10, 7]; }
      return deg === (this.p.minor ? 3 : 0) ? [4, 7, 9, 2] : deg === 5 || deg === 8 ? [4, 7, 11, 2] : [4, 7, 2];
    }
    // The nearest comfortable way to play a chord from the last one, keeping clear of the tune.
    voicing(slot, c, lo, hi, n, iv, b, d) {
      const tune = this.tuneAt(b == null ? c.b : b, d || c.len).map((m) => mod(m, 12)), clash = (m) => tune.some((t) => mod(t - m, 12) === 1 || mod(m - t, 12) === 1);
      let pcs = iv || c.iv;
      const safe = pcs.filter((x) => !clash(c.root + x)); if (safe.length > 1) pcs = safe;
      const all = this.tones(c, lo, hi, pcs), last = this.mem[slot], want = last ? last.reduce((a, m) => a + m, 0) / last.length : (lo + hi) / 2;
      let best = null, cost = 1e9;
      for (let i = 0; i + n <= all.length; i++) { const v = all.slice(i, i + n), mid = v.reduce((a, m) => a + m, 0) / n, w = Math.abs(mid - want) + Math.abs(mid - (lo + hi) / 2) * 0.35; if (w < cost) { cost = w; best = v; } }
      best = best || all.slice(0, n);
      this.mem[slot] = best.length ? best : null;
      return best;
    }
    shift(centre) { return 12 * Math.round((centre - this.p.mean) / 12); }
    // The tune. o.third adds a harmony note underneath, o.oct doubles an octave up, o.free lets the player bend it a little.
    lead(k, centre, v, o) {
      o = o || {}; this.led = true;
      const sh = this.shift(centre), M = this.mel, R = this.R;
      M.forEach((n, i) => {
        let b = n.b, d = n.d; const m = n.m + sh, nx = M[i + 1], c = this.chordAt(n.b);
        const vel = v * (1 + (b === 0 ? 0.08 : b % 1 ? -0.1 : 0) + clamp((n.m - this.p.mean) * 0.012, -0.12, 0.14));
        if (o.free) {
          if (b >= 1 && b % 1 === 0 && d >= 1 && M[i - 1] && M[i - 1].d >= 1 && R() < 0.3) { b -= 0.5; d += 0.5; }
          if (d >= 2 && R() < 0.6) { // fill a long note with a little run through the chord
            const t = this.tones(c, m - 9, m + 9, this.rich(c)).filter((x) => x !== m), at = d >= 3 ? 1.5 : 1;
            this.note(k, m, b, at, vel, o);
            let q = m; for (let j = at; j < d - 0.4; j += 0.5) { const near = t.filter((x) => Math.abs(x - q) < 6 && x !== q); if (!near.length) break; q = R.pick(near); this.note(k, q, b + j, 0.5, vel * 0.62, o); }
            return;
          }
          if (d === 1 && nx && Math.abs(nx.m - n.m) >= 2 && R() < 0.35) { this.note(k, m, b, 0.55, vel, o); this.note(k, this.step(nx.m + sh, nx.m > n.m ? -1 : 1), b + 0.5, 0.45, vel * 0.65, o); return; }
        }
        this.note(k, m, b, d * (o.hold || 0.96), vel, o);
        if (o.oct && m < 82) this.note(k, m + 12, b, d * 0.9, vel * o.oct, o);
        if (o.third && n.d >= 0.5) { const below = this.tones(c, m - 9, m - 3); if (below.length) this.note(k, below[below.length - 1], b, d * 0.92, vel * o.third, o); }
      });
    }
    // A second tune that answers the first: slow, by step, on notes the melody isn't using.
    counter(slot, k, lo, hi, v, o) {
      const seg = []; for (const c of this.chords) for (let b = 0; b < c.len; b += 2) seg.push([c, c.b + b, Math.min(2, c.len - b)]);
      for (const [c, b, d] of seg) {
        const tune = this.tuneAt(b, d).map((m) => mod(m, 12)), last = this.mem[slot] || (lo + hi) / 2;
        let opts = this.tones(c, lo, hi).filter((m) => !tune.includes(mod(m, 12))); if (!opts.length) opts = this.tones(c, lo, hi);
        const m = opts.reduce((a, x) => { const f = (y) => (y === last ? 1.6 : Math.abs(y - last)) + Math.abs(y - (lo + hi) / 2) * 0.12; return f(x) < f(a) ? x : a; });
        this.mem[slot] = m; this.note(k, m, b, d * 1.02, v, o);
      }
    }
    // Rippling through the chord, up and back.
    ripple(k, lo, hi, gap, v, o) {
      const up = this.i % 2 === 0;
      for (const c of this.chords) { let t = this.tones(c, lo, hi, o && o.iv); if (!up) t = t.concat(t.slice(1, -1).reverse()); else t = t.concat(t.slice(1, -1).reverse()); let j = 0; for (let b = 0; b < c.len - 0.01; b += gap) this.note(k, t[j++ % t.length], c.b + b, Math.min(1.6, c.len - b + 0.3), v * (b % 1 ? 0.8 : 1), o); }
    }
    pad(k, lo, hi, n, v, o) { for (const c of this.chords) for (const m of this.voicing('pad' + k, c, lo, hi, n)) this.note(k, m, c.b, c.len * 1.02, v, o); }
    root(c, lo) { return lo + mod(c.bass - lo, 12); }
    walk(k, v) { // a walking bass: root on the change, chord notes between, then a step into what comes next
      const B = this.beats, R = this.R; let last = this.mem.walk || 36;
      for (let b = 0; b < B; b++) {
        const c = this.chordAt(b), nextC = b + 1 < B ? this.chordAt(b + 1) : this.next ? this.next.chords[0] : c, fresh = c.b === b;
        let m;
        if (fresh) m = this.near(c.bass, last);
        else if (nextC !== c || b === B - 1) { const t = this.near(nextC.bass, last), from = last < t ? -1 : 1; m = R() < 0.5 ? t + from : this.step(t, from); if (m === last) m = t - from; }
        else { const t = this.tones(c, last - 5, last + 7).filter((x) => x !== last); m = R.pick(t.length ? t : [last]); }
        while (m < 29) m += 12; while (m > 49) m -= 12;
        this.note(k, m, b, 0.92, v * (b % 2 ? 0.92 : 1), { tight: 1 }); last = m;
        if (R() < 0.07 && b < B - 1) this.note(k, m, b + 0.5, 0.3, v * 0.5, { tight: 1 }); // a skip
      }
      this.mem.walk = last;
    }
    // The last chord, spread from the bottom up and left to ring.
    finish(k, lo, hi, v, iv) { const c = this.chords[0]; let j = 0; for (const m of this.tones(c, lo, hi, iv)) this.note(k, m, 0, this.beats * 1.2, v, { late: 0.045 * j++ }); }
  }

  // ================================================================ the bands
  // voice = who plays the up-beat in the introduction, lp = a duller record, dust/fire = crackle underneath.
  // set = which tunes they play and how fast (beats a minute). scenes = who takes the tune each time round. bar(x) plays one bar.
  // trim levels them all to the same loudness (measured), wet = how much echo.
  const STYLES = {
    // Piano, double bass and brushes.
    jazz: { set: { deck: 126, wewish: 142, godrest: 116, tannenbaum: 118 }, swing: 0.64, loose: 1.2, wet: 0.55, room: 0.72, keys: [-2, 0, 1, 3], intro: 2, trim: 0.92,
      scenes: (R) => ['head', ...R.shuffle(['vibes', 'thin', 'trio']).slice(0, 2), 'out'],
      bar(x) {
        const { R, beats: B, scene, role } = x, w = B === 3;
        if (role === 'end') { x.finish('piano', 50, 79, 0.42, x.p.minor ? [0, 3, 7, 10] : [0, 4, 7, 9, 2]); x.note('bass', x.root(x.chords[0], 28), 0, B, 0.6); x.hit('ride', 0, 0.5); return; }
        const thin = scene === 'thin';
        x.walk('bass', thin ? 0.72 : 0.62);
        for (let b = 0; b < B; b++) {
          x.hit('swish', b, 0.55 + 0.2 * R());
          if (w ? b > 0 : b % 2) { x.hit('brush', b, thin ? 0.3 : 0.5); x.hit('hat', b, 0.4); }
          if (!thin) { x.hit('ride', b, 0.4); if (w ? b === 1 : b % 2) x.hit('ride', b + 0.5, 0.28); }
          if (!thin && b % 2 === 0) x.hit('kick', b, 0.22);
        }
        if (x.last && !thin) for (const b of [B - 1, B - 0.5]) x.hit('brush', b, 0.55);
        const comp = R.pick(w ? [[0, 1.5], [1], [0, 2], [1.5]] : [[0, 1.5], [1.5, 3], [0.5, 2.5], [0, 2.5], [1, 3.5], [0]]), lead = scene === 'vibes' ? 'vibes' : 'piano';
        for (const b of role === 'intro' ? comp.concat() : comp) { const c = x.chordAt(b); for (const m of x.voicing('comp', c, 50, 67, 3, x.rich(c), b, 1)) x.note('piano', m, b, R() < 0.4 ? 0.4 : 1.1, scene === 'vibes' ? 0.3 : 0.23, { pan: -0.25 }); }
        x.lead(lead, scene === 'vibes' ? 72 : 74, 0.5, { free: scene === 'thin' || scene === 'trio', third: scene === 'out' ? 0.6 : 0, oct: scene === 'trio' && x.part !== 'A' ? 0.35 : 0, pan: scene === 'vibes' ? 0.25 : 0.12, hold: 0.92 });
        const gap = x.mel.length ? x.mel[x.mel.length - 1] : null; // someone answers in the gaps
        if (role === 'body' && gap && gap.d >= 2 && scene !== 'thin' && R() < 0.7) { const c = x.chordAt(B - 1), t = x.tones(c, 74, 88, x.rich(c)); let j = Math.floor(R() * 2); for (const b of [B - 1.5, B - 1, B - 0.5]) if (t[j]) x.note(scene === 'vibes' ? 'piano' : 'vibes', t[j++], b, 0.6, 0.24); }
      } },

    // Pizzicato strings, bells on the harness, glockenspiel and horns.
    sleigh: { set: { jingle: 178, wewish: 160, dingdong: 132, deck: 148 }, loose: 0.7, wet: 0.75, room: 0.8, keys: [-3, -1, 0, 2], intro: 2, voice: ['pizz', 74, 0.8], trim: 0.98, lift: 0.5,
      scenes: (R) => ['pizz', 'strings', R.pick(['glock', 'horns']), 'tutti'],
      bar(x) {
        const { beats: B, scene, role, R } = x, full = scene === 'tutti';
        if (role === 'end') { x.finish('strings', 48, 84, 0.34); x.finish('horn', 48, 67, 0.3); x.note('low', x.root(x.chords[0], 36), 0, B, 0.5); x.hit('sleigh', 0, 0.8); x.hit('tri', 0, 0.8); x.note('timp', x.root(x.chords[0], 40), 0, 1, 0.5); return; }
        for (let b = 0; b < B; b++) { x.hit('sleigh', b, b % (B === 3 ? 3 : 2) ? 0.42 : 0.62); if (scene !== 'pizz' || b === B - 1) x.hit('sleigh', b + 0.5, 0.25); }
        for (let b = 0; b < B; b++) {
          const c = x.chordAt(b);
          if (B === 3 ? b === 0 : b % 2 === 0) { const m = b && c.b !== b && !c.bassSet ? x.near(mod(c.root + 7, 12), 40) : x.root(c, 36); x.note('pizz', m, b, 0.9, 0.75, { pan: 0.25 }); if (full) x.note('low', m, b, 0.7, 0.4, { a: 0.03 }); }
          else for (const m of x.voicing('pah', c, 55, 72, 3, null, b, 1)) x.note('pizz', m, b, 0.5, 0.33, { pan: -0.2 });
        }
        if (x.first) { x.hit('tri', 0, 0.8); if (full || scene === 'strings') x.note('timp', x.root(x.chords[0], 40), 0, 1, 0.42); }
        if (x.last && role === 'body') { if (x.next && scene !== 'pizz') [0, 0.5, 0.75].forEach((b) => x.note('timp', x.root(x.next.chords[0], 40) - 5, B - 1 + b, 0.4, 0.22 + b * 0.15)); }
        if (role === 'intro') { x.ripple('glock', 76, 91, 0.5, 0.3); return; }
        if (scene === 'pizz') { x.lead('pizz', 74, 0.8, { oct: 0.35, pan: 0 }); x.lead('celesta', 84, 0.24); }
        if (scene === 'strings') { x.lead('strings', 74, 0.52, { hold: 0.92, a: 0.05, third: 0.5 }); x.pad('horn', 52, 67, 2, 0.16); }
        if (scene === 'glock') { x.lead('celesta', 81, 0.5, { third: 0.55 }); x.lead('glock', 84, 0.3); x.pad('strings', 55, 70, 3, 0.17); }
        if (scene === 'horns') { x.lead('horn', 64, 0.6, { third: 0.6, a: 0.04 }); x.counter('obl', 'strings', 74, 86, 0.3, { a: 0.25 }); }
        if (full) { x.lead('strings', 76, 0.52, { oct: 0.4, a: 0.04, hold: 0.94 }); x.lead('glock', 84, 0.28); x.counter('obl', 'horn', 55, 67, 0.42); x.pad('strings', 52, 67, 2, 0.15, { pan: 0.2 }); for (let b = 1; b < B; b += 2) x.hit('side', b, 0.35); }
        // a little run up the scale into the next part
        if (x.last && x.next && x.next.mel[0] && R() < 0.8 && scene !== 'pizz') { let m = x.next.mel[0].m + x.shift(81); for (let j = 1; j <= 4; j++) { m = x.step(m, -1); x.note(full ? 'flute' : 'celesta', m, B - j * 0.25, 0.3, 0.26); } }
      } },

    // Voices in a dark church, a harp, a little organ.
    choir: { set: { silent: 62, royal: 72, noel: 82, faithful: 78, coventry: 72 }, loose: 1.6, wet: 1.15, room: 0.88, keys: [-2, 0, 1, 3], intro: 1, voice: ['choir', 71, 0.52], trim: 1.08,
      scenes: (R) => ['still', ...R.shuffle(['harp', 'solo']).slice(0, 1), 'full'],
      bar(x) {
        const { beats: B, scene, role } = x;
        if (role === 'end') { x.finish('choir', 48, 72, 0.4); x.note('organ', x.root(x.chords[0], 36), 0, B * 1.2, 0.4); x.note('chime', x.near(x.chords[0].root, 72), 0, 3, 0.2); return; }
        for (const c of x.chords) x.note('organ', x.root(c, 36), c.b, c.len * 1.02, scene === 'still' ? 0.26 : 0.36);
        if (role === 'intro') { x.pad('choir', 50, 67, 3, 0.36, { a: 0.6 }); return; }
        x.pad('choir', 50, 67, 3, scene === 'full' ? 0.36 : 0.32, { a: 0.3, r: 0.6 });
        if (scene === 'solo') x.lead('flute', 74, 0.42, { hold: 0.98 }); else x.lead('choir', 71, 0.52, { hold: 1.02, a: 0.12, pan: 0.05 });
        if (scene === 'harp' || scene === 'solo') x.ripple('harp', 48, 74, 0.5, 0.3);
        if (scene === 'full') { x.pad('strings', 48, 64, 3, 0.2, { a: 0.4 }); x.counter('desc', 'choir', 74, 84, 0.2, { a: 0.35, pan: -0.3 }); x.ripple('harp', 43, 67, 1, 0.26); }
        if (x.first && scene !== 'still') x.note('chime', x.near(x.chords[0].root, 74), 0, 3, 0.22);
      } },

    // Mellow electric piano, a slow drum loop and a slightly dusty record.
    lofi: { set: { wenceslas: 76, godrest: 74, angels: 78, jingle: 82, silent: 74 }, swing: 0.58, loose: 1.7, wet: 0.5, room: 0.74, keys: [-3, -2, 0, 2], intro: 2, voice: ['ep', 73, 0.55], trim: 1.15, lp: 4600, dust: 1,
      scenes: (R) => ['keys', ...R.shuffle(['vibes', 'break', 'guitar']).slice(0, 2)],
      bar(x) {
        const { beats: B, scene, role, R, i } = x, brk = scene === 'break' && !(i % 4 === 3);
        if (role === 'end') { x.finish('ep', 50, 76, 0.42, x.p.minor ? [0, 3, 7, 10] : [0, 4, 7, 11, 2]); x.note('sub', x.root(x.chords[0], 31), 0, B, 0.6); return; }
        if (!brk && !(role === 'intro' && x.i === 0)) {
          x.hit('kick', 0, 0.62); if (B === 4) x.hit('kick', R.pick([2.5, 2.5, 1.5, 2]), 0.46);
          for (const b of B === 4 ? [1, 3] : [2]) x.hit(R() < 0.75 ? 'snare' : 'side', b, 0.55, { late: 0.018 });
          for (let b = 0; b < B; b += 0.5) if (R() < 0.9) x.hit('hat', b, b % 1 ? 0.32 : 0.5);
        }
        for (const c of x.chords) { x.note('sub', x.root(c, 31), c.b, c.len * 0.85, 0.5, { tight: 1 }); if (c.len >= 2 && R() < 0.4) x.note('sub', x.root(c, 31) + (R() < 0.5 ? 12 : 7), c.b + c.len - 0.5, 0.4, 0.34, { tight: 1 }); }
        for (const c of x.chords) { let j = 0; for (const m of x.voicing('ep', c, 50, 69, c.len >= 2 ? 4 : 3, x.rich(c))) x.note('ep', m, c.b, c.len * 0.96, 0.3, { late: 0.02 + 0.012 * j++, pan: -0.15 }); }
        if (role === 'intro') return;
        const who = { keys: 'ep', vibes: 'vibes', break: 'celesta', guitar: 'guitar' }[scene];
        x.lead(who, 73, scene === 'break' ? 0.42 : 0.55, { late: 0.03, free: scene !== 'break' && x.pass > 0, pan: 0.18 });
        if (scene === 'guitar' || scene === 'vibes') x.pad('strings', 57, 72, 2, 0.1, { a: 0.6 });
      } },

    // Cornets, horns and a tuba round the tree in the square.
    brass: { set: { hark: 104, joy: 80, faithful: 96, wenceslas: 116 }, loose: 0.8, wet: 0.8, room: 0.8, keys: [-2, 0, 1], intro: 1, voice: ['cornet', 71, 0.5], trim: 1.52, lift: 0.5,
      scenes: (R) => ['quartet', R.pick(['horns', 'cornet']), 'tutti'],
      bar(x) {
        const { beats: B, scene, role } = x, full = scene === 'tutti', c0 = x.chords[0];
        if (role === 'end') { x.finish('horn', 46, 67, 0.42); x.finish('cornet', 62, 79, 0.3); x.note('tuba', x.root(c0, 34), 0, B, 0.6); x.note('timp', x.root(c0, 40), 0, 1, 0.5); return; }
        if (role === 'intro') { for (const m of x.voicing('alto', c0, 53, 70, 3)) x.note('horn', m, 0, B * 0.9, 0.34); x.note('tuba', x.root(c0, 34), 0, B * 0.9, 0.42); x.hit('kick', 0, 0.4); return; }
        // the inner parts move with the tune, as a real band's would
        const beats = []; for (let b = 0; b < B; b++) if (x.chordAt(b).b === b || x.mel.some((n) => Math.abs(n.b - b) < 0.01)) beats.push(b);
        beats.forEach((b, j) => { const d = (beats[j + 1] || B) - b, c = x.chordAt(b); for (const m of x.voicing('alto', c, 51, 67, full ? 3 : 2, null, b, d)) x.note('horn', m, b, d * 0.92, full ? 0.3 : 0.27); });
        for (const c of x.chords) for (let b = 0; b < c.len; b += 2) x.note('tuba', b && c.len > 2 ? x.near(mod(c.root + 7, 12), 38) : x.root(c, 34), c.b + b, Math.min(2, c.len - b) * 0.8, scene === 'quartet' ? 0.42 : 0.55);
        if (scene === 'horns') { x.lead('horn', 62, 0.66, { hold: 0.95, pan: 0 }); x.counter('obl', 'cornet', 70, 81, 0.2); } else x.lead('cornet', 71, full ? 0.6 : 0.5, { third: full ? 0.55 : 0, oct: 0, hold: 0.93 });
        if (full) { x.counter('obl', 'horn', 60, 72, 0.3, { pan: 0.4 }); if (x.first) x.note('timp', x.root(c0, 40), 0, 1, 0.45); x.lead('glock', 82, 0.18); }
        if (scene !== 'quartet') for (let b = 0; b < B; b++) { if (b % 2 === 0) x.hit('kick', b, 0.42); x.hit('tamb', b, b % 2 ? 0.6 : 0.25); if (b === B - 1) { x.hit('side', b, 0.3); x.hit('side', b + 0.5, 0.22); } }
      } },

    // Celesta, harp and strings: the mysterious one.
    bells: { set: { shchedryk: 160, coventry: 84, greensleeves: 90 }, loose: 0.7, wet: 0.95, room: 0.86, keys: [-2, 0, 2], intro: 1, voice: ['celesta', 79, 0.5], trim: 1.1,
      scenes: (R, s) => (s.key === 'Gm' ? ['celesta', 'strings'] : ['celesta', R.pick(['flute', 'harp']), 'strings']),
      bar(x) {
        const { beats: B, scene, role, part } = x, big = scene === 'strings', bell = x.p.song.key === 'Gm', c0 = x.chords[0];
        if (role === 'end') { x.finish('harp', 43, 79, 0.42); x.finish('celesta', 67, 84, 0.26); x.note('low', x.root(c0, 36), 0, B * 1.2, 0.3); x.note('chime', x.near(c0.root, 70), 0, 3, 0.32); return; }
        if (role === 'intro') { x.ripple('harp', 50, 74, 0.5, 0.3); return; }
        x.lead(scene === 'flute' ? 'flute' : scene === 'harp' ? 'harp' : 'celesta', scene === 'harp' ? 70 : 79, 0.5, { third: big && !bell ? 0.4 : 0 });
        if (big) x.lead('strings', 72, bell ? 0.4 : 0.44, { a: 0.06, hold: 0.9 });
        if (bell && part === 'I' && !big) { if (x.i > 1) x.note('harp', x.root(c0, 43), 0, 3, 0.45); return; }
        if (bell) {
          x.note(big ? 'low' : 'harp', x.root(c0, 38), 0, B, 0.5); x.note('pizz', x.root(c0, 38) + 12, 0, 1, 0.5);
          for (const b of [1, 2]) for (const m of x.voicing('pah', c0, 55, 69, 2, null, b, 1)) x.note('pizz', m, b, 0.5, big ? 0.42 : 0.3);
          if (part === 'C' || part === 'D') { x.pad('strings', 50, 67, 3, big ? 0.32 : 0.2, { a: 0.1 }); x.lead('glock', 84, 0.24); }
          if (big && part !== 'I') { x.counter('obl', 'horn', 55, 67, 0.34); if (x.i % 4 === 0) x.note('timp', x.root(c0, 40), 0, 1, 0.4); }
          if (x.i % 4 === 0) x.note('chime', x.near(c0.bass, 67), 0, 3, big ? 0.36 : 0.24);
          return;
        }
        x.ripple('harp', 45, scene === 'harp' ? 62 : 72, 0.5, 0.32);
        for (const c of x.chords) x.note('low', x.root(c, 36), c.b, c.len, 0.22, { a: 0.25 });
        if (scene !== 'celesta') x.pad('strings', 52, 67, 2, 0.18, { a: 0.35 });
        if (big) x.counter('obl', 'horn', 55, 67, 0.24);
        if (x.first) x.note('chime', x.near(c0.root, 67), 0, 3, 0.24);
      } },

    // A tin whistle, guitar and a hand drum in the pub doorway.
    folk: { set: { threeships: 160, holly: 112, dingdong: 120, greensleeves: 112 }, loose: 1.1, wet: 0.5, room: 0.72, keys: [-2, 0], intro: 2, voice: ['whistle', 79, 0.4], trim: 1.18, swing: 0.53,
      scenes: (R) => [R.pick(['guitar', 'whistle']), 'whistle', R.pick(['harp', 'pair']), 'pair'],
      bar(x) {
        const { beats: B, scene, role, R, pulse } = x, c0 = x.chords[0], jig = pulse === 1.5, on = scene !== 'guitar';
        const strum = (b, v, lo, hi) => { const c = x.chordAt(b); let j = 0; for (const m of x.voicing('gtr', c, lo || 52, hi || 69, 4, null, b, 1)) x.note('guitar', m, b, 0.9, v, { late: 0.011 * j++ }); };
        if (role === 'end') { strum(0, 0.4, 45, 72); x.note('bass', x.root(c0, 36), 0, B, 0.6); x.note('whistle', x.near(c0.root, 79), 0, B * 0.9, 0.3); x.hit('drum', 0, 0.6); return; }
        for (let b = 0; b < B; b += pulse) { const c = x.chordAt(b); x.note('bass', b && c.b !== b ? x.near(mod(c.root + 7, 12), 40) : x.root(c, 34), b, pulse * 0.8, 0.55, { tight: 1 }); if (jig) { strum(b + 1, 0.3); if (R() < 0.35) strum(b + 0.5, 0.15); } else if (B === 3 ? b > 0 : b % 2) strum(b, 0.3); else if (R() < 0.5) strum(b + 0.5, 0.17); }
        if (on || role === 'intro') for (let b = 0; b < B; b += pulse) { x.hit('drum', b, b ? 0.4 : 0.62); if (scene !== 'harp') { x.hit('tamb', b + (jig ? 1 : 0.5), 0.35); } if (scene === 'pair' && jig) x.hit('drum', b + 1, 0.22); }
        if (role === 'intro') return;
        if (scene === 'guitar') x.lead('guitar', 69, 0.62, { third: 0.4, pan: -0.1 });
        if (scene === 'harp') { x.lead('harp', 74, 0.62, { third: 0.45 }); x.counter('dr', 'low', 48, 60, 0.24); }
        if (scene === 'whistle' || scene === 'pair') { x.lead('whistle', 79, 0.42, { hold: 0.9 }); if (scene === 'pair') { x.lead('harp', 67, 0.42); x.counter('dr', 'strings', 60, 72, 0.24, { a: 0.2 }); } if (R() < 0.12 * B && x.mel[0]) x.note('whistle', x.step(x.mel[0].m + x.shift(79), 1), -0.06 + 0.06, 0.09, 0.2, { tight: 1 }); }
      } },

    // Late on Christmas Eve: harp and flute, hardly awake.
    harp: { set: { noel: 78, tannenbaum: 76, holly: 78, silent: 60, greensleeves: 78 }, loose: 1.7, wet: 0.95, room: 0.86, keys: [-2, 0, 2, 3], intro: 2, voice: ['harp', 74, 0.62], trim: 1.38,
      scenes: (R) => ['harp', R.pick(['flute', 'celesta']), 'both'],
      bar(x) {
        const { beats: B, scene, role } = x, c0 = x.chords[0];
        if (role === 'end') { x.finish('harp', 43, 79, 0.42); x.note('low', x.root(c0, 36), 0, B * 1.2, 0.24); return; }
        x.ripple('harp', 45, scene === 'harp' ? 62 : 71, x.R() < 0.2 ? 1 : 0.5, 0.3, { pan: -0.3 });
        for (const c of x.chords) x.note('harp', x.root(c, 34), c.b, c.len + 0.1, 0.42);
        if (role === 'intro') return;
        if (scene !== 'harp') x.pad('strings', 52, 67, 3, scene === 'both' ? 0.17 : 0.12, { a: 0.6, r: 0.8 });
        if (scene === 'harp') x.lead('harp', 74, 0.62, { pan: 0.05, third: x.i % 2 ? 0.35 : 0 }); else if (scene === 'flute') x.lead('flute', 76, 0.42, { hold: 1 }); else if (scene === 'celesta') x.lead('celesta', 81, 0.52);
        if (scene === 'both') { x.lead('flute', 76, 0.36, { hold: 1 }); x.lead('celesta', 84, 0.2); x.counter('obl', 'low', 50, 64, 0.26); }
      } },

    // ---- the originals, rebuilt
    carols: { set: { silent: 80, jingle: 112, wewish: 116, deck: 108, noel: 96, dingdong: 100, tannenbaum: 92, wenceslas: 104 }, loose: 0.7, wet: 0.95, room: 0.84, keys: [0, 2, -2], intro: 1, voice: ['box', 82, 0.6], trim: 1.2,
      scenes: (R) => [R.pick(['box', 'soft']), R.pick(['duet', 'soft'])],
      bar(x) {
        const { beats: B, scene, role } = x, c0 = x.chords[0];
        if (role === 'end') { x.finish('box', 60, 91, 0.38); x.note('low', x.root(c0, 36), 0, B * 1.2, 0.25); return; }
        if (role === 'intro') { x.ripple('box', 72, 88, 0.5, 0.26); return; }
        x.lead('box', 82, 0.6, { third: scene === 'duet' ? 0.45 : 0 });
        x.ripple('box', 60, 74, 1, 0.24, { pan: -0.25 });
        for (const c of x.chords) x.note('low', x.root(c, 36), c.b, c.len, 0.26, { a: 0.2 });
        if (scene !== 'box') x.pad('strings', 52, 67, 3, 0.17, { a: 0.5, r: 0.8 });
        if (scene === 'duet') x.lead('celesta', 70, 0.22);
      } },
    fireside: { set: { silent: 56, royal: 64, noel: 68, tannenbaum: 66, coventry: 66, angels: 68, holly: 66 }, loose: 2, wet: 0.6, room: 0.78, keys: [-3, -2, 0, 2], intro: 2, voice: ['piano', 72, 0.56], trim: 1.28, fire: 1,
      scenes: (R) => ['plain', R.pick(['soft', 'plain'])],
      bar(x) {
        const { beats: B, scene, role, R } = x;
        if (role === 'end') { x.finish('piano', 38, 76, 0.38, x.p.minor ? null : [0, 4, 7, 2]); return; }
        for (const c of x.chords) { const lo = x.root(c, 34), t = [lo, lo + 7, ...x.tones(c, lo + 12, 64)]; let j = 0; for (let b = 0; b < c.len; b += c.len > 1 || R() < 0.4 ? 0.5 : 1) { x.note('piano', t[Math.min(j, t.length - 1)], c.b + b, Math.min(2.2, c.len - b + 0.3), j ? 0.24 : 0.4, { pan: -0.2 }); if (++j > 4) break; } }
        if (role === 'intro') return;
        x.lead('piano', 72, 0.56, { third: scene === 'soft' && x.i % 2 === 0 ? 0.4 : 0, pan: 0.12 });
        if (scene === 'soft') x.pad('strings', 52, 67, 3, 0.1, { a: 0.9, r: 1 });
      } },

    // ---- no tune: these just drift. chords = a few progressions to wander between, all in one key.
    snowfall: { drift: { key: 'C', beats: 4, bpm: 60, chords: ['Cmaj7 Am7 Fmaj7 G6', 'Cmaj7 Em7 Fmaj7 Am7', 'Fmaj7 Cmaj7 Dm7 G6', 'Am7 Fmaj7 Cmaj7 Em7'] }, loose: 3, wet: 1.2, room: 0.9, keys: [0, 2, -3], trim: 1.35, scenes: (R) => [R.pick(['a', 'b', 'c'])],
      bar(x) {
        const { R, scene } = x, c = x.chords[0], half = x.i % 2 === 1; // each chord lasts two bars
        if (!half) { for (const m of x.voicing('pad', c, 50, 69, 4)) x.note(scene === 'b' ? 'choir' : 'strings', m, 0, 8.4, 0.2, { a: 2.2, r: 1.8 }); x.note('low', x.root(c, 36), 0, 8.2, 0.26, { a: 1.5, r: 1.6 }); if (scene === 'c') x.finish('harp', 48, 76, 0.26); }
        const t = x.tones(c, 72, 93).concat([0, 2, 4, 7, 9].map((d) => 84 + d + x.p.tr)); let m = R.pick(t);
        for (let b = R() * 1.5; b < 3.8; b += R.pick([0.5, 1, 1, 1.5, 2])) { const near = t.filter((y) => Math.abs(y - m) < 8 && y !== m); m = R.pick(near); x.note(R() < 0.7 ? 'celesta' : 'vibes', m, b, 2, 0.24 + R() * 0.2, { pan: R() * 1.2 - 0.6 }); if (R() < 0.3) x.note('celesta', m, b + 0.75, 2, 0.1, { pan: R() * 1.4 - 0.7 }); }
      } },
    // Under a question: a slow pulse, a ticking clock, a few cold sparkles. Lots of air.
    quiet: { drift: { key: 'Am', beats: 4, bpm: 76, chords: ['Am Am F E', 'Am Dm Am E', 'Am F Dm E', 'Dm Am F E'] }, loose: 1, wet: 1.1, room: 0.88, keys: [0, -2, 2], trim: 1.4, scenes: (R) => [R.pick(['a', 'b', 'c'])],
      bar(x) {
        const { R, scene } = x, c = x.chords[0], half = x.i % 2 === 1;
        if (!half) { for (const m of x.voicing('pad', c, 52, 66, 3)) x.note('strings', m, 0, 8.2, 0.17, { a: 1.6, r: 1.2, lp: 4 }); x.note('low', x.root(c, 36), 0, 8, 0.24, { a: 1, r: 1.2 }); }
        x.note('pizz', x.root(c, 36), 0, 1, 0.6); x.note('pizz', x.root(c, 36) + (half ? 7 : 0), 2, 1, 0.36);
        x.hit('kick', 0, 0.3); x.hit('kick', 0.5, 0.17);
        for (let b = 0; b < 4; b++) x.note('wood', b % 2 ? 0 : 1, b, 0, 0.32, { tight: 1 });
        const t = x.tones(c, 76, 93), run = scene === 'a' ? [[0.5, 0], [1, 1], [1.5, 2]] : scene === 'b' ? [[1, 2], [1.5, 1], [3, 0]] : [[2.5, 0], [3, 2], [3.5, 1]];
        if (R() < 0.75) for (const [b, j] of run) x.note('celesta', t[(j + (x.i >> 1)) % t.length], b, 2, 0.3 + R() * 0.08, { pan: j * 0.35 - 0.35 });
        if (half && R() < 0.35) x.note('chime', x.near(c.root, 64), 2, 3, 0.14);
      } },
  };
  const MIX = ['carols', 'jazz', 'choir', 'sleigh', 'lofi', 'harp', 'brass', 'bells', 'folk', 'fireside'];

  // One performance: which tune, which key, who plays when.
  function piece(styleId, songId, R, last) {
    const style = STYLES[styleId], mem = {}, p = { styleId, style, mem };
    if (style.drift) {
      const d = style.drift, tr = R.pick(style.keys), scene = style.scenes(R)[0], prog = R.pick(d.chords.filter((c) => c !== (last && last.prog))).split(' ');
      Object.assign(p, { prog: prog.join(' '), name: styleId, song: { beats: d.beats, key: d.key, name: styleId }, minor: /m$/.test(d.key), tr, key: mod(pcOf(d.key) + tr, 12), mean: 72 });
      p.bars = prog.concat(prog).flatMap((c, i) => [0, 1].map(() => ({ mel: [], chords: [turn(Object.assign({ b: 0, len: d.beats }, chordOf(c)), tr)], part: 'A', first: !i, last: false, role: 'body', scene, pass: 0, spb: 60 / d.bpm, pulse: 1 })));
      return p;
    }
    const song = SONGS[songId], scenes = style.scenes(R, song), minor = /m$/.test(song.key), tr = R.pick(style.keys), spb = 60 / (style.set[songId] * (0.97 + R() * 0.05)), bars = [];
    // Short tunes go round more often than long ones, so nothing is over in half a minute or drags on for four.
    const once = barsOf(song), secs = once.bars.length * song.beats * spb, most = clamp(Math.round(125 / secs), 1, scenes.length);
    while (scenes.length > most) scenes.splice(Math.max(0, scenes.length - 2), 1);
    const lift = style.lift && scenes.length > 1 && R() < style.lift ? 2 : 0; // up a tone for the last time round
    const mk = (name, len) => Object.assign({ b: 0, len: len || song.beats }, chordOf(name));
    const tonic = song.key, five = { C: 'G7', G: 'D7', D: 'A7', Am: 'E7', Em: 'B7', Gm: 'D7' }[song.key], bare = (role, chord, scene) => ({ mel: [], chords: [mk(chord)], part: '-', first: false, last: false, role, scene, pass: 0, tr });
    for (let i = 0; i < (song.key === 'Gm' ? 0 : style.intro); i++) bars.push(bare('intro', i === style.intro - 1 && i ? five : tonic, scenes[0]));
    scenes.forEach((scene, pass) => {
      const go = pass ? barsOf(song) : once, up = pass === scenes.length - 1 ? lift : 0;
      if (go.up && bars.length) { const b = bars[bars.length - 1], was = b.tr; const n = go.up.map((x) => (x.m == null ? x : Object.assign({}, x, { m: x.m + tr + up - was }))); go.tuck(n, b); }
      for (const b of go.bars) bars.push(Object.assign(b, { role: 'body', scene, pass, tr: tr + up }));
    });
    const end = { tr: tr + lift };
    bars.push(Object.assign(bare('end', tonic, scenes[scenes.length - 1]), end));
    const mels = once.bars.flatMap((b) => b.mel);
    bars.forEach((b, i) => {
      const left = bars.length - 1 - i;
      b.spb = spb * (left === 0 ? 1.35 : left === 1 ? 1.14 : left === 2 ? 1.05 : 1); b.pulse = song.pulse || 1;
      b.mel = b.mel.map((n) => Object.assign({}, n, { m: n.m + b.tr })); b.chords = b.chords.map((c) => turn(c, b.tr));
    });
    return Object.assign(p, { songId, name: song.name, song, minor, tr, lift, bars, key: mod(pcOf(song.key) + tr, 12), mean: mels.reduce((a, n) => a + n.m, 0) / mels.length + tr });
  }
  function turn(c, tr) { return Object.assign({}, c, { root: mod(c.root + tr, 12), bass: mod(c.bass + tr, 12), bassSet: c.bass !== c.root }); }

  // ================================================================ mixing it down
  class Band {
    constructor(rate, lite) { this.SR = rate; this.lite = !!lite; this.store = new Map(); this.bytes = 0; this.cap = (lite ? 5 : 7) * 1048576; this.tail = lite ? 2.6 : 3.2; }
    sound(k, m) { // the recording to use for this note, made the first time it's needed
      const I = INST[k], g = I.drum ? (m >= 1 ? I.takes - 1 : Math.floor(m * I.takes)) : Math.round(m / I.step) * I.step, key = k + g;
      let s = this.store.get(key);
      if (s) { this.store.delete(key); this.store.set(key, s); return s; }
      const R = rng(key.split('').reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7)), f = I.drum ? g : hz(g), made = I.make(this.SR, f, R, this.lite);
      s = made.loop ? made : { data: made, loop: 0, f };
      this.store.set(key, s); this.bytes += s.data.length * 4;
      for (const [old, v] of this.store) { if (this.bytes <= this.cap || old === key) break; this.store.delete(old); this.bytes -= v.data.length * 4; }
      return s;
    }
    play(e, L, Rt, S) {
      const SR = this.SR, I = INST[e.k], o = e.o || {}, s = this.sound(e.k, e.m), d = s.data, loop = s.loop, f = I.drum ? 0 : hz(e.m);
      const start = Math.max(0, Math.round(e.t * SR)), rel = loop ? o.r || I.r : I.damp || 0, att = loop ? Math.min(o.a || I.a, e.d * 0.6) : 0;
      let ratio = I.drum ? 0.97 + 0.06 * (e.m % 1) : f / s.f;
      let secs = loop ? e.d + rel : (d.length - 2) / ratio / SR; if (!loop && rel) secs = Math.min(secs, e.d + rel);
      const end = Math.min(L.length, start + Math.floor(secs * SR)), pan = (clamp(o.pan == null ? I.pan : o.pan, -1, 1) + 1) * Math.PI / 4, amp = I.g * e.v, gl = Math.cos(pan) * 1.2, gr = Math.sin(pan) * 1.2, send = I.send;
      const vib = I.vib, bright = loop ? (o.lp || I.lp) * f : I.soft ? 700 + e.v * 5200 + f * 1.5 : 0, N = 64;
      const env = (t) => { if (!loop) return !rel || t < e.d ? 1 : Math.max(0, 1 - (t - e.d) / rel); let g = t < att ? t / att : 1; if (I.swell) g *= 0.88 + 0.12 * Math.sin(Math.PI * Math.min(1, t / e.d)); if (t > e.d) { const q = Math.max(0, 1 - (t - e.d) / rel); g *= q * q; } return g; };
      let p = loop ? (e.t * 7919 % 1 + 1) % 1 * loop : 0, z = 0, g0 = env(0);
      for (let i = start; i < end; i += N) {
        const n = Math.min(N, end - i), t = (i - start) / SR, g1 = env(t + n / SR), dg = (g1 - g0) / n * amp, r = vib ? ratio * (1 + vib[0] * Math.min(1, t * 2) * Math.sin(TAU * vib[1] * t + e.m)) : ratio;
        let g = g0 * amp; g0 = g1;
        const a = bright ? 1 - Math.exp(-TAU * Math.min(bright * (I.swell ? 0.45 + 0.55 * Math.min(1, t / 0.12) * (0.6 + e.v * 0.6) : 1), SR * 0.4) / SR) : 1;
        for (let j = i, z1 = i + n; j < z1; j++) {
          const q = p | 0; let v = d[q] + (d[q + 1] - d[q]) * (p - q);
          p += r; if (loop && p >= loop) p -= loop;
          z += a * (v - z); v = z * g; g += dg;
          L[j] += v * gl; Rt[j] += v * gr; S[j] += v * send;
        }
      }
    }
    // A room to play in: the usual comb and all-pass echoes, a little different on each side.
    echo(S, out, size, wet, spread) {
      const k = this.SR / 44100, n = S.length, combs = (this.lite ? [1116, 1277, 1422, 1557] : [1116, 1188, 1277, 1356, 1491, 1617]), damp = 0.32, pre = Math.round(0.014 * this.SR), tmp = new Float32Array(n);
      for (const c of combs) { const len = Math.round((c + spread) * k), buf = new Float32Array(len); let p = 0, z = 0; for (let i = pre; i < n; i++) { const y = buf[p]; z = y * (1 - damp) + z * damp; buf[p] = S[i - pre] + z * size; if (++p >= len) p = 0; tmp[i] += y; } }
      for (const c of [556, 341]) { const len = Math.round((c + spread) * k), buf = new Float32Array(len); let p = 0; for (let i = 0; i < n; i++) { const b = buf[p], x = tmp[i]; buf[p] = x + b * 0.5; tmp[i] = b - x * 0.5; if (++p >= len) p = 0; } }
      const g = wet * 0.34 / Math.sqrt(combs.length); for (let i = 0; i < n; i++) out[i] += tmp[i] * g;
    }
    *mix(events, dur, style, R, fadeIn) {
      const SR = this.SR, n = Math.round((dur + this.tail) * SR), L = new Float32Array(n), Rt = new Float32Array(n), S = new Float32Array(n);
      yield; for (const e of events) { this.play(e, L, Rt, S); yield; }
      if (style.fire || style.dust) { // under everything, fading across from one stretch to the next so there's no join
        const x = Math.round(0.6 * SR), m = Math.min(n, Math.round(dur * SR) + x), bed = new Float32Array(m), level = style.fire ? 0.05 : 0.007; let last = 0;
        for (let i = 0; i < m; i++) { const w = R() * 2 - 1; last = style.fire ? (last + 0.03 * w) / 1.03 : w * 0.6; bed[i] = last * (style.fire ? 4 : 1) * (i < x ? Math.sin(i / x * Math.PI / 2) : m - i < x ? Math.sin((m - i) / x * Math.PI / 2) : 1); }
        yield; biquad(bed, SR, 'lp', style.fire ? 420 : 2600, 0.6); for (let i = 0; i < m; i++) { L[i] += bed[i] * level; Rt[i] += bed[i] * level; }
        const pops = style.fire ? 5.5 : 2.2; for (let t = R(); t < dur; t += -Math.log(1 - R() * 0.98) / pops) this.play({ k: 'pop', m: R(), t, d: 0, v: (style.fire ? 0.9 : 0.16) * Math.pow(R(), 2.5), o: { pan: R() * 1.2 - 0.6 } }, L, Rt, S);
      }
      yield; biquad(S, SR, 'hp', 220, 0.6);
      yield; this.echo(S, L, style.room, style.wet, 0);
      yield; this.echo(S, Rt, style.room, style.wet, 23);
      const cut = Math.round(0.7 * SR), swell = Math.round((fadeIn || 0) * SR);
      for (const d of [L, Rt]) {
        yield; biquad(d, SR, 'hp', 42, 0.7); biquad(d, SR, 'pk', 2200, 0.5, -3); if (style.lp) biquad(d, SR, 'lp', style.lp, 0.6); // leave room for the quizmaster's voice
        for (let i = 0; i < n; i++) { let v = d[i] * style.trim; const a = v < 0 ? -v : v; if (a > 0.5) v = (v < 0 ? -1 : 1) * (0.5 + 0.22 * Math.tanh((a - 0.5) / 0.22)); if (i < swell) v *= i / swell; if (n - i < cut) v *= (n - i) / cut; d[i] = v; }
      }
      return { l: L, r: Rt, dur, rate: SR };
    }
  }

  // Plays through one track for ever, a few bars at a time.
  class Player {
    constructor(band, track, seed) { this.band = band; this.track = track; this.R = rng(seed); this.styles = []; this.songs = {}; this.recent = []; this.i = 0; this.p = null; }
    choose() {
      const R = this.R; let style = this.track;
      if (style === 'mix') { if (!this.styles.length) { this.styles = R.shuffle(MIX); if (this.p && this.styles[0] === this.p.styleId) this.styles.push(this.styles.shift()); } style = this.styles.shift(); }
      if (STYLES[style].drift) { const p = piece(style, null, R, this.p); if (this.p) { const back = this.p; if (back.tr !== p.tr) return piece1(style, R, this.p); } return p; }
      const all = Object.keys(STYLES[style].set), fresh = all.filter((s) => !this.recent.includes(s)), song = R.pick(fresh.length ? fresh : all.filter((s) => s !== this.recent[0]));
      this.recent.unshift(song); this.recent.length = Math.min(this.recent.length, this.track === 'mix' ? 7 : all.length - 1);
      return piece(style, song, R);
    }
    *next() {
      let fade = 0;
      if (!this.p || this.i >= this.p.bars.length) { const first = !this.p; this.p = this.choose(); this.i = 0; if (this.track === 'mix' && !first) fade = 1.6; }
      const p = this.p, events = []; let at = 0, from = this.i;
      while (this.i < p.bars.length && at < 6) { const x = new Bar(p, this.i, at, events, this.R); p.style.bar(x); if (x.role === 'intro' && x.mel.length && !x.led) x.lead(...p.style.voice); at += x.beats * x.spb; this.i++; yield; }
      const over = this.i >= p.bars.length && !p.style.drift;
      if (over) at += this.track === 'mix' ? -1.4 : 0.5; // the mix leans into the next tune; otherwise a breath between them
      const out = yield* this.band.mix(events, at, p.style, this.R, fade);
      out.info = { style: p.styleId, song: p.songId || p.prog, from, to: this.i, over, notes: events.length };
      return out;
    }
  }
  const piece1 = (style, R, last) => { let p; do p = piece(style, null, R, last); while (p.tr !== last.tr); return p; }; // drifting tracks stay in one key

  // ================================================================ talking to music.js
  function Desk(post) {
    const bands = {}, players = {};
    const ask = (msg) => {
      if (msg.c === 'open') { const k = msg.rate + (msg.lite ? 'l' : ''); bands[k] = bands[k] || new Band(msg.rate, msg.lite); players[msg.id] = new Player(bands[k], msg.track, msg.seed); }
      if (msg.c === 'close') delete players[msg.id];
      return msg.c === 'next' && players[msg.id] ? players[msg.id].next() : null;
    };
    const send = (id, out) => post(Object.assign({ id }, out), [out.l.buffer, out.r.buffer]);
    return { ask, send, bands };
  }
  root.MusicBand = { Desk, tracks: Object.keys(STYLES).concat('mix'), test: { SONGS, STYLES, INST, MIX, Band, Player, Bar, piece, barsOf, barOf, notesOf, chordOf, rng, biquad } };
  if (typeof WorkerGlobalScope !== 'undefined' && root instanceof WorkerGlobalScope) {
    const desk = Desk((m, t) => root.postMessage(m, t));
    root.onmessage = (e) => { const job = desk.ask(e.data); if (!job) return; let r; do r = job.next(); while (!r.done); desk.send(e.data.id, r.value); };
  }
})(typeof self !== 'undefined' ? self : this);
