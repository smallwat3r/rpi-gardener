import { cx } from '@/lib/cx';
import type { Status } from '@/lib/garden';
import styles from './Sprout.module.css';

/**
 * A plant's mood at a glance: a sprout, perky while the soil is moist
 * enough, wilted once it is thirsty, its stem hooked over and its leaves
 * hanging. The perky one is lucide's sprout (ISC licence). Decoration
 * beside the plant's status word, so hidden from assistive technology.
 */
export function Sprout({
  status,
  class: className,
}: {
  status: Status;
  /** Sizes or colours it otherwise, as the mark of the brand */
  class?: string;
}) {
  return (
    <svg
      class={cx(styles.sprout, styles[status], className)}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M7 20h10" />
      <g class={styles.perky}>
        <path d="M10 20c5.5-2.5.8-6.4 3-10" />
        <path
          class={styles.leaf}
          d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z"
        />
        <path
          class={styles.leaf}
          d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z"
        />
      </g>
      <g class={styles.wilted}>
        <path d="M10 20c1.6-2.6 2.2-6 2.2-8.5 0-1.9 1-3.2 2.6-3.2s2.4 1.4 2.2 3.4" />
        <path class={styles.leaf} d="M17 11.7c-1.3 1.2-1.6 3-.6 4.8 1.4-1 2-2.9.6-4.8z" />
        <path class={styles.leaf} d="M12.3 12.5c-1.9-.3-3.6.6-4.4 2.4 1.9.6 3.7-.2 4.4-2.4z" />
      </g>
    </svg>
  );
}
