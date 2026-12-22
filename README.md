# sinter-charts

Line and bar charts for [sinter](https://github.com/tiaforge/sinter), drawn as SVG by the build, the early script or the
page, whichever knows the data first. An early version: private, not published.

**Needs a sinter newer than 0.24.0** for charts whose data arrives or changes in the browser: up to 0.24.0, lists nested
inside an `<svg>` render nothing there ([tiaforge/sinter#194](https://github.com/tiaforge/sinter/pull/194)), so bars, dots
and tooltip values are missing. Charts the build draws work with 0.24.0.

```html
<sn-resource name="visits" src="/api/visits" type="Month[]"></sn-resource>
<chart-plot data-sn-with="{ plot: charts.line(visits, { x: 'month', y: ['visits', { key: 'signups', label: 'sign-ups' }] }), label: 'Visits per month' }"></chart-plot>
```

- `charts.line(rows, { x, y })` and `charts.bar(rows, { x, y })` lay a chart out: a pure function (`sinter/plot.ts`), so
  it folds at build time. The fields are typed by the rows: a misspelled one is `SN208`.
- `<chart-plot>` draws it. Positions are percentages, so it is responsive without a `ResizeObserver`. Where the build
  knows the data, every point's tooltip is in the HTML and shown with `:hover`, with no script. Where data arrives or
  changes in the browser, there is one tooltip, and the table's rows only while it is open.
- The layout is the only TypeScript. Tooltips, the table and the pointer are sinter markup: state, handlers and bindings,
  no component script.
- Colors: `--chart-1` … `--chart-4`, `--chart-surface`; height: `--chart-height`.

## Compared with Chart.js

`compare/` has the same pages twice: with this package, and with a Chart.js 4.6.3 component as
[islands.md](https://github.com/tiaforge/sinter/blob/main/docs/islands.md) shows it, tree-shaken and with its animation off. `npm run compare` builds and
measures them. Medians of 5 loads in Chromium with a 412px viewport, 1.6 Mbit/s, 150 ms latency, 4x CPU slowdown
(2026-12-22):

| Two charts on a page | sinter-charts | Chart.js |
| --- | --- | --- |
| Data from a file: JavaScript, gzip | 0 kB | 80 kB |
| Data from a file: charts on screen | 0.42 s | 1.13 s |
| Data from an API: JavaScript, gzip | 25 kB | 80 kB |
| Data from an API: charts on screen | 0.86 s | 1.02 s |
| API data embedded by the server: charts on screen | 0.48 s | 1.09 s |

Of the 80 kB, about 63 are Chart.js; the rest is sinter's runtime.

Every point of a line replaced (desktop speed, medians of 60 updates). "Tuned" is Chart.js set up as its
[performance guide](https://www.chartjs.org/docs/latest/general/performance.html) says: prepared data, a linear axis with
known ends, decimation, no label measuring (`compare/chartjs/src/components/tuned-chart.ts`).

| Main thread, until the frame is done | sinter-charts | Chart.js | Chart.js, tuned |
| --- | --- | --- | --- |
| 12 points | 1.3 ms | 3.7 ms | 3.3 ms |
| 100 points | 1.3 ms | 4.1 ms | 3.2 ms |
| 1,000 points | 1.9 ms | 11.9 ms | 7.7 ms |
| 10,000 points | 4.7 ms | 40 ms | 13.8 ms |

| CPU of the whole browser per update | sinter-charts | Chart.js | Chart.js, tuned |
| --- | --- | --- | --- |
| 12 points | 5.5 ms | 10 ms | 9 ms |
| 100 points | 7 ms | 8.5 ms | 8 ms |
| 1,000 points | 11 ms | 18.5 ms | 12.5 ms |
| 10,000 points | 20 ms | 52.5 ms | 20 ms |

The second table includes drawing the pixels on other threads, measured without a GPU. A line of more than 2,000 points
is drawn from the lowest and highest point of each of 1,000 columns, so every peak stays. The number is fixed, since the
build does not know a chart's width: a very noisy line shows hairline gaps when the chart is wider than about 1,000px.

## What is missing

- Tooltips are pointer only; the table is what a keyboard or a screen reader has.
- A chart the build draws has no tooltips and no table past 200 points: they would all be in the HTML.
- A chart that waits for an API shifts the layout slightly when its data arrives (CLS 0.01; Chart.js: 0).
- No time scale (rows are evenly spaced), stacking, areas, pies, locale number formats or more than four series colors.

## Working on it

```sh
npm ci
npx playwright install chromium
npm run typecheck
npm test
```

The live chart's test fails with sinter 0.24.0, for the reason above. Until the fix is released, use a checkout of sinter
that has it: `npm ci && npm run build` there, then `npm link <path to it>` here.
