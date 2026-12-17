import { useCallback, useState } from 'preact/hooks';
import { parseUtc } from '@/lib/format';
import type { HumidifierState } from '@/types';
import { useSSE } from './useSSE';

export interface Humidifier {
  /** Null until the Pi has said */
  isOn: boolean | null;
  /** When it last switched, epoch milliseconds */
  since: number | null;
}

export function useHumidifierStatus(): Humidifier {
  const [state, setState] = useState<HumidifierState | null>(null);

  const handleMessage = useCallback((data: HumidifierState | null) => {
    if (data && typeof data.is_on === 'boolean') setState(data);
  }, []);

  useSSE<HumidifierState | null>({
    url: '/sse/humidifier/state',
    onMessage: handleMessage,
  });

  return {
    isOn: state?.is_on ?? null,
    since: parseUtc(state?.recording_time),
  };
}
