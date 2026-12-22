// The whole library: rows in, positions out. Pure and with no DOM, so the build runs it for data it knows,
// the early script for embedded data, and the page for live data.
import type { Bar, Kind, Options, Plot, Tick } from './sinter.types.js';

const X_LABELS = 6;
/** How many columns a long line is drawn in. */
const COLUMNS = 1000;

const pct = (n: number) => Math.round(n * 100) / 100;
const number = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** `charts.line(visits, { x: 'month', y: ['visits', { key: 'signups', label: 'sign-ups' }] })` */
export function line<T extends object>(rows: readonly T[] | null | undefined, options: Options<T>): Plot { return prepare(rows, options, 'line'); }

/** The same as bars, grouped when `y` lists several fields. */
export function bar<T extends object>(rows: readonly T[] | null | undefined, options: Options<T>): Plot { return prepare(rows, options, 'bar'); }

// Rows may be changed in place, so the fields the chart reads are copied out of them.
function prepare<T extends object>(rows: readonly T[] | null | undefined, { x, y }: Options<T>, kind: Kind): Plot {
  const series = (Array.isArray(y) ? y : [y]).map((s) => (typeof s === 'object' ? s : { key: s, label: s }));
  const cells: (string | number | null)[] = [];
  for (const r of rows ?? []) {
    cells.push(String(r[x as keyof T] ?? ''));
    for (const s of series) cells.push(number(r[s.key as keyof T]));
  }
  return layout(cells, series.map((s) => String(s.label ?? s.key)), kind);
}

function layout(cells: readonly (string | number | null)[], labels: readonly string[], kind: Kind): Plot {
  const width = labels.length + 1, n = cells.length / width;
  const value = (i: number, k: number) => cells[i * width + 1 + k] as number | null;

  let min = 0, max = 0;
  for (let i = 0; i < n; i++) for (let k = 0; k < labels.length; k++) {
    const v = value(i, k);
    if (v !== null) { if (v < min) min = v; if (v > max) max = v; }
  }
  const step = niceStep((max - min) / 4 || 1);
  const low = Math.floor(min / step) * step, high = Math.ceil(max / step) * step || step;
  const Y = (v: number) => pct(100 - ((v - low) / (high - low)) * 100);
  // lines run from edge to edge, bars sit in the middle of their slot
  const X = (i: number) => pct(kind === 'bar' ? ((i + 0.5) * 100) / n : n > 1 ? (i / (n - 1)) * 100 : 50);
  const slot = n ? 100 / n : 100;

  const zero = Y(0), group = slot * 0.7, one = group / labels.length;
  const every = Math.max(1, Math.ceil(n / X_LABELS));

  const yTicks: Tick[] = [];
  if (n) for (let i = 0, count = Math.round((high - low) / step); i <= count; i++) yTicks.push({ at: Y(low + i * step), text: format(low + i * step) });

  return {
    kind,
    dense: n > COLUMNS / 2,
    series: labels.map((label, k) => {
      const bars: Bar[] = [];
      if (kind === 'line') return { label, path: pathOf(n, (i) => value(i, k), X, Y), bars };
      for (let i = 0; i < n; i++) {
        const v = value(i, k);
        if (v !== null) bars.push({ x: pct(i * slot + (slot - group) / 2 + k * one + one * 0.04), w: pct(one * 0.92), y: Math.min(Y(v), zero), h: pct(Math.abs(Y(v) - zero)) });
      }
      return { label, path: '', bars };
    }),
    yTicks,
    xTicks: Array.from({ length: Math.ceil(n / every) }, (_, j) => ({ at: X(j * every), text: cells[j * every * width] as string })),
    n, cells, labels, low, high,
    tipWidth: 40 + 7 * Math.max(longest(cells.filter((_, i) => i % width === 0)), longest(labels) + longest(yTicks.map((t) => t.text)) + 3),
  };
}

/**
 * A line's path, a missing value a gap in it. Past two points a column, only each column's lowest and highest are in it
 * (and the ends of every stretch): columns are about as wide as the stroke, so the line looks the same, and the browser
 * has far less to draw.
 */
function pathOf(n: number, value: (i: number) => number | null, X: (i: number) => number, Y: (v: number) => number): string {
  const size = n > COLUMNS * 2 ? n / COLUMNS : 1;
  let path = '', pen = false;
  for (let i = 0; i < n; ) {
    if (value(i) === null) { pen = false; i++; continue; }
    const first = i, end = Math.max(i + 1, Math.min(n, Math.ceil((Math.floor(i / size) + 1) * size)));
    let low = i, high = i;
    for (let v; i < end && (v = value(i)) !== null; i++) { if (v < value(low)!) low = i; if (v > value(high)!) high = i; }
    const points = [Math.min(low, high), Math.max(low, high)];
    if (!pen) points.unshift(first);
    if (i === n || value(i) === null) points.push(i - 1);
    let last = -1;
    for (const j of points) if (j > last) { path += `${pen ? 'L' : 'M'}${X(j)} ${Y(value(j)!)}`; pen = true; last = j; }
  }
  return path;
}

/** no text measuring without a browser: a width that fits the longest line at 12px, about 7px a character */
const longest = (texts: readonly unknown[]) => texts.reduce<number>((n, t) => Math.max(n, String(t).length), 0);

/** 1, 2, 2.5 or 5 times a power of ten */
function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}

/** 12,500 and 0.25, as in <chart-tip> and <chart-table>: without Intl, which the build does not run */
const format = (v: number) => String(Number(v.toFixed(2))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
