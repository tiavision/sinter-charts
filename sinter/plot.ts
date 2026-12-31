// The whole library: rows in, positions out. Pure and with no DOM, so the build runs it for data it knows,
// the early script for embedded data, and the page for live data.
import { dateFormat, rowTicks, timeOf, timeTicks } from './time.js';
import type { AreaOptions, Bar, BarField, BarOptions, Cells, DateFormat, Dates, Field, Format, KeyOf, LineOptions, PieOptions, Plot, Reference, ScatterLine, ScatterOptions, Series, Spark, SparkOptions, Spot, Tick, TimeLine, ValueLine, ValueAxis, Written } from './sinter.types.js';

type Rows<T> = readonly T[] | null | undefined;
const X_LABELS = 6, Y_LABELS = 12;
/** How many columns a long line is drawn in: next to each other, strokes of 2px leave no gaps in a plot of up to 1,500px. */
const COLUMNS = 750;
/** Past how many rows, or points, a chart is drawn the cheap way: no round joins and ends. */
const DENSE_LINE = 500, DENSE_SCATTER = 2000;
/** How much of the plot's height, in percent, a column shares with the one before for both to be upright strokes: about 7px. */
const OVERLAP = 3;
/** A pie's slices, "Other" included: as many as there are colors. */
const SLICES = 8;
const BUBBLE = 22;
/** The longest name on an axis, in characters. */
const NAME = 19;
/** The name of a pie's smallest slices, which the markup writes in the page's language. */
const REST = '…';
/** Past how many rows a chart has no tooltips in the HTML. */
const IN_HTML = 200;
/** As wide as a plot is on the smallest phones, in em: labels that fit there are always shown. */
const NARROWEST = 16;
const PLAIN: Written = { options: {}, suffix: '' };

const pct = (n: number) => Math.round(n * 100) / 100;
const number = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const keyOf = <T extends object>(f: Field<T>) => (typeof f === 'object' ? f.key : f);
const labelOf = <T extends object>(f: Field<T>) => String(typeof f === 'object' ? f.label ?? f.key : f);

const formatOf = <T extends object>(f: Field<T>, all?: Format): Format => (typeof f === 'object' ? f.format : undefined) ?? all ?? {};

/** A field's numbers: with all their decimals up to `digits`, unless the format says how many. */
function written({ suffix = '', ...options }: Format, digits: number): Written {
  return { options: { maximumFractionDigits: Math.max(digits, options.minimumFractionDigits ?? 0), ...options }, suffix };
}

/** An axis' numbers: they are round, so a format's own rounding would only make two of them the same; whole ones have no decimals (€50, not €50.00). */
function onAxis(format: Format, ticks: readonly Tick[], digits: number): Written {
  const { suffix, options: { minimumSignificantDigits: _, maximumSignificantDigits: __, ...options } } = written(format, digits);
  const whole = ticks.every((t) => Number.isInteger(t.value));
  return { options: { ...options, ...(whole ? { minimumFractionDigits: 0 } : {}), maximumFractionDigits: Math.max(digits, whole ? 0 : options.minimumFractionDigits ?? 0) }, suffix };
}

/** About how many characters a format adds to a number: no text is measured, and the page's language is not known here. */
function extra(format: Format): number {
  const unit = format.style === 'currency' ? (format.currencyDisplay === 'name' ? 14 : 'EUR USD GBP JPY'.includes(format.currency) && !format.currencyDisplay ? 2 : 4)
    : format.style === 'unit' ? (format.unitDisplay === 'long' ? format.unit.length + 2 : 5) : format.style === 'percent' ? 2 : 0;
  return unit + (format.suffix?.length ?? 0);
}

/** a short text that is another for other data: what tells two charts of a page apart */
const digest = (text: string) => { let h = 5381; for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) % 4294967296; return h.toString(36); };

const inUTC = (f: DateFormat) => ({ ...f, timeZone: 'UTC' });

/** About how long a date is, as `extra`: in most languages, so rather too long. */
function dateLength(f: DateFormat): number {
  const name = (part: string | undefined, long: number) => (!part ? 0 : part === 'long' ? long : part === 'short' ? 6 : 3);
  return (f.dateStyle ? { full: 32, long: 20, medium: 14, short: 10 }[f.dateStyle] : 0) + (f.timeStyle ? (f.timeStyle === 'short' ? 10 : 14) : 0)
    + name(f.weekday, 12) + name(f.month, 12) + (f.day ? 4 : 0) + (f.year ? 6 : 0) + (f.hour ? 6 : 0) + (f.minute ? 3 : 0) + (f.second ? 3 : 0);
}

