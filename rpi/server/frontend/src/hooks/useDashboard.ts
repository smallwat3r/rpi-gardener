import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { isAbort } from '@/api/client';
import { fetchDashboardData, fetchThresholds } from '@/api/dashboard';
import type {
  DashboardData,
  DHTReading,
  PicoChartDataPoint,
  PicoReading,
  Thresholds,
} from '@/types';
import { useSSE } from './useSSE';

/** The ranges offered, in hours */
export const RANGES = [1, 6, 12, 24, 72, 168] as const;

const DEFAULT_HOURS = 24;
const HOURS_KEY = 'rpi-gardener-hours';
const RETRY_MS = 5000;

export interface Failure {
  message: string;
  at: number;
}

function readHours(): number {
  try {
    const stored = Number(localStorage.getItem(HOURS_KEY));
    if ((RANGES as readonly number[]).includes(stored)) return stored;
  } catch {
    // Storage refused, the default
  }
  return DEFAULT_HOURS;
}

function storeHours(hours: number): void {
  try {
    localStorage.setItem(HOURS_KEY, String(hours));
  } catch {
    // Storage refused, the range lasts this page
  }
}

/**
 * Merge a live reading into bucketed chart data. Within the current bucket
 * the head point is replaced, so the array stays at ~500 points however
 * long the page is open. A new bucket prepends.
 */
function mergeLive<T extends { epoch: number }>(
  points: T[],
  point: T,
  bucketSec: number,
  hours: number,
): T[] {
  const bucketMs = bucketSec * 1000;
  const head = points[0];
  const sameBucket =
    head && Math.floor(head.epoch / bucketMs) === Math.floor(point.epoch / bucketMs);
  const rest = sameBucket ? points.slice(1) : points;
  const cutoff = Date.now() - hours * 60 * 60 * 1000;
  return [point, ...rest.filter((p) => p.epoch >= cutoff)];
}

export function useDashboard() {
  const [hours, setHoursState] = useState(readHours);
  const [data, setData] = useState<DashboardData | null>(null);
  const [thresholds, setThresholds] = useState<Thresholds | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<Failure | null>(null);
  const lastDhtEpoch = useRef<number | null>(null);
  const lastPicoEpoch = useRef<number | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const setHours = useCallback((next: number) => {
    setHoursState(next);
    storeHours(next);
  }, []);

  const refreshThresholds = useCallback(async () => {
    try {
      setThresholds(await fetchThresholds());
    } catch {
      // Non-critical, the bands stay as they were
    }
  }, []);

  const load = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setLoading(true);
    try {
      const [result, limits] = await Promise.all([
        fetchDashboardData(hours, controller.signal),
        fetchThresholds(controller.signal).catch((error: unknown) => {
          if (isAbort(error)) throw error;
          return null;
        }),
      ]);
      setData(result);
      if (limits) setThresholds(limits);
      lastDhtEpoch.current = result.latest?.epoch ?? null;
      lastPicoEpoch.current = result.pico_latest[0]?.epoch ?? null;
      // The failure is cleared on success only, so a banner holds through retries
      setFailure(null);
    } catch (error) {
      if (isAbort(error)) return;
      setFailure({
        message: error instanceof Error ? error.message : 'Failed to load data',
        at: Date.now(),
      });
    } finally {
      if (controllerRef.current === controller) setLoading(false);
    }
  }, [hours]);

  useEffect(() => {
    load();
  }, [load]);

  // Retry while the API is down, so a page opened mid-deploy recovers by itself
  useEffect(() => {
    if (!failure) return;
    const timer = window.setTimeout(load, RETRY_MS);
    return () => window.clearTimeout(timer);
  }, [failure, load]);

  const handleDhtLatest = useCallback(
    (reading: DHTReading | null) => {
      if (!reading || reading.epoch === lastDhtEpoch.current) return;
      lastDhtEpoch.current = reading.epoch;
      setData((prev) =>
        prev
          ? {
              ...prev,
              latest: reading,
              data: mergeLive(prev.data, reading, prev.bucket_sec, hours),
            }
          : prev,
      );
    },
    [hours],
  );

  const handlePicoLatest = useCallback(
    (readings: PicoReading[] | null) => {
      if (!readings?.length || readings[0].epoch === lastPicoEpoch.current) return;
      lastPicoEpoch.current = readings[0].epoch;
      setData((prev) => {
        if (!prev) return prev;
        const point: PicoChartDataPoint = { epoch: readings[0].epoch };
        for (const r of readings) {
          point[r.plant_id] = r.moisture;
        }
        return {
          ...prev,
          pico_latest: readings,
          pico_data: mergeLive(prev.pico_data, point, prev.bucket_sec, hours),
        };
      });
    },
    [hours],
  );

  const dhtStream = useSSE<DHTReading | null>({
    url: '/sse/dht/latest',
    onMessage: handleDhtLatest,
  });
  const picoStream = useSSE<PicoReading[] | null>({
    url: '/sse/pico/latest',
    onMessage: handlePicoLatest,
  });

  return {
    data,
    thresholds,
    loading,
    failure,
    hours,
    setHours,
    reload: load,
    refreshThresholds,
    connected: dhtStream.isConnected && picoStream.isConnected,
  };
}
