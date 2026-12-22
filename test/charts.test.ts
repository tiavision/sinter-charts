// What the build makes of the fixture page, and the layout's edge cases.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { chromium } from 'playwright';
import { expect, test } from 'vitest';
import { build } from 'vite';
import sinter from '@tiaforge-ui/sinter/vite';
import { area, bar, doughnut, line, pie, scatter } from '../sinter/plot.js';

const PKG = resolve(import.meta.dirname, '..');

/** builds an app of its own with these pages: its modules in src/, and the package linked, as a workspace has it */
async function app(pages: Record<string, string>, run: (dist: string, files: string[]) => Promise<void> | void) {
  const root = mkdtempSync(join(tmpdir(), 'sinter-charts-'));
  try {
    for (const f of ['visits', 'browsers', 'pages']) cpSync(join(PKG, `fixtures/${f}.json`), join(root, f + '.json'));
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
  const browser = await chromium.launch();
  return {
    async page() {
      const page = await browser.newPage({ viewport: { width: 1250, height: 1600 } });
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
      Line: 12, Bars: 12, Area: 12, 'Stacked area': 12, 'Stacked bars': 12, 'Horizontal bars': 10, Pie: 8, Doughnut: 8, 'Scatter: load time by page size': 42, 'Bubbles: with visits': 42,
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
    } finally { await close(); }
  },
));

test('the fixture pages check with no error and no warning', () => {
  const r = spawnSync(process.execPath, [join(PKG, 'node_modules/@tiaforge-ui/sinter/dist/cli.js'), 'check'], { cwd: PKG, encoding: 'utf8' });
  expect(r.stdout + r.stderr).toMatch(/2 page\(s\), 0 error\(s\), 0 warning\(s\)/);
});

test('a missing value is a gap in a line, not a zero', () => {
  const p = line([{ t: 'a', v: 1 }, { t: 'b', v: null }, { t: 'c', v: 3 }, { t: 'd', v: 4 }], { x: 't', y: 'v' });
  expect(p.series[0]!.path).toBe('M0 75M66.67 25L100 0');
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

test('negative bars hang from zero, inside the axis', () => {
  const p = bar([{ t: 'a', v: 10 }, { t: 'b', v: -10 }], { x: 't', y: 'v' });
  expect(p.yTicks.map((t) => t.text)).toEqual(['-10', '-5', '0', '5', '10']);
  expect(p.series[0]!.bars.map((b) => [b.y, b.h])).toEqual([[0, 50], [50, 50]]);
});

test('stacked series start where the one before ends, negative bars below zero', () => {
  const rows = [{ t: 'a', v: 10, w: 10 }, { t: 'b', v: -5, w: 15 }, { t: 'c', v: null, w: 20 }], o = { x: 't', y: ['v', 'w'], stacked: true } as const;
  expect(bar(rows, o).yTicks.map((t) => t.text)).toEqual(['-10', '0', '10', '20']);
  expect(bar(rows, o).series.map((s) => s.bars.map((b) => [b.y, b.h]))).toEqual([[[33.33, 33.34], [66.67, 16.66]], [[0, 33.33], [16.67, 50], [0, 66.67]]]);
  const up = area([{ t: 'a', v: 1, w: 3 }, { t: 'b', v: null, w: 2 }], o);
  expect(up.series.map((s) => s.area)).toEqual(['M0 75L100 100V100H0Z', 'M0 0L100 50V100H0Z']);
});

test('an area closes every stretch of its line at zero', () => {
  expect(area([{ t: 'a', v: 4 }, { t: 'b', v: 2 }, { t: 'c', v: null }, { t: 'd', v: 4 }, { t: 'e', v: 0 }], { x: 't', y: 'v' }).series[0]!.area).toBe('M0 0L25 50V100H0ZM75 0L100 100V100H75Z');
});

test('horizontal bars run from the left, the first row on top, their long names cut', () => {
  const p = bar([{ t: 'a very long name of a thing', v: 10 }, { t: 'b', v: 5 }], { x: 't', y: 'v', horizontal: true });
  expect(p.series[0]!.bars.map((b) => [b.x, b.w])).toEqual([[0, 100], [0, 50]]);
  expect(p.series[0]!.bars[0]!.y).toBeLessThan(p.series[0]!.bars[1]!.y);
  expect([p.yTicks[0]!.text, p.gutter]).toEqual(['a very long name o…', 9]);
});

test('a pie is whole: one slice, empty and negative values left out, the smallest of many in "Other"', () => {
  expect(pie([{ t: 'a', v: 3 }, { t: 'b', v: 0 }, { t: 'c', v: null }, { t: 'd', v: -1 }], { x: 't', y: 'v' }).series).toMatchObject([{ label: 'a', text: '100%', path: 'M50 0A50 50 0 0 1 50 100A50 50 0 0 1 50 0L50 50Z' }]);
  const p = doughnut(Array.from({ length: 20 }, (_, i) => ({ t: 'n' + i, v: 20 - i })), { x: 't', y: 'v' });
  expect(p.series.map((s) => s.label)).toEqual(['n0', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'Other']);
  expect([p.total, p.spots.at(-1)!.end, p.cells[p.spots.at(-1)!.row * 2 + 1], p.n]).toEqual(['210', 1, 91, 20]);
});

test('scatter axes fit the points, points without a value are left out, and an area shows a size', () => {
  const rows = [{ x: 100, y: 1, s: 4, g: 'a' }, { x: 104, y: 3, s: 1, g: 'b' }, { x: null, y: 2, s: 1, g: 'a' }];
  const p = scatter(rows, { x: 'x', y: 'y', by: 'g' });
  expect([p.xTicks.map((t) => t.text), p.yTicks.map((t) => t.text)]).toEqual([['100', '101', '102', '103', '104'], ['1', '1.5', '2', '2.5', '3']]);
  expect(p.series.map((s) => [s.label, s.path])).toEqual([['a', 'M0 100h0'], ['b', 'M100 0h0']]);
  expect(scatter(rows, { x: 'x', y: 'y', size: 's' }).spots.map((s) => s.r)).toEqual([22, 11]);
});

test('small numbers keep their digits', () => {
  expect(line([{ t: 'a', v: 0.0012 }, { t: 'b', v: 0.004 }], { x: 't', y: 'v' }).yTicks.map((t) => t.text)).toEqual(['0', '0.001', '0.002', '0.003', '0.004']);
});

test('no rows, equal rows and one row lay out without NaN', () => {
  for (const rows of [undefined, [], [{ t: 'a', v: 0 }], [{ t: 'a', v: 5 }, { t: 'b', v: 5 }]]) {
    const o = { x: 't', y: 'v' } as const, all = [line, area, bar, pie, doughnut].map((f) => f<{ t: string; v: number }>(rows, o));
    all.push(area<{ t: string; v: number }>(rows, { ...o, stacked: true }), bar<{ t: string; v: number }>(rows, { ...o, stacked: true, horizontal: true }), scatter<{ t: string; v: number }>(rows, { x: 'v', y: 'v', size: 'v' }));
    for (const p of all) expect(JSON.stringify(p)).not.toMatch(/NaN|Infinity|null/);
  }
});
