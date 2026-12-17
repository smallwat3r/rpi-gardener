import { useSyncExternalStore } from 'preact/compat';

// One timer for every "2s ago" and the clock, running only while read
const listeners = new Set<() => void>();
let now = Date.now();
let timer: number | undefined;

function tick(): void {
  now = Date.now();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  if (!listeners.size) {
    now = Date.now();
    timer = window.setInterval(tick, 1000);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      window.clearInterval(timer);
      timer = undefined;
    }
  };
}

/** The time now, updated every second. */
export function useNow(): number {
  return useSyncExternalStore(subscribe, () => now);
}
