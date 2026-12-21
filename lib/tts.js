// Neural text-to-speech using Microsoft Edge's online neural voices (free, very natural).
// Audio is cached on disk so each line is only ever generated once.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');

const CACHE_DIR = path.join(__dirname, '..', 'data', 'tts-cache');
fs.mkdirSync(CACHE_DIR, { recursive: true });

// Hand-picked voices that sound the most natural for a quiz host.
const FEATURED = [
  { id: 'en-GB-RyanNeural', label: 'Ryan – British male (warm, quiz-host)' },
  { id: 'en-GB-SoniaNeural', label: 'Sonia – British female (clear, friendly)' },
  { id: 'en-GB-ThomasNeural', label: 'Thomas – British male (calm)' },
  { id: 'en-GB-LibbyNeural', label: 'Libby – British female (bright)' },
  { id: 'en-GB-MaisieNeural', label: 'Maisie – British girl' },
  { id: 'en-GB-OliverNeural', label: 'Oliver – British male' },
  { id: 'en-GB-HollieNeural', label: 'Hollie – British female' },
  { id: 'en-IE-ConnorNeural', label: 'Connor – Irish male' },
  { id: 'en-IE-EmilyNeural', label: 'Emily – Irish female' },
  { id: 'en-US-AndrewMultilingualNeural', label: 'Andrew – American male (very natural)' },
  { id: 'en-US-AvaMultilingualNeural', label: 'Ava – American female (very natural)' },
  { id: 'en-US-EmmaMultilingualNeural', label: 'Emma – American female (cheerful)' },
  { id: 'en-US-BrianMultilingualNeural', label: 'Brian – American male (relaxed)' },
  { id: 'en-AU-WilliamNeural', label: 'William – Australian male' },
  { id: 'en-AU-NatashaNeural', label: 'Natasha – Australian female' },
];

const STAND_IN = 'en-GB-OliverNeural';

const standIns = new Map(); // lines the stand-in had to read, until the next restart (never saved as the chosen voice's)
const inflight = new Map();

function escapeXml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// "[pause]" in text becomes a natural pause (the free endpoint rejects SSML <break>).
function toSsmlBody(text) {
  return escapeXml(text.replace(/\s*\[pause\]\s*/g, ' ... '));
}

function cacheKey(text, voice, rate) {
  return crypto.createHash('sha1').update(`trimmed|${voice}|${rate}|${text}`).digest('hex').slice(0, 32);
}

// Recordings end with 0.3 to 1.3 seconds of silence, depending on the voice and the length. This leaves about 0.1, so the pieces of a
// speech follow on evenly. Every frame of the mp3 is 288 bytes (24 ms), with how loud it is in its header, so there's no need to decode it.
// The end of the last word is the last place with three frames in a row above a whisper. (Tts.java does exactly the same.)
const FRAME = 288, WHISPER = 130, KEEP = 4;
function trimEnd(mp3) {
  if (mp3.length % FRAME) return mp3;
  const n = mp3.length / FRAME;
  let run = 0;
  for (let i = n - 1; i >= 0; i--) {
    const o = i * FRAME;
    if (mp3[o] !== 0xff || mp3[o + 1] !== 0xf3) return mp3; // not the format we asked for: leave it alone
    const empty = !(mp3[o + 5] & 0x7f) && !(mp3[o + 6] >> 3), gain = ((mp3[o + 7] & 3) << 6) | (mp3[o + 8] >> 2);
    run = !empty && gain >= WHISPER ? run + 1 : 0;
    if (run === 3) return mp3.subarray(0, Math.min(n, i + 3 + KEEP) * FRAME);
  }
  return mp3;
}

function synthOnce(text, voice, rate) {
  return new Promise(async (resolve, reject) => {
    const tts = new MsEdgeTTS({ connectionTimeoutMs: 2500 }); // it normally connects in half a second; when it hangs, trying again is quicker
    let done = false;
    const finish = (err, buf) => {
      if (done) return;
      done = true;
      try { tts.close(); } catch (_) {}
      err ? reject(err) : resolve(buf);
    };
    const timer = setTimeout(() => finish(new Error('TTS timed out')), 10000);
    try {
      await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
      const { audioStream } = tts.toStream(toSsmlBody(text), { rate });
      const chunks = [];
      audioStream.on('data', (c) => chunks.push(c));
      audioStream.on('end', () => { clearTimeout(timer); finish(null, Buffer.concat(chunks)); });
      audioStream.on('error', (e) => { clearTimeout(timer); finish(e); });
    } catch (e) {
      clearTimeout(timer);
      finish(e);
    }
  });
}

// Returns the path to a cached mp3 for this text, generating it if needed.
function getSpeechFile(text, voice = 'en-GB-RyanNeural', rate = '+0%') {
  text = String(text || '').trim().slice(0, 2000);
  if (!text) return Promise.reject(new Error('No text'));
  const key = cacheKey(text, voice, rate);
  const file = path.join(CACHE_DIR, key + '.mp3');
  if (fs.existsSync(file)) return Promise.resolve(file);
  if (standIns.has(key)) return Promise.resolve(standIns.get(key));
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    let lastErr;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        // Last try: a stand-in voice, in case the chosen one has been withdrawn.
        const buf = trimEnd(await synthOnce(text, attempt < 2 ? voice : STAND_IN, rate));
        if (!buf || buf.length < 400) throw new Error('Empty audio');
        if (attempt < 2) { fs.writeFileSync(file, buf); return file; }
        const other = path.join(CACHE_DIR, cacheKey(text, STAND_IN, rate) + '.mp3');
        fs.writeFileSync(other, buf);
        standIns.set(key, other);
        return other;
      } catch (e) {
        lastErr = e;
        if (attempt < 2) await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
    throw lastErr;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

// Warm the cache in the background (errors ignored).
function prefetch(text, voice, rate) {
  getSpeechFile(text, voice, rate).catch(() => {});
}

let voiceCache = null;
async function listVoices() {
  if (voiceCache) return voiceCache;
  let all = [];
  try {
    all = await new MsEdgeTTS().getVoices();
  } catch (_) {}
  const available = new Set(all.map((v) => v.ShortName));
  // Some voices (Ryan and Sonia included) still work but are no longer in Microsoft's list, so the British ones always stay.
  const featured = FEATURED.filter((v) => !all.length || available.has(v.id) || v.id.startsWith('en-GB'));
  const others = all
    .filter((v) => v.Locale.startsWith('en-') && !FEATURED.some((f) => f.id === v.ShortName))
    .map((v) => ({ id: v.ShortName, label: `${v.ShortName.replace(/Neural$/, '').split('-').pop()} – ${v.Locale} ${v.Gender.toLowerCase()}` }));
  voiceCache = { featured, others };
  return voiceCache;
}

module.exports = { getSpeechFile, prefetch, listVoices, trimEnd };
