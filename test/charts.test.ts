// What the build makes of the fixture page, and the layout's edge cases.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import * as playwright from 'playwright';
import { expect, test } from 'vitest';
import { build } from 'vite';
import sinter from '@tiaforge-ui/sinter/vite';
import { dateFormat, timeOf, timeTicks } from '../sinter/time.js';
import type { Format } from '../sinter/sinter.types.js';
import { area, bar, doughnut, line, pie, scatter, spark } from '../sinter/plot.js';

/** BROWSER=firefox or webkit runs the same tests in Firefox's or Safari's engine */
const ENGINE = (process.env.BROWSER || 'chromium') as 'chromium' | 'firefox' | 'webkit';
interface Box { y: number; height: number }
const PKG = resolve(import.meta.dirname, '..');

/** builds an app of its own with these pages: its modules in src/, and the package linked, as a workspace has it */
async function app(pages: Record<string, string>, run: (dist: string, files: string[]) => Promise<void> | void) {
  const root = mkdtempSync(join(tmpdir(), 'sinter-charts-'));
  try {
    for (const f of ['visits', 'browsers', 'pages', 'builds', 'sales']) cpSync(join(PKG, `fixtures/${f}.json`), join(root, f + '.json'));
    for (const f of ['sinter.helpers.ts', 'sinter.types.ts']) cpSync(join(PKG, 'fixtures', f), join(root, 'src', f));
    for (const [f, html] of Object.entries(pages)) writeFileSync(join(root, f), html);
    mkdirSync(join(root, 'node_modules/@tiaforge-ui'), { recursive: true });
    symlinkSync(PKG, join(root, 'node_modules/@tiaforge-ui/sinter-charts'), 'dir');
    symlinkSync(join(PKG, 'node_modules/@tiaforge-ui/sinter'), join(root, 'node_modules/@tiaforge-ui/sinter'), 'dir');
    await build({ root, configFile: false, logLevel: 'silent', plugins: [sinter({ libraries: ['@tiaforge-ui/sinter-charts'] })] });
    await run(join(root, 'dist'), readdirSync(join(root, 'dist'), { recursive: true }) as string[]);
  } finally { rmSync(root, { recursive: true, force: true }); }
}

