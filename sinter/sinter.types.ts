/** The fields to draw. Typed by the rows, so a misspelled field is a build error. */
export interface Options<T extends object> {
  x: keyof T & string;
  y: Field<T> | readonly Field<T>[];
}
/** a field, or a field with the name the legend, the tooltip and the table show */
export type Field<T extends object> = (keyof T & string) | { key: keyof T & string; label?: string };
export type Kind = 'line' | 'bar';

export interface Tick { at: number; text: string }
export interface Bar { x: number; y: number; w: number; h: number }
/** Where everything goes. x and y are percentages of the plot, so a chart is responsive with no script. */
export interface Plot {
  kind: Kind;
  /** so many points that a line's corners are not seen: they are drawn the cheap way */
  dense: boolean;
  series: { label: string; path: string; bars: Bar[] }[];
  yTicks: Tick[];
  xTicks: Tick[];
  /** the numbers drawn: a title, then a value per series, row after row; `n` rows */
  cells: readonly (string | number | null)[];
  labels: readonly string[];
  n: number;
  /** the ends of the y axis */
  low: number;
  high: number;
  /** in px */
  tipWidth: number;
}
