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
  { id: 'en-IE-ConnorNeural', label: 'Connor – Irish male' },
  { id: 'en-IE-EmilyNeural', label: 'Emily – Irish female' },
  { id: 'en-US-AndrewMultilingualNeural', label: 'Andrew – American male (very natural)' },
  { id: 'en-US-AvaMultilingualNeural', label: 'Ava – American female (very natural)' },
  { id: 'en-US-EmmaMultilingualNeural', label: 'Emma – American female (cheerful)' },
  { id: 'en-US-BrianMultilingualNeural', label: 'Brian – American male (relaxed)' },
  { id: 'en-AU-WilliamNeural', label: 'William – Australian male' },
  { id: 'en-AU-NatashaNeural', label: 'Natasha – Australian female' },
];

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
  return crypto.createHash('sha1').update(`${voice}|${rate}|${text}`).digest('hex').slice(0, 32);
}

function synthOnce(text, voice, rate) {
  return new Promise(async (resolve, reject) => {
    const tts = new MsEdgeTTS();
    let done = false;
    const finish = (err, buf) => {
      if (done) return;
      done = true;
      try { tts.close(); } catch (_) {}
      err ? reject(err) : resolve(buf);
    };
    const timer = setTimeout(() => finish(new Error('TTS timed out')), 20000);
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
  if (inflight.has(key)) return inflight.get(key);
  const p = (async () => {
    let lastErr;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const buf = await synthOnce(text, voice, rate);
        if (!buf || buf.length < 400) throw new Error('Empty audio');
        fs.writeFileSync(file, buf);
        return file;
      } catch (e) {
        lastErr = e;
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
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
  const featured = FEATURED.filter((v) => !all.length || available.has(v.id));
  const others = all
    .filter((v) => v.Locale.startsWith('en-') && !FEATURED.some((f) => f.id === v.ShortName))
    .map((v) => ({ id: v.ShortName, label: `${v.ShortName.replace(/Neural$/, '').split('-').pop()} – ${v.Locale} ${v.Gender.toLowerCase()}` }));
  voiceCache = { featured, others };
  return voiceCache;
}

module.exports = { getSpeechFile, prefetch, listVoices };
