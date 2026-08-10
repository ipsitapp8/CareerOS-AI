'use client';

import { useSyncExternalStore } from 'react';

/** Nothing to subscribe to: a document either exists for this render tree or it never will. */
const subscribeNever = () => () => {};

/**
 * True once the component has hydrated in the browser.
 *
 * Portals need a real DOM node, which does not exist during a server render. The usual
 * `useState(false)` + `useEffect(() => setMounted(true))` works but writes state
 * synchronously on mount, causing an extra render pass for every consumer.
 * `useSyncExternalStore` expresses the same thing declaratively: a server snapshot of
 * `false` and a client snapshot of `true`, with no state write and no hydration mismatch.
 */
export function useIsClient() {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false
  );
}
