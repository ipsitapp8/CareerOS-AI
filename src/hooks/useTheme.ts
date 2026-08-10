'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { readTheme, subscribeToTheme, writeTheme, type Theme } from '@/lib/theme';

/**
 * Reads the active theme from the document and keeps the component in sync with it.
 *
 * `useSyncExternalStore` is the right tool here rather than `useState` + an effect: the
 * theme genuinely lives outside React (on `<html>`, seeded before hydration by an inline
 * script), and this subscribes to it without a synchronous state write during mount. The
 * server snapshot matches the script's default, so hydration is stable.
 */
export function useTheme(): [Theme, () => void] {
  const theme = useSyncExternalStore(subscribeToTheme, readTheme, () => 'dark' as Theme);

  const toggle = useCallback(() => {
    writeTheme(readTheme() === 'dark' ? 'light' : 'dark');
  }, []);

  return [theme, toggle];
}
