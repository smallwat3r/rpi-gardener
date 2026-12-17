import { memo } from 'preact/compat';
import { useId, useMemo, useRef, useState } from 'preact/hooks';
import { useSize } from '@/hooks/useSize';
import { cx } from '@/lib/cx';
import { formatMoment, formatValue } from '@/lib/format';
import type { Metric } from '@/lib/garden';
import { clamp, type Domain, invert, linear } from '@/lib/scale';
import { inBand, nearest, type Point, segments, within } from '@/lib/series';
import { useStore } from '@/lib/store';
import { AXIS_BAND, CHAR_PX, FIRST_WIDTH, FLAG_HEIGHT, MARGIN, TimeFlag, TimeTicks } from './axis';
import { CHART_ATTRIBUTE, useChartSync } from './sync';
import styles from './TimeChart.module.css';

/** A moment marked across a chart, as a watering. */
export interface ChartMark {
  t: number;
  label: string;
}

const MIN_BRUSH_PX = 8;
const NO_MARKS: readonly ChartMark[] = [];
// A drop of water, centred on its origin
const DROP = 'M0,-4.5C1.9,-1.9 3.2,-0.2 3.2,1.3A3.2,3.2 0 0 1 -3.2,1.3C-3.2,-0.2 -1.9,-1.9 0,-4.5Z';
const DOT_RADIUS = 3.5;

interface Geometry {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  domain: Domain;
  x: (t: number) => number;
  y: (v: number) => number;
  timeAt: (px: number) => number;
}

function geometryOf(
  width: number,
  plotHeight: number,
  showXAxis: boolean,
  domain: Domain,
  yDomain: Domain,
): Geometry {
  const left = MARGIN.left;
  const right = Math.max(left + 10, width - MARGIN.right);
  const top = MARGIN.top;
  const bottom = top + plotHeight;
  return {
    width,
    height: bottom + MARGIN.bottom + (showXAxis ? AXIS_BAND : 0),
    left,
    right,
    top,
    bottom,
    domain,
    x: linear(domain, [left, right]),
    y: linear(yDomain, [bottom, top]),
    timeAt: invert(domain, [left, right]),
  };
}

const px = (n: number) => n.toFixed(1);

const linePath = (run: readonly Point[], g: Geometry): string =>
  run.map(([t, v], i) => `${i ? 'L' : 'M'}${px(g.x(t))},${px(g.y(v))}`).join('');

function areaPath(run: readonly Point[], g: Geometry): string {
  const first = run[0];
  const last = run.at(-1);
  if (!first || !last || run.length < 2) return '';
  return `${linePath(run, g)}L${px(g.x(last[0]))},${g.bottom}L${px(g.x(first[0]))},${g.bottom}Z`;
}

/** The index of the time nearest t, in times sorted oldest first, -1 for none. */
function closestIndex(times: readonly number[], t: number): number {
  let lo = 0;
  let hi = times.length - 1;
  if (hi < 0) return -1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] < t) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && t - times[lo - 1] <= times[lo] - t ? lo - 1 : lo;
}

type Side = 'above' | 'below';

// From the limit to the label's baseline, and the box the label takes, line width included
const LIMIT_BASELINE: Record<Side, number> = { above: -4, below: 11 };
const LIMIT_BOX: Record<Side, readonly [number, number]> = { above: [-15, -1], below: [1, 14] };
// Limits closer than this would stack their labels, and the room between two labels side by side
const LIMIT_CLEARANCE = 30;
const LIMIT_LABEL_GAP = 12;

interface LimitLine {
  value: number;
  label: string;
  outside: Side;
  /** Where its label ends, moved left of the other limit's label when the two run close */
  x: number;
}

/** The limits of a band, the upper first, their labels at the right end unless they would collide. */
function limitsOf(metric: Metric, g: Geometry): LimitLine[] {
  const { max, min } = metric.band;
  const limits: LimitLine[] = [];
  if (max !== undefined) {
    limits.push({ value: max, label: `max ${max}`, outside: 'above', x: g.right - 4 });
  }
  if (min !== undefined) {
    const upper = limits[0];
    const close = upper && Math.abs(g.y(upper.value) - g.y(min)) < LIMIT_CLEARANCE;
    const x = close ? upper.x - upper.label.length * CHAR_PX - LIMIT_LABEL_GAP : g.right - 4;
    limits.push({ value: min, label: `min ${min}`, outside: 'below', x });
  }
  return limits;
}

