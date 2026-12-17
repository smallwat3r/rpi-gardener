import type { DashboardData, Thresholds } from '@/types';
import { type DryOut, detectWaterings, forecastDryOut, type Watering } from './insights';
import { type Domain, HOUR, MINUTE, niceTicks } from './scale';
import {
  type Band,
  type Point,
  type Summary,
  shareInBand,
  summarise,
  trendPerHour,
  within,
} from './series';

/** The hue a measure is drawn in: one for each kind, as each plant has a chart of its own. */
export type Tone = 'temperature' | 'humidity' | 'moisture';

export type Status = 'ok' | 'low' | 'high' | 'unknown';

/** One measure as the dashboard shows it, over the domain in view. */
export interface Metric {
  key: string;
  label: string;
  tone: Tone;
  unit: string;
  /** Every reading loaded, oldest first */
  points: readonly Point[];
  /** The readings inside the domain in view */
  visible: readonly Point[];
  latest: Point | null;
  band: Band;
  yDomain: Domain;
  yTicks: number[];
  summary: Summary | null;
  /** Share of the readings in view inside the band */
  inRange: number | null;
  /** Units per hour over the latest hour */
  trend: number | null;
  status: Status;
}

export interface Plant extends Metric {
  id: string;
  waterings: Watering[];
  dryOut: DryOut | null;
}

export interface Garden {
  /** The time in view, the loaded range or a zoom inside it */
  domain: Domain;
  /** The loaded range */
  full: Domain;
  /** Readings further apart than this have an outage between them */
  gapMs: number;
  temperature: Metric;
  humidity: Metric;
  plants: Plant[];
}

function statusOf(latest: Point | null, band: Band): Status {
  if (!latest || (band.min === undefined && band.max === undefined)) return 'unknown';
  if (band.min !== undefined && latest[1] < band.min) return 'low';
  if (band.max !== undefined && latest[1] > band.max) return 'high';
  return 'ok';
}

/** A y domain around the readings and the band, padded and rounded to ticks. */
interface Scale {
  domain: Domain;
  ticks: number[];
}

function climateScale(visible: readonly Point[], band: Band): Scale {
  const summary = summarise(visible);
  const values = [summary?.min, summary?.max, band.min, band.max].filter(
    (v): v is number => v !== undefined,
  );
  if (!values.length) return niceTicks(0, 1, 3);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = (hi - lo) * 0.08 || 1;
  return niceTicks(lo - pad, hi + pad, 3);
}

/** One y domain for every plant, so their charts compare: 0 to 100%, wider if a reading strays out. */
function moistureScale(visible: readonly Point[]): Scale {
  const summary = summarise(visible);
  return niceTicks(Math.min(0, summary?.min ?? 0), Math.max(100, summary?.max ?? 100), 2);
}

interface MetricInput {
  key: string;
  label: string;
  tone: Tone;
  unit: string;
  points: readonly Point[];
  latest: Point | null;
  band: Band;
}

function buildMetric(input: MetricInput, domain: Domain, shared?: Scale): Metric {
  const visible = within(input.points, domain);
  const scale = shared ?? climateScale(visible, input.band);
  return {
    ...input,
    visible,
    yDomain: scale.domain,
    yTicks: scale.ticks,
    summary: summarise(visible),
    inRange: shareInBand(visible, input.band),
    trend: trendPerHour(input.points),
    status: statusOf(input.latest, input.band),
  };
}

/** Oldest first, as the charts draw them: the API sends newest first. */
const oldestFirst = <T extends { epoch: number }>(rows: readonly T[]): T[] =>
  [...rows].sort((a, b) => a.epoch - b.epoch);

/** Builds what the dashboard shows from the API data, the thresholds and the zoom, if any. */
export function buildGarden(
  data: DashboardData,
  thresholds: Thresholds | null,
  zoom: Domain | null,
): Garden {
  const bucketMs = Math.max(1, data.bucket_sec) * 1000;
  const gapMs = Math.max(4 * bucketMs, MINUTE);

  const dht = oldestFirst(data.data);
  const pico = oldestFirst(data.pico_data);
  const latestEpoch = Math.max(
    data.latest?.epoch ?? 0,
    dht.at(-1)?.epoch ?? 0,
    data.pico_latest[0]?.epoch ?? 0,
    pico.at(-1)?.epoch ?? 0,
  );
  const to = latestEpoch || Date.now();
  const full: Domain = [to - data.hours * HOUR, to];
  const domain = zoom ?? full;

  const temperaturePoints: Point[] = dht.map((r) => [r.epoch, r.temperature]);
  const humidityPoints: Point[] = dht.map((r) => [r.epoch, r.humidity]);
  const temperatureBand: Band = thresholds ? { ...thresholds.temperature } : {};
  const humidityBand: Band = thresholds ? { ...thresholds.humidity } : {};

  const temperature = buildMetric(
    {
      key: 'temperature',
      label: 'Temperature',
      tone: 'temperature',
      unit: '°C',
      points: temperaturePoints,
      latest: data.latest ? [data.latest.epoch, data.latest.temperature] : null,
      band: temperatureBand,
    },
    domain,
  );
  const humidity = buildMetric(
    {
      key: 'humidity',
      label: 'Humidity',
      tone: 'humidity',
      unit: '%',
      points: humidityPoints,
      latest: data.latest ? [data.latest.epoch, data.latest.humidity] : null,
      band: humidityBand,
    },
    domain,
  );

  const plantIds = new Set(data.pico_latest.map((r) => String(r.plant_id)));
  for (const row of pico) {
    for (const key of Object.keys(row)) if (key !== 'epoch') plantIds.add(key);
  }
  const lookbackMs = Math.max(45 * MINUTE, 3 * bucketMs);
  const plantPoints = [...plantIds]
    .sort((a, b) => Number(a) - Number(b))
    .map((id) => ({
      id,
      points: pico
        .filter((row) => typeof row[id] === 'number')
        .map((row): Point => [row.epoch, row[id]]),
    }));
  const moisture = moistureScale(plantPoints.flatMap(({ points }) => within(points, domain)));
  const plants = plantPoints.map(({ id, points }): Plant => {
    const reading = data.pico_latest.find((r) => String(r.plant_id) === id);
    const latest: Point | null = reading
      ? [reading.epoch, reading.moisture]
      : (points.at(-1) ?? null);
    const minimum = thresholds?.moisture[id];
    const band: Band = minimum === undefined ? {} : { min: minimum };
    const waterings = detectWaterings(points, { lookbackMs });
    const metric = buildMetric(
      {
        key: `plant-${id}`,
        label: `Plant ${id}`,
        tone: 'moisture',
        unit: '%',
        points,
        latest,
        band,
      },
      domain,
      moisture,
    );
    return {
      ...metric,
      id,
      waterings,
      dryOut:
        minimum === undefined ? null : forecastDryOut(points, minimum, waterings.at(-1)?.t ?? null),
    };
  });

  return { domain, full, gapMs, temperature, humidity, plants };
}
