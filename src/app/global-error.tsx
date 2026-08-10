'use client';

import { useEffect } from 'react';
import '../styles/globals.css';

/**
 * Last-resort boundary for failures in the root layout itself, which `error.tsx` cannot
 * catch. It replaces the root layout when active, so it must render its own `<html>` and
 * `<body>` and pull in global styles directly.
 *
 * `metadata` exports are unavailable in a client component, so the title is set with React's
 * `<title>` element instead.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Root layout error:', error);
  }, [error]);

  return (
    <html lang="en" data-theme="dark">
      <body>
        <title>Something went wrong · CareerOS AI</title>
        <main
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '100vh',
            gap: 16,
            padding: 32,
            textAlign: 'center',
            background: 'var(--bg-primary)',
            color: 'var(--text-primary)',
            fontFamily: 'var(--font-sans)',
          }}
        >
          <h1 style={{ fontSize: '1.75rem', fontWeight: 700, letterSpacing: '-0.03em' }}>
            The application failed to start
          </h1>
          <p style={{ maxWidth: 420, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            Something went wrong before the page could render. Reloading usually resolves it.
          </p>
          {error.digest && (
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-muted)' }}>
              Reference: {error.digest}
            </p>
          )}
          <button
            onClick={() => reset()}
            style={{
              marginTop: 8,
              padding: '10px 20px',
              border: 'none',
              borderRadius: 6,
              background: 'var(--text-accent)',
              color: '#fff',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Reload
          </button>
        </main>
      </body>
    </html>
  );
}