/** `charts.line(visits, { x: 'month', y: ['visits', { key: 'signups', label: 'sign-ups' }] })` */
export function line<T extends object>(rows: Rows<T>, options: LineOptions<T>): Plot { return axes(rows, options, 'line'); }

/** A line filled down to zero; `stacked` puts each series on top of the one before. */
export function area<T extends object>(rows: Rows<T>, options: AreaOptions<T>): Plot { return axes(rows, options, 'line', true); }

/** Bars; with `time: true` where their times are, so that a day without a row is a gap. Side by side when `y` lists several fields, or `stacked`; `horizontal` ones have room for long names. A field with `line: true` is a line over them. */
export function bar<T extends object>(rows: Rows<T>, options: BarOptions<T>): Plot { return axes(rows, options, 'bar'); }

/** `charts.pie(browsers, { x: 'name', y: 'visits' })`: past eight slices, the smallest are one, "Other" */
export function pie<T extends object>(rows: Rows<T>, options: PieOptions<T>): Plot { return round(rows, options, 0); }

/** A pie with the total in its middle. */
export function doughnut<T extends object>(rows: Rows<T>, options: PieOptions<T>): Plot { return round(rows, options, 31); }

/** The fields a chart reads, copied out of the rows, which may be changed in place. */
function read<T extends object>(rows: Rows<T>, title: (row: T, i: number) => unknown, fields: readonly Field<T>[]): (string | number | null)[] {
  const all = rows ?? [], keys = fields.map(keyOf), width = keys.length + 1, cells = new Array<string | number | null>(all.length * width);
  for (let i = 0, at = 0; i < all.length; i++) {
    const row = all[i]!;
    cells[at++] = String(title(row, i) ?? '');
    for (let k = 0; k < keys.length; k++) cells[at++] = number(row[keys[k] as keyof T]);
  }
  return cells;
}

/** the `k`-th series, in its own color or its place's (<chart-plot> has them); past eight, gray */
const series = (k: number, label: string, more: Partial<Series> = {}): Series => ({ label, color: `var(--chart-s${k}, gray)`, share: null, path: '', area: '', dots: '', bars: [], ...more });

/** What all charts have; `formats` are the fields', `x` and `y` the axes'. The tooltip is as wide as its longest line, about 0.6em a character: no text is measured. A date is longer in words than its title. */
function plot(cells: Cells, labels: readonly string[], formats: readonly Format[], digits: number, values: readonly (string | number)[], more: Pick<Plot, 'kind' | 'n' | 'series'> & Partial<Plot>): Plot {
  const width = labels.length + 1;
  let title = cells.at(-width) === REST ? 8 : 0;
  for (let i = 0; i < cells.length; i += width) title = Math.max(title, String(cells[i]).length);
  return {
    stacked: false, horizontal: false, dense: false, id: cells.length <= IN_HTML * width * 2 ? digest(JSON.stringify([cells, more.series.map((s) => s.color)])) : '', gutter: 3.5, yTicks: [], xTicks: [], xTitle: '', yTitle: '', lines: [], dates: {}, times: [], places: [], spots: [], total: null, low: 0, high: 1,
    cells, labels, formats: formats.map((f) => written(f, digits)), xFormat: PLAIN, yFormat: PLAIN,
    tipWidth: Math.ceil((3.375 + 0.585 * Math.max(more.dates?.tip ? dateLength(more.dates.tip as DateFormat) : title + (more.places?.length ? 7 : 0), longest(labels) + longest(values) + digits + 1 + Math.max(...formats.map(extra)))) * 8) / 8,
    ...more,
  };
}

interface AxesOptions<T extends object> extends ValueAxis { x: keyof T & string; y: BarField<T> | readonly BarField<T>[]; time?: boolean | undefined; stacked?: boolean; horizontal?: boolean; zero?: boolean; dates?: Dates | undefined; lines?: readonly (ValueLine | TimeLine)[]; xTitle?: string; yTitle?: string }

