import type { Dot, Point } from './sinter.types.js';
/** a made-up series of `n` points, the same for the same seed */
export function series(n: number, seed: number): Point[] {
  return Array.from({ length: n }, (_, i) => ({ t: String(i), v: 500 + Math.round(300 * Math.sin((i / n) * 12 + seed) + 100 * Math.sin(i * 7.3 + seed)) }));
}
/** the same with a second series and an x */
export function dots(n: number, seed: number): Dot[] {
  return series(n, seed).map((p, i) => ({ ...p, w: 300 + Math.round(200 * Math.cos(i * 3.1 + seed)), x: Math.round(5000 + 4900 * Math.sin(i * 12.9898 + seed)) / 10 }));
}
export const seed = () => Math.random() * 10;
export * as charts from '@tiaforge-ui/sinter-charts';
