import type { HealthState } from '@/hooks/useHealth';
import { useNow } from '@/lib/clock';
import { cx } from '@/lib/cx';
import { formatAgo, formatMoment } from '@/lib/format';
import { MINUTE } from '@/lib/scale';
import styles from './StatusLine.module.css';

// As the Pi's health check: sensors read every ~2s, a minute without is late, five is down
const LATE_MS = MINUTE;
const STALE_MS = 5 * MINUTE;

/** When each sensor last reported, epoch milliseconds, null for never. */
export interface LastReadings {
  room: number | null;
  soil: number | null;
}

type Tone = 'ok' | 'warning' | 'critical';

interface Check {
  key: string;
  tone: Tone;
  text: string;
  title: string;
}

const GLYPHS: Record<Tone, string | null> = { ok: null, warning: '!', critical: '×' };

function sensorCheck(key: string, name: string, last: number | null, now: number): Check {
  if (last === null) {
    return {
      key,
      tone: 'critical',
      text: `no ${name} reading`,
      title: `The ${name} sensor has not reported`,
    };
  }
  const age = now - last;
  if (age <= LATE_MS) {
    return {
      key,
      tone: 'ok',
      text: `${name} ok`,
      title: `The ${name} sensor reported ${formatAgo(age)} ago`,
    };
  }
  return {
    key,
    tone: age > STALE_MS ? 'critical' : 'warning',
    text: `${name} quiet ${formatAgo(age)}`,
    title: `The last ${name} reading came in ${formatAgo(age)} ago`,
  };
}

function serviceCheck(key: string, name: string, ok: boolean): Check {
  return ok
    ? { key, tone: 'ok', text: `${name} ok`, title: `The ${name} check passed` }
    : { key, tone: 'critical', text: `${name} down`, title: `The ${name} check failed` };
}

/** The Pi's checks and the sensors' freshness, each a segment, as far as they are known. */
function checksOf(health: HealthState, readings: LastReadings | null, now: number): Check[] {
  const checks: Check[] = [];
  if (health.reachable === false) {
    checks.push({
      key: 'health',
      tone: 'critical',
      text: 'health check down',
      title: "The Pi's health check does not answer",
    });
  } else if (health.health) {
    const { database, redis } = health.health.checks;
    checks.push(serviceCheck('db', 'database', database.ok));
    checks.push(serviceCheck('redis', 'redis', redis.ok));
  }
  if (readings) {
    checks.push(sensorCheck('room', 'room sensor', readings.room, now));
    checks.push(sensorCheck('soil', 'soil sensor', readings.soil, now));
  }
  return checks;
}

interface StatusLineProps {
  connected: boolean;
  health: HealthState;
  /** Null until the first readings load */
  readings: LastReadings | null;
  onKeys: () => void;
}

/**
 * The line at the bottom, as airlock's: whether the readings stream in and
 * how fresh they are, then each of the Pi's checks. A phone keeps the faults
 * alone, as the line is short there.
 */
export function StatusLine({ connected, health, readings, onKeys }: StatusLineProps) {
  const now = useNow();
  const latest = Math.max(readings?.room ?? 0, readings?.soil ?? 0);
  const checks = checksOf(health, readings, now);

  return (
    <footer class={styles.line}>
      <div class={styles.side}>
        <span
          class={cx(styles.seg, styles.live, connected ? styles.on : styles.off)}
          title={
            connected
              ? 'Readings stream in as the Pi takes them'
              : 'The live stream is down, reconnecting'
          }
        >
          <span class={styles.dot} aria-hidden="true">
            {connected ? '●' : '○'}
          </span>
          {connected ? 'live' : 'reconnecting'}
        </span>
        {latest > 0 && (
          <span class={styles.seg}>
            <span class={styles.wide}>updated&nbsp;</span>
            <time
              class={styles.figure}
              dateTime={new Date(latest).toISOString()}
              title={`${formatMoment(latest, now)} UTC`}
            >
              {formatAgo(now - latest)} ago
            </time>
          </span>
        )}
        {checks.map((check) => (
          <span key={check.key} class={cx(styles.seg, styles[check.tone])} title={check.title}>
            {GLYPHS[check.tone] && (
              <span class={styles.glyph} aria-hidden="true">
                {GLYPHS[check.tone]}
              </span>
            )}
            {check.text}
          </span>
        ))}
      </div>
      <div class={cx(styles.side, styles.end)}>
        <span
          class={cx(styles.seg, styles.wide)}
          title="Every time on the page is UTC, as the Pi records it"
        >
          times in UTC
        </span>
        <button
          type="button"
          class={cx(styles.seg, styles.keys)}
          onClick={onKeys}
          title="Keyboard shortcuts (?)"
        >
          <kbd class={styles.key}>?</kbd> keys
        </button>
      </div>
    </footer>
  );
}