function axes<T extends object>(rows: Rows<T>, { x, y, time = false, stacked = false, horizontal = false, zero: fromZero = true, min: least, max: most, format, dates = {}, lines = [], xTitle = '', yTitle = '' }: AxesOptions<T>, kind: 'line' | 'bar', filled = false): Plot {
  const fields = (Array.isArray(y) ? y : [y]) as readonly BarField<T>[], labels = fields.map(labelOf), formats = fields.map((f) => formatOf(f, format));
  // which series are lines, and which of the bars side by side the others are
  const isLine = fields.map((f) => kind === 'line' || (!horizontal && typeof f === 'object' && 'line' in f && f.line));
  const side = isLine.map((_, k) => isLine.slice(0, k).filter((l) => !l).length), sides = isLine.filter((l) => !l).length;

  let times: number[] = [];
  if (time) {
    const timed = (rows ?? []).flatMap((row) => { const t = timeOf(row[x]); return t === null ? [] : [{ row, t }]; });
    if (timed.some(({ t }, i) => i > 0 && t < timed[i - 1]!.t)) timed.sort((a, b) => a.t - b.t);
    times = timed.map(({ t }) => t);
    rows = timed.map(({ row }) => row);
  }
  const date = dateFormat(times), first = times[0]!, span = times.at(-1)! - first;
  const cells = read(rows, (r, i) => (time ? date(times[i]!) : r[x]), fields);
  const width = labels.length + 1, n = cells.length / width;

  // where each value ends on the axis: the value itself, or what it adds up to
  const ends = stacked ? cells.slice() : cells;
  if (stacked) for (let i = 0; i < n; i++) {
    let up = 0, down = 0;
    for (let k = 1; k < width; k++) {
      if (kind === 'bar' && isLine[k - 1]) continue;
      const v = Number(cells[i * width + k]);
      ends[i * width + k] = v < 0 ? down += v : up += v;
    }
  }
  // a stacked area is one from zero up and one from zero down: where its `k`-th series ends in each, also in rows where it has a value of the other
  const reach = (i: number, k: number, sign: 1 | -1) => { let sum = 0; for (let j = 1; j <= k + 1; j++) { const v = Number(cells[i * width + j]); if (v * sign > 0) sum += v; } return sum; };
  const has = (k: number, sign: 1 | -1) => { for (let i = 0; i < n; i++) if (Number(cells[i * width + 1 + k]) * sign > 0) return true; return false; };
  const end = (i: number, k: number) => ends[i * width + 1 + k] as number | null;

  let min = fromZero ? 0 : Infinity, max = fromZero ? 0 : -Infinity;
  for (const v of [least, most, ...lines.map((l) => l.y)]) if (v !== undefined) { min = Math.min(min, v); max = Math.max(max, v); }
  for (let i = 0; i < n; i++) for (let k = 0; k < labels.length; k++) {
    const v = end(i, k);
    if (v !== null) { if (v < min) min = v; if (v > max) max = v; }
  }
  const { low, high, digits, ticks, at } = min <= max ? axis(min, max) : axis(0, 0);
  const Y = (v: number) => pct(100 - at(v)), zero = Y(0);
  // lines run from edge to edge, bars sit in the middle of their slot: on a time axis one is as wide as the shortest time between two
  const gap = kind === 'bar' && time ? times.reduce((least, t, i) => (i && t > times[i - 1]! ? Math.min(least, t - times[i - 1]!) : least), span || 1) : 0;
  const middle = (i: number) => (time && span ? ((times[i]! - first + gap / 2) / (span + gap)) * 100 : kind === 'bar' ? ((i + 0.5) * 100) / n : n > 1 ? (i / (n - 1)) * 100 : 50);
  const X = (i: number) => pct(middle(i));
  const slot = gap ? (100 * gap) / (span + gap) : 100 / n, group = slot * 0.7, one = stacked ? group : group / sides;

  const every = Math.max(1, Math.ceil(n / (horizontal ? Y_LABELS : X_LABELS)));
  const names: Tick[] = time && n ? (gap ? rowTicks(times, X, X_LABELS) : timeTicks(first, first + span, X_LABELS)) : Array.from({ length: Math.ceil(n / every) }, (_, j) => ({ at: X(j * every), value: cut(cells[j * every * width] as string), day: '', line: false }));
  const values = n ? ticks : [];
  const yTicks = horizontal ? names : values.map((t) => ({ ...t, at: pct(100 - t.at) }));

  // the axis has the format of its fields when they share one
  const shared = formats.every((f) => JSON.stringify(f) === JSON.stringify(formats[0])) ? formats[0]! : format ?? {}, scale = onAxis(shared, ticks, digits);
  return plot(cells, labels, formats, digits, values.map((t) => t.value), {
    ...(horizontal ? { xFormat: scale } : { yFormat: scale }),
    kind, n, stacked, horizontal, low, high, yTicks,
    xTitle: horizontal ? yTitle : xTitle, yTitle: horizontal ? xTitle : yTitle,
    lines: placed(!n ? [] : lines.flatMap((l) => {
      if (l.y !== undefined) return [reference(l, l.y, at, !horizontal)];
      // a time outside the rows' is left out: a line far from them would press them together
      const t = timeOf(l.x);
      return t === null || !time || t < first || t > first + span ? [] : [reference(l, t, (v) => (span ? ((v - first + gap / 2) / (span + gap)) * 100 : 50), false, dateFormat([t])(t))];
    }), scale, scale),
    dense: n > DENSE_LINE,
    gutter: gutter(yTicks, horizontal ? {} : shared),
    xTicks: roomy(horizontal ? values : names, horizontal ? shared : {}, dates.axis),
    dates: { ...(dates.axis ? { axis: inUTC(dates.axis) } : {}), ...(dates.tip ? { tip: inUTC(dates.tip) } : {}) }, times,
    places: times.map((_, i) => X(i)),
    series: labels.map((label, k) => {
      const f = fields[k]!, own = typeof f === 'object' && 'color' in f && f.color ? { color: f.color } : {};
      if (isLine[k]) {
        const ways = !stacked || !filled ? [(i: number) => end(i, k)] : ([1, -1] as const).filter((sign) => (sign > 0 && !has(k, -1)) || has(k, sign)).map((sign) => (i: number) => reach(i, k, sign));
        const path = ways.map((value) => pathOf(n, value, X, Y)).join('');
        // a value with none beside it: a line of no length, whose round ends are a dot
        return series(k, label, { ...own, path, dots: (path.match(/M[^MLV]+(?=M|$)/g) ?? []).map((m) => m + 'h0').join(''), area: filled ? ways.map((value) => closed(pathOf(n, value, X, Y, true), zero)).join('') : '' });
      }
      const bars: Bar[] = [];
      for (let i = 0; i < n; i++) {
        const v = cells[i * width + 1 + k] as number | null;
        if (v === null) continue;
        const to = Y(end(i, k)!), from = stacked ? Y(end(i, k)! - v) : zero;
        const across = pct(middle(i) - group / 2 + (stacked ? 0 : side[k]! * one) + one * 0.04), thick = pct(one * 0.92), long = pct(Math.abs(to - from));
        bars.push(horizontal ? { x: pct(100 - Math.max(to, from)), y: across, w: long, h: thick } : { x: across, y: Math.min(to, from), w: thick, h: long });
      }
      return series(k, label, { ...own, bars });
    }),
  });
}

