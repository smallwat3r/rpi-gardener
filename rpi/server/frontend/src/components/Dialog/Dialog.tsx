import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef } from 'preact/hooks';
import { cx } from '@/lib/cx';
import styles from './Dialog.module.css';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  size?: 'md' | 'sm';
  children: ComponentChildren;
}

/**
 * A modal dialog on the native element, which holds the focus inside,
 * makes the page behind it inert, closes on Escape and gives the focus
 * back when it closes. What it holds is drawn only while it is open.
 */
export function Dialog({ open, onClose, title, size = 'md', children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      class={cx(styles.dialog, styles[size])}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        // A click on the backdrop lands on the dialog itself, the frame covers the rest
        if (event.target === ref.current) onClose();
      }}
    >
      {open && (
        <div class={styles.frame}>
          <header class={styles.head}>
            <h2 id={titleId} class={styles.title}>
              {title}
            </h2>
            <button type="button" class={styles.close} onClick={onClose} aria-label="Close">
              <span class={styles.keyLabel}>esc</span>
              <span class={styles.touchLabel}>Close</span>
            </button>
          </header>
          {children}
        </div>
      )}
    </dialog>
  );
}
