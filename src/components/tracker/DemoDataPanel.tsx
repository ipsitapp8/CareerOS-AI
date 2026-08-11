'use client';

import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import Button from '../ui/Button';
import styles from './DemoDataPanel.module.css';

interface DemoDataPanelProps {
  /** True when the user has no applications yet — changes the copy and hides reset. */
  isEmpty: boolean;
  /** Called after a successful seed or reset so the caller can refetch. */
  onChanged: () => void;
  onError: (message: string) => void;
}

/**
 * Offers a one-click realistic workspace.
 *
 * An empty board is the worst possible first impression for a tool whose whole value is
 * showing a pipeline in motion, so this sits directly in the empty state rather than being
 * buried in settings.
 */
export default function DemoDataPanel({ isEmpty, onChanged, onError }: DemoDataPanelProps) {
  const [busy, setBusy] = useState<'seed' | 'reset' | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);

  const run = async (action: 'seed' | 'reset') => {
    setBusy(action);
    try {
      const res = await fetch('/api/v1/demo', {
        method: action === 'seed' ? 'POST' : 'DELETE',
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        onError(data?.error?.message ?? 'Could not update the sample data.');
        return;
      }
      setConfirmingReset(false);
      onChanged();
    } catch {
      onError('Network error. Check your connection and try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={styles.panel}>
      <div className={styles.copy}>
        <p className={styles.title}>
          <Sparkles size={14} aria-hidden="true" />
          {isEmpty ? 'Start with a populated workspace' : 'Sample data'}
        </p>
        <p className={styles.body}>
          {confirmingReset
            ? 'This deletes every company, application, interview, resume, cover letter, and mock session on this account. It cannot be undone.'
            : isEmpty
              ? 'Load seven companies, ten applications with real job postings attached, scheduled interviews, a resume in the visual builder, a drafted cover letter, and a completed mock interview — enough to see the whole product working.'
              : 'Reload the sample workspace, or clear everything and start from scratch.'}
        </p>
      </div>

      <div className={styles.actions}>
        {confirmingReset ? (
          <>
            <button
              type="button"
              className={styles.linkBtn}
              onClick={() => setConfirmingReset(false)}
              disabled={busy !== null}
            >
              Cancel
            </button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => run('reset')}
              loading={busy === 'reset'}
              disabled={busy !== null}
            >
              Delete everything
            </Button>
          </>
        ) : (
          <>
            {!isEmpty && (
              <button
                type="button"
                className={styles.linkBtn}
                onClick={() => setConfirmingReset(true)}
                disabled={busy !== null}
              >
                Clear all
              </button>
            )}
            <Button
              variant={isEmpty ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => run('seed')}
              loading={busy === 'seed'}
              disabled={busy !== null}
            >
              {isEmpty ? 'Load sample data' : 'Reload sample data'}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
