import { cx } from '@/lib/cx';
import { useStore } from '@/lib/store';
import { dismissToast, type ToastTone, toasts } from '@/lib/toast';
import styles from './Toasts.module.css';

const GLYPH: Record<ToastTone, string> = {
  good: 'ok',
  warning: '!',
  critical: '!',
  neutral: '·',
};

export function Toasts() {
  const list = useStore(toasts);
  return (
    <div class={styles.toasts} role="status" aria-live="polite">
      {list.map((toast) => (
        <div key={toast.id} class={cx(styles.toast, styles[toast.tone])}>
          <span class={styles.glyph} aria-hidden="true">
            {GLYPH[toast.tone]}
          </span>
          <span class={styles.text}>{toast.message}</span>
          <button
            type="button"
            class={styles.close}
            onClick={() => dismissToast(toast.id)}
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
