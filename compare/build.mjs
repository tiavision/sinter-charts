// Builds the three apps: the same pages with sinter-charts, with Chart.js and with uPlot; and `base`, a page over the same
// API without a chart, whose JavaScript is the app's own. Each is built as an app of its own has it: in a folder outside
// this repository, with the packages in its node_modules (inside it, sinter takes the package's modules for the app's and
// bundles the layout twice), and a page at a time, so a page loads no chunk that was split for another.
//   node compare/build.mjs [app]
import { cpSync, mkdirSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import sinter from '@tiaforge-ui/sinter/vite';

const HERE = import.meta.dirname;
const apps = { base: ['remote'], sinter: ['static', 'remote', 'live', 'types'], chartjs: ['static', 'remote', 'live', 'tuned', 'types'], uplot: ['static', 'remote', 'live'] };
for (const [app, pages] of Object.entries(apps)) {
  if (process.argv[2] && process.argv[2] !== app) continue;
  const root = join(realpathSync(tmpdir()), 'sinter-charts-compare', app), modules = join(root, 'node_modules');
  rmSync(root, { recursive: true, force: true });
  cpSync(join(HERE, app), root, { recursive: true, filter: (f) => !/[\\/](node_modules|dist|dist-embed)$/.test(f) });
  mkdirSync(join(modules, '@tiaforge-ui/sinter-charts'), { recursive: true });
  for (const f of ['sinter', 'package.json']) cpSync(join(HERE, '..', f), join(modules, '@tiaforge-ui/sinter-charts', f), { recursive: true });
  for (const f of ['@tiaforge-ui/sinter', 'uplot', 'chart.js']) symlinkSync(join(HERE, '../node_modules', f), join(modules, f), 'dir');
  // `embed` is for a server that writes the data into the page; without one, the page asks for it as early as it can
  for (const out of ['dist', 'dist-embed']) rmSync(join(HERE, app, out), { recursive: true, force: true });
  for (const [out, embed, page] of [...pages.map((p) => ['dist', false, p]), ['dist-embed', true, 'remote']]) await build({
    root, configFile: false, logLevel: 'warn',
    plugins: [sinter({ embed, typecheck: true, libraries: app === 'sinter' ? ['@tiaforge-ui/sinter-charts'] : [] })],
    build: { rollupOptions: { input: join(root, page + '.html') }, outDir: join(HERE, app, out), emptyOutDir: false },
  });
}
