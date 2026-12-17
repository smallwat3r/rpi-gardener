import { useMemo } from 'preact/hooks';
import { cx } from '@/lib/cx';
import { formatClock, formatMoment, formatValue } from '@/lib/format';
import { type Domain, MINUTE } from '@/lib/scale';
import { type Point, within } from '@/lib/series';
import styles from './DataTable.module.css';

export interface TableColumn {
  key: string;
  label: string;
  unit: string;
  points: readonly Point[];
  /** Times of readings to flag, as the start of a watering */
  flagged?: ReadonlySet<number>;
  flagLabel?: string;
}

interface DataTableProps {
  caption: string;
  columns: readonly TableColumn[];
  domain: Domain;
  limit?: number;
  /** Fill a box of a set size and scroll inside it, as the charts fill their cards */
  fill?: boolean;
}

/** The readings of a panel as a table, the latest first: what the charts show, without them. */
export function DataTable({ caption, columns, domain, limit = 300, fill = false }: DataTableProps) {
  const { times, lookups, precise } = useMemo(() => {
    const all = new Set<number>();
    for (const column of columns) {
      for (const [t] of within(column.points, domain)) all.add(t);
    }
    const sorted = [...all].sort((a, b) => b - a).slice(0, limit);
    return {
      times: sorted,
      lookups: columns.map((column) => new Map(column.points)),
      // Seconds once two readings share a minute, as on the shorter ranges
      precise: sorted.some(
        (t, i) => i > 0 && Math.floor(t / MINUTE) === Math.floor(sorted[i - 1] / MINUTE),
      ),
    };
  }, [columns, domain, limit]);

  if (!times.length) {
    return <p class={styles.empty}>no readings in this range</p>;
  }

  return (
    <div
      class={cx(styles.wrap, fill && styles.fill)}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrolling region takes the focus to scroll by keyboard
      tabIndex={0}
      role="region"
      aria-label={`${caption}, table`}
    >
      <table class={styles.table}>
        <caption class="visually-hidden">
          {caption}, the latest {times.length} readings, times in UTC
        </caption>
        <thead>
          <tr>
            <th scope="col">Time</th>
            {columns.map((column) => (
              <th key={column.key} scope="col" class={styles.num}>
                {column.label} <span class={styles.unit}>{column.unit}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {times.map((t) => (
            <tr key={t}>
              <td>
                <time dateTime={new Date(t).toISOString()}>
                  {precise ? formatClock(t) : formatMoment(t, domain[1])}
                </time>
              </td>
              {columns.map((column, i) => {
                const value = lookups[i].get(t);
                return (
                  <td key={column.key} class={styles.num}>
                    {column.flagged?.has(t) && (
                      <span class={styles.flag}>{column.flagLabel ?? 'flagged'}</span>
                    )}
                    {value === undefined ? '--' : formatValue(value)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