/**
 * A dashed limit, labelled at the right end on the side away from the band,
 * as the line keeps to the band most of the time. Where the line runs under
 * the label on that side, or the edge of the plot leaves no room, the label
 * goes to the other side, when it fits there.
 */
function Limit({ g, limit, line }: { g: Geometry; limit: LimitLine; line: readonly Point[] }) {
  const { value, label, outside, x } = limit;
  const y = g.y(value);
  if (y < g.top - 0.5 || y > g.bottom + 0.5) return null;
  const under = within(line, [g.timeAt(x - label.length * CHAR_PX - 4), g.domain[1]]);
  const hasRoom = (side: Side) => {
    const [from, to] = LIMIT_BOX[side];
    return y + from >= g.top - 3 && y + to <= g.bottom;
  };
  const isClear = (side: Side) => {
    const [from, to] = LIMIT_BOX[side];
    return under.every(([, v]) => g.y(v) < y + from || g.y(v) > y + to);
  };
  const sides: readonly Side[] = outside === 'above' ? ['above', 'below'] : ['below', 'above'];
  const side =
    sides.find((s) => hasRoom(s) && isClear(s)) ?? sides.find((s) => hasRoom(s)) ?? outside;
  return (
    <g>
      <line class={styles.limit} x1={g.left} x2={g.right} y1={y} y2={y} />
      <text class={styles.limitLabel} x={x} y={y + LIMIT_BASELINE[side]} text-anchor="end">
        {label}
      </text>
    </g>
  );
}

interface LayerProps {
  metric: Metric;
  marks: readonly ChartMark[];
  geometry: Geometry;
  gapMs: number;
  live: boolean;
  showXAxis: boolean;
  id: string;
}

/**
 * What changes with the data alone, kept apart so the crosshair never
 * redraws it: the grid, the band and its limits, the line washed under,
 * critical where it leaves its band, the moments marked, the latest
 * reading at its end.
 */