/** the built app and an API with the fixtures' rows, in a browser */
async function serve(dist: string) {
  const server = createServer((q, r) => {
    const f = q.url === '/' ? '/index.html' : q.url!, api = f.startsWith('/api/');
    try { r.writeHead(200, { 'content-type': api ? 'application/json' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html' }).end(readFileSync(api ? join(PKG, 'fixtures', f.slice(5) + '.json') : join(dist, f))); } catch { r.end(); }
  });
  await new Promise<void>((r) => server.listen(0, r));
  const browser = await playwright[ENGINE].launch();
  return {
    async page(options: playwright.BrowserContextOptions = {}) {
      const page = await browser.newPage({ viewport: { width: 1250, height: 2600 }, ...options });
      await page.goto(`http://localhost:${(server.address() as { port: number }).port}/`);
      return page;
    },
    async close() { await browser.close(); server.close(); },
  };
}

test('charts over a file are SVG in the HTML, tooltips and table included, and the page ships no JavaScript', () => app(
  { 'index.html': readFileSync(join(PKG, 'fixtures/index.html'), 'utf8') },
  (dist, files) => {
    expect(files.filter((f) => f.endsWith('.js'))).toEqual([]);
    const doc = new JSDOM(readFileSync(join(dist, 'index.html'), 'utf8')).window.document;
    const figure = (name: string) => [...doc.querySelectorAll('figure')].find((f) => f.querySelector('figcaption')!.textContent === name)!;
    expect([...figure('Line').querySelectorAll('.line')].map((p) => p.getAttribute('d')!.split('L').length)).toEqual([12, 12]);
    expect(Object.fromEntries([...doc.querySelectorAll('figure')].map((f) => [f.querySelector('figcaption')!.textContent, f.querySelectorAll('.band .tip').length]))).toEqual({
      Line: 12, Bars: 12, Area: 12, 'Stacked area': 12, 'Stacked bars': 12, 'Horizontal bars': 10, Pie: 8, Doughnut: 8, 'Scatter: load time by page size': 42, 'Bubbles: with visits': 42, 'Time axis: build time': 12, 'Bars and a line': 12, 'Bars over time: orders': 20, 'With a target': 12, 'With an event': 12, Styled: 12, 'Not from zero': 12, Money: 12,
    });
    expect(figure('Stacked bars').querySelectorAll('.bar')).toHaveLength(24);
    expect(figure('Stacked area').querySelectorAll('.area')).toHaveLength(2);
    expect(figure('Pie').querySelectorAll('.slice')).toHaveLength(8);
    expect(figure('Pie').querySelectorAll('tbody tr')).toHaveLength(10);
    expect(figure('Doughnut').querySelector('.total')!.textContent).toBe('85,230');
    expect(figure('Bubbles: with visits').querySelectorAll('.plot circle')).toHaveLength(42);
  },
));

test('a live chart has one tooltip, which follows the pointer and the data, and rows only while its table is open', () => app(
  { 'index.html': `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title></head>
<body data-sn-state="{ rows: [{ t: 'a', v: 1 }, { t: 'b', v: 2 }, { t: 'c', v: null }] }">
  <button data-sn-on-click="rows = [{ t: 'd', v: 4 }, { t: 'e', v: 5000.1234 }]"></button>
  <chart-plot data-sn-with="{ plot: charts.line(rows, { x: 't', y: 'v' }), label: 'Live' }"></chart-plot>
</body></html>` },
  async (dist) => {
    const { page: open, close } = await serve(dist);
    try {
      const page = await open(), tips = page.locator('.tip'), rows = page.locator('tbody tr');
      const text = async () => (await tips.allTextContents()).map((t) => t.replace(/\s+/g, ''));
      const box = (await page.locator('.over').boundingBox())!;
      const point = (x: number) => page.mouse.move(box.x + box.width * x, box.y + 50);
      await point(0.45);
      await expect.poll(() => text()).toEqual(['b2v']);
      await point(0.98);
      await expect.poll(() => text()).toEqual(['c–v']);
      // new data under a pointer that stays
      await page.evaluate(() => document.querySelector('button')!.click());
      await expect.poll(() => text()).toEqual(['e5,000.12v']);
      await page.mouse.move(0, 0);
      await expect.poll(() => tips.count()).toBe(0);
      expect(await rows.count()).toBe(0);
      await page.locator('summary').click();
      await expect.poll(() => rows.allTextContents()).toEqual(['d4', 'e5,000.12']);
      await page.locator('summary').click();
      await expect.poll(() => rows.count()).toBe(0);
    } finally { await close(); }
  },
));

// the same places in the plots of the same charts: with a tooltip per point in the HTML, and with one that is moved
test.each(['index', 'live'])('every type shows what the pointer is at (%s.html)', (name) => app(
  { 'index.html': readFileSync(join(PKG, `fixtures/${name}.html`), 'utf8') },
  async (dist) => {
    const { page: open, close } = await serve(dist);
    try {
      const page = await open();
      const at = async (label: string, x: number, y: number) => {
        const box = (await page.locator('figure', { has: page.locator(`figcaption:text-is("${label}")`) }).locator('.over').boundingBox())!;
        await page.mouse.move(box.x + box.width * x, box.y + box.height * y);
        return page.evaluate(() => [...document.querySelectorAll('.tip')].filter((t) => getComputedStyle(t).visibility === 'visible').map((t) => [...t.querySelectorAll('text')].map((e) => e.textContent).join(' ')));
      };
      await expect.poll(() => at('Line', 0.8, 0.3)).toEqual(['Oct 9,650 visits 1,040 sign-ups']);
      await expect.poll(() => at('Stacked bars', 0.3, 0.3)).toEqual(['Apr 5,400 visits 430 signups']);
      await expect.poll(() => at('Horizontal bars', 0.8, 0.35)).toEqual(['Firefox 5,100 visits']);
      await expect.poll(() => at('Pie', 0.8, 0.5)).toEqual(['Chrome 41,200 48%']);
      await expect.poll(() => at('Pie', 0.48, 0.05)).toEqual(['Other 1,330 2%']);
      await expect.poll(() => at('Doughnut', 0.1, 0.6)).toEqual(['Safari 22,900 27%']);
      await expect.poll(() => at('Scatter: load time by page size', 0.28, 0.75)).toEqual(['Web 1 28 size 75 time']);
      // Dec 25, between the 19th and Jan 12
      await expect.poll(() => at('Time axis: build time', 0.43, 0.5)).toEqual(['Dec 19, 2025 174 seconds']);
      await expect.poll(() => at('Time axis: build time', 0.05, 0.5)).toEqual(['Nov 6, 2025 215 seconds']);
      await expect.poll(() => at('Bars and a line', 0.3, 0.3)).toEqual(['Apr 5,400 visits 6,000 goal']);
      // the first Friday's bar, and the weekend's gap after it, half of which is its own
      await expect.poll(() => at('Bars over time: orders', 0.18, 0.5)).toEqual(['Nov 6, 2026 22 orders']);
      await expect.poll(() => at('Bars over time: orders', 0.26, 0.5)).toEqual(['Nov 9, 2026 34 orders']);
      await expect.poll(() => at('Not from zero', 0.43, 0.5)).toEqual(['Dec 19, 2025 174 s seconds']);
      await expect.poll(() => at('Money', 0.3, 0.3)).toEqual(['Apr €455.75 cost']);
    } finally { await close(); }
  },
));

test('the fixture pages check with no error and no warning', () => {
  const r = spawnSync(process.execPath, [join(PKG, 'node_modules/@tiaforge-ui/sinter/dist/cli.js'), 'check'], { cwd: PKG, encoding: 'utf8' });
  expect(r.stdout + r.stderr).toMatch(/2 page\(s\), 0 error\(s\), 0 warning\(s\)/);
});

test('mistakes in a chart are build errors at its line', () => {
  const wrong = {
    "charts.line(visits, { x: 'month', y: 'visit' })": 'visit',
    "charts.line(visits, { x: 'month', y: 'month' })": 'month',
    "charts.line(visits, { x: 'month', y: ['visits', { key: 'gaol' }] })": 'gaol',
    "charts.area(visits, { x: 'month', y: 'visits', stackd: true })": 'stackd',
    "charts.bar(visits, { x: 'month', y: 'visits', stackd: true })": 'stackd',
    "charts.bar(visits, { x: 'month', y: ['visits', { key: 'goal', line: true }], horizontal: true })": '',
    "charts.bar(builds, { x: 'day', y: 'seconds', time: true, horizontal: true })": '',
    "charts.bar(builds, { x: 'day', y: 'seconds', dates: {} })": 'dates',
    "charts.area(visits, { x: 'month', y: { key: 'visits', colour: 'red' } })": 'colour',
    "charts.pie(browsers, { x: 'name', y: { key: 'visits', color: 'red' } })": 'color',
    "charts.area(visits, { x: 'month', y: 'visits', zero: false })": 'zero',
    "charts.bar(visits, { x: 'month', y: 'visits', zero: false })": 'zero',
    "charts.line(visits, { x: 'month', y: 'visits', format: { style: 'currency' } })": 'currency',
    "charts.line(visits, { x: 'month', y: { key: 'visits', format: { sufix: ' s' } } })": 'sufix',
    "charts.line(builds, { x: 'day', y: 'seconds', dates: {} })": 'dates',
    "charts.line(builds, { x: 'day', y: 'seconds', time: true, dates: { axis: { month: 'tiny' } } })": 'tiny',
    "charts.scatter(pages, { x: 'team', y: 'time' })": 'team',
    "charts.bar(visits, { x: 'month', y: 'visits', lines: [{ x: 5 }] })": 'x',
    "charts.pie(browsers, { x: 'name', y: 'visits', yTitle: 'visits' })": 'yTitle',
    "charts.line(builds, { x: 'day', y: 'seconds', lines: [{ x: '2026-01-01' }] })": 'x',
    "charts.scatter(pages, { x: 'size', y: 'time', size: 'team' })": 'team',
    "charts.pie(browsers, { x: 'name', y: 'name' })": 'name',
  };
  const root = mkdtempSync(join(PKG, 'node_modules/.mistakes-'));
  try {
    for (const f of ['sinter', 'fixtures', 'package.json']) cpSync(join(PKG, f), join(root, f), { recursive: true });
    mkdirSync(join(root, 'node_modules/@tiaforge-ui'), { recursive: true });
    symlinkSync(join(PKG, 'node_modules/@tiaforge-ui/sinter'), join(root, 'node_modules/@tiaforge-ui/sinter'), 'dir');
    rmSync(join(root, 'fixtures/live.html'));
    const page = readFileSync(join(PKG, 'fixtures/index.html'), 'utf8').split('  <main>')[0]!, first = page.split('\n').length + 1;
    writeFileSync(join(root, 'fixtures/index.html'), `${page}<main>\n${Object.keys(wrong).map((c) => `<chart-plot data-sn-with="{ plot: ${c}, label: 'x' }"></chart-plot>`).join('\n')}\n</main></body></html>`);
    const r = spawnSync(process.execPath, [join(PKG, 'node_modules/@tiaforge-ui/sinter/dist/cli.js'), 'check'], { cwd: root, encoding: 'utf8' }), out = (r.stdout + r.stderr).split('\n');
    Object.entries(wrong).forEach(([call, name], i) => {
      const error = out.find((l) => l.includes(`fixtures/index.html:${first + i}:`) && l.includes('error SN208'));
      expect(error, call).toBeDefined();
      expect(error).toContain(name);
    });
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a chart is styled with CSS variables, a series has a color of its own, and the tooltip grows with its text', () => app(
  { 'index.html': readFileSync(join(PKG, 'fixtures/index.html'), 'utf8') },
  async (dist) => {
    const { page: open, close } = await serve(dist);
    try {
      const page = await open();
      const look = (label: string) => page.evaluate((label) => {
        const figure = [...document.querySelectorAll('figure')].find((f) => f.querySelector('figcaption')!.textContent === label)!;
        const css = (selector: string, name: string) => getComputedStyle(figure.querySelector(selector)!).getPropertyValue(name);
        const text = [...figure.querySelectorAll('.tip')].flatMap((tip) => { const card = tip.querySelector('.card')!.getBoundingClientRect(); return [...tip.querySelectorAll('.box text')].map((t) => [card, t.getBoundingClientRect()] as const); });
        return {
          line: css('.line', 'stroke'), width: css('.line', 'stroke-width'), bar: css('.bar', 'fill'), radius: css('.bar', 'rx'), grid: css('.plot line', 'stroke'), size: css('.x', 'font-size'), card: css('.card', 'fill'), tip: css('.tip .strong', 'fill'),
          legend: [...figure.querySelectorAll('li rect')].map((r) => getComputedStyle(r).fill), dot: css('.tip g + g > rect, .tip g > rect', 'fill'),
          inside: text.length > 0 && text.every(([card, t]) => t.left >= card.left && t.right <= card.right && t.top >= card.top && t.bottom <= card.bottom),
        };
      }, label);
      expect(await look('Styled')).toEqual({
        line: 'rgb(220, 20, 60)', width: '3px', bar: 'rgb(15, 118, 110)', radius: '6px', grid: 'rgba(0, 0, 0, 0)', size: '14px', card: 'rgb(30, 41, 59)', tip: 'rgb(255, 255, 255)',
        legend: ['rgb(15, 118, 110)', 'rgb(220, 20, 60)'], dot: 'rgb(15, 118, 110)', inside: true,
      });
      // units and currencies have room: in the tooltip, and left of the plot
      expect(await page.evaluate(() => [...document.querySelectorAll('figure')].slice(-2).map((figure) => [...figure.querySelectorAll('.tip')].every((tip) => {
        const card = tip.querySelector('.card')!.getBoundingClientRect(), [, value, name] = [...tip.querySelectorAll('.box text')].map((t) => t.getBoundingClientRect());
        return value!.right < name!.left && name!.right <= card.right;
      }) && [...figure.querySelectorAll('.y')].every((t) => t.getBoundingClientRect().left >= figure.getBoundingClientRect().left)))).toEqual([true, true]);
      expect(await look('Bars and a line')).toMatchObject({ width: '2px', radius: '2px', size: '12px', inside: true });
      // a user's larger text: everything is in rem and em
      await page.addStyleTag({ content: 'html { font-size: 150% }' });
      expect(await look('Bars and a line')).toMatchObject({ size: '18px', inside: true });
    } finally { await close(); }
  },
));

// drawn by the build and in the browser: a chart is as wide as its place, which only CSS knows
test.each(['index', 'live'])('on a phone, labels keep apart and tooltips stay in the chart (%s.html)', (name) => app(
  { 'index.html': readFileSync(join(PKG, `fixtures/${name}.html`), 'utf8').replace('</main>', `<chart-plot data-sn-with="{ plot: charts.bar(browsers, { x: 'name', y: 'visits' }), label: 'Names' }"></chart-plot></main>`) },
  async (dist) => {
    const { page: open, close } = await serve(dist);
    try {
      const page = await open(), names = () => page.evaluate(() => [...[...document.querySelectorAll('figure')].at(-1)!.querySelectorAll('.x')].filter((t) => t.getBoundingClientRect().width > 3).map((t) => t.textContent));
      await page.setViewportSize({ width: 700, height: 800 });
      await expect.poll(names).toEqual(['Chrome', 'Edge', 'Samsung Internet', 'Brave', 'DuckDuckGo']);
      await page.setViewportSize({ width: 360, height: 800 });
      await expect.poll(names).toEqual(['Chrome', 'DuckDuckGo']);
      expect(await page.evaluate(() => [...document.querySelectorAll('figure')].filter((figure) => {
        const labels = [...figure.querySelectorAll('.x')].map((t) => t.getBoundingClientRect()).filter((r) => r.width > 3);
        return labels.some((r, i) => i > 0 && r.left <= labels[i - 1]!.right);
      }).map((f) => f.querySelector('figcaption')!.textContent))).toEqual([]);
      const outside = () => page.evaluate(() => [...document.querySelectorAll('.tip .card')].filter((card) => {
        const r = card.getBoundingClientRect(), f = card.closest('figure')!.getBoundingClientRect();
        return r.left < f.left - 1 || r.right > f.right + 1;
      }).map((c) => c.closest('figure')!.querySelector('figcaption')!.textContent + ': ' + c.parentElement!.textContent));
      if (name === 'index') expect(await outside()).toEqual([]);
      else for (const over of await page.locator('.over').all()) {
        await over.scrollIntoViewIfNeeded();
        const box = (await over.boundingBox())!;
        for (const x of [0.02, 0.45, 0.55, 0.98]) {
          await page.mouse.move(box.x + box.width * x, box.y + box.height / 2);
          await expect.poll(() => over.locator('.card').count()).toBe(1);
          expect(await outside()).toEqual([]);
        }
      }
    } finally { await close(); }
  },
));

// the same keys and taps where the build drew the chart, without a script, and where the browser did
test.each(['index', 'live'])('the arrow keys and a finger show tooltips (%s.html)', (name) => app(
  { 'index.html': readFileSync(join(PKG, `fixtures/${name}.html`), 'utf8') },
  async (dist) => {
    const { page: open, close } = await serve(dist);
    try {
      const page = await open(), tips = () => page.evaluate(() => [...document.querySelectorAll('.tip')].filter((t) => getComputedStyle(t).visibility === 'visible').map((t) => [...t.querySelectorAll('text')].map((e) => e.textContent).join(' ')));
      const chart = (p: typeof page, label: string) => p.locator('figure', { has: p.locator(`figcaption:text-is("${label}")`) });
      const said = () => page.evaluate(() => { const e = document.activeElement!; return e.getAttribute('aria-valuetext') ?? e.getAttribute('aria-label'); });
      await expect.poll(() => page.locator('.line').count()).toBeGreaterThan(5);
      await page.keyboard.press('Tab');
      const first = 'Jan 4,200 visits 310 sign-ups';
      await expect.poll(tips).toEqual([first]);
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowLeft');
      await expect.poll(tips).toEqual(['Feb 4,650 visits 342 sign-ups']);
      expect(await said()).toBe('Feb: 4,650 visits, 342 sign-ups');
      // one stop for Tab: next is the table, then the next chart
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement!.tagName)).toBe('SUMMARY');
      await expect.poll(tips).toEqual([]);
      await page.keyboard.press('Tab');
      await expect.poll(tips).toEqual(['Jan 310 signups']);
      if (name === 'live') {
        await page.keyboard.press('End');
        await expect.poll(tips).toEqual(['Dec 1,180 signups']);
        await page.keyboard.press('Escape');
        await expect.poll(tips).toEqual([]);
        await chart(page, 'Pie').locator('.over').focus();
        await expect.poll(tips).toEqual(['Chrome 41,200 48%']);
        await chart(page, 'Scatter: load time by page size').locator('.over').focus();
        await expect.poll(said).toMatch(/^.+: [\d,]+ size, [\d,]+ time$/);
      }

      const phone = await open({ viewport: { width: 375, height: 800 }, hasTouch: true, ...(ENGINE === 'firefox' ? {} : { isMobile: true }) });
      const shown = () => phone.evaluate(() => [...document.querySelectorAll('.tip')].filter((t) => getComputedStyle(t).visibility === 'visible').map((t) => t.querySelector('text')!.textContent));
      const over = chart(phone, 'Bars').locator('.over');
      await over.scrollIntoViewIfNeeded();
      const box = (await over.boundingBox())!;
      await phone.touchscreen.tap(box.x + box.width * 0.3, box.y + 90);
      await phone.waitForTimeout(100);
      expect(await shown()).toEqual(['Apr']);
      await phone.touchscreen.tap(box.x + box.width * 0.7, box.y + 90);
      await expect.poll(shown).toEqual(['Sep']);
      await chart(phone, 'Bars').locator('summary').tap();
      await expect.poll(shown).toEqual([]);
    } finally { await close(); }
  },
));

test('a chart that waits for an API keeps its place, and one with the same name and other data its own stop for Tab', () => app(
  { 'index.html': `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title></head><body>
  <sn-resource name="visits" src="/api/visits" type="Month[]"></sn-resource>
  <sn-resource name="known" src="file:./visits.json" type="Month[]"></sn-resource>
  <chart-plot data-sn-with="{ plot: charts.bar(visits, { x: 'month', y: 'visits' }), label: 'Live' }"></chart-plot>
  <chart-plot data-sn-with="{ plot: charts.bar(known, { x: 'month', y: 'visits' }), label: 'Same' }"></chart-plot>
  <chart-plot data-sn-with="{ plot: charts.bar(known.slice(6), { x: 'month', y: 'visits' }), label: 'Same' }"></chart-plot>
</body></html>` },
  async (dist) => {
    const { page: open, close } = await serve(dist);
    try {
      const page = await open(), live = page.locator('figure').first(), height = async () => (await live.boundingBox())!.height;
      let answer = () => {};
      const asked = new Promise<void>((r) => { answer = r; });
      await page.route('**/api/visits', async (route) => { await asked; await route.continue(); });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.locator('figcaption').first().waitFor();
      expect(await live.locator('.bar').count()).toBe(0);
      const before = await height();
      answer();
      await expect.poll(() => live.locator('.bar').count()).toBe(12);
      expect(Math.abs(await height() - before)).toBeLessThan(2);

      const stops: string[] = [];
      for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); stops.push(await page.evaluate(() => document.activeElement!.getAttribute('aria-label') ?? document.activeElement!.tagName)); }
      expect(stops).toEqual(['Live', 'SUMMARY', 'Jan: 4,200 visits', 'SUMMARY', 'Jul: 6,900 visits', 'SUMMARY']);
    } finally { await close(); }
  },
));