function round<T extends object>(rows: Rows<T>, { x, y, format, other = REST }: PieOptions<T>, hole: number): Plot {
  const cells = read(rows, (r) => r[x], [y]), n = cells.length / 2;
  const value = (row: number) => Math.max(0, Number(cells[row * 2 + 1]));
  let slices = Array.from({ length: n }, (_, row) => row).filter((row) => value(row) > 0);
  const total = slices.reduce((sum, row) => sum + value(row), 0);
  if (slices.length > SLICES) {
    const big = new Set(slices.toSorted((a, b) => value(b) - value(a)).slice(0, SLICES - 1));
    cells.push(other, slices.reduce((sum, row) => (big.has(row) ? sum : sum + value(row)), 0));
    slices = [...slices.filter((row) => big.has(row)), n];
  }
  const { digits } = axis(0, total);
  // a place on the circle, `turn` clockwise from the top
  const on = (turn: number, r: number) => [pct(50 + r * Math.sin(turn * 2 * Math.PI)), pct(50 - r * Math.cos(turn * 2 * Math.PI))] as const;
  let start = 0;
  const spots: Spot[] = [], drawn = slices.map((row, k) => {
    const end = k === slices.length - 1 ? 1 : start + value(row) / total, half = (start + end) / 2;
    const [sx, sy] = on(half, hole ? 40 : 30), share = value(row) / total;
    spots.push({ x: sx, y: sy, r: 0, k, row, end, share });
    // in two halves, so that no arc is longer than half a turn, a lone slice's neither
    const arc = (r: number, to: readonly number[], way: 0 | 1) => to.map((t) => `A${r} ${r} 0 0 ${way} ${on(t, r).join(' ')}`).join('');
    const path = `M${on(start, 50).join(' ')}${arc(50, [half, end], 1)}L${on(end, hole).join(' ')}${hole ? arc(hole, [half, start], 0) : ''}Z`;
    start = end;
    return series(k, cells[row * 2] as string, { share, path });
  });
  const f = formatOf(y, format);
  return plot(cells, [labelOf(y)], [f], digits, [total], { kind: 'pie', yFormat: written(f, digits), n, series: drawn, spots, total: hole && n ? total : null });
}

