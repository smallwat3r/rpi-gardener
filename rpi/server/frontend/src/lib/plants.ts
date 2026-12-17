import { formatDuration } from './format';
import type { Plant } from './garden';
import type { Watering } from './insights';
import { DAY } from './scale';

// Past this the forecast says little more than "not soon"
export const FORECAST_HORIZON = 14 * DAY;
// Slower than this either way is steady, in points a day
const STEADY_PER_DAY = 0.5;

/** "1", "1 and 3", "1, 2 and 4" */
export function listOf(items: readonly string[]): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/** When the plant will want water, in a few words. */
export function forecastOf(plant: Plant): string {
  const { dryOut, band } = plant;
  if (band.min === undefined) return 'no minimum set';
  if (!dryOut) return 'forecast after 3h of readings';
  if (dryOut.etaMs === 0) return `below its ${band.min}% minimum`;
  if (dryOut.etaMs === null) return dryOut.ratePerDay > STEADY_PER_DAY ? 'rising' : 'steady';
  if (dryOut.etaMs > FORECAST_HORIZON) return `${band.min}% in over 2 weeks`;
  return `${band.min}% in ~${formatDuration(dryOut.etaMs)}`;
}

/** The plant that reaches its minimum first, of those still above it and drying. */
export function nextToWater(plants: readonly Plant[]): { plant: Plant; etaMs: number } | null {
  let next: { plant: Plant; etaMs: number } | null = null;
  for (const plant of plants) {
    const etaMs = plant.dryOut?.etaMs;
    if (!etaMs || (next && next.etaMs <= etaMs)) continue;
    next = { plant, etaMs };
  }
  return next;
}

/** The latest watering of any plant over the range loaded. */
export function lastWatered(plants: readonly Plant[]): { plant: Plant; watering: Watering } | null {
  let last: { plant: Plant; watering: Watering } | null = null;
  for (const plant of plants) {
    const watering = plant.waterings.at(-1);
    if (!watering || (last && last.watering.t >= watering.t)) continue;
    last = { plant, watering };
  }
  return last;
}
