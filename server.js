// WHO SAID IT? Holiday confessions. No packages to install.
// Pages: /  guest form   /tv  TV screen   /host  line-up on the host's phone
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const HOST_CODE = process.env.HOST_CODE || '2512';
const MAX_PER_PERSON = 3, MAX_TOTAL = 500;

// Confessions live in memory. If the free server restarts, the TV page sends its copy back.
const boot = crypto.randomUUID();
let all = [];

const file = n => fs.readFileSync(path.join(__dirname, n), 'utf8');
const html = file('page.html');
const clean = (s, max) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const fail = m => { throw Object.assign(new Error(m), { user: true }); };
const list = () => ({ boot, items: all.sort((a, b) => a.r - b.r) });

const guest = {
  submitConfession(d) {
    const name = clean(d?.name, 30), q = clean(d?.q, 160), a = clean(d?.a, 240), dev = clean(d?.dev, 60);
    if (!name || !a || !dev) fail('Add your name and a confession first.');
    if (all.some(x => x.name.toLowerCase() === name.toLowerCase() && x.dev !== dev)) fail('That name is taken. Add your last initial.');
    const mine = all.filter(x => x.dev === dev).length;
    // The same confession sent twice (a double tap, or a retry on bad wifi) is saved once.
    if (all.some(x => x.dev === dev && x.q === q && x.a === a)) return { left: MAX_PER_PERSON - mine };
    if (mine >= MAX_PER_PERSON) fail('You have used all your confessions.');
    if (all.length >= MAX_TOTAL) fail('The confession box is full.');
    all.push({ id: crypto.randomUUID(), name, q, a, dev, r: Math.random(), off: false });
    return { left: MAX_PER_PERSON - mine - 1 };
  }
};
const host = {
  hostList: list,
  hostSkip(id, off) { const x = all.find(y => y.id === id); if (x) x.off = !!off; return list(); },
  hostSwap(one, two) {
    const a = all.find(x => x.id === one), b = all.find(x => x.id === two);
    if (a && b) [a.r, b.r] = [b.r, a.r];
    return list();
  },
  hostShuffle() { all.forEach(x => { x.r = Math.random(); }); return list(); },
  hostClear() { all = []; return list(); },
  hostRestore(items) {
    for (const x of Array.isArray(items) ? items.slice(0, MAX_TOTAL) : []) {
      if (!x || !x.id || all.some(y => y.id === x.id)) continue;
      all.push({ id: clean(x.id, 60), name: clean(x.name, 30), q: clean(x.q, 160), a: clean(x.a, 240), dev: clean(x.dev, 60), r: Number(x.r) || 0, off: !!x.off });
    }
    return list();
  }
};

async function rpc(body) {
  const [fn, ...args] = JSON.parse(body);
  if (Object.hasOwn(guest, fn)) return guest[fn](...args);
  if (!Object.hasOwn(host, fn)) fail('Unknown request.');
  const [code, ...rest] = args;
  if (String(code) !== HOST_CODE) { await new Promise(r => setTimeout(r, 1000)); fail('That code is not right.'); }
  return host[fn](...rest);
}

http.createServer((req, res) => {
  const send = (status, type, body) => {
    res.writeHead(status, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(body);
  };
  const url = req.url.split('?')[0].replace(/\/+$/, '') || '/';
  if (req.method === 'POST' && url === '/rpc') {
    let body = '', size = 0;
    req.setEncoding('utf8');
    req.on('data', d => { size += d.length; if (size > 1e6) req.destroy(); else body += d; });
    req.on('end', async () => {
      try { send(200, 'application/json', JSON.stringify({ v: await rpc(body) })); }
      catch (e) { send(400, 'application/json', JSON.stringify({ e: e.user ? e.message : 'Something went wrong. Try again.' })); }
    });
    return;
  }
  const page = { '/': 'join', '/tv': 'tv', '/host': 'host' }[url];
  if (page) return send(200, 'text/html', html.replace('__PAGE__', page));
  send(404, 'text/plain', 'Page not found');
}).listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('Who said it? is running'));
