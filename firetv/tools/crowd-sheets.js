// Paints the village crowd once and saves the strips in public/crowd, so a Fire TV only has to load them.
// Run it again after changing how anyone looks (village-cast.js, village-crowd.js, village-town.js, village-folk.js):
//   node firetv/tools/crowd-sheets.js [address of a running quiz]     (needs Chrome, and Node 22 or later)
const { spawn } = require('child_process'), http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const site = process.argv[2] || 'http://localhost:3000', out = path.join(__dirname, '../../public/crowd');
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && fs.existsSync(p));
const port = 9800 + Math.floor(Math.random() * 100), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'crowd-')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const get = (u) => new Promise((r, j) => http.get(u, (x) => { let b = ''; x.on('data', (d) => { b += d; }); x.on('end', () => r(JSON.parse(b))); }).on('error', j));
(async () => {
  const ch = spawn(chrome, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + prof, '--mute-audio', '--no-first-run', site + '/admin.html'], { stdio: 'ignore' });
  let tab; for (let i = 0; i < 40 && !tab; i++) { try { tab = (await get(`http://127.0.0.1:${port}/json`)).find((x) => x.type === 'page'); } catch {} await wait(250); }
  await wait(4000); // (the page has to have opened, even on a busy computer)
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  const page = await new Promise((r) => {
    ws.onmessage = (m) => { m = JSON.parse(m.data); if (m.id === 1) r(m.result); };
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { awaitPromise: true, returnByValue: true, expression: `(async () => {
      for (const f of ['village-folk', 'village-town', 'village-cast', 'village-crowd']) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '${site}/js/' + f + '.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
      await Crowd.init({}, { tv: false }); const all = {};
      await Crowd.paintSheets((name, meta, cv) => { all[name] = { ...meta, data: cv.toDataURL('image/webp', .84) }; });
      return all;
    })()` } }));
  });
  ch.kill();
  if (page.exceptionDetails) throw new Error(page.exceptionDetails.exception.description);
  fs.mkdirSync(out, { recursive: true });
  let size = 0; const list = {};
  for (const [name, { data, ...m }] of Object.entries(page.result.value)) {
    m.f = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.webp'; m.x = +m.x.toFixed(2); m.y = +m.y.toFixed(2);
    for (const l of Object.values(m.loops)) { l.v = +l.v.toFixed(2); l.dur = +l.dur.toFixed(1); }
    const b = Buffer.from(data.split(',')[1], 'base64'); size += b.length; fs.writeFileSync(path.join(out, m.f), b); list[name] = m;
  }
  fs.writeFileSync(path.join(out, 'sheets.json'), JSON.stringify(list));
  console.log(`${Object.keys(list).length} strips, ${(size / 1024).toFixed(0)} KB, in ${out}`);
  await wait(500); try { fs.rmSync(prof, { recursive: true, force: true }); } catch {} process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
