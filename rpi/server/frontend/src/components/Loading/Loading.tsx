import styles from './Loading.module.css';

/** Something still being read, said in words that breathe while they wait. */
export function Loading({ label }: { label: string }) {
  return (
    <p class={styles.loading} role="status">
      {label}
    </p>
  );
}
