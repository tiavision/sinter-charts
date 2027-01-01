# sinter-charts

Line, area, bar, pie, doughnut, scatter and bubble charts for [sinter](https://github.com/tiaforge/sinter), drawn as SVG by the build, the early script or the
page, whichever knows the data first. An early version, not on npm yet.

Needs sinter 0.27.0 or newer.

## Using it in an app

```js
// vite.config.js
sinter({ libraries: ['@tiaforge-ui/sinter-charts'] })
```

```ts
// src/sinter.helpers.ts: its helpers, under a name the app chooses
export * as charts from '@tiaforge-ui/sinter-charts';
```

```html
<sn-resource name="visits" src="/api/visits" type="Month[]"></sn-resource>
<chart-plot data-sn-with="{ plot: charts.line(visits, { x: 'month', y: ['visits', { key: 'signups', label: 'sign-ups' }] }), label: 'Visits per month' }"></chart-plot>
```

## What it draws

Each picture is the `plot` below it in a `<chart-plot>`, over the made-up data in `fixtures/`. `npm run pictures` makes
them again.

<table>
<tr>
<td width="50%" valign="top">

**Line**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/line-dark.png"><img alt="Line chart" src="docs/pictures/line-light.png" width="400"></picture>

```js
charts.line(visits, {
  x: 'month',
  y: [
    'visits',
    { key: 'signups', label: 'sign-ups' }
  ],
})
```

</td>
<td width="50%" valign="top">

**Area**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/area-dark.png"><img alt="Area chart" src="docs/pictures/area-light.png" width="400"></picture>

```js
charts.area(visits, {
  x: 'month',
  y: 'visits',
})
```

</td>
</tr>
<tr>
<td width="50%" valign="top">

**Stacked area**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/stacked-area-dark.png"><img alt="Stacked area chart" src="docs/pictures/stacked-area-light.png" width="400"></picture>

```js
charts.area(visits, {
  x: 'month',
  y: ['visits', 'signups'],
  stacked: true,
})
```

</td>
<td width="50%" valign="top">

**Line over time**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/time-dark.png"><img alt="Line over time chart" src="docs/pictures/time-light.png" width="400"></picture>

```js
charts.line(builds, {
  x: 'day',
  y: 'seconds',
  time: true,
})
```

</td>
</tr>
<tr>
<td width="50%" valign="top">

**Bars**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/bars-dark.png"><img alt="Bars chart" src="docs/pictures/bars-light.png" width="400"></picture>

```js
charts.bar(visits, {
  x: 'month',
  y: 'signups',
})
```

</td>
<td width="50%" valign="top">

**Stacked bars**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/stacked-bars-dark.png"><img alt="Stacked bars chart" src="docs/pictures/stacked-bars-light.png" width="400"></picture>

```js
charts.bar(visits, {
  x: 'month',
  y: ['visits', 'signups'],
  stacked: true,
})
```

</td>
</tr>
<tr>
<td width="50%" valign="top">

**Horizontal bars**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/horizontal-bars-dark.png"><img alt="Horizontal bars chart" src="docs/pictures/horizontal-bars-light.png" width="400"></picture>

```js
charts.bar(browsers, {
  x: 'name',
  y: 'visits',
  horizontal: true,
})
```

</td>
<td width="50%" valign="top">

**Bars and a line**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/bars-line-dark.png"><img alt="Bars and a line chart" src="docs/pictures/bars-line-light.png" width="400"></picture>

```js
charts.bar(visits, {
  x: 'month',
  y: [
    'visits',
    { key: 'goal', line: true }
  ],
})
```

</td>
</tr>
<tr>
<td width="50%" valign="top">

**Pie**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/pie-dark.png"><img alt="Pie chart" src="docs/pictures/pie-light.png" width="400"></picture>

```js
charts.pie(browsers, {
  x: 'name',
  y: 'visits',
})
```

</td>
<td width="50%" valign="top">

**Doughnut**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/doughnut-dark.png"><img alt="Doughnut chart" src="docs/pictures/doughnut-light.png" width="400"></picture>

```js
charts.doughnut(browsers, {
  x: 'name',
  y: 'visits',
})
```

</td>
</tr>
<tr>
<td width="50%" valign="top">

**Scatter**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/scatter-dark.png"><img alt="Scatter chart" src="docs/pictures/scatter-light.png" width="400"></picture>

```js
charts.scatter(pages, {
  x: 'size',
  y: 'time',
  by: 'team',
  title: 'page',
})
```

</td>
<td width="50%" valign="top">

**Bubbles**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/bubbles-dark.png"><img alt="Bubbles chart" src="docs/pictures/bubbles-light.png" width="400"></picture>

```js
charts.scatter(pages, {
  x: 'size',
  y: 'time',
  size: 'visits',
  by: 'team',
  title: 'page',
})
```

</td>
</tr>
<tr>
<td width="50%" valign="top">

**Not from zero**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/not-zero-dark.png"><img alt="Line chart whose axis does not start at zero" src="docs/pictures/not-zero-light.png" width="400"></picture>

```js
charts.line(builds, {
  x: 'day',
  y: 'seconds',
  time: true,
  zero: false,
  format: { suffix: ' s' },
})
```

</td>
<td width="50%" valign="top">

**Money**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/money-dark.png"><img alt="Bars chart with amounts in euros" src="docs/pictures/money-light.png" width="400"></picture>

```js
charts.bar(visits, {
  x: 'month',
  y: 'cost',
  format: { style: 'currency', currency: 'EUR' },
})
```

</td>
</tr>
<tr>
<td width="50%" valign="top">

**Bars over time**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/bars-time-dark.png"><img alt="Bars over time, with gaps at the weekends" src="docs/pictures/bars-time-light.png" width="400"></picture>

```js
charts.bar(sales, {
  x: 'day',
  y: 'orders',
  time: true,
})
```

</td>
<td width="50%" valign="top">

**A target, and titles**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/target-dark.png"><img alt="Bars with a line at the target and titles on both axes" src="docs/pictures/target-light.png" width="400"></picture>

```js
charts.bar(visits, {
  x: 'month',
  y: 'visits',
  lines: [{ y: 8000, label: 'target' }],
  xTitle: '2026',
  yTitle: 'visits',
})
```

</td>
</tr>
<tr>
<td width="50%" valign="top">

**An event**

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/event-dark.png"><img alt="Line over time with an upright line at an event" src="docs/pictures/event-light.png" width="400"></picture>

```js
charts.line(builds, {
  x: 'day',
  y: 'seconds',
  time: true,
  lines: [{ x: '2025-12-12', label: 'new cache' }],
})
```

</td>
</tr>
</table>

### Sparklines

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/spark-dark.png"><img alt="A line of text with two sparklines" src="docs/pictures/spark-light.png" width="400"></picture>

A line as small as a word, for a number's trend beside it or in a table's row. `<chart-spark>` draws what `charts.spark` lays out, from
rows and a field or from a list of numbers:

```html
<chart-spark data-sn-with="{ plot: charts.spark(visits, { y: 'visits' }), label: 'Visits, rising' }"></chart-spark>
<chart-spark data-sn-with="{ plot: charts.spark(server.load, { area: true, color: 'crimson' }), label: 'Load' }"></chart-spark>
```

It fits its values, and ends in a dot at the last one. `zero: true` starts it at zero, and `area: true` does so too and fills it. It has no
tooltip and no table, so its `label`, which a screen reader reads, should say what it shows.

## Options

| Chart | Call |
| --- | --- |
| Line | `charts.line(rows, { x, y, time, dates, zero, min, max, lines, format })` |
| Area | `charts.area(rows, { x, y, time, dates, stacked, min, max, lines, format })` |
| Bars | `charts.bar(rows, { x, y, time, dates, stacked, horizontal, min, max, lines, format })` |
| Bars and lines | `charts.bar(rows, { x, y: ['visits', { key: 'goal', line: true }] })` |
| Pie, doughnut | `charts.pie(rows, { x, y, format })`, `charts.doughnut(rows, { x, y, format })`: `x` names the slices |
| Scatter, bubbles | `charts.scatter(rows, { x, y, by, title, size, lines })`: a color per value of `by`, a bubble's area is `size` |

- `y` of a line, an area or bars is a field or a list of them. A field is its name, or `{ key, label, color, format }`.
- `time: true`: `x` is an ISO date or time, or milliseconds. Rows are sorted and as far apart as their times, the labels
  are round dates, and rows without a valid time are left out. Times are shown in UTC, the same in the build and in every
  browser; one without an offset is taken as UTC.
- Bars with `time: true` are as wide as the shortest time between two rows allows, so a day without a row is a gap. Give them
  one row per day, week or month: over single moments they are hairlines. Their labels are the rows' own dates.
- Where there is no room for all labels below a chart, on a phone for one, every second one or more are left out, with CSS
  alone. Names are cut after 19 characters; `horizontal` bars have room for each of them.
- A missing value (`null`) is a gap in a line, and a value with none beside it a dot.
- `zero: false`: a line's axis fits its values instead of starting at zero, for a weight or a temperature. Areas and bars show
  a value by their size, so theirs always has the zero (`SN208`).
- `min`, `max`: the axis reaches at least there, for a scale that ends at 100 or two charts side by side. It goes on to
  the next round number, and further where a value is: nothing is cut off.
- `lines`: lines at values to compare with, over the data: `[{ y: 8000, label: 'target', color: 'crimson' }]`. `y` is a value,
  so in horizontal bars the line is upright; a scatter chart also takes `{ x: 60 }`. Without a `label` it shows the value. The axis reaches to it.
  With `time: true` also `{ x: '2026-12-12', label: 'release' }`, an upright line at a date or time; one outside the rows' times is left out.
  Labels of lines close to each other are put above, below and at the other end, for up to about four.
- `xTitle`, `yTitle`: what the axis of `x` and the one of the values are. A scatter chart has its fields' labels there, unless you
  give others, or `''` for none.
- `format`: how numbers are written on the axis, in the tooltip and in the table: the options of
  [`Intl.NumberFormat`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat/NumberFormat#options),
  so currencies, percent and decimals are in the page's language too, and `suffix`, a text after the number for any other
  unit: `{ style: 'currency', currency: 'EUR' }`, `{ style: 'percent' }` (0.25 is 25%), `{ minimumFractionDigits: 2 }`,
  `{ suffix: ' kWh' }`. It is the chart's or a field's own; the axis has the one all its fields share, else the chart's.
  An axis leaves out the decimals of whole numbers (€50). In a scatter chart each field has its own.
- `dates`, with `time: true`: how dates are written, `axis` below the plot and `tip` in the tooltip and the table, each the
  options of [`Intl.DateTimeFormat`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat/DateTimeFormat#options)
  but its time zone: `{ axis: { month: 'short', year: '2-digit' }, tip: { dateStyle: 'full' } }`. The labels stay where they
  are, so name a unit as small as their steps, or two of them read the same. The build writes them too, so a chart over a file needs no JavaScript.
- Numbers and dates are in the page's language, through sinter's `number()` and `date()`. Give the page a `<html lang>`:
  without one the browser decides, so a chart over a file needs JavaScript. An API's charts pay for `Intl` in the browser:
  about 60 ms of their first paint in the comparison below, on a slowed-down CPU.
- With a keyboard a chart is one stop for Tab: the arrow keys go from row to row, or from point to point, and a screen reader
  says the values. That works without a script too. There, two charts of a page with the same `label` and the same data are one stop together.
- On a page from right to left a chart still goes from left to right.
- Bars and lines share one axis: two scales in one chart mislead. Horizontal bars have no lines and no time axis.
- Each call lays a chart out: a pure function (`sinter/plot.ts`), so it folds at build time. The fields are typed by the
  rows: a misspelled one, or a text where a number belongs, is `SN208`.
- A pie has at most eight slices: the smallest of more are one, "Other", in the page's language (`other` names it). The table has them all.
- `<chart-plot>` draws it. Positions are percentages, so it is responsive without a `ResizeObserver`. Where the build
  knows the data, every point's tooltip is in the HTML and shown with `:hover`, with no script. Where data arrives or
  changes in the browser, there is one tooltip, and the table's rows only while it is open.
- The layout is the only TypeScript. Tooltips, the table and the pointer are sinter markup: state, handlers and bindings,
  no component script.
- Slots: `empty` is shown in the plot's place while there are no rows, `table` is the text that opens the table. Without it that text
  is in the page's language: English, Danish, Dutch, French, German, Italian, Norwegian, Polish, Portuguese, Spanish or Swedish, else English:

  ```html
  <chart-plot data-sn-with="{ plot: charts.line(visits, { x: 'month', y: 'visits' }), label: 'Visits' }">
    <p slot="empty" data-sn-text="$meta.visits.loading ? 'Loading…' : 'No visits yet'"></p>
    <span slot="table">As a table</span>
  </chart-plot>
  ```

## Styling

A chart takes its text color and font from the page. The rest are CSS variables, set for the whole page (`:root`) or around one
chart, so a styled chart needs no JavaScript either:

| Variable | What | Default |
| --- | --- | --- |
| `--chart-1` … `--chart-8` | the colors of the series, slices or groups, in order | eight, for light and dark |
| `--chart-surface` | the color behind the chart, seen between slices and around dots | `Canvas` |
| `--chart-height` | the plot's height | `14rem` |
| `--chart-text-size` | the text of the axes and the tooltip, which grows with it | `0.75rem` |
| `--chart-grid` | the grid lines' color, `transparent` for none | the text color, 14% |
| `--chart-line-width` | of a line | `2px` |
| `--chart-area-opacity` | of an area that is not stacked | `0.2` |
| `--chart-bar-radius` | the corners of a bar | `2px` |
| `--chart-spark-width`, `--chart-spark-height`, `--chart-spark-line-width` | of a sparkline | `6em`, `1.25em`, `1.5px` |
| `--chart-tip`, `--chart-tip-border`, `--chart-tip-text` | the tooltip's colors | `--chart-surface`, the text color at 25%, the text color |

A series of a line, an area or a bar chart can have its own `color`, any CSS color, `var(…)` included. It keeps it wherever
it is in the list:

<table><tr><td>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/pictures/styled-dark.png"><img alt="Styled chart" src="docs/pictures/styled-light.png" width="400"></picture>
</td><td>

```css
.styled {
  --chart-1: #0f766e;
  --chart-line-width: 3px;
  --chart-grid: transparent;
  --chart-bar-radius: 6px;
  --chart-text-size: 0.875rem;
  --chart-tip: #1e293b;
  --chart-tip-text: white;
  font-family: Georgia, serif;
}
```

```js
charts.bar(visits, { x: 'month', y: [
  'visits',
  { key: 'goal', line: true,
    color: 'crimson' },
] })
```

</td></tr></table>

- The default colors follow the page's CSS `color-scheme` (`:root { color-scheme: light dark }`); without one they are the
  light ones.
- The default colors have a contrast of 3:1 or more on white, and in the dark on a dark page. They are chosen for color-blind readers next to each other; your own are not checked. Past three groups in a
  scatter chart, some of the defaults are hard to tell apart too.
- Lines of more than 1,500 points are drawn for a width of 2px: thinner ones can show gaps in a wide chart.

## Compared with uPlot and Chart.js

`compare/` has the same pages three times: with this package, with uPlot 1.6.32 and with Chart.js 4.6.3, each of the two in a component as
[islands.md](https://github.com/tiaforge/sinter/blob/main/docs/islands.md) shows it; Chart.js is tree-shaken and has its
animation off. `npm run compare` builds and measures them. Medians of 5 loads in Chromium with a 412px viewport,
1.6 Mbit/s, 150 ms latency, 4x CPU slowdown (2027-01-01, sinter 0.27.0). The JavaScript is what the charts add: a page over the same API without
a chart has 17 kB, sinter's runtime and the app's own, which is not counted. Each page is built as an app of its own.

| Two charts on a page | sinter-charts | uPlot | Chart.js |
| --- | --- | --- | --- |
| Data from a file: JavaScript, gzip | 0 kB | 31 kB | 72 kB |
| Data from a file: charts on screen | 0.41 s | 0.63 s | 0.95 s |
| Data from an API: JavaScript, gzip | 18 kB | 16 kB | 57 kB |
| Data from an API: charts on screen | 0.58 s | 0.72 s | 1.01 s |
| API data embedded by the server: charts on screen | 0.55 s | 0.65 s | 0.95 s |

A chart is on screen once its data is drawn, not only its axes. With data from a file, the other two bring sinter's runtime with them,
as they need a script there: it is counted, and the page with sinter-charts has none. About 9 of the 18 kB are for the early script, which
draws the charts before the page's own code has loaded. `sinter({ firstPaint: { draw: false } })` leaves it out, for the whole app:
the charts are then on screen about 0.08 s later. With the data embedded by the server, the charts add 21 kB.
The charts of a page share their code: eight of them, line and bar charts, add 18 kB as well.

Every point of a line replaced (desktop speed, 2026-12-22, medians of 60 updates, of 30 for 100,000 points; making the new data is
included, most of the time at 100,000). "Tuned" is Chart.js set up as its
[performance guide](https://www.chartjs.org/docs/latest/general/performance.html) says: prepared data, a linear axis with
known ends, decimation, no label measuring (`compare/chartjs/src/components/tuned-chart.ts`).

| Main thread, until the frame is done | sinter-charts | uPlot | Chart.js | Chart.js, tuned |
| --- | --- | --- | --- | --- |
| 12 points | 1.5 ms | 1.6 ms | 3.5 ms | 3.4 ms |
| 100 points | 1.4 ms | 1.8 ms | 4.1 ms | 3.4 ms |
| 1,000 points | 1.9 ms | 4.6 ms | 11.8 ms | 8 ms |
| 10,000 points | 4.1 ms | 9.9 ms | 38.3 ms | 13.4 ms |
| 100,000 points | 22.7 ms | 31.1 ms | 488 ms | 32.7 ms |

| CPU of the whole browser per update | sinter-charts | uPlot | Chart.js | Chart.js, tuned |
| --- | --- | --- | --- | --- |
| 12 points | 6.5 ms | 6.5 ms | 10 ms | 9 ms |
| 100 points | 6.5 ms | 5 ms | 9 ms | 8.5 ms |
| 1,000 points | 12.5 ms | 9 ms | 19 ms | 14 ms |
| 10,000 points | 15 ms | 16 ms | 52.5 ms | 20 ms |
| 100,000 points | 63 ms | 54 ms | 668 ms | 60 ms |

In total CPU, uPlot is ahead or level at every size: the browser draws an SVG line on other threads,
which keeps the page free but costs a little more. The second table includes that, measured without a GPU.

A line of more than 1,500 points is drawn from the lowest and highest point of each of 750 columns, so every peak stays.
Where it is noisy, each column is an upright stroke of its own, which takes the browser about half the work of a joined line.
The number is fixed, since the build does not know a chart's width: a very noisy line shows hairline gaps when the chart is
wider than about 1,500px.

The other types, main thread and CPU of the whole browser per update:

| Chart | sinter-charts | Chart.js |
| --- | --- | --- |
| Stacked bars, 2 × 100 | 3.8 / 13 ms | 5.6 / 14 ms |
| Stacked bars, 2 × 1,000 | 17.3 / 39 ms | 17.4 / 34 ms |
| Stacked area, 2 × 1,000 | 3.6 / 34 ms | 35.2 / 44 ms |
| Pie, 8 slices | 2.2 / 8 ms | 3 / 7 ms |
| Scatter, 100 points | 1.6 / 7 ms | 3.4 / 8 ms |
| Scatter, 1,000 points | 2.4 / 18 ms | 6.1 / 12 ms |
| Scatter, 10,000 points | 11 / 57 ms | 25.3 / 34 ms |

Many points are where a canvas is better: SVG keeps the page free, but takes about twice the CPU to draw them. Past 2,000
points the dots are small squares, which halves it.

## What is missing

- A series of a stacked area that goes from above zero to below it is drawn as two areas, which overlap in time between the two rows.
- A chart the build draws has no tooltips and no table past 200 points: they would all be in the HTML.
- A chart that waits for an API shifts the layout slightly when its data arrives (CLS 0.01; uPlot and Chart.js: 0), and one with titles by their room.
- No logarithmic scale, radar charts, time zones or more than eight series colors.
- Scatter charts and horizontal bars have no time axis.
- 10,000 rows on a time axis take about 8 ms more per update than evenly spaced ones.

## Working on it

```sh
npm ci
npx playwright install chromium
npm run typecheck
npm test
```

`BROWSER=firefox npm test` and `BROWSER=webkit npm test` run the tests in Firefox's and Safari's engines, after `npx playwright install firefox webkit`. GitHub runs all three.
