'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface UseCountdownOptions {
  /** Whether the clock is currently ticking. */
  running: boolean;
  /** Fired once, when the timer first reaches zero. */
  onExpire?: () => void;
}

/**
 * A one-shot countdown in whole seconds.
 *
 * Timing is derived from a wall-clock deadline rather than by decrementing a counter each
 * tick: `setInterval` drifts, and browsers throttle timers in background tabs, so a
 * decrementing counter would under-count the moment the user switches away — which in a
 * timed interview would silently hand them extra time.
 *
 * The elapsed value it reports is what gets scored, so it has to reflect real time.
 */
export function useCountdown(totalSeconds: number, { running, onExpire }: UseCountdownOptions) {
  const [remaining, setRemaining] = useState(totalSeconds);

  const deadlineRef = useRef<number | null>(null);
  const expiredRef = useRef(false);

  // Held in a ref so an inline callback at the call site doesn't restart the interval.
  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    onExpireRef.current = onExpire;
  });

  useEffect(() => {
    if (!running) return;

    // Anchor the deadline the first time the clock starts, and preserve it across pauses.
    deadlineRef.current ??= Date.now() + totalSeconds * 1000;

    const tick = () => {
      const deadline = deadlineRef.current;
      if (deadline === null) return;

      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(left);

      if (left === 0 && !expiredRef.current) {
        expiredRef.current = true;
        onExpireRef.current?.();
      }
    };

    const interval = setInterval(tick, 250);
    // Also re-sync on return to the tab, so a throttled interval corrects immediately.
    document.addEventListener('visibilitychange', tick);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [running, totalSeconds]);

  const elapsed = Math.max(0, totalSeconds - remaining);

  const reset = useCallback(() => {
    deadlineRef.current = null;
    expiredRef.current = false;
    setRemaining(totalSeconds);
  }, [totalSeconds]);

  return { remaining, elapsed, expired: remaining === 0, reset };
}