/** `charts.scatter(people, { x: 'height', y: 'weight', by: 'team' })`; with `size`, a bubble chart */
export function scatter<T extends object>(rows: Rows<T>, { x, y, size, by, title, lines = [], xTitle = labelOf(x), yTitle = labelOf(y) }: ScatterOptions<T>): Plot {
  const fields = size ? [x, y, size] : [x, y], width = fields.length + 1;
  const cells = read(rows, (r, i) => (title ? r[title] : by ? r[by] : `#${i + 1}`), fields), n = cells.length / width;
  const groups = new Map<string, number>();
  const points: { row: number; k: number; x: number; y: number; size: number }[] = [];
  let left = Infinity, right = -Infinity, min = Infinity, max = -Infinity, largest = 0;
  for (let row = 0; row < n; row++) {
    const [px, py, s = 0] = cells.slice(row * width + 1, (row + 1) * width) as (number | null)[];
    if (px == null || py == null || s === null) continue;
    const name = by ? String(rows![row]![by] ?? '') : labelOf(y);
    if (!groups.has(name)) groups.set(name, groups.size);
    points.push({ row, k: groups.get(name)!, x: px, y: py, size: s });
    left = Math.min(left, px); right = Math.max(right, px); min = Math.min(min, py); max = Math.max(max, py); largest = Math.max(largest, s);
  }
  const any = points.length > 0;
  for (const l of lines) if (upright(l)) { left = Math.min(left, l.x); right = Math.max(right, l.x); } else { min = Math.min(min, l.y); max = Math.max(max, l.y); }
  const h = any ? axis(left, right) : axis(0, 1), v = any ? axis(min, max) : axis(0, 1);
  const spots = points.map((p): Spot => ({ x: pct(h.at(p.x)), y: pct(100 - v.at(p.y)), r: size ? Math.max(2, pct(BUBBLE * Math.sqrt(Math.max(0, p.size) / (largest || 1)))) : 4, k: p.k, row: p.row, end: 0, share: null }));
  // small bubbles on top of large ones
  if (size) spots.sort((a, b) => b.r - a.r);
  // a group's points are one path, of stretches with no length: their round ends are the dots
  const paths = Array.from(groups, () => '');
  if (!size) for (const s of spots) paths[s.k] += `M${s.x} ${s.y}h0`;
  const xTicks = any ? h.ticks : [], yTicks = any ? v.ticks.map((t) => ({ ...t, at: pct(100 - t.at) })) : [];
  const formats = fields.map((f) => formatOf(f)), [fx, fy] = formats as [Format, Format];
  return plot(cells, fields.map(labelOf), formats, Math.max(h.digits, v.digits), [...xTicks, ...yTicks].map((t) => t.value).concat(largest), {
    kind: 'scatter', n, spots, xTitle, yTitle,
    lines: placed(any ? lines.map((l) => (upright(l) ? reference(l, l.x, h.at, false) : reference(l, l.y, v.at, true))) : [], onAxis(fx, xTicks, h.digits), onAxis(fy, yTicks, v.digits)),
    dense: n > DENSE_SCATTER, xTicks: roomy(xTicks, fx), yTicks, low: v.low, high: v.high, gutter: gutter(yTicks, fy), xFormat: onAxis(fx, xTicks, h.digits), yFormat: onAxis(fy, yTicks, v.digits),
    series: Array.from(groups.keys(), (label, k) => series(k, label, { path: paths[k]! })),
  });
}

