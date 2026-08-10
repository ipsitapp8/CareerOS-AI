'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import Button from '@/components/ui/Button';
import styles from './status.module.css';

/**
 * Route-level error boundary.
 *
 * Next 16 supplies `unstable_retry`, which re-fetches and re-renders the segment. That is
 * what you want for the failure this most often catches — a transient data fetch — whereas
 * `reset` only clears the boundary without refetching.
 */
export default function GlobalRouteError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    // Swap for a real error reporter (Sentry et al.) when one is wired up.
    console.error('Unhandled route error:', error);
  }, [error]);

  return (
    <main id="main" className={styles.container}>
      <p className={styles.code}>Error</p>
      <h1 className={styles.title}>Something went wrong on our end</h1>
      <p className={styles.body}>
        This page failed to load. Retrying often clears it — if it keeps happening, the
        details below identify this specific failure in the server logs.
      </p>

      {error.digest && <p className={styles.digest}>Reference: {error.digest}</p>}

      <div className={styles.actions}>
        <Button variant="primary" onClick={() => unstable_retry()}>
          Try again
        </Button>
        <Link href="/dashboard">
          <Button variant="secondary">Back to dashboard</Button>
        </Link>
      </div>
    </main>
  );
}
