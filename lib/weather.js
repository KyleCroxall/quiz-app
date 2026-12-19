// Current weather for the lobby, from Open-Meteo (free, no account). Only the town typed in Settings is sent.
const UA = { 'User-Agent': 'ChristmasQuiz/1.0 (family quiz app)' };
let place = '', where = null, now = null, timer = null, onChange = () => {};

// WMO weather codes -> an emoji and a few words.
function describe(code, day) {
  if (code === 0) return [day ? '☀️' : '🌙', 'Clear'];
  if (code <= 2) return [day ? '🌤️' : '☁️', code === 1 ? 'Mostly clear' : 'Partly cloudy'];
  if (code === 3) return ['☁️', 'Cloudy'];
  if (code === 45 || code === 48) return ['🌫️', 'Foggy'];
  if (code >= 51 && code <= 57) return ['🌦️', 'Drizzle'];
  if (code >= 61 && code <= 67) return ['🌧️', code >= 66 ? 'Freezing rain' : 'Rain'];
  if (code >= 71 && code <= 77) return ['❄️', 'Snow'];
  if (code >= 80 && code <= 82) return ['🌦️', 'Showers'];
  if (code === 85 || code === 86) return ['🌨️', 'Snow showers'];
  if (code >= 95) return ['⛈️', 'Thunderstorms'];
  return ['🌡️', ''];
}

async function getJson(url) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

async function refresh() {
  if (!place) { now = null; return onChange(); }
  try {
    if (!where || where.q !== place) {
      const g = await getJson('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=' + encodeURIComponent(place));
      const hit = g.results && g.results[0];
      if (!hit) { where = null; now = { error: `Couldn’t find “${place}”` }; return onChange(); }
      where = { q: place, lat: hit.latitude, lon: hit.longitude, name: hit.name };
    }
    const w = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${where.lat}&longitude=${where.lon}&current=temperature_2m,weather_code,is_day&timezone=auto`);
    const c = w.current || {};
    const [icon, text] = describe(c.weather_code, c.is_day !== 0);
    now = { place: where.name, temp: Math.round(c.temperature_2m), icon, text };
  } catch (e) {
    // keep showing the last reading if a refresh fails
  }
  onChange();
}

function setPlace(p) {
  p = String(p || '').trim();
  if (p === place && timer) return;
  place = p;
  clearInterval(timer);
  timer = setInterval(refresh, 15 * 60 * 1000);
  timer.unref?.();
  refresh();
}

module.exports = { init: (cb) => { onChange = cb; }, setPlace, current: () => now };