const upright = (l: ScatterLine): l is ScatterLine & { x: number } => 'x' in l;

/** A line across the plot, or upright in it; `at` as x or y of the plot. */
const reference = ({ label = '', color }: { label?: string; color?: string }, value: number, at: (v: number) => number, across: boolean, day = ''): Reference =>
  ({ at: pct(across ? 100 - at(value) : at(value)), value, day, format: PLAIN, across, label, color: color ?? null, left: false, dy: 0 });

/** How much of the plot a line's label takes: of the height with its line, and of a phone's width for a character. */
const TEXT_HIGH = 9, TEXT_WIDE = 2.6;

/** The lines with places for their labels that keep off each other, as far as there are any: above or below a line at its right end, then at its left; beside an upright one, each a row lower. */
function placed(lines: Reference[], x: Written, y: Written): Reference[] {
  const taken: { left: boolean; from: number; to: number }[] = [], rows: { from: number; to: number }[][] = [], across = lines.filter((l) => l.across);
  for (const l of lines) l.format = l.across ? y : x;
  for (const l of across.toSorted((a, b) => a.at - b.at)) {
    const spots = [false, true].flatMap((left) => (l.at < TEXT_HIGH ? [1] : l.at > 100 - TEXT_HIGH ? [0] : [0, 1]).map((below) => ({ left, below, from: l.at - TEXT_HIGH * (1 - below), to: l.at + TEXT_HIGH * below })));
    const free = spots.filter((s) => !taken.some((t) => t.left === s.left && t.from < s.to && t.to > s.from));
    // best where no other line goes through it
    const spot = free.find((s) => !across.some((o) => o.at > s.from && o.at < s.to)) ?? free[0] ?? spots[0]!;
    taken.push(spot);
    l.left = spot.left; l.dy = spot.below ? 1.1 : -0.4;
  }
  for (const l of lines.filter((l) => !l.across).sort((a, b) => a.at - b.at)) {
    const wide = TEXT_WIDE * (l.label.length || 11) + 2;
    l.left = l.at <= 50;
    const s = l.left ? { from: l.at, to: l.at + wide } : { from: l.at - wide, to: l.at };
    let row = 0;
    while (rows[row]?.some((t) => t.from < s.to && t.to > s.from)) row++;
    (rows[row] ??= []).push(s);
    l.dy = 1 + 1.25 * row;
  }
  return lines;
}

/** a line's path as an area: every stretch goes down, or up, to zero */
const closed = (path: string, zero: number) => path.replace(/M([^ ]+)[^M]+/g, `$&V${zero}H$1Z`);

/** `charts.spark([3, 5, 4])` or `charts.spark(visits, { y: 'visits' })`: a line as small as a word, for <chart-spark> */
export function spark(values: readonly (number | null)[] | null | undefined, options?: SparkOptions): Spark;
export function spark<T extends object>(rows: Rows<T>, options: SparkOptions & { y: KeyOf<T, number> }): Spark;
export function spark(rows: readonly unknown[] | null | undefined, { y, area: filled = false, zero = false, color }: SparkOptions & { y?: string } = {}): Spark {
  const values = (rows ?? []).map((r) => number(y === undefined ? r : (r as Record<string, unknown>)[y])), n = values.length;
  let low = zero || filled ? 0 : Infinity, high = zero || filled ? 0 : -Infinity, last = -1;
  values.forEach((v, i) => { if (v !== null) { low = Math.min(low, v); high = Math.max(high, v); last = i; } });
  const X = (i: number) => pct(n > 1 ? (i / (n - 1)) * 100 : 50), Y = (v: number) => pct(high > low ? ((high - v) / (high - low)) * 100 : 50);
  const value = (i: number) => values[i]!, path = pathOf(n, value, X, Y);
  return { path, area: filled ? closed(pathOf(n, value, X, Y, true), Y(0)) : '', end: last < 0 ? '' : `M${X(last)} ${Y(values[last]!)}h0`, color: color ?? null };
}

