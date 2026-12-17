import type { DashboardData, Health, Thresholds } from '@/types';
import { ApiError, requestJson } from './client';

export function fetchDashboardData(hours: number, signal?: AbortSignal): Promise<DashboardData> {
  return requestJson<DashboardData>(`/api/dashboard?hours=${encodeURIComponent(hours)}`, {
    signal,
  });
}

export function fetchThresholds(signal?: AbortSignal): Promise<Thresholds> {
  return requestJson<Thresholds>('/api/thresholds', { signal });
}

/** The health of the Pi's services. Unhealthy is a 503 that still says which check failed. */
export async function fetchHealth(signal?: AbortSignal): Promise<Health> {
  const response = await fetch('/health', { signal });
  if (response.ok || response.status === 503) {
    return (await response.json()) as Health;
  }
  throw new ApiError(response.statusText || `HTTP ${response.status}`, response.status);
}
