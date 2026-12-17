import type { JSX } from 'preact';
import { cx } from '@/lib/cx';
import styles from './Button.module.css';

type ButtonProps = Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, 'size'> & {
  variant?: 'default' | 'primary' | 'quiet';
  size?: 'sm' | 'md';
  type?: 'button' | 'submit';
};

export function Button({
  variant = 'default',
  size = 'md',
  type = 'button',
  class: className,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      class={cx(styles.btn, styles[variant], styles[size], className as string | undefined)}
      {...rest}
    />
  );
}