/** The labels below a plot, which may be a phone's: the second, the fourth … say how wide it must be for them, in em, and then every other one of the rest. */
function roomy(ticks: readonly Tick[], format: Format, date?: DateFormat): Tick[] {
  const apart = ticks.reduce((least, t, i) => (i ? Math.min(least, t.at - ticks[i - 1]!.at) : least), 100);
  // a day in another language is a short date: 01.12.25
  const size = 0.75 + 0.52 * (date ? dateLength(date) : Math.max(longest(ticks.map((t) => t.value)), ticks.some((t) => t.day) ? 8 : 0) + extra(format));
  return ticks.map((t, i) => {
    const room = i % 4 ? Math.ceil((size * 100) / (apart * (i % 2 ? 1 : 2))) : 0;
    return room > NARROWEST ? { ...t, room } : t;
  });
}

/** An axis with round steps around these values, which may be a rounding error off one (0.6 / 0.2 is 2.9999999999999996); `at` is a value's place on it, from 0 to 100. */
function axis(min: number, max: number) {
  const step = niceStep((max - min) / 4 || Math.abs(max) / 4 || 1);
  const low = Math.floor(min / step + 1e-9) * step, high = Math.max(Math.ceil(max / step - 1e-9) * step, low + step);
  const digits = Math.min(20, Math.max(2, 1 - Math.floor(Math.log10(step)))), at = (v: number) => ((v - low) / (high - low)) * 100;
  const ticks: Tick[] = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => ({ at: pct(at(low + i * step)), value: Number((low + i * step).toFixed(digits)) + 0, day: '', line: true }));
  return { low, high, digits, ticks, at };
}

/**
 * A line's path, a missing value a gap in it. Past two points a column, only each column's lowest and highest are in it
 * (and the ends of every stretch): columns are about as wide as the stroke, so the line looks the same, and the browser
 * has far less to draw. Where a noisy line goes up and down within a column, the column is an upright stroke of its own,
 * not joined to the one before (`joined`: it is, for an area): the two overlap, and drawing the joins is most of the work.
 */
function pathOf(n: number, value: (i: number) => number | null, X: (i: number) => number, Y: (v: number) => number, joined = false): string {
  const size = n > COLUMNS * 2 ? n / COLUMNS : 1;
  let path = '', pen = false, upright = false, x = 0, top = 0, bottom = 0;
  for (let i = 0; i < n; ) {
    if (value(i) === null) { pen = false; i++; continue; }
    const first = i, end = Math.max(i + 1, Math.min(n, Math.ceil((Math.floor(i / size) + 1) * size)));
    let low = i, high = i;
    for (let v, least = Infinity, most = -Infinity; i < end && (v = value(i)) !== null; i++) { if (v < least) { least = v; low = i; } if (v > most) { most = v; high = i; } }
    if (size > 1 && !joined) {
      const before = { x, top, bottom };
      x = X(first); top = Y(value(high)!); bottom = Y(value(low)!);
      if (pen && Math.min(bottom, before.bottom) - Math.max(top, before.top) > OVERLAP && X(i - 1) - before.x < 300 / COLUMNS) {
        path += `M${x} ${top}V${bottom}`; upright = true;
        continue;
      }
      if (pen && upright) path += `M${X(first - 1)} ${Y(value(first - 1)!)}`;
      upright = false;
    }
    const points = [Math.min(low, high), Math.max(low, high)];
    if (!pen) points.unshift(first);
    if (i === n || value(i) === null) points.push(i - 1);
    let last = -1;
    for (const j of points) if (j > last) { path += `${pen ? 'L' : 'M'}${X(j)} ${Y(value(j)!)}`; pen = true; last = j; }
  }
  return path;
}

const cut = (name: string) => (name.length > NAME ? name.slice(0, NAME - 1) + '…' : name);
const longest = (texts: readonly unknown[]) => texts.reduce<number>((n, t) => Math.max(n, String(t).length + (typeof t === 'number' ? separators(t) : 0)), 0);
const separators = (v: number) => Math.max(0, Math.floor(Math.log10(Math.abs(v) || 1) / 3));
const gutter = (ticks: readonly Tick[], format: Format) => { const n = Math.min(longest(ticks.map((t) => t.value)), format.notation === 'compact' ? 5 : Infinity) + extra(format); return n < 8 ? 3.5 : n < 13 ? 6 : 9; };

/** 1, 2, 2.5 or 5 times a power of ten */
function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p - 1e-9;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
}
