/** A closed interval [from, to], of values or of epoch milliseconds. */
export type Domain = readonly [number, number];

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Maps a domain linearly onto a range of pixels. */
export function linear(domain: Domain, range: Domain): (value: number) => number {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0 || 1;
  return (value) => r0 + ((value - d0) / span) * (r1 - r0);
}

/** The inverse of linear: a pixel back to the domain. */
export function invert(domain: Domain, range: Domain): (pixel: number) => number {
  return linear(range, domain);
}

function niceStep(span: number, count: number): number {
  const raw = span / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / power;
  const nice =
    fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * power;
}

/** Strips floating point noise from a multiple of step (0.30000000000000004). */
function snap(value: number, step: number): number {
  const decimals = Math.max(0, 1 - Math.floor(Math.log10(step)));
  return Number(value.toFixed(decimals));
}

/**
 * Round ticks covering [lo, hi], about count of them, and the domain
 * widened to the outermost, so an axis reads as numbers people use.
 */
export function niceTicks(
  lo: number,
  hi: number,
  count: number,
): { domain: Domain; ticks: number[] } {
  const [from, to] = hi > lo ? [lo, hi] : [lo - 1, lo + 1];
  const step = niceStep(to - from, count);
  const start = snap(Math.floor(from / step) * step, step);
  const end = snap(Math.ceil(to / step) * step, step);
  const ticks: number[] = [];
  for (let at = start; at <= end + step * 1e-6; at += step) {
    ticks.push(snap(at, step));
  }
  return { domain: [start, end], ticks };
}

// Each divides a day, so ticks aligned on the epoch fall on round UTC times
const TIME_STEPS = [
  MINUTE,
  2 * MINUTE,
  5 * MINUTE,
  10 * MINUTE,
  15 * MINUTE,
  30 * MINUTE,
  HOUR,
  2 * HOUR,
  3 * HOUR,
  6 * HOUR,
  12 * HOUR,
  DAY,
];

/** Round UTC times across a domain, at most maxTicks of them. */
export function timeTicks(domain: Domain, maxTicks: number): { ticks: number[]; step: number } {
  const [from, to] = domain;
  const span = Math.max(1, to - from);
  const step =
    TIME_STEPS.find((candidate) => span / candidate <= Math.max(1, maxTicks)) ??
    Math.ceil(span / Math.max(1, maxTicks) / DAY) * DAY;
  const ticks: number[] = [];
  for (let at = Math.ceil(from / step) * step; at <= to; at += step) {
    ticks.push(at);
  }
  return { ticks, step };
}

export const clamp = (value: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, value));
