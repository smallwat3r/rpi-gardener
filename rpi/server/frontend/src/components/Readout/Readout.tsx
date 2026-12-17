import type { ComponentChildren } from 'preact';
import { Tag } from '@/components/Tag';
import { useChartSync } from '@/components/TimeChart';
import { formatMoment, formatValue } from '@/lib/format';
import type { Metric, Status } from '@/lib/garden';
import type { Domain } from '@/lib/scale';
import { nearest, type Point } from '@/lib/series';
import { useStore } from '@/lib/store';
import styles from './Readout.module.css';

/** What a measure out of its band is called, each way. */
export interface StatusWords {
  low: string;
  high: string;
}

export function StatusTag({ status, words }: { status: Status; words: StatusWords }) {
  if (status === 'low') {
    return (
      <Tag tone="critical" glyph="▼">
        {words.low}
      </Tag>
    );
  }
  if (status === 'high') {
    return (
      <Tag tone="critical" glyph="▲">
        {words.high}
      </Tag>
    );
  }
  return null;
}

/** A reading of a measure at the crosshair while one is in view, else the latest. */
export interface Reading {
  /** Whether the crosshair is in view, so the reading is from then */
  pointing: boolean;
  /** When the reading shown was taken, the crosshair's time when there is none near it */
  at: number | null;
  point: Point | null;
}

export function useReading(metric: Metric, domain: Domain, gapMs: number): Reading {
  const { crosshair } = useChartSync();
  const at = useStore(crosshair);
  const pointing = at !== null && at >= domain[0] && at <= domain[1];
  if (!pointing) return { pointing, at: metric.latest?.[0] ?? null, point: metric.latest };
  const hit = nearest(metric.visible, at, gapMs);
  return { pointing, at: hit?.point[0] ?? at, point: hit?.point ?? null };
}

/** "now", or the time of the reading the crosshair is on. */
function When({ reading, domain }: { reading: Reading; domain: Domain }) {
  if (!reading.pointing || reading.at === null) return <>now</>;
  return (
    <>
      {reading.point ? 'at' : 'no reading at'}{' '}
      <time dateTime={new Date(reading.at).toISOString()}>
        {formatMoment(reading.at, domain[1])}
      </time>
    </>
  );
}

/** A fact under the figures, its figure set in the ink of the reading. */
export function Fact({ children, title }: { children: ComponentChildren; title?: string }) {
  return (
    <span class={styles.fact} title={title}>
      {children}
    </span>
  );
}

interface ReadoutProps {
  metric: Metric;
  domain: Domain;
  gapMs: number;
  words: StatusWords;
  /** Drawn before the name in place of the line key, as a plant's sprout */
  icon?: ComponentChildren;
  /** How fast it moves now, said beside "now" while no crosshair is in view */
  pace?: string | null;
  /** What it did over the range, said under the figures */
  facts?: ComponentChildren;
}

/**
 * A measure in its row: its name and state, the reading now, or at the
 * crosshair while one is on any chart, and a few facts under it. The
 * figures of every row line up at the right, by the charts.
 */
export function Readout({ metric, domain, gapMs, words, icon, pace, facts }: ReadoutProps) {
  const reading = useReading(metric, domain, gapMs);

  return (
    <div class={styles.readout} data-tone={metric.tone}>
      <div class={styles.head}>
        {icon ?? <span class={styles.key} aria-hidden="true" />}
        <h3 class={styles.name}>{metric.label}</h3>
        <StatusTag status={metric.status} words={words} />
        <p class={styles.figure}>
          <span class={styles.value}>{reading.point ? formatValue(reading.point[1]) : '--'}</span>
          <span class={styles.unit}>{metric.unit}</span>
        </p>
      </div>
      <p class={styles.when}>
        <When reading={reading} domain={domain} />
        {!reading.pointing && pace && <span class={styles.pace}>{pace}</span>}
      </p>
      {facts && <p class={styles.facts}>{facts}</p>}
    </div>
  );
}
