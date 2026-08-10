'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';

export interface UseApiResourceResult<T> {
  data: T;
  /** Exposed so callers can apply optimistic updates without a refetch. */
  setData: Dispatch<SetStateAction<T>>;
  loading: boolean;
  error: string | null;
  /** Re-runs the request. Safe to call from event handlers. */
  refresh: () => Promise<void>;
}

interface ResourceState<T> {
  /** The URL these results belong to. `loading` is derived by comparing it to the current URL. */
  url: string | null;
  data: T;
  error: string | null;
}

/**
 * Loads a JSON resource from the app's own API and keeps it in component state.
 *
 * Every list view in the dashboard previously repeated the same fetch-into-state effect,
 * each with slightly different error handling and none with cancellation — so unmounting
 * mid-flight set state on a dead component, and a slow first response could overwrite a
 * newer one. This centralises that: requests abort on unmount and on URL change, and a
 * superseded response is discarded rather than committed.
 *
 * `loading` is derived from whether the settled result matches the requested URL, so no
 * state is written synchronously inside the effect and switching URLs can never strand a
 * stale spinner.
 *
 * @param url      Endpoint to request, or `null` to stay idle (e.g. while an id is unknown).
 * @param select   Maps the parsed payload to the shape the component wants.
 * @param fallback Value used before the first successful response and after a failure.
 *                 Must be referentially stable (a module constant or memoised value).
 */
export function useApiResource<T>(
  url: string | null,
  select: (payload: unknown) => T,
  fallback: T
): UseApiResourceResult<T> {
  const [state, setState] = useState<ResourceState<T>>({
    url: null,
    data: fallback,
    error: null,
  });
  const [refreshing, setRefreshing] = useState(false);

  // Held in refs, synced after commit, so an inline arrow at the call site doesn't change
  // the identity of `run` and restart the request on every render.
  const selectRef = useRef(select);
  const fallbackRef = useRef(fallback);
  useEffect(() => {
    selectRef.current = select;
    fallbackRef.current = fallback;
  });

  // Monotonic request id: only the newest in-flight request may commit its result.
  const requestId = useRef(0);

  const run = useCallback(async (target: string, signal?: AbortSignal) => {
    const id = ++requestId.current;

    try {
      const res = await fetch(target, { signal, headers: { Accept: 'application/json' } });
      const payload = await res.json().catch(() => null);

      // A newer request started, or this one was cancelled — drop the result.
      if (id !== requestId.current || signal?.aborted) return;

      if (!res.ok) {
        const message =
          (payload as { error?: { message?: string } } | null)?.error?.message ??
          'Something went wrong. Please try again.';
        setState({ url: target, data: fallbackRef.current, error: message });
        return;
      }

      setState({ url: target, data: selectRef.current(payload), error: null });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' || id !== requestId.current) return;
      console.error(`Request to ${target} failed:`, err);
      setState({
        url: target,
        data: fallbackRef.current,
        error: 'Network error. Check your connection and try again.',
      });
    }
  }, []);

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    void run(url, controller.signal);
    return () => controller.abort();
  }, [url, run]);

  const refresh = useCallback(async () => {
    if (!url) return;
    setRefreshing(true);
    try {
      await run(url);
    } finally {
      setRefreshing(false);
    }
  }, [url, run]);

  const setData = useCallback<Dispatch<SetStateAction<T>>>((update) => {
    setState((prev) => ({
      ...prev,
      data: typeof update === 'function' ? (update as (previous: T) => T)(prev.data) : update,
    }));
  }, []);

  return {
    data: state.data,
    setData,
    loading: (url !== null && state.url !== url) || refreshing,
    error: state.error,
    refresh,
  };
}