test('on a page from right to left a chart still goes from left to right, its labels beside it', () => app(
  { 'index.html': readFileSync(join(PKG, 'fixtures/index.html'), 'utf8').replace('<html lang="en">', '<html lang="ar" dir="rtl">') },
  async (dist) => {
    const { page: open, close } = await serve(dist);
    try {
      const page = await open();
      expect(await page.evaluate(() => [...document.querySelectorAll('figure')].filter((f) => {
        const plot = f.querySelector('.plot')!.getBoundingClientRect(), over = f.querySelector('.over')!.getBoundingClientRect(), box = f.getBoundingClientRect();
        return Math.abs(plot.left - over.left) > 0.5 || Math.abs(plot.width - over.width) > 0.5 || [...f.querySelectorAll('.y')].some((t) => { const r = t.getBoundingClientRect(); return r.right > plot.left || r.left < box.left; });
      }).map((f) => f.querySelector('figcaption')!.textContent))).toEqual([]);
    } finally { await close(); }
  },
));

test('titles and lines are drawn, have room and are read out', () => app(
  { 'index.html': readFileSync(join(PKG, 'fixtures/index.html'), 'utf8') },
  async (dist) => {
    const { page: open, close } = await serve(dist);
    try {
      const page = await open(), figure = page.locator('figure', { has: page.locator('figcaption:text-is("With a target")') }), scatter = page.locator('figure', { has: page.locator('figcaption:text-is("Scatter: load time by page size")') });
      expect(await figure.locator('.plot').getAttribute('aria-label')).toBe('With a target, target 8,000');
      expect(await figure.locator('.ref text').textContent()).toBe('target');
      expect(await figure.locator('.title').allTextContents()).toEqual(['visits', '2026']);
      expect(await scatter.locator('.title').allTextContents()).toEqual(['time', 'size']);
      const [caption, above, tick, x, below, summary] = await figure.evaluate((f) => ['figcaption', '.title', '.y', '.x', '.middle', 'summary'].map((css) => { const r = [...f.querySelectorAll(css)].at(css === '.y' ? -1 : 0)!.getBoundingClientRect(); return { y: r.y, height: r.height }; })) as [Box, Box, Box, Box, Box, Box];
      expect(caption.y + caption.height).toBeLessThanOrEqual(above.y + 1);
      expect(above.y + above.height).toBeLessThanOrEqual(tick.y + 1);
      expect(x.y + x.height).toBeLessThanOrEqual(below.y + 1);
      expect(below.y + below.height).toBeLessThanOrEqual(summary.y + 1);
      const spark = page.locator('.spark').nth(1);
      expect([await spark.getAttribute('aria-label'), await spark.locator('.area').count(), await spark.evaluate((e) => getComputedStyle(e.querySelector('.line')!).stroke)]).toEqual(['Build times, falling', 1, 'rgb(220, 20, 60)']);
      expect(await page.locator('.spark').first().evaluate((e) => getComputedStyle(e.querySelector('.line')!).stroke)).toBe('rgb(37, 125, 224)');
    } finally { await close(); }
  },
));

