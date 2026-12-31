/** the names of T's fields that hold an F, or nothing: a text where a chart needs a number is a build error */
export type KeyOf<T extends object, F> = { [K in keyof T & string]-?: NonNullable<T[K]> extends F ? K : never }[keyof T & string];
/**
 * How numbers are written: `Intl.NumberFormat`'s options, in the page's language, and `suffix`, a text after the number
 * for a unit Intl has not: `{ style: 'currency', currency: 'EUR' }`, `{ style: 'percent' }`, `{ suffix: ' kWh' }`.
 */
export type Format = Omit<Intl.NumberFormatOptions, 'style' | 'currency' | 'unit'> & { suffix?: string } & (
  | { style?: 'decimal' | 'percent' }
  | { style: 'currency'; currency: string }
  | { style: 'unit'; unit: string });
/** a field with a number, or one with the name the legend, the tooltip and the table show, and how they write its numbers */
export type Field<T extends object> = KeyOf<T, number> | { key: KeyOf<T, number>; label?: string; format?: Format };

/** a series of a line, an area or a bar chart; `color` is any CSS color, and stays with the series wherever it is in the list */
export type SeriesField<T extends object> = Field<T> | { key: KeyOf<T, number>; label?: string; format?: Format; color?: string };

/** `Intl.DateTimeFormat`'s options, without a time zone: a chart's times are in UTC. `{ month: 'short', year: '2-digit' }` */
export type DateFormat = Omit<Intl.DateTimeFormatOptions, 'timeZone' | 'timeZoneName'>;
/** How a time axis writes its dates: `axis` below the plot, `tip` in the tooltip and the table. Either without the other is as without `dates`. */
export interface Dates { axis?: DateFormat; tip?: DateFormat }
/** The axis with the values: it reaches at least from `min` to `max`, further where a value is, to the next round number. */
export interface ValueAxis {
  min?: number;
  max?: number;
  /** of the axis, and of every field without a `format` of its own */
  format?: Format;
  /** what the axis of `x` and the one of the values are, above or below them */
  xTitle?: string;
  yTitle?: string;
}
/** a line at the value `y`; `label` is written on it, without one the value */
export interface ValueLine { y: number; x?: undefined; label?: string; color?: string }
/** on a time axis: an upright line at a date or time, such as a release; without a `label` it shows the date */
export interface TimeLine { x: string | number | Date; y?: undefined; label?: string; color?: string }
/** lines at values the reader compares with, such as a target or a limit; the axis reaches to them */
export interface Lines<L = ValueLine> { lines?: readonly L[] }
/** in a scatter chart also an upright one, at a value of `x` */
export type ScatterLine = ValueLine | { x: number; y?: undefined; label?: string; color?: string };
/** The fields to draw. Typed by the rows, so a misspelled field is a build error. */
export interface Options<T extends object> extends ValueAxis {
  x: keyof T & string;
  y: SeriesField<T> | readonly SeriesField<T>[];
}
/** `time`: `x` is an ISO date or time, or ms: rows are as far apart as their times, which are shown in UTC */
export type TimeOptions<T extends object> = (Options<T> & Lines & { time?: false; dates?: undefined }) | (Options<T> & Lines<ValueLine | TimeLine> & { x: KeyOf<T, string | number | Date>; time: true; dates?: Dates });
/** `zero: false`: the axis fits the values, and need not start at zero. Only of lines: an area and a bar show a value by their size. */
export type LineOptions<T extends object> = TimeOptions<T> & { zero?: boolean };
/** `stacked`: each series on top of the one before, negative values below zero */
export type AreaOptions<T extends object> = TimeOptions<T> & { stacked?: boolean };
/** `line`: a line over the bars, not a bar */
export type BarField<T extends object> = SeriesField<T> | { key: KeyOf<T, number>; label?: string; format?: Format; color?: string; line: boolean };
/** `stacked`: the series of a row in one bar, not side by side; `horizontal`: from left to right, for long names, without lines or a time axis */
export type BarOptions<T extends object> = ValueAxis & { stacked?: boolean } & (
  | { x: keyof T & string; y: BarField<T> | readonly BarField<T>[]; horizontal?: false; time?: false; dates?: undefined; lines?: readonly ValueLine[] }
  | { x: KeyOf<T, string | number | Date>; y: BarField<T> | readonly BarField<T>[]; horizontal?: false; time: true; dates?: Dates; lines?: readonly (ValueLine | TimeLine)[] }
  | { x: keyof T & string; y: SeriesField<T> | readonly SeriesField<T>[]; horizontal: true; time?: false; dates?: undefined; lines?: readonly ValueLine[] });
