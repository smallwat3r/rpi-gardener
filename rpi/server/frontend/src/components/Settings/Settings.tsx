import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import { getAdminSettings, updateAdminSettings } from '@/api/admin';
import { ApiError, errorMessage, isAbort } from '@/api/client';
import { Button } from '@/components/Button';
import { Kbd } from '@/components/Kbd';
import { Loading } from '@/components/Loading';
import { cx } from '@/lib/cx';
import type { AdminSettings, NotificationBackend } from '@/types';
import styles from './Settings.module.css';

type NumberKey =
  | 'temperatureMin'
  | 'temperatureMax'
  | 'humidityMin'
  | 'humidityMax'
  | 'moistureDefault'
  | 'moisture1'
  | 'moisture2'
  | 'moisture3'
  | 'retentionDays';

/** The form as typed: numbers kept as text so a field can be empty or half written. */
interface Draft {
  numbers: Record<NumberKey, string>;
  notify: boolean;
  backends: string[];
}

interface FieldSpec {
  label: string;
  unit: string;
  /** The unit as a screen reader says it */
  unitWords: string;
  min: number;
  max: number;
}

// The bounds the API validates against: DHT22_BOUNDS, percentages, and retention
const CELSIUS = { unit: '°C', unitWords: 'degrees Celsius', min: -40, max: 80 };
const PERCENT = { unit: '%', unitWords: 'percent', min: 0, max: 100 };

const FIELDS: Record<NumberKey, FieldSpec> = {
  temperatureMin: { label: 'Min', ...CELSIUS },
  temperatureMax: { label: 'Max', ...CELSIUS },
  humidityMin: { label: 'Min', ...PERCENT },
  humidityMax: { label: 'Max', ...PERCENT },
  moistureDefault: { label: 'Default', ...PERCENT },
  moisture1: { label: 'Plant 1', ...PERCENT },
  moisture2: { label: 'Plant 2', ...PERCENT },
  moisture3: { label: 'Plant 3', ...PERCENT },
  retentionDays: { label: 'Keep readings for', unit: 'days', unitWords: 'days', min: 1, max: 365 },
};

const BACKENDS: readonly NotificationBackend[] = ['gmail', 'slack'];

function toDraft(settings: AdminSettings): Draft {
  const { thresholds, notifications, cleanup } = settings;
  return {
    numbers: {
      temperatureMin: String(thresholds.temperature.min),
      temperatureMax: String(thresholds.temperature.max),
      humidityMin: String(thresholds.humidity.min),
      humidityMax: String(thresholds.humidity.max),
      moistureDefault: String(thresholds.moisture.default),
      moisture1: String(thresholds.moisture[1]),
      moisture2: String(thresholds.moisture[2]),
      moisture3: String(thresholds.moisture[3]),
      retentionDays: String(cleanup.retentionDays),
    },
    notify: notifications.enabled,
    backends: [...notifications.backends].sort(),
  };
}

const parseWhole = (text: string): number | null =>
  /^\s*-?\d+\s*$/.test(text) ? Number(text) : null;

function validate(draft: Draft): Partial<Record<NumberKey, string>> {
  const errors: Partial<Record<NumberKey, string>> = {};
  for (const key of Object.keys(FIELDS) as NumberKey[]) {
    const { min, max } = FIELDS[key];
    const value = parseWhole(draft.numbers[key]);
    if (value === null) errors[key] = 'a whole number';
    else if (value < min || value > max) errors[key] = `${min} to ${max}`;
  }
  for (const [lo, hi] of [
    ['temperatureMin', 'temperatureMax'],
    ['humidityMin', 'humidityMax'],
  ] as const) {
    const low = parseWhole(draft.numbers[lo]);
    const high = parseWhole(draft.numbers[hi]);
    if (!errors[lo] && !errors[hi] && low !== null && high !== null && low >= high) {
      errors[hi] = 'above the min';
    }
  }
  return errors;
}

