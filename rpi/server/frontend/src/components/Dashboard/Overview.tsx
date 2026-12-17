import type { ComponentChildren } from 'preact';
import type { Humidifier } from '@/hooks/useHumidifierStatus';
import { useNow } from '@/lib/clock';
import { cx } from '@/lib/cx';
import { formatAgo, formatDuration, formatMoment, formatValue } from '@/lib/format';
import type { Garden, Metric } from '@/lib/garden';
import { FORECAST_HORIZON, lastWatered, listOf, nextToWater } from '@/lib/plants';
import styles from './Overview.module.css';

type Mood = 'good' | 'bad';

interface StatProps {
  label: string;
  value: ComponentChildren;
  detail?: ComponentChildren;
  mood?: Mood;
  title?: string;
}

/** A figure of the strip: what it is, its value, a few words after. */
function Stat({ label, value, detail, mood, title }: StatProps) {
  return (
    <div class={styles.stat} title={title}>
      <dt class={styles.label}>{label}</dt>
      <dd class={styles.body}>
        <span class={cx(styles.value, mood && styles[mood])}>{value}</span>
        {detail && <span class={styles.detail}>{detail}</span>}
      </dd>
    </div>
  );
}

const ROOM_WORDS: Record<string, { low: string; high: string }> = {
  temperature: { low: 'too cold', high: 'too warm' },
  humidity: { low: 'too dry', high: 'too humid' },
};

/** How the room is in a word or two, against its bands, null when it cannot be said. */
function roomVerdict(measures: readonly Metric[]): { word: string; mood: Mood } | null {
  if (measures.some((metric) => !metric.latest)) return null;
  if (measures.every((metric) => metric.status === 'unknown')) return null;
  const off = measures.flatMap((metric) => {
    const words = ROOM_WORDS[metric.key];
    if (metric.status === 'low') return [words.low];
    if (metric.status === 'high') return [words.high];
    return [];
  });
  return off.length ? { word: listOf(off), mood: 'bad' } : { word: 'comfortable', mood: 'good' };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

interface OverviewProps {
  garden: Garden;
  humidifier: Humidifier;
  /** The time loaded in words, as "the last 24h" */
  loadedLabel: string;
}

/**
 * The garden at a glance, as a strip of figures: the plants that want
 * water, the one that will next, the last watering, the room and the
 * humidifier. Each says its state in a word, its colour only repeats it.
 */
export function Overview({ garden, humidifier, loadedLabel }: OverviewProps) {
  const now = useNow();
  const { plants, temperature, humidity } = garden;
  const judged = plants.filter((plant) => plant.status === 'ok' || plant.status === 'low');
  const thirsty = judged.filter((plant) => plant.status === 'low');
  const next = nextToWater(plants);
  const last = lastWatered(plants);
  const room = roomVerdict([temperature, humidity]);
  const t = temperature.latest;
  const h = humidity.latest;

  return (
    <dl class={styles.stats} aria-label="The garden at a glance">
      {!plants.length ? (
        <Stat label="plants" value="--" detail="none reported yet" />
      ) : !judged.length ? (
        <Stat label="plants" value={plants.length} detail="no minimum set" />
      ) : thirsty.length ? (
        <Stat
          label="plants"
          value={`${thirsty.length} thirsty`}
          mood="bad"
          detail={`${thirsty.length === 1 ? 'plant' : 'plants'} ${listOf(thirsty.map((p) => p.id))}`}
        />
      ) : (
        <Stat
          label="plants"
          value={judged.length === 1 ? 'fine' : 'all fine'}
          mood="good"
          detail={plural(plants.length, 'plant')}
        />
      )}
      <Stat
        label="next thirsty"
        title="When the next plant drops to its minimum, at the pace it dried over the last day"
        value={
          next
            ? next.etaMs > FORECAST_HORIZON
              ? 'over 2 weeks'
              : `~${formatDuration(next.etaMs)}`
            : '--'
        }
        detail={
          next ? `${next.plant.label.toLowerCase()}, at ${next.plant.band.min}%` : 'no plant drying'
        }
      />
      <Stat
        label="last watered"
        value={last ? `${formatAgo(now - last.watering.t)} ago` : '--'}
        detail={
          last
            ? `${last.plant.label.toLowerCase()}, ${formatValue(last.watering.from, 0)} to ${formatValue(last.watering.to, 0)}%`
            : `none over ${loadedLabel}`
        }
      />
      <Stat
        label="room"
        value={room ? room.word : t ? `${formatValue(t[1])} °C` : '--'}
        mood={room?.mood}
        detail={
          t && h
            ? room
              ? `${formatValue(t[1])} °C, ${formatValue(h[1], 0)}% humidity`
              : `${formatValue(h[1], 0)}% humidity`
            : 'no reading yet'
        }
      />
      <Stat
        label="humidifier"
        value={humidifier.isOn === null ? '--' : humidifier.isOn ? 'on' : 'off'}
        detail={
          humidifier.isOn === null
            ? 'no word from it yet'
            : humidifier.since !== null
              ? `since ${formatMoment(humidifier.since, now)}`
              : 'since it last switched'
        }
      />
    </dl>
  );
}
