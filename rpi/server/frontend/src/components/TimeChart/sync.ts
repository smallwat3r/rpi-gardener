import { createContext } from 'preact';
import { useContext, useEffect } from 'preact/hooks';
import type { Domain } from '@/lib/scale';
import { createStore, type Store } from '@/lib/store';

/** What every chart of the page shares, so reading one reads them all. */
export interface ChartSync {
  /** The time the crosshair is on, epoch milliseconds, null for none */
  crosshair: Store<number | null>;
  /** The time zoomed into, null for the whole range */
  zoom: Store<Domain | null>;
}

export const createChartSync = (): ChartSync => ({
  crosshair: createStore<number | null>(null),
  zoom: createStore<Domain | null>(null),
});

export const ChartSyncContext = createContext<ChartSync | null>(null);

export function useChartSync(): ChartSync {
  const sync = useContext(ChartSyncContext);
  if (!sync) throw new Error('useChartSync needs a ChartSyncContext provider');
  return sync;
}

/** Set on every chart's root, so a touch outside them all can put the crosshair away. */
export const CHART_ATTRIBUTE = 'data-chart';

/** A finger leaves the crosshair up to read it: a touch anywhere but a chart puts it away. */
export function useTouchDismiss(sync: ChartSync): void {
  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest(`[${CHART_ATTRIBUTE}]`)) sync.crosshair.set(null);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [sync]);
}
