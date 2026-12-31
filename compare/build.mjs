// Builds the three apps: the same pages with sinter-charts, with Chart.js and with uPlot; and `base`, a page over the same
// API without a chart, whose JavaScript is the app's own.
//   node compare/build.mjs [app]
import { mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import sinter from '@tiaforge-ui/sinter/vite';

const HERE = import.meta.dirname;
const apps = { base: ['remote'], sinter: ['static', 'remote', 'live', 'types'], chartjs: ['static', 'remote', 'live', 'tuned', 'types'], uplot: ['static', 'remote', 'live'] };
for (const [app, pages] of Object.entries(apps)) {
  if (process.argv[2] && process.argv[2] !== app) continue;
  const root = join(HERE, app);
  const scope = join(root, 'node_modules/@tiaforge-ui');
  rmSync(join(root, 'node_modules'), { recursive: true, force: true });
  mkdirSync(scope, { recursive: true });
  symlinkSync(join(HERE, '..'), join(scope, 'sinter-charts'), 'dir');
  symlinkSync(join(HERE, '../node_modules/@tiaforge-ui/sinter'), join(scope, 'sinter'), 'dir');
  // `embed` is for a server that writes the data into the page; without one, the page asks for it as early as it can
  for (const [out, embed] of [['dist', false], ['dist-embed', true]]) await build({
    root, configFile: false, logLevel: 'warn',
    plugins: [sinter({ embed, typecheck: true, libraries: app === 'sinter' ? ['@tiaforge-ui/sinter-charts'] : [] })],
    build: { rollupOptions: { input: pages.map((p) => join(root, p + '.html')) }, outDir: join(root, out), emptyOutDir: true },
  });
}
