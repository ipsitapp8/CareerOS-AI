'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useToast } from '@/components/ui/ToastProvider';

interface UndoableDeleteOptions<T> {
  /** Endpoint for the DELETE request. */
  url: (item: T) => string;
  /** Removes the item from local state immediately. */
  onRemove: (item: T) => void;
  /** Puts the item back if the user undoes. */
  onRestore: (item: T) => void;
  /** Toast title, e.g. `Deleted "Stripe — Backend Engineer"`. */
  describe: (item: T) => string;
  /** How long the undo window stays open. */
  windowMs?: number;
}

/**
 * Deletes with a real undo window.
 *
 * The row disappears immediately and the DELETE request is deferred until the undo toast
 * expires. That is what makes undo genuinely free: nothing has been destroyed yet, so
 * restoring is just putting the item back in local state — no resurrecting a row under a new
 * id and losing its relations.
 *
 * The risk of deferring is that a navigation inside the undo window drops the delete. Two
 * things prevent that: the toast provider flushes pending timers on `pagehide`, and the
 * request itself is sent with `keepalive` so it survives the document being torn down.
 */
export function useUndoableDelete<T>({
  url,
  onRemove,
  onRestore,
  describe,
  windowMs = 6000,
}: UndoableDeleteOptions<T>) {
  const { toast } = useToast();

  // Items whose DELETE has not been issued yet, so unmount can still flush them.
  const pending = useRef(new Map<string, T>());

  const commit = useCallback(
    (key: string, item: T) => {
      if (!pending.current.has(key)) return;
      pending.current.delete(key);

      void fetch(url(item), { method: 'DELETE', keepalive: true }).then((res) => {
        if (!res.ok && res.status !== 404) {
          // The row is already gone from the UI, so surface the failure and restore it.
          onRestore(item);
          toast({
            variant: 'error',
            title: 'Delete failed',
            description: 'The item has been restored. Please try again.',
          });
        }
      }).catch(() => {
        onRestore(item);
        toast({
          variant: 'error',
          title: 'Delete failed',
          description: 'Network error — the item has been restored.',
        });
      });
    },
    [url, onRestore, toast]
  );

  // Anything still queued when this component goes away must be sent, not silently dropped.
  // The ref is written after commit rather than during render, so the cleanup below always
  // calls the latest version without re-subscribing on every render.
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  });

  useEffect(() => {
    const queued = pending.current;
    return () => {
      queued.forEach((item, key) => commitRef.current(key, item));
    };
  }, []);

  return useCallback(
    (item: T) => {
      const key = crypto.randomUUID();
      pending.current.set(key, item);
      onRemove(item);

      toast({
        variant: 'success',
        title: describe(item),
        durationMs: windowMs,
        action: {
          label: 'Undo',
          onClick: () => {
            pending.current.delete(key);
            onRestore(item);
          },
        },
        // Fires only if Undo was not used — that is the point of no return.
        onExpire: () => commitRef.current(key, item),
      });
    },
    [describe, onRemove, onRestore, toast, windowMs]
  );
}
