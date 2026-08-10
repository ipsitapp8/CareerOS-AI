'use client';

import React from 'react';
import { AlertCircle } from 'lucide-react';
import styles from './ErrorBanner.module.css';

interface ErrorBannerProps {
  message: string | null;
  /** When provided, renders a retry control alongside the message. */
  onRetry?: () => void;
}

/**
 * Inline failure notice for a view that loaded partially or not at all.
 *
 * Uses `role="alert"` so screen readers announce it when it appears — a silently failed
 * fetch that leaves an empty list behind is indistinguishable from "you have no data".
 */
export default function ErrorBanner({ message, onRetry }: ErrorBannerProps) {
  if (!message) return null;

  return (
    <div className={styles.banner} role="alert">
      <AlertCircle size={16} className={styles.icon} aria-hidden="true" />
      <p className={styles.message}>{message}</p>
      {onRetry && (
        <button type="button" className={styles.retry} onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}
