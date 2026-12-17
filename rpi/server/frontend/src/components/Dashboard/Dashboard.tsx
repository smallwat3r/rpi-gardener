import { useState } from 'preact/hooks';
import { Button } from '@/components/Button';
import { Kbd } from '@/components/Kbd';
import { Loading } from '@/components/Loading';
import { Segmented } from '@/components/Segmented';
import { type Failure, RANGES } from '@/hooks/useDashboard';
import type { Humidifier } from '@/hooks/useHumidifierStatus';
import { cx } from '@/lib/cx';
import { formatHours, formatSpan } from '@/lib/format';
import type { Garden } from '@/lib/garden';
import { type Domain, MINUTE } from '@/lib/scale';
import styles from './Dashboard.module.css';
import { Legend, type LegendKind } from './Legend';
import { Overview } from './Overview';
import { Readings } from './Readings';

const RANGE_OPTIONS = RANGES.map((hours, i) => ({
  value: hours,
  label: formatHours(hours),
  title: `The last ${formatHours(hours)} (${i + 1})`,
}));

const LEGEND: readonly LegendKind[] = ['band', 'limit', 'out', 'watered'];

// The latest reading is live while this fresh and the stream is up
const LIVE_MS = MINUTE;

const spanOf = ([from, to]: Domain) => formatSpan(from, to);

interface DashboardProps {
  garden: Garden | null;
  loading: boolean;
  failure: Failure | null;
  hours: number;
  onHours: (hours: number) => void;
  onRetry: () => void;
  connected: boolean;
  humidifier: Humidifier;
  zoom: Domain | null;
  onZoomOut: () => void;
}

export function Dashboard({
  garden,
  loading,
  failure,
  hours,
  onHours,
  onRetry,
  connected,
  humidifier,
  zoom,
  onZoomOut,
}: DashboardProps) {
  const [asTable, setAsTable] = useState(false);
  const loadedLabel = `the last ${formatHours(hours)}`;
  const rangeLabel = zoom ? spanOf(zoom) : loadedLabel;
  const latest = garden
    ? Math.max(
        garden.temperature.latest?.[0] ?? 0,
        ...garden.plants.map((plant) => plant.latest?.[0] ?? 0),
      )
    : 0;
  const live = connected && latest > 0 && Date.now() - latest < LIVE_MS;
  const busy = loading && garden !== null;

  if (!garden) {
    return failure ? (
      <div class={styles.placeholder} role="alert">
        <h1 class={styles.placeholderTitle}>
          The Pi is <span class={styles.bad}>not answering</span>.
        </h1>
        <p class={styles.placeholderText}>
          {failure.message}. A retry runs every 5 seconds, so this page recovers once it is back.
        </p>
        <Button onClick={onRetry}>Retry now</Button>
      </div>
    ) : (
      <div class={styles.placeholder}>
        <Loading label="Loading the garden…" />
      </div>
    );
  }

  return (
    <>
      <h1 class="visually-hidden">The garden</h1>
      <Overview garden={garden} humidifier={humidifier} loadedLabel={loadedLabel} />

      {failure && (
        <div class={styles.alert} role="alert">
          <p>
            <strong class={styles.alertTitle}>× The Pi is not answering.</strong> {failure.message}.
            The readings below are from before, a retry runs every 5 seconds.
          </p>
          <Button size="sm" onClick={onRetry}>
            Retry now
          </Button>
        </div>
      )}

      <section class={styles.panel} aria-labelledby="readings-title">
        <div class={styles.head}>
          <h2 id="readings-title" class={styles.title}>
            Readings
          </h2>
          <span class={cx(styles.span, zoom && styles.zoomed)}>
            {zoom && <span class="visually-hidden">Zoomed into </span>}
            {spanOf(garden.domain)}
          </span>
          {zoom && (
            <Button size="sm" onClick={onZoomOut} title="Show the whole range (z)">
              Zoom out <Kbd>z</Kbd>
            </Button>
          )}
          <div class={styles.actions}>
            <Legend kinds={LEGEND} class={styles.headLegend} />
            <Button
              size="sm"
              aria-pressed={asTable}
              onClick={() => setAsTable(!asTable)}
              title={asTable ? 'Show the readings as charts' : 'Show the readings as a table'}
            >
              Table
            </Button>
            <Segmented
              label="Range of time shown"
              options={RANGE_OPTIONS}
              value={hours}
              onChange={onHours}
            />
          </div>
        </div>
        <Readings
          garden={garden}
          busy={busy}
          live={live}
          asTable={asTable}
          rangeLabel={rangeLabel}
          loaded={formatHours(hours)}
        />
        {!asTable && <Legend kinds={LEGEND} class={styles.footLegend} />}
      </section>
    </>
  );
}