/** The settings to send, from a draft that validates. */
function toSettings(draft: Draft): AdminSettings {
  const n = (key: NumberKey) => Number(draft.numbers[key]);
  return {
    thresholds: {
      temperature: { min: n('temperatureMin'), max: n('temperatureMax') },
      humidity: { min: n('humidityMin'), max: n('humidityMax') },
      moisture: {
        default: n('moistureDefault'),
        1: n('moisture1'),
        2: n('moisture2'),
        3: n('moisture3'),
      },
    },
    notifications: { enabled: draft.notify, backends: draft.backends },
    cleanup: { retentionDays: n('retentionDays') },
  };
}

interface NumberFieldProps {
  name: NumberKey;
  draft: Draft;
  error?: string;
  onInput: (name: NumberKey, value: string) => void;
}

function NumberField({ name, draft, error, onInput }: NumberFieldProps) {
  const id = useId();
  const spec = FIELDS[name];
  return (
    <div class={styles.field}>
      <label for={id} class={styles.label}>
        {spec.label}
        <span class="visually-hidden">, {spec.unitWords}</span>
      </label>
      <div class={cx(styles.control, error && styles.invalid)}>
        <input
          id={id}
          class={styles.input}
          type="number"
          inputMode="numeric"
          step={1}
          min={spec.min}
          max={spec.max}
          value={draft.numbers[name]}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          onInput={(event) => onInput(name, event.currentTarget.value)}
        />
        <span class={styles.unit} aria-hidden="true">
          {spec.unit}
        </span>
      </div>
      {error && (
        <p id={`${id}-error`} class={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}

type Loaded =
  | { kind: 'loading' }
  | { kind: 'ready'; saved: Draft }
  | { kind: 'locked' }
  | { kind: 'failed'; message: string };

interface SettingsProps {
  onSaved: () => void;
  onCancel: () => void;
}

export function Settings({ onSaved, onCancel }: SettingsProps) {
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' });
  const [draft, setDraft] = useState<Draft | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const mounted = useRef(true);

  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  // A retry bumps attempt, which reads them again
  useEffect(() => {
    const controller = new AbortController();
    setLoaded({ kind: 'loading' });
    getAdminSettings(controller.signal)
      .then((settings) => {
        const saved = toDraft(settings);
        setLoaded({ kind: 'ready', saved });
        setDraft(saved);
      })
      .catch((error: unknown) => {
        if (isAbort(error)) return;
        setLoaded(
          error instanceof ApiError && error.status === 401
            ? { kind: 'locked' }
            : { kind: 'failed', message: errorMessage(error, 'The settings could not be read') },
        );
      });
    return () => controller.abort();
  }, [attempt]);

  const errors = useMemo(() => (draft ? validate(draft) : {}), [draft]);
  const errorCount = Object.keys(errors).length;
  const dirty =
    loaded.kind === 'ready' &&
    draft !== null &&
    JSON.stringify(draft) !== JSON.stringify(loaded.saved);

  if (loaded.kind === 'loading' || (loaded.kind === 'ready' && !draft)) {
    return (
      <div class={styles.state}>
        <Loading label="Loading the settings…" />
      </div>
    );
  }

  if (loaded.kind === 'locked' || loaded.kind === 'failed') {
    return (
      <div class={styles.state}>
        <p class={styles.stateText}>
          {loaded.kind === 'locked'
            ? 'The Pi asked for the admin password and did not get it.'
            : `The settings could not be read: ${loaded.message}`}
        </p>
        <div class={styles.stateActions}>
          <Button variant="quiet" onClick={onCancel}>
            Close
          </Button>
          <Button onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
        </div>
      </div>
    );
  }

  if (!draft) return null;

  const setNumber = (name: NumberKey, value: string) =>
    setDraft((prev) => (prev ? { ...prev, numbers: { ...prev.numbers, [name]: value } } : prev));

  const toggleBackend = (backend: string, on: boolean) =>
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            backends: on
              ? [...new Set([...prev.backends, backend])].sort()
              : prev.backends.filter((b) => b !== backend),
          }
        : prev,
    );

  const save = async (event: Event) => {
    event.preventDefault();
    if (!dirty || errorCount || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      await updateAdminSettings(toSettings(draft));
      if (mounted.current) onSaved();
    } catch (error) {
      if (mounted.current) setSaveError(errorMessage(error, 'The settings could not be saved'));
    } finally {
      if (mounted.current) setSaving(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      formRef.current?.requestSubmit();
    }
  };

  const field = (name: NumberKey) => (
    <NumberField name={name} draft={draft} error={errors[name]} onInput={setNumber} />
  );

  const status = saveError
    ? saveError
    : errorCount
      ? `${errorCount} ${errorCount === 1 ? 'field' : 'fields'} to fix`
      : dirty
        ? 'unsaved changes'
        : 'no changes';

  return (
    <form ref={formRef} class={styles.form} onSubmit={save} onKeyDown={onKeyDown} noValidate>
      <div class={styles.body}>
        <fieldset class={styles.section}>
          <legend class={styles.legend}>Climate</legend>
          <p class={styles.hint}>The comfortable band. Alerts are sent when a reading leaves it.</p>
          <div class={styles.bands}>
            <fieldset class={styles.band} data-tone="temperature">
              <legend class={styles.bandName}>
                <span class={styles.key} aria-hidden="true" />
                Temperature
              </legend>
              <div class={styles.pair}>
                {field('temperatureMin')}
                {field('temperatureMax')}
              </div>
            </fieldset>
            <fieldset class={styles.band} data-tone="humidity">
              <legend class={styles.bandName}>
                <span class={styles.key} aria-hidden="true" />
                Humidity
              </legend>
              <div class={styles.pair}>
                {field('humidityMin')}
                {field('humidityMax')}
              </div>
            </fieldset>
          </div>
        </fieldset>

        <fieldset class={styles.section}>
          <legend class={styles.legend}>Soil moisture</legend>
          <p class={styles.hint}>A plant is thirsty below its minimum.</p>
          <div class={styles.grid}>
            {field('moisture1')}
            {field('moisture2')}
            {field('moisture3')}
            {field('moistureDefault')}
          </div>
        </fieldset>

        <fieldset class={styles.section}>
          <legend class={styles.legend}>Notifications</legend>
          <div class={styles.notify}>
            <label class={styles.switch}>
              <input
                type="checkbox"
                role="switch"
                checked={draft.notify}
                aria-checked={draft.notify}
                onChange={(event) => {
                  const notify = event.currentTarget.checked;
                  setDraft((prev) => (prev ? { ...prev, notify } : prev));
                }}
              />
              <span class={styles.track} aria-hidden="true" />
              Send alerts
            </label>
            <fieldset class={styles.backends} disabled={!draft.notify}>
              <legend class="visually-hidden">send them by</legend>
              {BACKENDS.map((backend) => (
                <label key={backend} class={styles.chip}>
                  <input
                    type="checkbox"
                    checked={draft.backends.includes(backend)}
                    onChange={(event) => toggleBackend(backend, event.currentTarget.checked)}
                  />
                  <span class={styles.check} aria-hidden="true" />
                  {backend}
                </label>
              ))}
            </fieldset>
          </div>
          {draft.notify && !draft.backends.length && (
            <p class={cx(styles.hint, styles.warn)}>
              No way to send them is chosen, none will be sent.
            </p>
          )}
        </fieldset>

        <fieldset class={styles.section}>
          <legend class={styles.legend}>Data</legend>
          <div class={styles.retention}>{field('retentionDays')}</div>
        </fieldset>
      </div>

      <footer class={styles.foot}>
        <p class={cx(styles.status, saveError && styles.statusError)} role="status">
          {status}
        </p>
        <Button variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={!dirty || errorCount > 0 || saving}>
          {saving ? 'Saving' : 'Save'}
          <Kbd>ctrl ↵</Kbd>
        </Button>
      </footer>
    </form>
  );
}
