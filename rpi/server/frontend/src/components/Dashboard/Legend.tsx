import { cx } from '@/lib/cx';
import styles from './Legend.module.css';

export type LegendKind = 'band' | 'limit' | 'out' | 'watered';

const LABELS: Record<LegendKind, string> = {
  band: 'comfortable',
  limit: 'limit',
  out: 'outside it',
  watered: 'watered',
};

/** What the marks of the charts mean, each beside a swatch drawn as the mark is. */
export function Legend({
  kinds,
  class: className,
}: {
  kinds: readonly LegendKind[];
  class?: string;
}) {
  return (
    <ul class={cx(styles.legend, className)} aria-label="Legend">
      {kinds.map((kind) => (
        <li key={kind} class={styles.item}>
          <span class={cx(styles.swatch, styles[kind])} aria-hidden="true" />
          {LABELS[kind]}
        </li>
      ))}
    </ul>
  );
}
