import compression from 'compression';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { WebSocketServer } from 'ws';
import { Hub } from './hub';
import { loadSponsors } from './sponsors';
import { stats } from './stats';

const PORT = Number(process.env.PORT) || 3000;
const distDir = path.resolve(__dirname, '../../client/dist');
const sponsors = loadSponsors();
const hub = new Hub();

const app = express();
app.disable('x-powered-by');
app.use('/api', compression());
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use(express.json({ limit: '32kb' }));

app.get('/api/stats', (_req, res) => {
  res.json(stats.snapshot());
});

app.get('/api/leaderboard', (_req, res) => {
  res.json({
    active: stats.activeBoard(hub.onlineTokens()),
    daily: stats.dailyBoard(),
  });
});

app.get('/api/sponsors', (_req, res) => {
  res.json({ spots: sponsors });
});

app.get('/api/geo', (req, res) => {
  res.json({ country: countryFromRequest(req.header('cf-ipcountry'), req.header('accept-language')) });
});

app.post('/api/admin/stats/restore', (req, res) => {
  const key = process.env.ADMIN_KEY;
  if (!key) {
    res.status(404).json({ error: 'disabled' });
    return;
  }
  if (req.header('authorization') !== `Bearer ${key}`) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  res.json(stats.restore(req.body));
});

app.use(precompressed(distDir));
app.use(
  express.static(distDir, {
    index: false,
    setHeaders(res, filePath) {
      if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  }),
);

app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) {
    res.status(404).json({ error: 'not found' });
    return;
  }
  if (path.extname(req.path)) {
    res.status(404).end();
    return;
  }
  const indexFile = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexFile)) {
    res.status(503).type('text/plain').send('Fakeout client is not built. Run npm run build.');
    return;
  }
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(indexFile);
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws', perMessageDeflate: false, maxPayload: 4096 });
wss.on('connection', (ws) => hub.attach(ws));

server.listen(PORT, '0.0.0.0', () => {
  console.log(`fakeout listening on :${PORT}`);
});

function shutdown(): void {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

function countryFromRequest(cf: string | undefined, acceptLanguage: string | undefined): string | null {
  if (cf && /^[A-Za-z]{2}$/.test(cf)) {
    const code = cf.toUpperCase();
    if (code !== 'XX' && code !== 'T1') return code;
  }
  const header = acceptLanguage || '';
  const region = header.match(/[A-Za-z]{2}-([A-Za-z]{2})/);
  if (region) return region[1].toUpperCase();
  const lang = header.slice(0, 2).toLowerCase();
  const map: Record<string, string> = {
    en: 'US', pt: 'BR', ko: 'KR', ja: 'JP', zh: 'CN', es: 'ES', fr: 'FR', de: 'DE',
    hi: 'IN', ru: 'RU', ar: 'SA', it: 'IT', nl: 'NL', pl: 'PL', tr: 'TR', vi: 'VN',
    th: 'TH', id: 'ID', sv: 'SE',
  };
  return map[lang] ?? null;
}

function precompressed(root: string): express.RequestHandler {
  const base = path.resolve(root);
  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    let rel = req.path;
    try {
      rel = decodeURIComponent(req.path);
    } catch {
      next();
      return;
    }
    if (rel.includes('\0')) {
      next();
      return;
    }
    const filePath = path.normalize(path.join(base, rel));
    if (filePath !== base && !filePath.startsWith(base + path.sep)) {
      next();
      return;
    }
    if (!fs.existsSync(filePath)) {
      next();
      return;
    }
    const info = fs.statSync(filePath);
    if (!info.isFile()) {
      next();
      return;
    }
    const enc = String(req.headers['accept-encoding'] || '');
    let encoded: { ext: string; name: string } | null = null;
    if (enc.includes('br') && fs.existsSync(filePath + '.br')) encoded = { ext: '.br', name: 'br' };
    else if (enc.includes('gzip') && fs.existsSync(filePath + '.gz')) encoded = { ext: '.gz', name: 'gzip' };
    if (!encoded) {
      next();
      return;
    }
    res.setHeader('Content-Encoding', encoded.name);
    res.setHeader('Content-Type', contentType(filePath));
    res.setHeader('Vary', 'Accept-Encoding');
    if (filePath.includes(`${path.sep}assets${path.sep}`)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-cache');
    }
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath + encoded.ext);
    stream.on('error', () => {
      if (!res.headersSent) next();
      else res.end();
    });
    stream.pipe(res);
  };
}

function contentType(filePath: string): string {
  switch (path.extname(filePath)) {
    case '.js':
      return 'text/javascript; charset=utf-8';
    case '.css':
      return 'text/css; charset=utf-8';
    case '.html':
      return 'text/html; charset=utf-8';
    case '.svg':
      return 'image/svg+xml';
    case '.json':
      return 'application/json; charset=utf-8';
    case '.png':
      return 'image/png';
    case '.woff2':
      return 'font/woff2';
    case '.txt':
      return 'text/plain; charset=utf-8';
    case '.wasm':
      return 'application/wasm';
    default:
      return 'application/octet-stream';
  }
}
