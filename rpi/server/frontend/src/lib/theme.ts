import { createStore } from './store';

export type ThemeChoice = 'light' | 'dark' | 'auto';

/** What each choice is called on the page: creamy's cream and its night companion. */
export const THEME_NAMES: Record<ThemeChoice, string> = {
  light: 'Cream',
  dark: 'Night',
  auto: 'Auto',
};

// Kept in step with public/theme.js, which applies it before the first paint
const THEME_KEY = 'rpi-gardener-theme';
const DEFAULT_CHOICE: ThemeChoice = 'light';
const NEXT: Record<ThemeChoice, ThemeChoice> = { light: 'dark', dark: 'auto', auto: 'light' };

function readChoice(): ThemeChoice {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'dark' || stored === 'auto') return stored;
  } catch {
    // Storage refused, stay on cream
  }
  return DEFAULT_CHOICE;
}

function storeChoice(choice: ThemeChoice): void {
  try {
    if (choice === DEFAULT_CHOICE) localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Storage refused, the choice lasts this page
  }
}

export const themeChoice = createStore<ThemeChoice>(readChoice());

const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

function apply(): void {
  const choice = themeChoice.get();
  const dark = choice === 'dark' || (choice === 'auto' && systemDark.matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  const page = getComputedStyle(root).getPropertyValue('--color-surface-page').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', page);
}

/** Applies the choice now and whenever it or the system's preference changes. */
export function initTheme(): void {
  apply();
  themeChoice.subscribe(() => {
    storeChoice(themeChoice.get());
    apply();
  });
  systemDark.addEventListener('change', apply);
}

export function cycleTheme(): void {
  themeChoice.set(NEXT[themeChoice.get()]);
}
