// Dates as numbers (ms since 1970, UTC), by arithmetic: the build does not run Date, whose result depends on the machine.
import type { Tick } from './sinter.types.js';

const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR, MONTH = 30.44 * DAY;
const STEPS = [1, 5, 15, 30].map((n) => n * SECOND).concat([1, 5, 15, 30].map((n) => n * MINUTE), [1, 3, 6, 12].map((n) => n * HOUR), [1, 2, 7].map((n) => n * DAY));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ISO = /^(\d{4})-(\d\d)(?:-(\d\d)(?:[T ](\d\d):(\d\d)(?::(\d\d)(\.\d+)?)?(?:Z|([+-])(\d\d):?(\d\d))?)?)?$/;

const two = (n: number) => String(n).padStart(2, '0');

/** Days since 1970 of a day in the Gregorian calendar; `month` from 0, past 11 in the years after. */
function days(year: number, month: number, day: number): number {
  // years that start in March, so that a leap day is a year's last
  const m = month - 2, y = year + Math.floor(m / 12), start = ((m % 12) + 12) % 12;
  return 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + Math.floor((153 * start + 2) / 5) + day - 1 - 719468;
}

/** The year, the month (from 0) and the day at a time. */
function calendar(time: number): [year: number, month: number, day: number] {
  const n = Math.floor(time / DAY);
  let year = Math.floor(n / 365.2425) + 1970;
  while (days(year, 0, 1) > n) year--;
  while (days(year + 1, 0, 1) <= n) year++;
  let month = 11;
  while (days(year, month, 1) > n) month--;
  return [year, month, n - days(year, month, 1) + 1];
}

/** An ISO date or time (UTC if it names no offset), a number of ms or a Date; null for anything else. */
export function timeOf(value: unknown): number | null {
  if (typeof value !== 'string') return value == null || !Number.isFinite(Number(value)) ? null : Number(value);
  const [, y, mo, d = '1', h = 0, mi = 0, s = 0, ms = 0, sign, oh, om] = ISO.exec(value) ?? [];
  if (!y || Number(mo) < 1 || Number(mo) > 12 || Number(d) < 1 || days(Number(y), Number(mo) - 1, Number(d)) >= days(Number(y), Number(mo), 1)) return null;
  const offset = sign ? (Number(oh) * HOUR + Number(om) * MINUTE) * (sign === '-' ? -1 : 1) : 0;
  return days(Number(y), Number(mo) - 1, Number(d)) * DAY + Number(h) * HOUR + Number(mi) * MINUTE + Math.round((Number(s) + Number(ms)) * SECOND) - offset;
}

const clock = (time: number, seconds: boolean) => {
  const t = Math.floor((time - Math.floor(time / DAY) * DAY) / SECOND);
  return `${two(Math.floor(t / 3600))}:${two(Math.floor(t / 60) % 60)}${seconds ? ':' + two(t % 60) : ''}`;
};

const iso = (time: number) => { const [y, m, d] = calendar(time); return `${String(y).padStart(4, '0')}-${two(m + 1)}-${two(d)}`; };

/** How these times are kept as titles: 2026-12-03, with the time of day if one of them has it. */
export function dateFormat(times: readonly number[]): (time: number) => string {
  const day = times.every((t) => t % DAY === 0), seconds = times.some((t) => t % MINUTE !== 0);
  return (time) => iso(time) + (day ? '' : ' ' + clock(time, seconds));
}

const tick = (at: number, time: number, value: string, day = ''): Tick => ({ at, value, day, time, line: false });
const dayTick = (at: number, time: number) => { const [, m, d] = calendar(time); return tick(at, time, `${MONTHS[m]} ${d}`, iso(time)); };
const monthTick = (at: number, time: number) => { const [y, m] = calendar(time); return tick(at, time, m ? MONTHS[m]! : String(y), m ? iso(time) : ''); };

/** About `count` of the rows' own times, for bars: a round time may lie between two of them. */
export function rowTicks(times: readonly number[], at: (i: number) => number, count: number): Tick[] {
  const months = times.every((t) => t % DAY === 0 && calendar(t)[2] === 1), seconds = times.some((t) => t % MINUTE !== 0), ticks: Tick[] = [];
  times.forEach((t, i) => {
    // a little less apart than their share: months are not equally long
    if (ticks.length && at(i) - ticks.at(-1)!.at < 90 / count) return;
    ticks.push(months ? monthTick(at(i), t) : t % DAY === 0 ? dayTick(at(i), t) : tick(at(i), t, clock(t, seconds)));
  });
  return ticks;
}

/** At most `count` round times from `first` to `last`: midnights, Mondays, the first of a month or of a year. */
export function timeTicks(first: number, last: number, count: number): Tick[] {
  const span = last - first, ticks: Tick[] = [];
  const at = (time: number) => (span ? Math.round(((time - first) / span) * 10000) / 100 : 50);
  const step = STEPS.find((s) => span / s <= count - 1);
  if (step) {
    const from = step === 7 * DAY ? 4 * DAY : 0; // 1970 began on a Thursday
    for (let t = Math.ceil((first - from) / step) * step + from; t <= last; t += step) {
      ticks.push(t % DAY === 0 ? dayTick(at(t), t) : tick(at(t), t, clock(t, step < MINUTE)));
    }
  } else {
    let months = [1, 3, 6, 12].find((s) => span / (s * MONTH) <= count - 1) ?? 0;
    for (let p = 12; !months; p *= 10) months = [2, 5, 10].map((n) => n * p).find((s) => span / (s * MONTH) <= count - 1) ?? 0;
    const [y, m] = calendar(first);
    for (let i = Math.ceil((y * 12 + m) / months) * months; ; i += months) {
      const year = Math.floor(i / 12), month = i - year * 12, t = days(year, month, 1) * DAY;
      if (t > last) break;
      if (t >= first) ticks.push(monthTick(at(t), t));
    }
  }
  return ticks;
}
