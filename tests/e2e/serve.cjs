// A tiny server that behaves like GitHub Pages (under /<repo>/, 404.html for anything missing), and a browser.
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require('playwright-core');
const APP = path.resolve(__dirname, '../..');
const REPO = (fs.readFileSync(path.join(APP, '404.html'), 'utf8').match(/url=(\/[^"]*)"/) || [, '/app/'])[1];
const CHROME = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/opt/pw-browsers/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find(p => fs.existsSync(p));
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm', '.webp': 'image/webp', '.woff2': 'font/woff2' };
module.exports = async (args = []) => {
  if (!CHROME) { console.log('No Chrome found: set CHROME=/path/to/chrome'); process.exit(1); }
  const st = { hits: 0, swv: '' };   // swv: serve sw.js as a "new version"
  const srv = http.createServer((q, r) => {
    st.hits++; const u = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    const nf = () => { r.writeHead(404, { 'content-type': 'text/html' }); r.end(fs.readFileSync(path.join(APP, '404.html'))); };
    if (!u.startsWith(REPO)) return nf();
    let f = path.join(APP, u.slice(REPO.length) || 'index.html'); if (u.endsWith('/') && fs.existsSync(path.join(f, 'index.html'))) f = path.join(f, 'index.html'); if (!f.startsWith(APP) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return nf();
    let body = fs.readFileSync(f); if (u.endsWith('/sw.js') && st.swv) body = Buffer.from(body.toString().replace(/(const VERSION = [^;]*?)'([^']*)'/, `$1'$2-${st.swv}'`));
    r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); r.end(body);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  st.base = `http://127.0.0.1:${srv.address().port}${REPO}`; st.b = await chromium.launch({ executablePath: CHROME, headless: true, args }); st.repo = REPO;
  st.stop = async () => { await st.b.close(); srv.close(); };
  st.watch = p => { const e = []; p.on('pageerror', x => e.push(x.message + ' ' + String(x.stack).split('\n').slice(1, 5).map(l => l.trim().replace(/http.*\//, '')).join(' < '))); p.on('console', m => m.type() === 'error' && !/404 \(Not Found\)|ERR_FAILED/.test(m.text()) && e.push(m.text().slice(0, 200))); return e; };
  st.ready = p => p.waitForFunction(() => typeof loaded !== 'undefined' && loaded && document.querySelector('#view').children.length > 0, null, { timeout: 15000 });
  return st;
};
