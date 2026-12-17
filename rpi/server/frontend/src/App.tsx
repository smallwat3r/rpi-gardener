import { useCallback, useEffect, useMemo, useState } from 'preact/hooks';
import { Dashboard } from '@/components/Dashboard';
import { Dialog } from '@/components/Dialog';
import { Header } from '@/components/Header';
import { KeysHelp } from '@/components/KeysHelp';
import { Settings } from '@/components/Settings';
import { type LastReadings, StatusLine } from '@/components/StatusLine';
import { ChartSyncContext, createChartSync, useTouchDismiss } from '@/components/TimeChart';
import { Toasts } from '@/components/Toasts';
import { RANGES, useDashboard } from '@/hooks/useDashboard';
import { useHealth } from '@/hooks/useHealth';
import { type Hotkeys, useHotkeys } from '@/hooks/useHotkeys';
import { useHumidifierStatus } from '@/hooks/useHumidifierStatus';
import { buildGarden } from '@/lib/garden';
import { useStore } from '@/lib/store';
import { cycleTheme } from '@/lib/theme';
import { showToast } from '@/lib/toast';
import styles from './App.module.css';

type OpenDialog = 'settings' | 'keys' | null;

export function App() {
  const {
    data,
    thresholds,
    loading,
    failure,
    hours,
    setHours,
    reload,
    refreshThresholds,
    connected,
  } = useDashboard();
  const humidifier = useHumidifierStatus();
  const health = useHealth();
  const sync = useMemo(createChartSync, []);
  const zoom = useStore(sync.zoom);
  const [dialog, setDialog] = useState<OpenDialog>(null);
  useTouchDismiss(sync);

  // A new range is a new picture: nothing zoomed, nothing pointed
  useEffect(() => {
    sync.zoom.set(null);
    sync.crosshair.set(null);
  }, [hours, sync]);

  const readings = useMemo<LastReadings | null>(
    () =>
      data
        ? {
            room: data.latest?.epoch ?? null,
            soil: data.pico_latest.length
              ? Math.max(...data.pico_latest.map((plant) => plant.epoch))
              : null,
          }
        : null,
    [data],
  );

  const garden = useMemo(
    () => (data ? buildGarden(data, thresholds, zoom) : null),
    [data, thresholds, zoom],
  );

  const zoomOut = useCallback(() => sync.zoom.set(null), [sync]);
  const closeDialog = useCallback(() => setDialog(null), []);
  const openSettings = useCallback(() => setDialog('settings'), []);
  const openKeys = useCallback(() => setDialog('keys'), []);

  const onSaved = useCallback(() => {
    setDialog(null);
    refreshThresholds();
    showToast('Settings saved, the bands are redrawn');
  }, [refreshThresholds]);

  const hotkeys = useMemo<Hotkeys>(
    () => ({
      ...Object.fromEntries(RANGES.map((range, i) => [String(i + 1), () => setHours(range)])),
      t: cycleTheme,
      s: openSettings,
      '?': openKeys,
      z: zoomOut,
      Escape: zoomOut,
    }),
    [setHours, openSettings, openKeys, zoomOut],
  );
  useHotkeys(hotkeys);

  return (
    <ChartSyncContext.Provider value={sync}>
      <div class={styles.app}>
        <Header onSettings={openSettings} />
        <main id="main" class={styles.page} tabIndex={-1}>
          <Dashboard
            garden={garden}
            loading={loading}
            failure={failure}
            hours={hours}
            onHours={setHours}
            onRetry={reload}
            connected={connected}
            humidifier={humidifier}
            zoom={zoom}
            onZoomOut={zoomOut}
          />
        </main>
        <StatusLine connected={connected} health={health} readings={readings} onKeys={openKeys} />
      </div>
      <Dialog open={dialog === 'settings'} onClose={closeDialog} title="Settings">
        <Settings onSaved={onSaved} onCancel={closeDialog} />
      </Dialog>
      <Dialog open={dialog === 'keys'} onClose={closeDialog} title="Keyboard shortcuts" size="sm">
        <KeysHelp />
      </Dialog>
      <Toasts />
    </ChartSyncContext.Provider>
  );
}
