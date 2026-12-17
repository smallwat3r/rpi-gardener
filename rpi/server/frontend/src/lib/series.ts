import { type Domain, HOUR } from './scale';

/** A reading: epoch milliseconds and its value. Series are kept oldest first. */
export type Point = readonly [t: number, v: number];

/** The comfortable range of a measure, either side open where unset. */
export interface Band {
  min?: number;
  max?: number;
}

export interface Summary {
  min: number;
  max: number;
  avg: number;
}

/** Index of the first point at or after t. */
export function lowerBound(points: readonly Point[], t: number): number {
  let lo = 0;
  let hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (points[mid][0] < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** The points inside a domain, without copying when all of them are. */
export function within(points: readonly Point[], [from, to]: Domain): readonly Point[] {
  const start = lowerBound(points, from);
  let end = lowerBound(points, to);
  if (end < points.length && points[end][0] === to) end += 1;
  return start === 0 && end === points.length ? points : points.slice(start, end);
}

/** The point nearest to t, none when the nearest is further than tolerance. */
export function nearest(
  points: readonly Point[],
  t: number,
  tolerance: number,
): { point: Point; index: number } | null {
  if (!points.length) return null;
  const after = lowerBound(points, t);
  const candidates = [after - 1, after].filter((i) => i >= 0 && i < points.length);
  let best = candidates[0];
  for (const i of candidates) {
    if (Math.abs(points[i][0] - t) < Math.abs(points[best][0] - t)) best = i;
  }
  return Math.abs(points[best][0] - t) <= tolerance ? { point: points[best], index: best } : null;
}

/** Splits a series where readings stop for longer than gapMs, so no line is drawn across an outage. */
export function segments(points: readonly Point[], gapMs: number): Point[][] {
  const runs: Point[][] = [];
  let run: Point[] = [];
  for (const point of points) {
    const last = run.at(-1);
    if (last && point[0] - last[0] > gapMs) {
      runs.push(run);
      run = [];
    }
    run.push(point);
  }
  if (run.length) runs.push(run);
  return runs;
}

export function summarise(points: readonly Point[]): Summary | null {
  if (!points.length) return null;
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let sum = 0;
  for (const [, v] of points) {
    min = Math.min(min, v);
    max = Math.max(max, v);
    sum += v;
  }
  return { min, max, avg: sum / points.length };
}

export function inBand(value: number, band: Band): boolean {
  return (
    (band.min === undefined || value >= band.min) && (band.max === undefined || value <= band.max)
  );
}

/** Share of the readings inside the band, 0 to 1. Buckets are even in time, so a count is a share of time. */
export function shareInBand(points: readonly Point[], band: Band): number | null {
  if (!points.length || (band.min === undefined && band.max === undefined)) return null;
  let inside = 0;
  for (const [, v] of points) if (inBand(v, band)) inside += 1;
  return inside / points.length;
}

/** Least squares slope of the readings, in units per hour. */
export function slopePerHour(points: readonly Point[]): number | null {
  const n = points.length;
  if (n < 3) return null;
  const t0 = points[0][0];
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  for (const [t, v] of points) {
    const x = (t - t0) / HOUR;
    sx += x;
    sy += v;
    sxx += x * x;
    sxy += x * v;
  }
  const denominator = n * sxx - sx * sx;
  return denominator === 0 ? null : (n * sxy - sx * sy) / denominator;
}

/**
 * How fast a measure is moving now: the slope over the latest window,
 * none when the window holds too few readings to say.
 */
export function trendPerHour(points: readonly Point[], windowMs = HOUR): number | null {
  const last = points.at(-1);
  if (!last) return null;
  const recent = points.slice(lowerBound(points, last[0] - windowMs));
  const first = recent[0];
  if (recent.length < 4 || last[0] - first[0] < windowMs / 4) return null;
  return slopePerHour(recent);
}
