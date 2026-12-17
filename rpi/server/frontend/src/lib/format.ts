import { DAY, HOUR, MINUTE } from './scale';

// Every time is UTC, as the Pi records them and its alerts say them
const utc = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hourCycle: 'h23', ...options });

const HOURS_MINUTES = utc({ hour: '2-digit', minute: '2-digit' });
const CLOCK = utc({ hour: '2-digit', minute: '2-digit', second: '2-digit' });
const WEEKDAY_DAY = utc({ weekday: 'short', day: 'numeric' });
const DAY_MONTH = utc({ day: 'numeric', month: 'short' });

export const formatValue = (value: number, digits = 1): string => value.toFixed(digits);

/** A signed change, +0.4 or -0.4, nothing signed when it rounds to zero. */
export function formatSigned(value: number, digits = 1): string {
  const text = Math.abs(value).toFixed(digits);
  if (Number(text) === 0) return text;
  return `${value > 0 ? '+' : '-'}${text}`;
}

export const formatPercent = (share: number): string => `${Math.round(share * 100)}%`;

/** 14:02 */
export const formatTime = (t: number): string => HOURS_MINUTES.format(t);

/** 14:02:31 */
export const formatClock = (t: number): string => CLOCK.format(t);

const sameUtcDay = (a: number, b: number) => Math.floor(a / DAY) === Math.floor(b / DAY);

/** 14:02 on the reference's day, Wed 17 14:02 on another. */
export function formatMoment(t: number, reference: number): string {
  return sameUtcDay(t, reference) ? formatTime(t) : `${WEEKDAY_DAY.format(t)} ${formatTime(t)}`;
}

/** A span of time: 14:02 to 16:30 within a day, Wed 16 14:02 to Thu 17 14:02 across days. */
export function formatSpan(from: number, to: number): string {
  if (sameUtcDay(from, to)) return `${formatMoment(from, to)} to ${formatTime(to)}`;
  return `${WEEKDAY_DAY.format(from)} ${formatTime(from)} to ${WEEKDAY_DAY.format(to)} ${formatTime(to)}`;
}

/** The label of an axis tick: the day at midnight or on a step of days, else the time. */
export function formatTick(t: number, step: number): string {
  if (step >= DAY) return DAY_MONTH.format(t);
  return t % DAY === 0 ? WEEKDAY_DAY.format(t) : formatTime(t);
}

/** How long ago, coarse: 12s, 5m, 3h, 2d. */
export function formatAgo(ms: number): string {
  const elapsed = Math.max(0, ms);
  if (elapsed < MINUTE) return `${Math.floor(elapsed / 1000)}s`;
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)}m`;
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)}h`;
  return `${Math.floor(elapsed / DAY)}d`;
}

/** A duration to two units at most: 2d 4h, 5h 10m, 40m. */
export function formatDuration(ms: number): string {
  const minutes = Math.round(Math.max(0, ms) / MINUTE);
  const days = Math.floor(minutes / (24 * 60));
  const hours = Math.floor((minutes % (24 * 60)) / 60);
  const rest = minutes % 60;
  if (days) return hours ? `${days}d ${hours}h` : `${days}d`;
  if (hours) return rest ? `${hours}h ${rest}m` : `${hours}h`;
  return `${rest}m`;
}

/** The label of a range of hours: 6h, 3d. */
export const formatHours = (hours: number): string =>
  hours % 24 === 0 && hours >= 48 ? `${hours / 24}d` : `${hours}h`;

/** A time the Pi sends as "YYYY-MM-DD HH:MM:SS" in UTC, to epoch milliseconds. */
export function parseUtc(text: string | null | undefined): number | null {
  if (!text) return null;
  const t = Date.parse(`${text.replace(' ', 'T')}Z`);
  return Number.isNaN(t) ? null : t;
}
