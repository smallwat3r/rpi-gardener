import type { ComponentChildren } from 'preact';
import { Kbd } from '@/components/Kbd';
import styles from './KeysHelp.module.css';

const GROUPS: readonly {
  title: string;
  keys: readonly (readonly [ComponentChildren, string])[];
}[] = [
  {
    title: 'The page',
    keys: [
      [
        <>
          <Kbd>1</Kbd> to <Kbd>6</Kbd>
        </>,
        'range: 1h, 6h, 12h, 24h, 3d, 7d',
      ],
      [<Kbd>z</Kbd>, 'zoom out'],
      [<Kbd>t</Kbd>, 'theme: cream, night, auto'],
      [<Kbd>s</Kbd>, 'settings'],
      [<Kbd>?</Kbd>, 'these keys'],
    ],
  },
  {
    title: 'A chart, once focused',
    keys: [
      [
        <>
          <Kbd>←</Kbd>
          <Kbd>→</Kbd>
        </>,
        'the reading before, after',
      ],
      [
        <>
          <Kbd>shift</Kbd> + <Kbd>←</Kbd>
          <Kbd>→</Kbd>
        </>,
        'ten readings at a time',
      ],
      [
        <>
          <Kbd>home</Kbd>
          <Kbd>end</Kbd>
        </>,
        'the first reading, the latest',
      ],
      [<Kbd>esc</Kbd>, 'let go of the crosshair'],
    ],
  },
  {
    title: 'The pointer',
    keys: [
      [<Kbd>drag</Kbd>, 'zoom every chart into a span of time'],
      [<Kbd>double click</Kbd>, 'zoom out'],
    ],
  },
];

export function KeysHelp() {
  return (
    <div class={styles.help}>
      {GROUPS.map((group) => (
        <section key={group.title} class={styles.group}>
          <h3 class={styles.head}>{group.title}</h3>
          <dl>
            {group.keys.map(([keys, what]) => (
              <div key={what} class={styles.row}>
                <dt class={styles.keys}>{keys}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <p class={styles.foot}>Every time on the page is UTC, as the Pi records it.</p>
    </div>
  );
}
