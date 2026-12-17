export interface DHTReading {
  temperature: number;
  humidity: number;
  recording_time: string;
  epoch: number;
}

export interface PicoReading {
  plant_id: number;
  moisture: number;
  recording_time: string;
  epoch: number;
}

export interface PicoChartDataPoint {
  epoch: number;
  [plantId: string]: number;
}

/** Shape of /api/dashboard. Chart arrays are bucketed to ~500 points, newest first. */
export interface DashboardData {
  hours: number;
  bucket_sec: number;
  data: DHTReading[];
  latest: DHTReading | null;
  pico_data: PicoChartDataPoint[];
  pico_latest: PicoReading[];
}

export interface Thresholds {
  temperature: { min: number; max: number };
  humidity: { min: number; max: number };
  moisture: Record<string, number>;
}

export interface HumidifierState {
  type: string;
  is_on: boolean;
  recording_time: string;
}

/** Shape of /health. */
export interface Health {
  status: 'healthy' | 'unhealthy';
  timestamp: string;
  checks: {
    database: { ok: boolean; status: string };
    redis: { ok: boolean; status: string };
    dht_sensor: { ok: boolean; last_reading: string | null };
    pico_sensor: { ok: boolean; last_reading: string | null };
  };
}

export type NotificationBackend = 'gmail' | 'slack';

export interface AdminSettings {
  thresholds: {
    temperature: { min: number; max: number };
    humidity: { min: number; max: number };
    moisture: { default: number; 1: number; 2: number; 3: number };
  };
  notifications: {
    enabled: boolean;
    backends: string[];
  };
  cleanup: {
    retentionDays: number;
  };
}