test('a chart without rows shows its empty slot, and its texts can be translated', () => app(
  { 'index.html': `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>t</title></head>
<body data-sn-state="{ rows: [] }">
  <sn-resource name="visits" src="file:./visits.json" type="Month[]"></sn-resource>
  <button data-sn-on-click="rows = visits.slice(0, 2)"></button>
  <chart-plot data-sn-with="{ plot: charts.line(rows, { x: 'month', y: 'visits' }), label: 'Live' }"><p slot="empty">Keine Daten</p><span slot="table">Als Tabelle</span></chart-plot>
  <chart-plot data-sn-with="{ plot: charts.line(visits, { x: 'month', y: 'visits' }), label: 'Static' }"><p slot="empty">Keine Daten</p><span slot="table">Als Tabelle</span></chart-plot>
</body></html>` },
  async (dist) => {
    const { page: open, close } = await serve(dist);
    try {
      const page = await open(), live = page.locator('figure').nth(0), fixed = page.locator('figure').nth(1);
      await expect.poll(() => live.locator('.empty').textContent()).toBe('Keine Daten');
      expect(await live.locator('summary').isVisible()).toBe(false);
      expect([await fixed.locator('.empty').count(), await fixed.locator('summary').textContent()]).toEqual([0, 'Als Tabelle']);
      const height = (await live.boundingBox())!.height;
      await page.evaluate(() => document.querySelector('button')!.click());
      await expect.poll(() => live.locator('.empty').count()).toBe(0);
      expect(await live.locator('summary').textContent()).toBe('Als Tabelle');
      expect((await live.boundingBox())!.height).toBeCloseTo(height, 0);
    } finally { await close(); }
  },
));

