import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Sprout } from '@/components/Sprout';
import { useStore } from '@/lib/store';
import { cycleTheme, THEME_NAMES, type ThemeChoice, themeChoice } from '@/lib/theme';
import styles from './Header.module.css';

const THEME_ICONS: Record<ThemeChoice, IconName> = { light: 'sun', dark: 'moon', auto: 'monitor' };

/** The bar at the top: the name, and the two controls of the page. */
export function Header({ onSettings }: { onSettings: () => void }) {
  const theme = useStore(themeChoice);
  return (
    <header class={styles.topbar}>
      <a class={styles.skip} href="#main">
        Skip to the readings
      </a>
      <a class={styles.brand} href="/">
        <Sprout status="ok" class={styles.mark} />
        rpi-gardener
      </a>
      <div class={styles.actions}>
        <Button
          variant="quiet"
          size="sm"
          onClick={cycleTheme}
          title="Change the theme: cream, night, or auto to follow the system (t)"
          aria-label={`Theme ${THEME_NAMES[theme]}, change it`}
        >
          <Icon name={THEME_ICONS[theme]} />
          <span class={styles.wide}>{THEME_NAMES[theme]}</span>
        </Button>
        <Button
          variant="quiet"
          size="sm"
          onClick={onSettings}
          title="Thresholds, notifications and retention (s)"
          aria-label="Settings"
        >
          <Icon name="sliders" />
          <span class={styles.wide}>Settings</span>
        </Button>
      </div>
    </header>
  );
}
