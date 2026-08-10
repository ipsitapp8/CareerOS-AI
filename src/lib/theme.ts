export type Theme = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'careeros-theme';
const THEME_CHANGE_EVENT = 'careeros:themechange';

/**
 * Runs before first paint, inlined into the document head, so the persisted theme is applied
 * to `<html>` before React hydrates. Without it the page paints in the default theme and
 * then snaps to the user's choice.
 *
 * Kept as a string because it must execute synchronously in the head, ahead of any bundle.
 */
export const THEME_INIT_SCRIPT = `
(function(){
  try {
    var stored = localStorage.getItem('${THEME_STORAGE_KEY}');
    var theme = stored === 'light' || stored === 'dark'
      ? stored
      : (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
    document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
})();
`.trim();

/**
 * Reads the live theme off the document. The DOM is the source of truth at runtime because
 * the pre-paint script above sets it before React ever runs.
 */
export function readTheme(): Theme {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

/** Applies and persists a theme, then notifies every subscribed component. */
export function writeTheme(theme: Theme) {
  document.documentElement.setAttribute('data-theme', theme);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Private browsing or blocked storage — the theme still applies for this session.
  }
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

/** Subscription side of `useSyncExternalStore`; also picks up changes from other tabs. */
export function subscribeToTheme(onChange: () => void) {
  window.addEventListener(THEME_CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}
