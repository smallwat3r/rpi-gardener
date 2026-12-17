import { DAY, HOUR, MINUTE } from './scale';
import { lowerBound, type Point, slopePerHour } from './series';

/** A watering, seen as soil moisture jumping in a short time. */
export interface Watering {
  /** When the rise began, epoch milliseconds */
  t: number;
  from: number;
  to: number;
}

export interface WateringOptions {
  /** Rise in percentage points that counts as a watering, well above sensor noise */
  minRise?: number;
  /** How far back the rise may have started */
  lookbackMs?: number;
  /** Rises this soon after a watering are the same one, still soaking in */
  settleMs?: number;
}

/**
 * Finds the waterings in a moisture series: a rise of minRise points or
 * more within lookbackMs. Capacitive sensors drift by a point or two at
 * most, a watering lifts the soil by ten or more within minutes, so the
 * default is safely between the two.
 */
export function detectWaterings(
  points: readonly Point[],
  options: WateringOptions = {},
): Watering[] {
  const { minRise = 8, lookbackMs = 45 * MINUTE, settleMs = 2 * HOUR } = options;
  const found: Watering[] = [];
  let i = 1;
  while (i < points.length) {
    const [t, v] = points[i];
    let low = i;
    for (let j = i - 1; j >= 0 && t - points[j][0] <= lookbackMs; j--) {
      if (points[j][1] < points[low][1]) low = j;
    }
    if (low === i || v - points[low][1] < minRise) {
      i += 1;
      continue;
    }
    // The rise starts with the reading after the low, and peaks as the water soaks in
    const settleEnd = lowerBound(points, points[low][0] + settleMs);
    let peak = v;
    for (let k = i; k < settleEnd; k++) peak = Math.max(peak, points[k][1]);
    found.push({ t: points[low + 1][0], from: points[low][1], to: peak });
    i = Math.max(i + 1, settleEnd);
  }
  return found;
}

export interface DryOut {
  /** Percentage points per day, negative while drying */
  ratePerDay: number;
  /** Time until the minimum is reached: 0 when already below it, null when not drying */
  etaMs: number | null;
}

// The soil settles for a while after a watering, its drying rate is read after
const SETTLE_AFTER_WATERING = HOUR;
const MIN_SPAN = 3 * HOUR;
const MIN_READINGS = 8;
// Slower than this is steady, less than 0.5 points a day
const STEADY_PER_HOUR = 0.02;

/**
 * How fast a plant dries and when it reaches its minimum at that rate:
 * a straight line through the readings of the last day, from the last
 * watering on. Soil dries slower as it empties, so the estimate errs
 * early, which is the safe side for a reminder to water.
 */
export function forecastDryOut(
  points: readonly Point[],
  minimum: number,
  lastWatering: number | null,
): DryOut | null {
  const last = points.at(-1);
  if (!last) return null;
  const from = Math.max(
    last[0] - DAY,
    lastWatering === null ? Number.NEGATIVE_INFINITY : lastWatering + SETTLE_AFTER_WATERING,
  );
  const sample = points.slice(lowerBound(points, from));
  if (sample.length < MIN_READINGS || last[0] - sample[0][0] < MIN_SPAN) return null;
  const slope = slopePerHour(sample);
  if (slope === null) return null;
  const ratePerDay = slope * 24;
  if (last[1] <= minimum) return { ratePerDay, etaMs: 0 };
  if (slope > -STEADY_PER_HOUR) return { ratePerDay, etaMs: null };
  return { ratePerDay, etaMs: ((last[1] - minimum) / -slope) * HOUR };
}
