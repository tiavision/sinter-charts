// Loads and updates the pages of the three apps in Chromium and prints the medians (and out/results.json).
//   node compare/measure.mjs [runs]   (0: the updates only)
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import { embed } from '@tiaforge-ui/sinter/server';

const HERE = import.meta.dirname, RUNS = Number(process.argv[2] ?? 9), OUT = join(HERE, 'out');
mkdirSync(OUT, { recursive: true });
const DATA = readFileSync(join(HERE, 'sinter/visits.json'), 'utf8');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };

/** dist behind gzip; with `data`, the server layer writes the API's response into the page */
async function serve(app, data) {
  const dir = join(HERE, app, data ? 'dist-embed' : 'dist');
  const layer = data && await embed({ dir, data: { visits: () => JSON.parse(DATA) } });
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    try {
      let body, type;
      if (path === '/api/visits') { body = DATA; type = 'application/json'; }
      else {
        const page = layer && path.endsWith('/') && await layer.fetch(new Request('http://localhost' + path));
        if (page) body = await page.text();
        else body = readFileSync(join(dir, path.endsWith('/') ? path + 'index.html' : path));
        type = TYPES[extname(path)] ?? TYPES['.html'];
      }
      res.writeHead(200, { 'content-type': type, 'content-encoding': 'gzip' }).end(gzipSync(body));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, r));
  return { url: `http://localhost:${server.address().port}`, close: () => server.close() };
}

const median = (xs) => xs.toSorted((a, b) => a - b)[Math.floor(xs.length / 2)];
const browser = await chromium.launch();

/** when both charts are first on screen: an SVG that is in a painted document, a canvas with a series on it (not only its axes) */
function watch() {
  const m = (window.__m = { drawn: 0, cls: 0, charts: 0 });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) m.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  const drawn = new Set(), context = CanvasRenderingContext2D.prototype;
  for (const [draw, style] of [['stroke', 'strokeStyle'], ['fill', 'fillStyle']]) {
    const original = context[draw];
    context[draw] = function (...a) { if (['#257de0', '#f47230'].includes(this[style])) drawn.add(this.canvas); return original.apply(this, a); };
  }
  requestAnimationFrame(function look() {
    if (document.querySelectorAll('.lines path[d^=M], .bar').length >= 14 || drawn.size === 2) requestAnimationFrame(() => { m.drawn = performance.now(); });
    else requestAnimationFrame(look);
  });
}

async function load(url, charts = true) {
  const context = await browser.newContext({ viewport: { width: 412, height: 900 } });
  const page = await context.newPage(), cdp = await context.newCDPSession(page);
  const bytes = { html: 0, js: 0, css: 0 }, types = new Map();
  cdp.on('Network.responseReceived', (e) => types.set(e.requestId, e.type));
  cdp.on('Network.loadingFinished', (e) => { const k = { Document: 'html', Script: 'js', Stylesheet: 'css' }[types.get(e.requestId)]; if (k) bytes[k] += e.encodedDataLength; });
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.addInitScript(watch);
  await page.goto(url);
  await page.waitForFunction((charts) => (charts ? window.__m.drawn > 0 : document.querySelector('main p')), charts, { timeout: 20_000 });
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ ...window.__m, fcp: performance.getEntriesByName('first-contentful-paint')[0].startTime }));
  await context.close();
  return { drawn: Math.max(r.drawn, r.fcp), fcp: r.fcp, cls: r.cls, ...bytes };
}

const results = { load: {}, update: {}, types: {} };
for (const [name, path, data] of [['static', '/static/', false], ['API', '/remote/', false], ['API, embedded by the server', '/remote/', true]]) {
  if (!RUNS) continue;
  let base = 0;
  if (path === '/remote/') { const s = await serve('base', data); base = (await load(s.url + path, false)).js; s.close(); }
  for (const app of ['sinter', 'uplot', 'chartjs']) {
    const s = await serve(app, data), runs = [];
    for (let i = 0; i < RUNS; i++) runs.push(await load(s.url + path));
    s.close();
    const r = Object.fromEntries(Object.keys(runs[0]).map((k) => [k, Math.round(median(runs.map((x) => x[k])) * 1000) / 1000]));
    // what the charts add to a page over the same data
    r.added = r.js - base;
    (results.load[name] ??= {})[app] = r;
    console.log(name.padEnd(28), app.padEnd(8), r);
  }
}