export interface PieOptions<T extends object> {
  /** a slice's name */
  x: keyof T & string;
  y: Field<T>;
  /** of a value, where `y` has no `format` of its own */
  format?: Format;
  /** the name of the slice that the smallest are in, past eight; without it "Other" in the page's language */
  other?: string;
}
export interface ScatterOptions<T extends object> {
  x: Field<T>;
  y: Field<T>;
  /** a number that a point's area shows: a bubble chart */
  size?: Field<T>;
  /** the field that groups the points: a color and a legend entry per value */
  by?: keyof T & string;
  /** a point's name in the tooltip and the table; without it, its group or its number */
  title?: keyof T & string;
  lines?: readonly ScatterLine[];
  /** the axes' titles, instead of the labels of `x` and `y`; '' for none */
  xTitle?: string;
  yTitle?: string;
}
/** `area`: filled down to zero; `zero`: from zero, not from the lowest value; `color`: any CSS color */
export interface SparkOptions { area?: boolean; zero?: boolean; color?: string }
/** A sparkline's paths, in a square of 100; `end`: a dot at its last value. */
export interface Spark { path: string; area: string; end: string; color: string | null }

export type Kind = 'line' | 'bar' | 'pie' | 'scatter';
/** `line`: with a grid line. A number is written in the page's language, and so is a `day` (YYYY-MM-DD), whose English name is `value`; `time`: in ms, of a tick on a time axis; `room`: how wide the plot must be for its label, in em. */
export interface Tick { at: number; value: string | number; day: string; time?: number; line: boolean; room?: number }
export interface Bar { x: number; y: number; w: number; h: number }
/** A slice's middle or a point: `r` in px, `k` its color, `row` its row in `cells`; a slice's `end` in turns, `share` of the whole */
export interface Spot { x: number; y: number; r: number; k: number; row: number; end: number; share: number | null }
/** A number as the markup writes it: `options` for sinter's number(), then `suffix`. */
export interface Written { options: Intl.NumberFormatOptions; suffix: string }
/** What one color draws: a line, bars, a slice or a group of points. `area`: the line's path, closed at zero; `dots`: its values with none beside them. */
export interface Series { label: string; color: string; share: number | null; path: string; area: string; dots: string; bars: Bar[] }

/** A line of `lines`: `across` the plot at the height `at`, or upright; at a time, `day` is it as a title in `cells`. Its label is at the `left` end of a line across or right of an upright one, `dy` em lower. */
export interface Reference { at: number; value: number; day: string; format: Written; across: boolean; label: string; color: string | null; left: boolean; dy: number }

/** Where everything goes. x and y are percentages of the plot, so a chart is responsive with no script. */
export interface Plot {
  kind: Kind;
  /** another for other data, of a chart small enough for tooltips in the HTML */
  id: string;
  stacked: boolean;
  horizontal: boolean;
  /** so many points that a line's corners or a dot's shape are not seen: they are drawn the cheap way */
  dense: boolean;
  /** the room for the labels of the y axis: small, middle or large */
  gutter: 3.5 | 6 | 9;
  series: Series[];
  yTicks: Tick[];
  xTicks: Tick[];
  /** of the axis below the plot and of the one beside it, whichever field they show */
  xTitle: string;
  yTitle: string;
  lines: Reference[];
  /** the app's own way to write the dates, as Intl's options */
  dates: { axis?: Intl.DateTimeFormatOptions; tip?: Intl.DateTimeFormatOptions };
  /** each row's time on a time axis, in ms */
  times: number[];
  /** where each row is on a time axis; empty where rows are evenly spaced */
  places: number[];
  /** of a pie and a scatter chart */
  spots: Spot[];
  /** in a doughnut's middle */
  total: number | null;
  /** the numbers drawn: a title (on a time axis YYYY-MM-DD, with the time of day if one row has it), then a value per label, row after row; `n` rows, and after them a pie's "Other" */
  cells: Cells;
  labels: readonly string[];
  n: number;
  /** the ends of the y axis */
  low: number;
  high: number;
  /** how the numbers of each label are written, and those on the axes and in a doughnut's middle */
  formats: Written[];
  xFormat: Written;
  yFormat: Written;
  /** in em */
  tipWidth: number;
}
export type Cells = readonly (string | number | null)[];
