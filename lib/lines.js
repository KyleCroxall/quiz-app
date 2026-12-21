// What the quizmaster says. The wording lives in public/lines.json, shared with the Fire TV version.
// Lines take turns (i picks which), so the same one never comes up twice running. The first of each list is the plain one (used when jokes are off).
const LINES = require('../public/lines.json');
function say(key, i, vars = {}) {
  const list = LINES[key];
  const line = list[(((i | 0) % list.length) + list.length) % list.length];
  return line.replace(/\{(\w+)\}/g, (_, k) => plain(vars[k] ?? ''));
}
// "Coriander, parsley, mint, or basil". Long answers get a breath between them instead.
function options(list) {
  const o = list.map((x) => String(x).trim().replace(/[.?!,]+$/, ''));
  const glue = o.some((x) => x.length > 38) ? '. ' : ', ';
  return o.slice(0, -1).join(glue) + (glue === '. ' ? '. Or, ' : ', or ') + o[o.length - 1];
}
// A speech is a few short pieces with | between them. The TV plays them back to back, and each is made (and kept) on its own,
// so the parts known in advance are ready early. A piece starting with ~ is said a little livelier; @name marks a cue for the TV.
const join = (...parts) => parts.filter(Boolean).join('|');
const plain = (s) => String(s || '').replace(/\s*&\s*/g, ' and ').replace(/\s*\|\s*/g, ', ').replace(/^[~@]+(?=.)/, '');
const lively = (rate) => { const n = (parseInt(rate, 10) || 0) + 7; return `${n < 0 ? '' : '+'}${n}%`; };
// The pieces to make: [{ text, rate }]
const pieces = (speech, rate) => String(speech || '').split('|').map((t) => t.trim().replace(/^@\w+ /, '')).filter(Boolean)
  .map((t) => (t[0] === '~' ? { text: t.slice(1), rate: lively(rate) } : { text: t, rate }));
function topic(category, i) {
  const c = String(category || '').toLowerCase();
  // The closest match: "Sportspeople" has its own remarks, as well as "Sport".
  const k = Object.keys(LINES.topics).filter((x) => new RegExp(`\\b${x}`).test(c)).sort((a, b) => b.length - a.length || (a < b ? -1 : 1))[0];
  return k ? LINES.topics[k][i % LINES.topics[k].length] : '';
}
module.exports = { say, options, join, plain, pieces, topic };