// a click that replaces every point. `main`: the main thread, until the frame that shows it is done. `cpu`: all of the
// browser's processes per update, drawing the pixels on other threads included. The charts take turns, in three rounds.
const cdp = await browser.newBrowserCDPSession();
const cpu = async () => (await cdp.send('SystemInfo.getProcessInfo')).processInfo.reduce((n, p) => n + p.cpuTime, 0) * 1000;
const charts = [['sinter', 'sinter', '/live/'], ['chartjs', 'chartjs', '/live/'], ['chartjs tuned', 'chartjs', '/tuned/'], ['uplot', 'uplot', '/live/']];
/** clicks the button `n` this often: ms on the main thread each, and CPU ms per click */
async function clicks(page, n, runs) {
  const run = (runs) => page.evaluate(async ({ n, runs }) => {
    const button = [...document.querySelectorAll('button')].find((b) => b.textContent === String(n)), out = [];
    for (let i = 0; i < runs; i++) {
      await new Promise((r) => setTimeout(r, 30));
      // from the start of a frame, so waiting for the next one is not counted
      await new Promise((r) => requestAnimationFrame(r));
      const c = new MessageChannel(), done = new Promise((r) => { c.port1.onmessage = r; });
      const t = performance.now();
      button.click();
      await Promise.resolve(); await Promise.resolve();
      c.port2.postMessage(0); await done;
      out.push(performance.now() - t);
    }
    return out;
  }, { n, runs });
  await run(3);
  const before = await cpu(), main = await run(runs);
  await page.waitForTimeout(100);
  return { main, cpu: ((await cpu()) - before) / runs };
}
const samples = { update: {}, types: {} };
const add = (table, row, name, r) => { const k = ((samples[table][row] ??= {})[name] ??= { main: [], cpu: [] }); k.main.push(...r.main); k.cpu.push(r.cpu); };
for (let round = 0; round < 3; round++) for (const [name, app, path] of charts) {
  const s = await serve(app, false), page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  await page.goto(s.url + path);
  await page.waitForTimeout(500);
  for (const n of [12, 100, 1000, 10000, 100000]) add('update', n, name, await clicks(page, n, n > 10000 ? 10 : 20));
  if (round === 0) await page.screenshot({ path: join(OUT, `${name.replace(' ', '-')}-10000.png`) });
  if (path === '/live/' && app !== 'uplot') {
    await page.goto(s.url + '/types/');
    for (const [kind, ...sizes] of [['bar', 100, 1000], ['area', 1000], ['pie', 8], ['scatter', 100, 1000, 10000]]) {
      await page.click(`text="${kind}"`);
      for (const n of sizes) add('types', `${kind} ${n}`, name, await clicks(page, n, 10));
      if (round === 0) await page.screenshot({ path: join(OUT, `${name}-${kind}.png`) });
    }
  }
  await page.close(); s.close();
}
for (const [table, rows] of Object.entries(samples)) for (const [row, by] of Object.entries(rows)) for (const [name, k] of Object.entries(by)) {
  const r = (results[table][row] ??= {})[name] = { main: Math.round(median(k.main) * 10) / 10, cpu: Math.round(median(k.cpu) * 10) / 10 };
  console.log(table, row.padEnd(14), name.padEnd(14), r);
}

for (const app of ['sinter', 'chartjs', 'uplot']) {
  const s = await serve(app, false);
  for (const [shot, o, path] of [['light', {}, '/static/'], ['dark', { colorScheme: 'dark' }, '/static/'], ['phone', { viewport: { width: 375, height: 800 } }, '/static/'], ['no-js', { javaScriptEnabled: false }, '/static/'], ['live', {}, '/live/']]) {
    const context = await browser.newContext({ viewport: { width: 800, height: 800 }, ...o }), page = await context.newPage();
    await page.goto(s.url + path);
    if (shot === 'light') await page.mouse.move(380, 180);
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(OUT, `${app}-${shot}.png`) });
    await context.close();
  }
  s.close();
}
writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 1));
await browser.close();