const StaticLayer = memo(function StaticLayer({
  metric,
  marks,
  geometry: g,
  gapMs,
  live,
  showXAxis,
  id,
}: LayerProps) {
  const { band, visible, yTicks } = metric;
  const hasBand = band.min !== undefined || band.max !== undefined;
  const bandTop = band.max === undefined ? g.top : clamp(g.y(band.max), g.top, g.bottom);
  const bandBottom = band.min === undefined ? g.bottom : clamp(g.y(band.min), g.top, g.bottom);
  const plotWidth = g.right - g.left;
  const tickDigits = yTicks.every(Number.isInteger) ? 0 : 1;
  const runs = segments(visible, gapMs);
  const line = runs.map((run) => linePath(run, g)).join('');
  const lonely = runs.filter((run) => run.length === 1).map((run) => run[0]);
  const shownMarks = marks.filter((mark) => mark.t >= g.domain[0] && mark.t <= g.domain[1]);
  const end = visible.at(-1);
  const endIsLatest = end !== undefined && end[0] === metric.points.at(-1)?.[0];

  return (
    <g data-tone={metric.tone}>
      <defs>
        <clipPath id={`${id}-plot`}>
          <rect x={g.left} y={g.top - 3} width={plotWidth} height={g.bottom - g.top + 6} />
        </clipPath>
        <linearGradient id={`${id}-wash`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" class={styles.washTop} />
          <stop offset="1" class={styles.washBottom} />
        </linearGradient>
        {hasBand && (
          <clipPath id={`${id}-in`}>
            <rect x={g.left} y={bandTop} width={plotWidth} height={bandBottom - bandTop} />
          </clipPath>
        )}
        {hasBand && (
          <clipPath id={`${id}-out`}>
            <rect x={g.left} y={g.top - 3} width={plotWidth} height={bandTop - g.top + 3} />
            <rect x={g.left} y={bandBottom} width={plotWidth} height={g.bottom + 3 - bandBottom} />
          </clipPath>
        )}
      </defs>

      {yTicks.map((tick) => (
        <g key={tick}>
          <line class={styles.grid} x1={g.left} x2={g.right} y1={g.y(tick)} y2={g.y(tick)} />
          <text
            class={styles.tick}
            x={g.left - 6}
            y={g.y(tick)}
            text-anchor="end"
            dominant-baseline="middle"
          >
            {tick.toFixed(tickDigits)}
          </text>
        </g>
      ))}

      {hasBand && (
        <rect
          class={styles.band}
          x={g.left}
          y={bandTop}
          width={plotWidth}
          height={bandBottom - bandTop}
        />
      )}
      {limitsOf(metric, g).map((limit) => (
        <Limit key={limit.label} g={g} limit={limit} line={visible} />
      ))}
      <line class={styles.axis} x1={g.left} x2={g.right} y1={g.bottom} y2={g.bottom} />

      <g clip-path={`url(#${id}-plot)`}>
        <path
          class={styles.area}
          d={runs.map((run) => areaPath(run, g)).join('')}
          fill={`url(#${id}-wash)`}
        />
        {shownMarks.map((mark) => (
          <g key={mark.t} class={styles.mark}>
            <line x1={px(g.x(mark.t))} x2={px(g.x(mark.t))} y1={g.top + 8} y2={g.bottom} />
            <path d={DROP} transform={`translate(${px(g.x(mark.t))} ${g.top + 3.5})`} />
          </g>
        ))}
        {hasBand ? (
          <>
            <path class={styles.line} d={line} clip-path={`url(#${id}-in)`} />
            <path class={cx(styles.line, styles.out)} d={line} clip-path={`url(#${id}-out)`} />
          </>
        ) : (
          <path class={styles.line} d={line} />
        )}
        {lonely.map(([t, v]) => (
          <circle key={t} class={styles.lonely} cx={g.x(t)} cy={g.y(v)} r={1.5} />
        ))}
      </g>

      {endIsLatest && (
        <g>
          {live && <circle class={styles.pulse} cx={g.x(end[0])} cy={g.y(end[1])} r={DOT_RADIUS} />}
          <circle
            class={cx(styles.dot, !inBand(end[1], band) && styles.dotOut)}
            cx={g.x(end[0])}
            cy={g.y(end[1])}
            r={DOT_RADIUS}
          />
        </g>
      )}

      {showXAxis && (
        <TimeTicks
          domain={g.domain}
          x={g.x}
          left={g.left}
          right={g.right}
          baseline={g.bottom + MARGIN.bottom + 11}
        />
      )}
    </g>
  );
});

interface OverlayProps {
  metric: Metric;
  geometry: Geometry;
  at: number | null;
  brush: Domain | null;
  gapMs: number;
  showXAxis: boolean;
}

/**
 * What follows the pointer: the crosshair, the reading under it flagged,
 * its time on the axis when the chart has one, the zoom being drawn.
 */
function Overlay({ metric, geometry: g, at, brush, gapMs, showXAxis }: OverlayProps) {
  const inView = at !== null && at >= g.domain[0] && at <= g.domain[1];
  const hit = inView ? nearest(metric.visible, at, gapMs) : null;
  return (
    <g class={styles.overlay} data-tone={metric.tone}>
      {brush && (
        <rect
          class={styles.brush}
          x={g.x(brush[0])}
          y={g.top}
          width={Math.max(0, g.x(brush[1]) - g.x(brush[0]))}
          height={g.bottom - g.top}
        />
      )}
      {inView && <line class={styles.cross} x1={g.x(at)} x2={g.x(at)} y1={g.top} y2={g.bottom} />}
      {hit && (
        <ValueFlag
          g={g}
          point={hit.point}
          unit={metric.unit}
          out={!inBand(hit.point[1], metric.band)}
        />
      )}
      {inView && showXAxis && (
        <TimeFlag
          t={at}
          x={g.x(at)}
          reference={g.domain[1]}
          width={g.width}
          top={g.bottom + MARGIN.bottom - 1}
        />
      )}
    </g>
  );
}

function ValueFlag({
  g,
  point,
  unit,
  out,
}: {
  g: Geometry;
  point: Point;
  unit: string;
  out: boolean;
}) {
  const [t, v] = point;
  const text = `${formatValue(v)}${unit}`;
  const width = text.length * CHAR_PX + 10;
  const x = g.x(t);
  const y = g.y(v);
  const flip = x + 10 + width > g.right;
  const left = flip ? x - 10 - width : x + 10;
  const top = clamp(y - FLAG_HEIGHT / 2, g.top - 4, g.bottom - FLAG_HEIGHT + 4);
  return (
    <g>
      <circle class={cx(styles.dot, out && styles.dotOut)} cx={x} cy={y} r={DOT_RADIUS} />
      <rect class={styles.flag} x={left} y={top} width={width} height={FLAG_HEIGHT} rx={1} />
      <text
        class={styles.flagText}
        x={left + 5}
        y={top + FLAG_HEIGHT / 2}
        dominant-baseline="central"
      >
        {text}
      </text>
    </g>
  );
}

interface TimeChartProps {
  metric: Metric;
  /** Moments marked across the plot, as the waterings of a plant */
  marks?: readonly ChartMark[];
  /** What the chart shows, for its accessible name, as "Plant 1" */
  label: string;
  domain: Domain;
  gapMs: number;
  /** The least height of the plot, without its margins and axis: it grows into its row */
  height: number;
  /** The time axis under the plot, where the charts do not share one */
  showXAxis?: boolean;
  /** Pulses the latest reading while the stream is live */
  live?: boolean;
  /** The range in words, as "the last 24h", for the accessible description */
  rangeLabel: string;
}

/** A measure over the range in words, its band too, for a screen reader. */
function describe(metric: Metric, rangeLabel: string): string {
  const { summary, band, unit, label } = metric;
  const bandText =
    band.min !== undefined && band.max !== undefined
      ? `, comfortable from ${band.min} to ${band.max} ${unit}`
      : band.min !== undefined
        ? `, minimum ${band.min} ${unit}`
        : '';
  return summary
    ? `${label} over ${rangeLabel}: minimum ${formatValue(summary.min)}, average ${formatValue(summary.avg)}, maximum ${formatValue(summary.max)} ${unit}${bandText}.`
    : `${label}: no readings over ${rangeLabel}.`;
}

/**
 * A measure over time, its comfortable band shaded between dashed limits,
 * the line turning critical where it leaves the band. The crosshair is
 * shared with every chart of the page, a drag zooms them all, a double
 * click zooms out, and the arrow keys read it as a slider.
 */
export function TimeChart({
  metric,
  marks = NO_MARKS,
  label,
  domain,
  gapMs,
  height,
  showXAxis = false,
  live = false,
  rangeLabel,
}: TimeChartProps) {
  const { crosshair, zoom } = useChartSync();
  const at = useStore(crosshair);
  const plotRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const size = useSize(plotRef);
  const width = size.width || FIRST_WIDTH;
  const axisBand = showXAxis ? AXIS_BAND : 0;
  // As tall as its row allows, never below height
  const plotHeight = Math.max(height, size.height - MARGIN.top - MARGIN.bottom - axisBand);
  const minHeight = height + MARGIN.top + MARGIN.bottom + axisBand;
  const id = useId();
  const summaryId = `${id}-summary`;
  const { yDomain } = metric;
  const geometry = useMemo(
    () => geometryOf(width, plotHeight, showXAxis, domain, yDomain),
    [width, plotHeight, showXAxis, domain, yDomain],
  );
  const times = useMemo(() => metric.visible.map(([t]) => t), [metric.visible]);
  const [brush, setBrush] = useState<Domain | null>(null);
  const brushFrom = useRef<number | null>(null);

  const timeOf = (event: PointerEvent): number => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box?.width) return geometry.domain[1];
    const x = (event.clientX - box.left) * (width / box.width);
    return geometry.timeAt(clamp(x, geometry.left, geometry.right));
  };

  // The crosshair sits on a reading of this chart, the others find theirs near it
  const snapped = (t: number) => times[closestIndex(times, t)] ?? t;

  // A mouse drags out a zoom, a finger reads the chart and leaves the reading up when lifted
  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') {
      crosshair.set(snapped(timeOf(event)));
      return;
    }
    if (event.button !== 0) return;
    event.preventDefault();
    brushFrom.current = timeOf(event);
    svgRef.current?.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent) => {
    const t = timeOf(event);
    const from = brushFrom.current;
    if (from !== null) setBrush(from < t ? [from, t] : [t, from]);
    crosshair.set(snapped(t));
  };

  const endBrush = (event: PointerEvent, apply: boolean) => {
    const from = brushFrom.current;
    if (from === null) return;
    brushFrom.current = null;
    setBrush(null);
    const to = timeOf(event);
    if (!apply || Math.abs(geometry.x(to) - geometry.x(from)) < MIN_BRUSH_PX) return;
    // Never narrower than a few readings, so a zoom always has a line to show
    const centre = (from + to) / 2;
    const half = Math.max(Math.abs(to - from), gapMs) / 2;
    zoom.set([Math.max(domain[0], centre - half), Math.min(domain[1], centre + half)]);
  };

  const last = times.length - 1;
  const current = at === null ? null : closestIndex(times, at);

  const onKeyDown = (event: KeyboardEvent) => {
    if (!times.length) return;
    const step = event.shiftKey ? 10 : 1;
    let next: number;
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowDown':
        next = current === null ? last : current - step;
        break;
      case 'ArrowRight':
      case 'ArrowUp':
        next = current === null ? last : current + step;
        break;
      case 'PageDown':
        next = (current ?? last) - 10;
        break;
      case 'PageUp':
        next = (current ?? last) + 10;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = last;
        break;
      case 'Escape':
        if (at === null) return;
        event.preventDefault();
        crosshair.set(null);
        return;
      default:
        return;
    }
    event.preventDefault();
    crosshair.set(times[clamp(next, 0, last)]);
  };

  const index = current ?? last;
  const t = times[index];
  const hit = t === undefined ? null : nearest(metric.visible, t, gapMs);
  const reading = hit ? `${formatValue(hit.point[1])} ${metric.unit}` : 'no reading';
  const valueText =
    t === undefined
      ? 'no readings'
      : `${current === null ? 'latest' : formatMoment(t, domain[1])}, ${reading}`;

  return (
    <div class={styles.chart} data-chart>
      <div
        ref={plotRef}
        class={styles.plot}
        style={{ minHeight: `${minHeight}px` }}
        role="slider"
        tabIndex={times.length ? 0 : -1}
        aria-label={`${label}, use the arrow keys to read it`}
        aria-valuemin={0}
        aria-valuemax={Math.max(0, last)}
        aria-valuenow={Math.max(0, index)}
        aria-valuetext={valueText}
        aria-describedby={summaryId}
        onKeyDown={onKeyDown}
        onBlur={(event) => {
          // Moving to another chart keeps the crosshair, it follows the focus there
          const next = event.relatedTarget as Element | null;
          if (!next?.closest(`[${CHART_ATTRIBUTE}]`)) crosshair.set(null);
        }}
      >
        <svg
          ref={svgRef}
          class={styles.svg}
          viewBox={`0 0 ${width} ${geometry.height}`}
          width={width}
          height={geometry.height}
          aria-hidden="true"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(event) => endBrush(event, true)}
          onPointerCancel={(event) => endBrush(event, false)}
          onPointerLeave={(event) => {
            if (event.pointerType === 'mouse' && brushFrom.current === null) crosshair.set(null);
          }}
          onDblClick={() => zoom.set(null)}
        >
          <StaticLayer
            metric={metric}
            marks={marks}
            geometry={geometry}
            gapMs={gapMs}
            live={live}
            showXAxis={showXAxis}
            id={id}
          />
          <Overlay
            metric={metric}
            geometry={geometry}
            at={at}
            brush={brush}
            gapMs={gapMs}
            showXAxis={showXAxis}
          />
        </svg>
        {!times.length && <p class={styles.empty}>No readings in this range</p>}
      </div>
      <p id={summaryId} class="visually-hidden">
        {describe(metric, rangeLabel)}
      </p>
    </div>
  );
}