test("numbers and dates are in the page's language, at build time and in the browser", async () => {
  for (const name of ['index', 'live']) await app(
    { 'index.html': readFileSync(join(PKG, `fixtures/${name}.html`), 'utf8').replace('<html lang="en">', '<html lang="de">') },
    async (dist, files) => {
      if (name === 'index') expect(files.filter((f) => f.endsWith('.js'))).toEqual([]);
      const { page: open, close } = await serve(dist);
      try {
        const page = await open(), texts = (label: string, css: string) => page.locator('figure', { has: page.locator(`figcaption:text-is("${label}")`) }).locator(css).allTextContents();
        await expect.poll(() => texts('Line', '.y')).toEqual(['0', '5.000', '10.000', '15.000']);
        expect(await texts('Time axis: build time', '.x')).toEqual(['01.12.25', '2026', '01.02.26', '01.03.26']);
        expect([await texts('Line', 'summary'), (await texts('Pie', 'li span')).at(-1)]).toEqual([['Als Tabelle'], 'Sonstige']);
        expect((await texts('Doughnut', 'li b')).slice(0, 2)).toEqual(['48\u00a0%', '27\u00a0%']);
        expect(await texts('Doughnut', '.total')).toEqual(['85.230']);
        expect(await texts('Not from zero', '.y')).toEqual(['100 s', '125 s', '150 s', '175 s', '200 s', '225 s']);
        expect(await texts('Money', '.y')).toEqual(['0', '200', '400', '600', '800'].map((t) => t + '\u00a0€'));
        if (name === 'live') {
          await expect.poll(() => texts('Dates', '.x')).toEqual(['Dez. 25', 'Jan. 26', 'Feb. 26', 'März 26']);
          const dates = page.locator('figure', { has: page.locator('figcaption:text-is("Dates")') }), over = (await dates.locator('.over').boundingBox())!;
          await page.mouse.move(over.x + over.width * 0.43, over.y + 50);
          await expect.poll(() => dates.locator('.tip text').first().textContent()).toBe('Fr., 19. Dezember');
          const [card, title] = await Promise.all(['.card', '.box text'].map((css) => dates.locator(css).first().boundingBox()));
          expect(title!.x + title!.width).toBeLessThan(card!.x + card!.width);
          await dates.locator('summary').click();
          await expect.poll(() => dates.locator('tbody th').first().textContent()).toBe('Mo., 3. November');
          await page.reload();
          await expect.poll(() => texts('Time axis: build time', '.x')).toHaveLength(4);
        }
        const box = (await page.locator('.over').nth(10).boundingBox())!;
        await page.mouse.move(box.x + box.width * 0.43, box.y + 50);
        await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('.tip')].filter((t) => getComputedStyle(t).visibility === 'visible').map((t) => t.querySelector('text')!.textContent))).toEqual(['19.12.2025']);
      } finally { await close(); }
    },
  );
});

test('a missing value is a gap in a line, not a zero', () => {
  const p = line([{ t: 'a', v: 1 }, { t: 'b', v: null }, { t: 'c', v: 3 }, { t: 'd', v: 4 }], { x: 't', y: 'v' });
  expect(p.series[0]!.path).toBe('M0 75M66.67 25L100 0');
});

test('a value with none beside it is a dot', () => {
  const rows = [1, null, 2, null, 3, 4].map((v, i) => ({ t: String(i), v })), o = { x: 't', y: 'v' } as const;
  expect(line(rows, o).series[0]).toMatchObject({ path: 'M0 75M40 50M80 25L100 0', dots: 'M0 75h0M40 50h0' });
  expect(line(rows.slice(4), o).series[0]!.dots).toBe('');
  expect([line, area].map((f) => f(rows.slice(0, 1), o).series[0]!.dots)).toEqual(['M50 0h0', 'M50 0h0']);
});

test('a long line keeps every peak, both ends and its gaps, in few points', () => {
  const rows = Array.from({ length: 50_000 }, (_, i) => ({ t: String(i), v: i === 12_345 ? 1000 : i === 23_456 ? -1000 : i === 40_000 ? null : i % 7 }));
  const path = line(rows, { x: 't', y: 'v' }).series[0]!.path, points = path.split(/[ML]/).slice(1).map((p) => p.split(' ').map(Number));
  expect(points.length).toBeLessThanOrEqual(2006);
  expect([points[0]![0], points.at(-1)![0]]).toEqual([0, 100]);
  expect(points.filter(([, y]) => y === 0).map(([x]) => x)).toEqual([24.69]);
  expect(points.filter(([, y]) => y === 100).map(([x]) => x)).toEqual([46.91]);
  expect(path.match(/M/g)).toHaveLength(2);
});

test('a long noisy line is upright strokes, joined across a jump in time and at every gap in it', () => {
  const start = Date.UTC(2026, 0, 1), rows = Array.from({ length: 6000 }, (_, i) => ({ t: start + (i < 3000 ? i : i + 6000) * 60_000, v: i === 1001 ? null : i % 2 ? 100 : 900 }));
  const p = area(rows, { x: 't', y: 'v', time: true }).series[0]!, strokes = p.path.match(/M[^MVL]+V[^MVL]+/g)!;
  expect(strokes.length).toBeGreaterThan(700);
  expect(new Set(strokes.map((s) => s.replace(/M\S+ /, '')))).toEqual(new Set(['10V90']));
  expect(p.path).toContain('M24.99 90L75.01 10');
  // an area is one shape per stretch
  expect(p.area.match(/Z/g)).toHaveLength(2);
});

test('negative bars hang from zero, inside the axis', () => {
  const p = bar([{ t: 'a', v: 10 }, { t: 'b', v: -10 }], { x: 't', y: 'v' });
  expect(p.yTicks.map((t) => t.value)).toEqual([-10, -5, 0, 5, 10]);
  expect(p.series[0]!.bars.map((b) => [b.y, b.h])).toEqual([[0, 50], [50, 50]]);
});

test('stacked series start where the one before ends, negative bars below zero', () => {
  const rows = [{ t: 'a', v: 10, w: 10 }, { t: 'b', v: -5, w: 15 }, { t: 'c', v: null, w: 20 }], o = { x: 't', y: ['v', 'w'], stacked: true } as const;
  expect(bar(rows, o).yTicks.map((t) => t.value)).toEqual([-10, 0, 10, 20]);
  expect(bar(rows, o).series.map((s) => s.bars.map((b) => [b.y, b.h]))).toEqual([[[33.33, 33.34], [66.67, 16.66]], [[0, 33.33], [16.67, 50], [0, 66.67]]]);
  const up = area([{ t: 'a', v: 1, w: 3 }, { t: 'b', v: null, w: 2 }], o);
  expect(up.series.map((s) => s.area)).toEqual(['M0 75L100 100V100H0Z', 'M0 0L100 50V100H0Z']);
});

