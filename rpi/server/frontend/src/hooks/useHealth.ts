import { useEffect, useState } from 'preact/hooks';
import { isAbort } from '@/api/client';
import { fetchHealth } from '@/api/dashboard';
import type { Health } from '@/types';

const POLL_MS = 30_000;

export interface HealthState {
  health: Health | null;
  /** Whether /health answered at all, null before the first answer */
  reachable: boolean | null;
}

/** Polls the Pi's health for the status line. */
export function useHealth(): HealthState {
  const [state, setState] = useState<HealthState>({ health: null, reachable: null });

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    const poll = async () => {
      try {
        const health = await fetchHealth(controller.signal);
        setState({ health, reachable: true });
      } catch (error) {
        if (isAbort(error)) return;
        setState((prev) => ({ health: prev.health, reachable: false }));
      }
      timer = window.setTimeout(poll, POLL_MS);
    };
    poll();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, []);

  return state;
}
