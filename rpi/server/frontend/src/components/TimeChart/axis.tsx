import { useRef } from 'preact/hooks';
import { useSize } from '@/hooks/useSize';
import { formatMoment, formatTick } from '@/lib/format';
import { clamp, type Domain, linear, timeTicks } from '@/lib/scale';
import { useStore } from '@/lib/store';
import { useChartSync } from './sync';
import styles from './TimeChart.module.css';

// The same on every chart and the axis under them, so a stack lines up on one time axis
export const MARGIN = { top: 8, right: 16, bottom: 4, left: 38 };
export const AXIS_BAND = 18;
// Drawn at this width until measured, scaled to fit meanwhile
export const FIRST_WIDTH = 640;
// A character of the monospace face at the size of the flags and labels, to fit them without measuring
export const CHAR_PX = 6.7;
export const FLAG_HEIGHT = 17;
const TICK_SPACING_PX = 96;

interface TimeTicksProps {
  domain: Domain;
  x: (t: number) => number;
  left: number;
  right: number;
  /** Where the labels sit, their baseline */
  baseline: number;
  /** A span of pixels the time flag covers, the labels under it left out */
  hide?: readonly [number, number] | null;
}

// Half the width of a tick's label, as "Wed 16", to leave out those a flag would cover
const TICK_HALF_PX = 3 * CHAR_PX;

/** Round UTC times along the bottom of a plot, the day at midnight. */
export function TimeTicks({ domain, x, left, right, baseline, hide = null }: TimeTicksProps) {
  const { ticks, step } = timeTicks(
    domain,
    Math.max(2, Math.floor((right - left) / TICK_SPACING_PX)),
  );
  return (
    <g>
      {ticks.map((t) => {
        const at = x(t);
        if (hide && at + TICK_HALF_PX > hide[0] && at - TICK_HALF_PX < hide[1]) return null;
        const anchor = at < left + 24 ? 'start' : at > right - 24 ? 'end' : 'middle';
        return (
          <text key={t} class={styles.tick} x={at} y={baseline} text-anchor={anchor}>
            {formatTick(t, step)}
          </text>
        );
      })}
    </g>
  );
}

interface TimeFlagProps {
  t: number;
  x: number;
  /** The end of the range, so a time on another day says the day */
  reference: number;
  width: number;
  top: number;
}

/** Where a time flag goes, its left edge and width, kept inside the drawing. */
export function flagBox(t: number, x: number, reference: number, width: number): [number, number] {
  const box = formatMoment(t, reference).length * CHAR_PX + 10;
  return [clamp(x - box / 2, 2, width - box - 2), box];
}

/** The time the crosshair is on, flagged over the axis. */
export function TimeFlag({ t, x, reference, width, top }: TimeFlagProps) {
  const text = formatMoment(t, reference);
  const [left, box] = flagBox(t, x, reference, width);
  return (
    <g>
      <rect class={styles.flag} x={left} y={top} width={box} height={FLAG_HEIGHT} rx={1} />
      <text
        class={styles.flagText}
        x={left + box / 2}
        y={top + FLAG_HEIGHT / 2}
        text-anchor="middle"
        dominant-baseline="central"
      >
        {text}
      </text>
    </g>
  );
}

/**
 * The time axis once, under a stack of charts of the same width, and the
 * crosshair's time on it. Drawn for sight alone: each chart says its
 * times to a screen reader.
 */
export function TimeAxis({ domain }: { domain: Domain }) {
  const { crosshair } = useChartSync();
  const at = useStore(crosshair);
  const ref = useRef<HTMLDivElement>(null);
  const width = useSize(ref).width || FIRST_WIDTH;
  const left = MARGIN.left;
  const right = Math.max(left + 10, width - MARGIN.right);
  const x = linear(domain, [left, right]);
  const inView = at !== null && at >= domain[0] && at <= domain[1];
  const height = AXIS_BAND + MARGIN.bottom;
  const flag = inView ? flagBox(at, clamp(x(at), left, right), domain[1], width) : null;

  return (
    <div ref={ref} class={styles.timeAxis} style={{ height: `${height}px` }} aria-hidden="true">
      <svg
        class={styles.axisSvg}
        aria-hidden="true"
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
      >
        <TimeTicks
          domain={domain}
          x={x}
          left={left}
          right={right}
          baseline={15}
          hide={flag && [flag[0], flag[0] + flag[1]]}
        />
        {inView && (
          <TimeFlag
            t={at}
            x={clamp(x(at), left, right)}
            reference={domain[1]}
            width={width}
            top={3}
          />
        )}
      </svg>
    </div>
  );
}
