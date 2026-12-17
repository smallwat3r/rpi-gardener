import type { ComponentChildren } from 'preact';
import { cx } from '@/lib/cx';
import styles from './Tag.module.css';

export type TagTone = 'neutral' | 'good' | 'warning' | 'serious' | 'critical' | 'accent';

interface TagProps {
  tone?: TagTone;
  /** A glyph before the word, so a state is never told by colour alone */
  glyph?: string;
  title?: string;
  children: ComponentChildren;
}

export function Tag({ tone = 'neutral', glyph, title, children }: TagProps) {
  return (
    <span class={cx(styles.tag, styles[tone])} title={title}>
      {glyph && (
        <span class={styles.glyph} aria-hidden="true">
          {glyph}
        </span>
      )}
      {children}
    </span>
  );
}
