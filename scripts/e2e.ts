import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocket } from 'ws';
import { beats, isFakeout, judge } from '../server/src/rules';

const PORT = 4173;
const BASE = `http://127.0.0.1:${PORT}`;

function assert(cond: unknown, message: string): asserts cond {
  if (!cond) throw new Error(message);
}

function rules(): void {
  assert(judge('strike', 'steal') === 'a', 'strike beats steal');
  assert(judge('steal', 'shield') === 'a', 'steal beats shield');
  assert(judge('shield', 'strike') === 'a', 'shield beats strike');
  assert(judge('strike', 'strike') === 'clash', 'mirror is clash');
  assert(beats('steal', 'shield'), 'beats helper');
  assert(isFakeout('strike', 'steal', true, true), 'fakeout counts');
  assert(!isFakeout('strike', 'strike', true, true), 'switching back is not a fakeout');
  assert(!isFakeout('strike', 'steal', true, false), 'a losing switch is not a fakeout');
  assert(!isFakeout(null, 'steal', true, true), 'no telegraph is not a fakeout');
}

interface Sock {
  ws: WebSocket;
  messages: Record<string, unknown>[];
  waitFor(pred: (msg: Record<string, unknown>) => boolean, ms?: number): Promise<Record<string, unknown>>;
  send(msg: object): void;
  close(): void;
}

function connect(name: string, streak = 0): Promise<Sock> {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  const messages: Record<string, unknown>[] = [];
  const pending: { pred: (msg: Record<string, unknown>) => boolean; resolve: (msg: Record<string, unknown>) => void; timer: NodeJS.Timeout }[] = [];
  const sock: Sock = {
    ws,
    messages,
    send(msg) { ws.send(JSON.stringify(msg)); },
    close() { ws.close(); },
    waitFor(pred, ms = 12000) {
      const existing = messages.find(pred);
      if (existing) return Promise.resolve(existing);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`timeout waiting for message; have ${messages.map((m) => m.t).join(',')}`)), ms);
        pending.push({ pred, resolve, timer });
      });
    },
  };
  ws.on('message', (data) => {
    const msg = JSON.parse(data.toString()) as Record<string, unknown>;
    messages.push(msg);
    for (let i = pending.length - 1; i >= 0; i -= 1) {
      if (pending[i].pred(msg)) {
        clearTimeout(pending[i].timer);
        pending[i].resolve(msg);
        pending.splice(i, 1);
      }
    }
  });
  return new Promise((resolve, reject) => {
    ws.on('open', () => {
      sock.send({ t: 'hello', name, flag: 'BR', tok: randomUUID(), streak, best: streak, slain: 0 });
      resolve(sock);
    });
    ws.on('error', reject);
  });
}