test('a stacked area has its negative values below zero, where they cover none of the others', () => {
  const p = area([{ t: 'a', v: 4, w: 2 }, { t: 'b', v: -2, w: 4 }, { t: 'c', v: 2, w: -2 }], { x: 't', y: ['v', 'w'], stacked: true });
  expect([p.low, p.high]).toEqual([-2, 6]);
  // from 6 at the top to -2 at the bottom: zero is at 75
  expect(p.series.map((s) => s.area)).toEqual(['M0 25L50 75L100 50V75H0ZM0 75L50 100L100 75V75H0Z', 'M0 0L50 25L100 50V75H0ZM0 75L50 100L100 100V75H0Z']);
});

test('lines are where their values are, and the axis reaches to them', () => {
  const rows = [{ t: 'a', v: 10, w: 1 }, { t: 'b', v: 5, w: 3 }], o = { x: 't', y: 'v', lines: [{ y: 20, label: 'limit', color: 'red' }, { y: 5 }] } as const;
  expect(bar(rows, o)).toMatchObject({ high: 20, lines: [{ at: 0, value: 20, across: true, label: 'limit', color: 'red' }, { at: 75, value: 5, across: true, label: '', color: null }] });
  expect(bar(rows, { ...o, horizontal: true, xTitle: 'x', yTitle: 'y' })).toMatchObject({ xTitle: 'y', yTitle: 'x', lines: [{ at: 100, across: false }, { at: 25, across: false }] });
  expect(scatter(rows, { x: 'v', y: { key: 'w', label: 'W' }, lines: [{ x: 0 }, { y: 2 }] })).toMatchObject({ xTitle: 'v', yTitle: 'W', lines: [{ at: 0, across: false }, { at: 50, across: true }] });
  expect(scatter(rows, { x: 'v', y: 'w', xTitle: '' }).xTitle).toBe('');
  expect(line<{ t: string; v: number }>([], o).lines).toEqual([]);
});

test('an upright line is at a time of the axis, and labels of lines keep off each other', () => {
  const rows = [{ t: '2026-01-01', v: 0 }, { t: '2026-01-11', v: 100 }], o = { x: 't', y: 'v', time: true } as const;
  expect(line(rows, { ...o, lines: [{ x: '2026-01-02', label: 'a' }, { x: '2026-01-09T12:00' }, { x: '2025-12-31' }, { x: '2026-02-01' }, { x: 'soon' }] }).lines).toMatchObject([
    { at: 10, across: false, day: '2026-01-02', left: true, dy: 1 }, { at: 85, day: '2026-01-09 12:00', left: false }]);
  // a bar's line is in its middle
  const days = [1, 2, 3, 4].map((d) => ({ t: `2026-01-0${d}`, v: 1 }));
  const b = bar(days, { ...o, lines: [{ x: '2026-01-02' }] });
  expect(b.lines[0]!.at).toBe(b.places[1]);
  const places = (...ys: number[]) => line(rows, { ...o, lines: ys.map((y) => ({ y, label: 'l' })) }).lines.map((l) => [l.left, l.dy < 0 ? 'above' : 'below']);
  expect(places(40, 60)).toEqual([[false, 'above'], [false, 'above']]);
  expect(places(56, 60)).toEqual([[false, 'below'], [false, 'above']]);
  expect(places(100, 0)).toEqual([[false, 'below'], [false, 'above']]);
  expect(new Set(places(52, 56, 60).map(String)).size).toBe(3);
  // upright ones: a row lower where the one before is too near
  expect(line(rows, { ...o, lines: [{ x: '2026-01-02', label: 'version 1' }, { x: '2026-01-03', label: 'version 2' }] }).lines.map((l) => l.dy)).toEqual([1, 2.25]);
});

test('a sparkline fits its values, of a list or of rows', () => {
  expect(spark([1, 3, null, 2])).toEqual({ path: 'M0 100L33.33 0M100 50', area: '', end: 'M100 50h0', color: null });
  expect(spark([{ v: 1 }, { v: 3 }], { y: 'v', zero: true }).path).toBe('M0 66.67L100 0');
  expect(spark([2, 4], { area: true, color: 'red' })).toEqual({ path: 'M0 50L100 0', area: 'M0 50L100 0V100H0Z', end: 'M100 0h0', color: 'red' });
  expect(spark([5, 5]).path).toBe('M0 50L100 50');
  for (const none of [undefined, [], [null]]) expect(spark(none)).toEqual({ path: '', area: '', end: '', color: null });
});

test('an area closes every stretch of its line at zero', () => {
  expect(area([{ t: 'a', v: 4 }, { t: 'b', v: 2 }, { t: 'c', v: null }, { t: 'd', v: 4 }, { t: 'e', v: 0 }], { x: 't', y: 'v' }).series[0]!.area).toBe('M0 0L25 50V100H0ZM75 0L100 100V100H75Z');
});

test('horizontal bars run from the left, the first row on top, their long names cut', () => {
  const p = bar([{ t: 'a very long name of a thing', v: 10 }, { t: 'b', v: 5 }], { x: 't', y: 'v', horizontal: true });
  expect(p.series[0]!.bars.map((b) => [b.x, b.w])).toEqual([[0, 100], [0, 50]]);
  expect(p.series[0]!.bars[0]!.y).toBeLessThan(p.series[0]!.bars[1]!.y);
  expect([p.yTicks[0]!.value, p.gutter]).toEqual(['a very long name o…', 9]);
});

