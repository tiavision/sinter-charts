/** a field, or a field with the name the legend, the tooltip and the table show */
export type Field<T extends object> = (keyof T & string) | { key: keyof T & string; label?: string };

/** The fields to draw. Typed by the rows, so a misspelled field is a build error. */
export interface Options<T extends object> {
  x: keyof T & string;
  y: Field<T> | readonly Field<T>[];
}
export interface LineOptions<T extends object> extends Options<T> {
  /** `x` is a time (an ISO date or time, or ms): rows are as far apart as their times, which are shown in UTC */
  time?: boolean;
}
export interface AreaOptions<T extends object> extends LineOptions<T> {
  /** each series on top of the one before; for values from zero up */
  stacked?: boolean;
}
/** `line`: a line over the bars, not a bar; `horizontal` bars have none */
export type BarField<T extends object> = Field<T> | { key: keyof T & string; label?: string; line: boolean };
export interface BarOptions<T extends object> {
  x: keyof T & string;
  y: BarField<T> | readonly BarField<T>[];
  /** the series of a row in one bar, not side by side */
  stacked?: boolean;
  /** bars from left to right, for long names */
  horizontal?: boolean;
}
export interface PieOptions<T extends object> {
  /** a slice's name */
  x: keyof T & string;
  y: Field<T>;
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
}

export type Kind = 'line' | 'bar' | 'pie' | 'scatter';
/** `line`: with a grid line */
export interface Tick { at: number; text: string; line: boolean }
export interface Bar { x: number; y: number; w: number; h: number }
/** A slice's middle or a point: `r` in px, `k` its color, `row` its row in `cells`; a slice's `end` in turns, `text` its share */
export interface Spot { x: number; y: number; r: number; k: number; row: number; end: number; text: string }
/** What one color draws: a line, bars, a slice or a group of points. `area`: the line's path, closed at zero. */
export interface Series { label: string; text: string; path: string; area: string; bars: Bar[] }

/** Where everything goes. x and y are percentages of the plot, so a chart is responsive with no script. */
export interface Plot {
  kind: Kind;
  stacked: boolean;
  horizontal: boolean;
  /** so many points that a line's corners or a dot's shape are not seen: they are drawn the cheap way */
  dense: boolean;
  /** the room for the labels of the y axis, in rem */
  gutter: 3.5 | 6 | 9;
  series: Series[];
  yTicks: Tick[];
  xTicks: Tick[];
  /** where each row is on a time axis; empty where rows are evenly spaced */
  places: number[];
  /** of a pie and a scatter chart */
  spots: Spot[];
  /** in a doughnut's middle */
  total: string;
  /** the numbers drawn: a title, then a value per label, row after row; `n` rows, and after them a pie's "Other" */
  cells: Cells;
  labels: readonly string[];
  n: number;
  /** the ends of the y axis */
  low: number;
  high: number;
  /** how many decimals a number shows at most */
  digits: number;
  /** in px */
  tipWidth: number;
}
export type Cells = readonly (string | number | null)[];