function request(method: string, urlPath: string, headers: Record<string, string> = {}, body?: string): Promise<{ status: number; headers: http.IncomingHttpHeaders; text: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port: PORT, path: urlPath, method, headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(chunk as Buffer));
      res.on('end', () => resolve({ status: res.statusCode || 0, headers: res.headers, text: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function httpChecks(): Promise<void> {
  const paths = ['/', '/stats', '/about', '/privacy', '/terms', '/api/stats', '/api/leaderboard', '/api/sponsors', '/api/geo'];
  for (const urlPath of paths) {
    const res = await request('GET', urlPath);
    assert(res.status === 200, `${urlPath} returned ${res.status}`);
  }
  const stats = JSON.parse((await request('GET', '/api/stats')).text) as Record<string, unknown>;
  for (const key of ['online', 'peakOnline', 'activeMatches', 'totalDuels', 'totalRounds', 'totalFakeouts', 'biggestStreak', 'dau', 'visits', 'startedAt']) {
    assert(key in stats, `stats missing ${key}`);
  }
  const sponsors = JSON.parse((await request('GET', '/api/sponsors')).text) as { spots: { id: string; href: string }[] };
  assert(sponsors.spots.length === 4, 'four sponsor spots');
  for (const spot of sponsors.spots) assert(spot.href.startsWith('https://tally.so/r/rDlJ9p'), `sponsor href ${spot.href}`);

  const denied = await request('POST', '/api/admin/stats/restore', { 'content-type': 'application/json' }, '{"totalDuels":5}');
  assert(denied.status === 401, `admin without key should be 401, got ${denied.status}`);
  const restored = await request(
    'POST',
    '/api/admin/stats/restore',
    { 'content-type': 'application/json', authorization: 'Bearer test-admin' },
    '{"totalDuels":40,"totalRounds":80,"visits":7}',
  );
  assert(restored.status === 200, `restore failed ${restored.status}`);
  const body = JSON.parse(restored.text) as { totalDuels: number; totalRounds: number };
  assert(body.totalDuels >= 40 && body.totalRounds >= 80, 'restore did not apply');

  const asset = fs.readdirSync(path.resolve('client/dist/assets')).find((file) => file.endsWith('.js') && !file.endsWith('.js.gz') && !file.endsWith('.js.br'));
  assert(asset, 'built js asset missing');
  const encoded = await request('GET', `/assets/${asset}`, { 'accept-encoding': 'br' });
  assert(encoded.status === 200, 'asset status');
  assert(encoded.headers['content-encoding'] === 'br', `expected br, got ${encoded.headers['content-encoding']}`);
  assert(String(encoded.headers['cache-control'] || '').includes('immutable'), 'hashed asset is not immutable');
  assert(String(encoded.headers['cache-control'] || '').includes('31536000'), 'hashed asset cache is not 1 year');
}

async function blindFakeout(): Promise<void> {
  const alpha = await connect('BlindAlpha');
  const beta = await connect('BlindBeta');
  await alpha.waitFor((m) => m.t === 'welcome');
  await beta.waitFor((m) => m.t === 'welcome');
  alpha.send({ t: 'queue' });
  beta.send({ t: 'queue' });
  const started = Date.now();
  await alpha.waitFor((m) => m.t === 'round');
  await beta.waitFor((m) => m.t === 'round');
  alpha.send({ t: 'hover', c: 'strike' });
  beta.send({ t: 'hover', c: 'shield' });
  const seen = await beta.waitFor((m) => m.t === 'opp' && m.c === 'strike');
  assert(seen.c === 'strike', 'telegraph missing');
  const blind = await alpha.waitFor((m) => m.t === 'blind', 10000);
  const elapsed = Date.now() - started;
  assert(elapsed > 6200 && elapsed < 8200, `blind at ${elapsed}ms`);
  assert(blind.t === 'blind', 'blind message');
  const before = beta.messages.length;
  alpha.send({ t: 'hover', c: 'steal' });
  await new Promise((r) => setTimeout(r, 250));
  const leaked = beta.messages.slice(before).some((m) => m.t === 'opp' && m.c === 'steal');
  assert(!leaked, 'blind window leaked the snap switch');
  const reveal = await alpha.waitFor((m) => m.t === 'reveal', 4000);
  assert(reveal.result === 'win', `expected fakeout win, got ${String(reveal.result)}`);
  assert(reveal.fake === true, 'winning blind switch should count as a fakeout');
  assert(reveal.you === 'steal' && reveal.opp === 'shield', 'reveal cards');
  alpha.close();
  beta.close();
}

async function bestOfThree(): Promise<void> {
  const alpha = await connect('StreakAlpha', 0);
  const beta = await connect('StreakBeta', 5);
  await alpha.waitFor((m) => m.t === 'welcome');
  await beta.waitFor((m) => m.t === 'welcome');
  const drive = (sock: Sock, card: string) => {
    const arm = () => {
      sock.send({ t: 'hover', c: card });
      sock.send({ t: 'lock' });
    };
    sock.ws.on('message', (data) => {
      const msg = JSON.parse(data.toString()) as { t?: string };
      if (msg.t === 'round') setTimeout(arm, 30);
    });
  };
  drive(alpha, 'strike');
  drive(beta, 'steal');
  alpha.send({ t: 'queue' });
  beta.send({ t: 'queue' });
  const snap = await alpha.waitFor((m) => m.t === 'snap');
  assert(snap.ms === 500, 'early double lock should snap to 0.5s');
  const end = await alpha.waitFor((m) => m.t === 'end', 20000);
  assert(end.win === true, 'alpha should win the duel');
  assert(end.ys === 2 && end.os === 0, `score ${String(end.ys)}-${String(end.os)}`);
  assert(end.streak === 1, `streak ${String(end.streak)}`);
  assert(end.shattered === 5, `expected shatter 5, got ${String(end.shattered)}`);
  const betaEnd = await beta.waitFor((m) => m.t === 'end');
  assert(betaEnd.win === false && betaEnd.streak === 0, `loser streak should reset, got ${JSON.stringify(betaEnd)}`);
  alpha.send({ t: 'rematch' });
  beta.send({ t: 'rematch' });
  const second = await alpha.waitFor((m) => m.t === 'end' && m !== end, 20000);
  assert(second.streak === 2, `rematch streak ${String(second.streak)}`);
  const board = JSON.parse((await request('GET', '/api/leaderboard')).text) as { active: { handle: string; streak: number; slain: number }[] };
  const row = board.active.find((item) => item.handle === 'StreakAlpha');
  assert(row && row.streak === 2 && row.slain >= 5, 'leaderboard missing the live streak');
  const stats = JSON.parse((await request('GET', '/api/stats')).text) as { totalFakeouts: number; biggestStreak: number };
  assert(stats.totalFakeouts >= 1, 'fakeout counter');
  assert(stats.biggestStreak >= 2, 'biggest streak');
  alpha.close();
  beta.close();
}

async function botFallback(): Promise<void> {
  const solo = await connect('SoloQueue');
  await solo.waitFor((m) => m.t === 'welcome');
  const queuedAt = Date.now();
  solo.send({ t: 'queue' });
  const round = await solo.waitFor((m) => m.t === 'round', 5000);
  const waited = Date.now() - queuedAt;
  assert(waited >= 2000 && waited < 4500, `bot arrived at ${waited}ms`);
  const opp = round.opp as { name?: string };
  assert(opp?.name && opp.name !== 'SoloQueue', 'bot should have a name');
  const hover = await solo.waitFor((m) => m.t === 'opp', 3000);
  assert(hover.c === 'strike' || hover.c === 'steal' || hover.c === 'shield', 'bot telegraph');
  solo.close();
}

function startServer(): Promise<ChildProcess> {
  const child = spawn('node', ['server/dist/index.js'], {
    env: { ...process.env, PORT: String(PORT), ADMIN_KEY: 'test-admin' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start')), 10000);
    const onData = (buf: Buffer) => {
      const text = buf.toString();
      if (text.includes('listening')) {
        clearTimeout(timer);
        resolve(child);
      }
    };
    child.stdout?.on('data', onData);
    child.stderr?.on('data', onData);
    child.on('exit', (code) => reject(new Error(`server exited ${code}`)));
  });
}

async function uiCheck(): Promise<void> {
  const playwright = await import('playwright').catch(() => null);
  if (!playwright) {
    console.log('playwright package missing, skipped browser check');
    return;
  }
  const browser = await playwright.chromium.launch({ headless: true }).catch((error: Error) => {
    console.log(`chromium unavailable (${error.message}), skipped browser check`);
    return null;
  });
  if (!browser) return;
  const errors: string[] = [];
  try {
    const pages = ['/', '/stats', '/about', '/privacy', '/terms'];
    const viewports = [
      { width: 1280, height: 680 },
      { width: 390, height: 844 },
      { width: 390, height: 560 },
    ];
    for (const viewport of viewports) {
      const context = await browser.newContext({ viewport });
      const page = await context.newPage();
      page.on('pageerror', (err) => errors.push(`${viewport.width}x${viewport.height} ${err.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`${viewport.width}x${viewport.height} console ${msg.text()}`);
      });
      for (const urlPath of pages) {
        await page.goto(BASE + urlPath, { waitUntil: 'networkidle' });
        await page.waitForSelector('[data-page]');
        const layout = await page.evaluate(collectLayout);
        if (layout.overflow) errors.push(`${urlPath} ${viewport.width}x${viewport.height} horizontal overflow ${layout.scrollWidth}>${layout.clientWidth}`);
        for (const hit of layout.overlaps) errors.push(`${urlPath} ${viewport.width}x${viewport.height} overlap ${hit}`);
      }
      if (viewport.width === 1280) {
        const sponsors = await page.goto(BASE + '/', { waitUntil: 'networkidle' }).then(() => page.$$eval('a[data-sponsor]', (els) => els
          .filter((el) => el.getBoundingClientRect().width > 0)
          .map((el) => ({ href: el.getAttribute('href'), target: el.getAttribute('target'), rel: el.getAttribute('rel') }))));
        if (sponsors.length < 3) errors.push(`expected 3 visible sponsors, saw ${sponsors.length}`);
        for (const link of sponsors) {
          if (!link.href?.startsWith('https://tally.so/r/rDlJ9p')) errors.push(`bad sponsor href ${link.href}`);
          if (link.target !== '_blank') errors.push('sponsor target');
          if (link.rel !== 'noopener noreferrer') errors.push(`sponsor rel ${link.rel}`);
        }
      }
      await context.close();
    }

    const contextA = await browser.newContext({ viewport: { width: 1280, height: 680 } });
    const contextB = await browser.newContext({ viewport: { width: 1280, height: 680 } });
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    for (const page of [pageA, pageB]) {
      page.on('pageerror', (err) => errors.push(`duel ${err.message}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(`duel console ${msg.text()}`);
      });
      await page.goto(BASE + '/', { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-connected="1"]');
    }
    await Promise.all([pageA.click('[data-ui="play"]'), pageB.click('[data-ui="play"]')]);
    await pageA.waitForSelector('[data-page="duel"]', { timeout: 8000 });
    await pageB.waitForSelector('[data-page="duel"]', { timeout: 8000 });
    await pageA.click('[data-ui="you-strike"]');
    await pageB.click('[data-ui="you-steal"]');
    await pageA.waitForSelector('[data-ui="opp-steal"][data-state="lit"]', { timeout: 4000 });
    await pageA.waitForSelector('[data-ui="you-strike"][aria-pressed="true"]');
    for (const viewport of viewports) {
      await pageA.setViewportSize(viewport);
      const layout = await pageA.evaluate(collectLayout);
      if (layout.overflow) errors.push(`duel ${viewport.width}x${viewport.height} horizontal overflow`);
      for (const hit of layout.overlaps) errors.push(`duel ${viewport.width}x${viewport.height} overlap ${hit}`);
      const sponsors = await pageA.$$eval('a[data-sponsor]', (els) => els.filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }).length);
      if (sponsors !== 0) errors.push(`duel showed ${sponsors} sponsor links`);
    }
    await pageA.setViewportSize({ width: 1280, height: 680 });
    await pageA.waitForSelector('[data-blind="1"]', { timeout: 10000 });
    const shrouded = await pageA.$$eval('[data-ui="opp-strike"], [data-ui="opp-steal"], [data-ui="opp-shield"]', (els) => els.length === 3 && els.every((el) => el.getAttribute('data-state') === 'shrouded'));
    if (!shrouded) errors.push('blind window did not shroud opponent cards');
    if (await pageA.locator('[data-ui="lock"]').isEnabled()) await pageA.click('[data-ui="lock"]');
    if (await pageB.locator('[data-ui="lock"]').isEnabled()) await pageB.click('[data-ui="lock"]');

    const finish = async (page: import('playwright').Page, card: string) => {
      const deadline = Date.now() + 25000;
      while (Date.now() < deadline) {
        if ((await page.getAttribute('[data-view]', 'data-view')) === 'result') return;
        if (await page.locator('[data-page="duel"]').count()) {
          const pressed = await page.locator(`[data-ui="${card}"]`).getAttribute('aria-pressed').catch(() => null);
          if (pressed !== 'true') await page.click(`[data-ui="${card}"]`).catch(() => undefined);
          if (await page.locator('[data-ui="lock"]').isEnabled().catch(() => false)) {
            await page.click('[data-ui="lock"]').catch(() => undefined);
          }
        }
        await page.waitForTimeout(200);
      }
    };
    await Promise.all([finish(pageA, 'you-strike'), finish(pageB, 'you-steal')]);
    await pageA.waitForSelector('[data-page="result"]', { timeout: 20000 });
    const card = await pageA.$eval('[data-ui="share-card"]', (el) => {
      const canvas = el as HTMLCanvasElement;
      return { width: canvas.width, height: canvas.height, url: canvas.toDataURL('image/png') };
    });
    if (card.width !== 1200 || card.height !== 675) errors.push(`canvas ${card.width}x${card.height}`);
    if (!card.url.startsWith('data:image/png') || card.url.length < 5000) errors.push('png card too small');
    const streak = await pageA.getAttribute('[data-result-streak]', 'data-result-streak');
    const outcome = await pageA.locator('[data-page="result"]').evaluate((el) => el.getAttribute('data-win') + ' forfeit=' + el.getAttribute('data-forfeit') + ' ' + el.getAttribute('data-ys') + '-' + el.getAttribute('data-os') + ' streak=' + el.getAttribute('data-result-streak'));
    if (streak !== '1' && streak !== '2') errors.push(`unexpected streak ${streak} (${outcome})`);
    for (const viewport of viewports) {
      await pageA.setViewportSize(viewport);
      const layout = await pageA.evaluate(collectLayout);
      if (layout.overflow) errors.push(`result ${viewport.width}x${viewport.height} horizontal overflow`);
      for (const hit of layout.overlaps) errors.push(`result ${viewport.width}x${viewport.height} overlap ${hit}`);
    }
    await contextA.close();
    await contextB.close();
  } finally {
    await browser.close();
  }
  if (errors.length) throw new Error(errors.join('\n'));
  console.log('browser check passed');
}

function collectLayout(): { overflow: boolean; scrollWidth: number; clientWidth: number; overlaps: string[] } {
  const nodes = [...document.querySelectorAll<HTMLElement>('[data-ui]')].filter((el) => {
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = el.getBoundingClientRect();
    return rect.width >= 2 && rect.height >= 2;
  });
  const overlaps: string[] = [];
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i];
      const b = nodes[j];
      if (a.contains(b) || b.contains(a)) continue;
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      const overlapX = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const overlapY = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (overlapX > 2 && overlapY > 2) {
        overlaps.push(`${a.getAttribute('data-ui')} × ${b.getAttribute('data-ui')} (${Math.round(overlapX)}×${Math.round(overlapY)})`);
      }
    }
  }
  return {
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    overlaps,
  };
}

async function main(): Promise<void> {
  rules();
  console.log('rules ok');
  const server = await startServer();
  try {
    await httpChecks();
    console.log('http ok');
    await blindFakeout();
    console.log('blind fakeout ok');
    await bestOfThree();
    console.log('best of 3 ok');
    await botFallback();
    console.log('bot ok');
    await uiCheck();
    console.log('e2e ok');
  } finally {
    server.kill('SIGTERM');
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