test('a pie is whole: one slice, empty and negative values left out, the smallest of many in "Other"', () => {
  expect(pie([{ t: 'a', v: 3 }, { t: 'b', v: 0 }, { t: 'c', v: null }, { t: 'd', v: -1 }], { x: 't', y: 'v' }).series).toMatchObject([{ label: 'a', share: 1, path: 'M50 0A50 50 0 0 1 50 100A50 50 0 0 1 50 0L50 50Z' }]);
  const p = doughnut(Array.from({ length: 20 }, (_, i) => ({ t: 'n' + i, v: 20 - i })), { x: 't', y: 'v' });
  expect(p.series.map((s) => s.label)).toEqual(['n0', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', '…']);
  expect(pie(Array.from({ length: 9 }, (_, i) => ({ t: 'n' + i, v: 9 - i })), { x: 't', y: 'v', other: 'Rest' }).series.at(-1)!.label).toBe('Rest');
  expect([p.total, p.spots.at(-1)!.end, p.cells[p.spots.at(-1)!.row * 2 + 1], p.n]).toEqual([210, 1, 91, 20]);
});

test('scatter axes fit the points, points without a value are left out, and an area shows a size', () => {
  const rows = [{ x: 100, y: 1, s: 4, g: 'a' }, { x: 104, y: 3, s: 1, g: 'b' }, { x: null, y: 2, s: 1, g: 'a' }];
  const p = scatter(rows, { x: 'x', y: 'y', by: 'g' });
  expect([p.xTicks.map((t) => t.value), p.yTicks.map((t) => t.value)]).toEqual([[100, 101, 102, 103, 104], [1, 1.5, 2, 2.5, 3]]);
  expect(p.series.map((s) => [s.label, s.path])).toEqual([['a', 'M0 100h0'], ['b', 'M100 0h0']]);
  expect(scatter(rows, { x: 'x', y: 'y', size: 's' }).spots.map((s) => s.r)).toEqual([22, 11]);
});

test('dates are those of Date', () => {
  for (let t = -80_000_000_000_000; t < 80_000_000_000_000; t += 98_765_432_100) {
    const d = new Date(t), iso = d.toISOString();
    if (!/^\d{4}/.test(iso) || iso < '0100') continue;
    expect(timeOf(iso)).toBe(t);
    expect(dateFormat([0])(t)).toBe(iso.slice(0, 10));
  }
  for (const s of ['2024-02-29', '2026-12', '2026-12-03T10:30Z', '2026-12-03T10:30:15.250+05:30', '2026-01-01T00:00:00-03:00']) expect(timeOf(s)).toBe(Date.parse(s));
  expect(timeOf(new Date(5))).toBe(5);
  for (const s of ['', 'Jan', '2026-13-01', '2026-02-30', '2025-02-29', null, undefined, NaN]) expect(timeOf(s)).toBe(null);
});

test('a time axis has round times, at most six', () => {
  const texts = (a: string, b: string) => timeTicks(timeOf(a)!, timeOf(b)!, 6).map((t) => t.value);
  expect(texts('2026-12-03T09:10', '2026-12-03T13:20')).toEqual(['10:00', '11:00', '12:00', '13:00']);
  expect(texts('2026-12-03T09:00', '2026-12-05T09:00')).toEqual(['12:00', 'Dec 4', '12:00', 'Dec 5']);
  expect(texts('2026-12-03', '2026-12-31')).toEqual(['Dec 7', 'Dec 14', 'Dec 21', 'Dec 28']);
  expect(texts('2025-11-03', '2026-03-03')).toEqual(['Dec', '2026', 'Feb', 'Mar']);
  expect(texts('2026-01-01', '2026-12-01')).toEqual(['2026', 'Apr', 'Jul', 'Oct']);
  expect(texts('1950-06-01', '2026-06-01')).toEqual(['1960', '1980', '2000', '2020']);
  for (let span = 1000; span < 1e13; span *= 1.37) { const n = timeTicks(1.7e12, 1.7e12 + span, 6).length; expect(n).toBeGreaterThan(0); expect(n).toBeLessThanOrEqual(6); }
});

test('bars on a time axis are where their times are, a missing one a gap, and their labels are their own dates', () => {
  const p = bar([{ t: '2026-01-05', v: 4 }, { t: '2026-01-01', v: 4 }, { t: '2026-01-02', v: 4 }], { x: 't', y: 'v', time: true });
  // five days, so 20% each
  expect([p.places, p.xTicks.map((t) => [t.at, t.value])]).toEqual([[10, 30, 90], [[10, 'Jan 1'], [30, 'Jan 2'], [90, 'Jan 5']]]);
  expect(p.series[0]!.bars.map((b) => [b.x, b.w])).toEqual([[3.56, 12.88], [23.56, 12.88], [83.56, 12.88]]);
  const labels = (times: string[]) => bar(times.map((t) => ({ t, v: 1 })), { x: 't', y: 'v', time: true }).xTicks.map((t) => t.value);
  expect(labels(Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`))).toEqual(['2026', 'Mar', 'May', 'Jul', 'Sep', 'Nov']);
  expect(labels(['2026-01-04', '2026-01-11', '2026-01-18'])).toEqual(['Jan 4', 'Jan 11', 'Jan 18']);
  expect(labels(['2026-01-04T23:00', '2026-01-05T00:00', '2026-01-05T01:00'])).toEqual(['23:00', 'Jan 5', '01:00']);
  // one row, and two at the same time
  expect(bar([{ t: '2026-01-04', v: 1 }], { x: 't', y: 'v', time: true }).series[0]!.bars).toEqual(bar([{ t: 'a', v: 1 }], { x: 't', y: 'v' }).series[0]!.bars);
  expect(bar(['2026-01-04', '2026-01-04', '2026-01-05'].map((t) => ({ t, v: 1 })), { x: 't', y: 'v', time: true }).places).toEqual([25, 25, 75]);
});

test('rows on a time axis are as far apart as their times, sorted, those without a time left out', () => {
  const p = line([{ t: '2026-01-11', v: 4 }, { t: '2026-01-01', v: 0 }, { t: 'soon', v: 9 }, { t: '2026-01-02', v: 4 }], { x: 't', y: 'v', time: true });
  expect([p.series[0]!.path, p.places, p.cells]).toEqual(['M0 100L10 0L100 0', [0, 10, 100], ['2026-01-01', 0, '2026-01-02', 4, '2026-01-11', 4]]);
});

test('a line over bars takes no place beside them and is not stacked', () => {
  const rows = [{ t: 'a', v: 10, w: 10, g: 15 }, { t: 'b', v: 5, w: 5, g: 15 }], g = { key: 'g', line: true } as const;
  const p = bar(rows, { x: 't', y: ['v', g, 'w'], stacked: true }), only = bar(rows, { x: 't', y: ['v', 'w'], stacked: true });
  expect([p.series[0]!.bars, p.series[2]!.bars]).toEqual(only.series.map((s) => s.bars));
  expect([p.series[1]!.path, p.series[1]!.bars]).toEqual(['M25 25L75 25', []]);
  const place = (s: { bars: { x: number; w: number }[] }) => s.bars.map((b) => [b.x, b.w]);
  expect(place(bar(rows, { x: 't', y: [g, 'v'] }).series[1]!)).toEqual(place(bar(rows, { x: 't', y: 'v' }).series[0]!));
});

test('small numbers keep their digits', () => {
  expect(line([{ t: 'a', v: 0.0012 }, { t: 'b', v: 0.004 }], { x: 't', y: 'v' }).yTicks.map((t) => t.value)).toEqual([0, 0.001, 0.002, 0.003, 0.004]);
});

test('an axis ends at a value that is a round one, whatever the rounding errors', () => {
  const ticks = (a: number, b: number) => line([{ t: 'a', v: a }, { t: 'b', v: b }], { x: 't', y: 'v', zero: false }).yTicks.map((t) => t.value);
  expect(ticks(0.3, 0.7)).toEqual([0.3, 0.4, 0.5, 0.6, 0.7]);
  expect(ticks(0.6, 0.8)).toEqual([0.6, 0.65, 0.7, 0.75, 0.8]);
});

test('an axis fits the values with zero: false, and reaches to min and max', () => {
  const rows = [{ t: 'a', v: 78.4 }, { t: 'b', v: 76.2 }, { t: 'c', v: null }], o = { x: 't', y: 'v' } as const, ends = (p: { low: number; high: number }) => [p.low, p.high];
  const p = line(rows, { ...o, zero: false });
  expect(p.yTicks.map((t) => t.value)).toEqual([76, 77, 78, 79]);
  expect(p.series[0]!.path).toBe('M0 20L50 93.33');
  expect(ends(line(rows, o))).toEqual([0, 80]);
  expect(ends(line(rows, { ...o, zero: false, min: 70, max: 90 }))).toEqual([70, 90]);
  // a value past an end is not cut off, and a bar starts at zero whatever min says
  expect(ends(line(rows, { ...o, zero: false, min: 77, max: 78 }))).toEqual([76, 79]);
  expect(ends(bar(rows, { ...o, min: 50, max: 100 }))).toEqual([0, 100]);
  expect(ends(line([], { x: 't' as never, y: 'v' as never, zero: false }))).toEqual([0, 1]);
});

test('a format is a field\'s own or the chart\'s, and the axis has the one its fields share', () => {
  const rows = [{ t: 'a', v: 1.5, w: 4 }, { t: 'b', v: 3, w: 2 }], eur = { style: 'currency', currency: 'EUR' } as const, kg = { suffix: ' kg' };
  const p = line(rows, { x: 't', y: ['v', { key: 'w', format: kg }], format: eur });
  expect(p.formats).toEqual([{ options: { maximumFractionDigits: 2, ...eur }, suffix: '' }, { options: { maximumFractionDigits: 2 }, suffix: ' kg' }]);
  expect(p.yFormat).toEqual({ options: { ...eur, minimumFractionDigits: 0, maximumFractionDigits: 2 }, suffix: '' });
  expect(line(rows, { x: 't', y: ['v', 'w'].map((key) => ({ key: key as 'v', format: { ...kg } })) }).yFormat.suffix).toBe(' kg');
  expect(line(rows, { x: 't', y: ['v', { key: 'w', format: kg }] }).yFormat.suffix).toBe('');
  expect(bar(rows, { x: 't', y: 'v', format: kg, horizontal: true })).toMatchObject({ xFormat: { suffix: ' kg' }, yFormat: { suffix: '' } });
  expect(doughnut(rows, { x: 't', y: 'v', format: kg })).toMatchObject({ formats: [{ suffix: ' kg' }], yFormat: { suffix: ' kg' } });
  expect(scatter(rows, { x: { key: 'v', format: kg }, y: { key: 'w', format: eur } })).toMatchObject({ xFormat: { suffix: ' kg' }, yFormat: { options: eur } });
});

test('a format\'s rounding is for the values: ticks of an axis stay different, and every format is one Intl takes', () => {
  const ticks = (values: number[], format: Format) => {
    const p = line(values.map((v, i) => ({ t: String(i), v })), { x: 't', y: 'v', format });
    return p.yTicks.map((t) => new Intl.NumberFormat('en', p.yFormat.options).format(t.value as number));
  };
  expect(ticks([0.6, 2], { maximumFractionDigits: 0 })).toEqual(['0', '0.5', '1', '1.5', '2']);
  expect(ticks([1500], { maximumSignificantDigits: 1 })).toEqual(['0', '500', '1,000', '1,500']);
  expect(ticks([1500], { notation: 'compact' })).toEqual(['0', '500', '1K', '1.5K']);
  expect(ticks([10], { style: 'currency', currency: 'EUR' })).toEqual(['€0.00', '€2.50', '€5.00', '€7.50', '€10.00']);
  expect(ticks([0.4], { style: 'percent' })).toEqual(['0%', '10%', '20%', '30%', '40%']);
  expect(ticks([3], { minimumFractionDigits: 4 })).toEqual(['0', '1', '2', '3']);
});

test('dates of an app\'s own are written in UTC, those of a day and those with a time', () => {
  const at = (rows: string[]) => {
    const p = line(rows.map((t, v) => ({ t, v })), { x: 't', y: 'v', time: true, dates: { axis: { hour: 'numeric' }, tip: { dateStyle: 'medium', timeStyle: 'short' } } });
    return [p.times.map((t) => new Date(t).toLocaleString('en', p.dates.tip).replace(/\s/g, ' ')), p.xTicks.map((t) => new Date(t.time!).toLocaleString('en', p.dates.axis).replace(/\s/g, ' '))];
  };
  expect(at(['2026-12-03T09:10', '2026-12-03T12:20'])).toEqual([['Dec 3, 2026, 9:10 AM', 'Dec 3, 2026, 12:20 PM'], ['10 AM', '11 AM', '12 PM']]);
  expect(at(['2026-12-31T23:30-02:00', '2027-01-01T02:00'])[0]).toEqual(['Jan 1, 2027, 1:30 AM', 'Jan 1, 2027, 2:00 AM']);
});

test('dates of an app\'s own work in a chart the build draws, without JavaScript', () => app(
  { 'index.html': `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>t</title></head><body>
  <sn-resource name="builds" src="file:./builds.json" type="Build[]"></sn-resource>
  <chart-plot data-sn-with="{ plot: charts.line(builds, { x: 'day', y: 'seconds', time: true, dates: { axis: { month: 'long' }, tip: { dateStyle: 'full' } } }), label: 'Dates' }"></chart-plot>
</body></html>` },
  async (dist) => {
    const { page: open, close } = await serve(dist);
    try {
      expect(readdirSync(dist, { recursive: true }).filter((f) => String(f).endsWith('.js'))).toEqual([]);
      const page = await open();
      expect(await page.locator('.x').allTextContents()).toEqual(['Dezember', 'Januar', 'Februar', 'März']);
      expect(await page.locator('.tip .strong').first().textContent()).toBe('Montag, 3. November 2025');
      expect(await page.locator('tbody th').first().textContent()).toBe('Montag, 3. November 2025');
      // the page sets no color-scheme: the light colors, also where the visitor's system is dark
      const stroke = () => page.locator('.line, path').first().evaluate((e) => getComputedStyle(e).stroke);
      expect(await stroke()).toBe('rgb(37, 125, 224)');
      await page.emulateMedia({ colorScheme: 'dark' });
      expect(await stroke()).toBe('rgb(37, 125, 224)');
      await page.addStyleTag({ content: '.chart { --chart-1: crimson }' });
      expect(await stroke()).toBe('rgb(220, 20, 60)');
    } finally { await close(); }
  },
));

test('no rows, equal rows and one row lay out without NaN', () => {
  for (const rows of [undefined, [], [{ t: 'a', v: 0 }], [{ t: 'a', v: 5 }, { t: 'b', v: 5 }]]) {
    const o = { x: 't', y: 'v' } as const, all = [line, area, bar, pie, doughnut].map((f) => f<{ t: string; v: number }>(rows, o));
    all.push(area<{ t: string; v: number }>(rows, { ...o, stacked: true }), bar<{ t: string; v: number }>(rows, { ...o, stacked: true, horizontal: true }), scatter<{ t: string; v: number }>(rows, { x: 'v', y: 'v', size: 'v' }));
    all.push(bar<{ t: string; v: number }>(rows?.map((r) => ({ ...r, t: '2026-01-01' })), { ...o, time: true }), line<{ t: string; v: number }>(rows, { ...o, time: true }), line<{ t: string; v: number }>(rows?.map((r) => ({ ...r, t: '2026-01-01' })), { ...o, time: true }));
    for (const p of all) expect(JSON.stringify({ ...p, total: 0, series: p.series.map((s) => ({ ...s, share: 0 })), spots: p.spots.map((s) => ({ ...s, share: 0 })) })).not.toMatch(/NaN|Infinity|null/);
  }
});
