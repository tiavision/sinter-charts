// The README's pictures: every chart of the fixture page and its line with sparklines, light and dark (docs/pictures/<name>-<scheme>.png).
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { build } from 'vite';
import sinter from '@tiaforge-ui/sinter/vite';

const PKG = join(import.meta.dirname, '..'), OUT = join(PKG, 'docs/pictures');
const NAMES = {
  Line: 'line', Bars: 'bars', Area: 'area', 'Stacked area': 'stacked-area', 'Stacked bars': 'stacked-bars', 'Horizontal bars': 'horizontal-bars', Pie: 'pie', Doughnut: 'doughnut',
  'Scatter: load time by page size': 'scatter', 'Bubbles: with visits': 'bubbles', 'Time axis: build time': 'time', 'Bars and a line': 'bars-line', 'Bars over time: orders': 'bars-time', 'With a target': 'target', 'With an event': 'event', Styled: 'styled', 'Not from zero': 'not-zero', Money: 'money',
};
const root = mkdtempSync(join(tmpdir(), 'sinter-charts-pictures-')), browser = await chromium.launch();
try {
  for (const f of readdirSync(join(PKG, 'fixtures'))) if (/\.json$|^index\.html$/.test(f)) cpSync(join(PKG, 'fixtures', f), join(root, f));
  for (const f of ['sinter.helpers.ts', 'sinter.types.ts']) cpSync(join(PKG, 'fixtures', f), join(root, 'src', f));
  mkdirSync(join(root, 'node_modules/@tiaforge-ui'), { recursive: true });
  symlinkSync(PKG, join(root, 'node_modules/@tiaforge-ui/sinter-charts'), 'dir');
  symlinkSync(join(PKG, 'node_modules/@tiaforge-ui/sinter'), join(root, 'node_modules/@tiaforge-ui/sinter'), 'dir');
  await build({ root, configFile: false, logLevel: 'warn', plugins: [sinter({ libraries: ['@tiaforge-ui/sinter-charts'] })] });
  const dist = join(root, 'dist'), css = readdirSync(join(dist, 'assets')).filter((f) => f.endsWith('.css')).map((f) => readFileSync(join(dist, 'assets', f), 'utf8')).join('');
  mkdirSync(OUT, { recursive: true });
  // GitHub's page colors, which the gaps between bars and slices take
  for (const [colorScheme, surface] of [['light', '#ffffff'], ['dark', '#0d1117']]) {
    const page = await browser.newPage({ colorScheme, viewport: { width: 420, height: 6000 }, deviceScaleFactor: 2 });
    await page.setContent(readFileSync(join(dist, 'index.html'), 'utf8'));
    await page.addStyleTag({ content: `${css} body { background: ${surface}; --chart-surface: ${surface}; --chart-height: 11rem } main { margin: 0 } figure { padding: 0.5rem } details { display: none }` });
    for (const figure of await page.locator('figure').all()) {
      const name = NAMES[await figure.locator('figcaption').textContent()];
      if (!name) throw new Error('a chart of the fixture page has no name here');
      if (name === 'line' || name === 'styled' || name === 'money') { const box = await figure.locator('.over').boundingBox(); await page.mouse.move(box.x + box.width * 0.36, box.y + 60); }
      await figure.screenshot({ path: join(OUT, `${name}-${colorScheme}.png`) });
    }
    await page.locator('main > p').screenshot({ path: join(OUT, `spark-${colorScheme}.png`) });
    await page.close();
  }
} finally { await browser.close(); rmSync(root, { recursive: true, force: true }); }
