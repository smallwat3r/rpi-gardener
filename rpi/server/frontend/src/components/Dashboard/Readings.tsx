import type { ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import { DataTable, type TableColumn } from '@/components/DataTable';
import { Fact, Readout, type StatusWords } from '@/components/Readout';
import { Sprout } from '@/components/Sprout';
import { type ChartMark, TimeAxis, TimeChart } from '@/components/TimeChart';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useNow } from '@/lib/clock';
import { cx } from '@/lib/cx';
import { formatAgo, formatPercent, formatSigned, formatValue } from '@/lib/format';
import type { Garden, Metric, Plant } from '@/lib/garden';
import { forecastOf } from '@/lib/plants';
import styles from './Dashboard.module.css';

// As the rows in Dashboard.module.css: readouts beside the charts from here up
const WIDE = '(min-width: 56rem)';
// The least each plot is drawn at: they grow into the window on a wide screen,
// and stand alone a little taller on a phone, each with its own time axis
const PLOT = {
  room: { wide: 40, narrow: 64 },
  plant: { wide: 32, narrow: 52 },
} as const;

const ROOM_WORDS: Record<string, StatusWords> = {
  temperature: { low: 'too cold', high: 'too warm' },
  humidity: { low: 'too dry', high: 'too humid' },
};
const PLANT_WORDS: StatusWords = { low: 'thirsty', high: 'too wet' };

type Kind = keyof typeof PLOT;

/** A measure as a row: its readout, then its chart, side by side on a wide screen. */
function Row({
  kind,
  readout,
  chart,
}: {
  kind: Kind;
  readout: ComponentChildren;
  chart: ComponentChildren;
}) {
  return (
    <div class={cx(styles.row, styles[kind])}>
      <div class={styles.rowReadout}>{readout}</div>
      <div class={styles.rowChart}>{chart}</div>
    </div>
  );
}

/** What the room did over the range in view: lowest to highest, the mean, the share in its band. */
function RoomFacts({ metric, rangeLabel }: { metric: Metric; rangeLabel: string }) {
  const { summary, inRange } = metric;
  if (!summary) return <Fact>no readings over {rangeLabel}</Fact>;
  return (
    <>
      <Fact title={`Lowest to highest over ${rangeLabel}`}>
        <strong>{formatValue(summary.min)}</strong> to <strong>{formatValue(summary.max)}</strong>
      </Fact>
      <Fact title={`Mean over ${rangeLabel}`}>
        mean <strong>{formatValue(summary.avg)}</strong>
      </Fact>
      {inRange !== null && (
        <Fact title={`Share of the readings over ${rangeLabel} inside the comfortable band`}>
          <strong>{formatPercent(inRange)}</strong> in band
        </Fact>
      )}
    </>
  );
}

/** When the plant wants water and when it last had some. */
function PlantFacts({ plant, loaded }: { plant: Plant; loaded: string }) {
  const now = useNow();
  const last = plant.waterings.at(-1);
  return (
    <>
      <Fact title="A straight line through the last day of readings, from the last watering on">
        {forecastOf(plant)}
      </Fact>
      <Fact
        title={
          last
            ? `Watered from ${formatValue(last.from, 0)} to ${formatValue(last.to, 0)}%`
            : `No watering seen over the last ${loaded}`
        }
      >
        {last ? (
          <>
            watered <strong>{formatAgo(now - last.t)}</strong> ago
          </>
        ) : (
          `not watered in ${loaded}`
        )}
      </Fact>
    </>
  );
}

const marksOf = (plant: Plant): ChartMark[] =>
  plant.waterings.map((w) => ({
    t: w.t,
    label: `${plant.label} watered, ${formatValue(w.from, 0)} to ${formatValue(w.to, 0)}%`,
  }));

interface ReadingsProps {
  garden: Garden;
  busy: boolean;
  live: boolean;
  asTable: boolean;
  /** The time in view, which a zoom narrows */
  rangeLabel: string;
  /** The time loaded, as "24h", which waterings and forecasts are read over whatever the zoom */
  loaded: string;
}

/**
 * Every reading on one board, a row a measure: the room's temperature and
 * humidity, then each plant, its chart close under the last. The charts
 * share one time axis, drawn once at the bottom on a wide screen, so a
 * moment reads straight down all of them. Or the same readings as a table.
 */
export function Readings({ garden, busy, live, asTable, rangeLabel, loaded }: ReadingsProps) {
  const wide = useMediaQuery(WIDE);
  const { temperature, humidity, plants, domain, gapMs } = garden;
  const plantMarks = useMemo(() => new Map(plants.map((p) => [p.id, marksOf(p)])), [plants]);
  const columns = useMemo<TableColumn[]>(
    () => [
      ...[temperature, humidity].map((metric) => ({
        key: metric.key,
        label: metric.label,
        unit: metric.unit,
        points: metric.points,
      })),
      ...plants.map((plant) => ({
        key: plant.key,
        label: plant.label,
        unit: plant.unit,
        points: plant.points,
        flagged: new Set(plant.waterings.map((w) => w.t)),
        flagLabel: 'watered',
      })),
    ],
    [temperature, humidity, plants],
  );

  if (asTable) {
    return (
      <div class={cx(styles.tableBody, busy && styles.busy)} aria-busy={busy}>
        <DataTable caption="All readings" columns={columns} domain={domain} fill />
      </div>
    );
  }

  const chart = (metric: Metric, kind: Kind, marks?: readonly ChartMark[]) => (
    <TimeChart
      metric={metric}
      marks={marks}
      label={metric.label}
      domain={domain}
      gapMs={gapMs}
      height={wide ? PLOT[kind].wide : PLOT[kind].narrow}
      live={live}
      rangeLabel={rangeLabel}
      showXAxis={!wide}
    />
  );

  return (
    <div class={cx(styles.board, busy && styles.busy)} aria-busy={busy}>
      {[temperature, humidity].map((metric) => (
        <Row
          key={metric.key}
          kind="room"
          readout={
            <Readout
              metric={metric}
              domain={domain}
              gapMs={gapMs}
              words={ROOM_WORDS[metric.key]}
              pace={metric.trend === null ? null : `${formatSigned(metric.trend)}${metric.unit}/h`}
              facts={<RoomFacts metric={metric} rangeLabel={rangeLabel} />}
            />
          }
          chart={chart(metric, 'room')}
        />
      ))}
      {plants.map((plant) => (
        <Row
          key={plant.key}
          kind="plant"
          readout={
            <Readout
              metric={plant}
              domain={domain}
              gapMs={gapMs}
              words={PLANT_WORDS}
              icon={<Sprout status={plant.status} />}
              pace={plant.dryOut ? `${formatSigned(plant.dryOut.ratePerDay)}%/day` : null}
              facts={<PlantFacts plant={plant} loaded={loaded} />}
            />
          }
          chart={chart(plant, 'plant', plantMarks.get(plant.id))}
        />
      ))}
      {!plants.length && (
        <p class={cx(styles.row, styles.empty)}>No plant has reported its soil moisture yet.</p>
      )}
      {wide && (
        <div class={styles.axisRow}>
          <span class={styles.axisNote}>UTC</span>
          <TimeAxis domain={domain} />
        </div>
      )}
    </div>
  );
}
