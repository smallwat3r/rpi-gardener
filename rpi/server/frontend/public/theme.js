// Resolves the stored theme choice before the page is drawn, so it never
// flashes the other one. Cream unless night or auto was chosen. Kept in
// step with THEME_KEY in src/lib/theme.ts.
(() => {
  let choice = 'light';
  try {
    const stored = localStorage.getItem('rpi-gardener-theme');
    if (stored === 'dark' || stored === 'auto') choice = stored;
  } catch {
    // Storage refused, stay on cream
  }
  const dark =
    choice === 'dark' ||
    (choice === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
