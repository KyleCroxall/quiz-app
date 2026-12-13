// Shares the built Fire TV app over the home Wi-Fi so the Fire TV's Downloader app can fetch it.
//   node firetv/serve-apk.js        then type the address it prints into Downloader on the Fire TV.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PORT = Number(process.argv[2]) || 8080;
const dist = path.join(__dirname, 'dist');
const apks = fs.existsSync(dist) ? fs.readdirSync(dist).filter((f) => f.endsWith('.apk')).sort() : [];
if (!apks.length) {
  console.log('No app built yet. Run firetv\\build.ps1 first.');
  process.exit(1);
}
const latest = apks[apks.length - 1];

const ip = Object.entries(os.networkInterfaces())
  .flatMap(([name, list]) => (list || []).map((a) => ({ name, ...a })))
  .filter((a) => a.family === 'IPv4' && !a.internal && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))
  .sort((a, b) => /wi-?fi|wlan|wireless/i.test(b.name) - /wi-?fi|wlan|wireless/i.test(a.name))[0]?.address || 'localhost';

http.createServer((req, res) => {
  console.log(`  ${new Date().toLocaleTimeString()}  ${req.socket.remoteAddress}  ${req.url}`);
  if (req.url === '/' || req.url === '/quiz.apk' || req.url === '/' + latest) {
    const file = path.join(dist, latest);
    res.writeHead(200, {
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Length': fs.statSync(file).size,
      'Content-Disposition': `attachment; filename="${latest}"`,
    });
    fs.createReadStream(file).pipe(res);
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
}).listen(PORT, '0.0.0.0', () => {
  console.log(`\n  🎄 Sharing ${latest}\n`);
  console.log(`  In Downloader on the Fire TV, type:   http://${ip}:${PORT}/quiz.apk\n`);
  console.log('  (If Windows asks about the firewall, allow it on Private networks.) Press Ctrl+C when it has installed.\n');
});
