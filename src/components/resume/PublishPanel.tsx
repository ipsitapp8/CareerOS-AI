'use client';

import React, { useState } from 'react';
import { Globe, Lock, Link2, Check, ExternalLink, Loader2, Eye } from 'lucide-react';
import { useToast } from '../ui/ToastProvider';
import styles from './builder.module.css';

/**
 * Publish controls for a resume.
 *
 * The copy here is deliberate: publishing puts a real name, email address and phone number
 * on a page anyone with the link can open, so the panel says so plainly rather than
 * presenting it as a neutral toggle. Unpublishing is offered in the same place and takes
 * effect on the next page load.
 */

export interface PublishState {
  isPublic: boolean;
  publicSlug: string | null;
  viewCount: number;
}

export default function PublishPanel({
  resumeId,
  state,
  onChange,
}: {
  resumeId: string;
  state: PublishState;
  onChange: (next: PublishState) => void;
}) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [customSlug, setCustomSlug] = useState('');
  const [slugError, setSlugError] = useState<string | null>(null);

  // Built in the browser so the link matches the host the user is actually on, rather than
  // whatever NEXTAUTH_URL happens to be configured as.
  const shareUrl = state.publicSlug
    ? `${typeof window === 'undefined' ? '' : window.location.origin}/r/${state.publicSlug}`
    : '';

  const submit = async (isPublic: boolean, slug?: string) => {
    setBusy(true);
    setSlugError(null);

    try {
      const res = await fetch(`/api/v1/resumes/${resumeId}/publish`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(slug ? { isPublic, slug } : { isPublic }),
      });
      const payload = await res.json();

      if (!res.ok) {
        const message = payload.error?.message ?? 'Could not update sharing.';
        // A rejected custom link belongs next to the input that caused it, not in a toast
        // that disappears before the user can retype.
        if (slug) setSlugError(message);
        else toast({ variant: 'error', title: message });
        return;
      }

      onChange({
        isPublic: payload.resume.isPublic,
        publicSlug: payload.resume.publicSlug,
        viewCount: state.viewCount,
      });
      setCustomSlug('');

      toast({
        variant: 'success',
        title: isPublic ? 'Resume published' : 'Resume unpublished',
        description: isPublic
          ? 'Anyone with the link can now view it.'
          : 'The link no longer works. Republishing restores the same URL.',
      });
    } catch {
      toast({ variant: 'error', title: 'Network error', description: 'Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ variant: 'info', title: 'Copy failed', description: shareUrl });
    }
  };

  return (
    <div className={styles.publishPanel}>
      <div className={styles.publishHead}>
        <span className={styles.publishStatus}>
          {state.isPublic ? (
            <>
              <Globe size={14} className={styles.publicIcon} aria-hidden="true" />
              Public
            </>
          ) : (
            <>
              <Lock size={14} aria-hidden="true" />
              Private
            </>
          )}
        </span>

        {state.isPublic && state.viewCount > 0 && (
          <span className={styles.viewCount}>
            <Eye size={13} aria-hidden="true" />
            {state.viewCount} {state.viewCount === 1 ? 'view' : 'views'}
          </span>
        )}
      </div>

      {state.isPublic ? (
        <>
          <div className={styles.shareRow}>
            <input className={styles.shareInput} value={shareUrl} readOnly aria-label="Public link" />
            <button type="button" className={styles.iconButton} onClick={copy} title="Copy link">
              {copied ? <Check size={14} /> : <Link2 size={14} />}
            </button>
            <a
              className={styles.iconButton}
              href={shareUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open public page"
            >
              <ExternalLink size={14} />
            </a>
          </div>

          <button
            type="button"
            className={styles.unpublishButton}
            onClick={() => submit(false)}
            disabled={busy}
          >
            {busy ? <Loader2 size={13} className={styles.spin} /> : <Lock size={13} />}
            Make private
          </button>
        </>
      ) : (
        <>
          <p className={styles.publishHint}>
            Publishing creates a public page at <code>/r/your-link</code>. It includes the
            contact details on this resume, and anyone with the link can open it. Search
            engines are asked not to index it.
          </p>

          <div className={styles.shareRow}>
            <span className={styles.slugPrefix}>/r/</span>
            <input
              className={styles.shareInput}
              value={customSlug}
              onChange={(event) => setCustomSlug(event.target.value)}
              placeholder="ada-lovelace (optional)"
              aria-label="Custom link"
            />
          </div>
          {slugError && <p className={styles.inlineError}>{slugError}</p>}

          <button
            type="button"
            className={styles.publishButton}
            onClick={() => submit(true, customSlug.trim() || undefined)}
            disabled={busy}
          >
            {busy ? <Loader2 size={13} className={styles.spin} /> : <Globe size={13} />}
            Publish to the web
          </button>
        </>
      )}
    </div>
  );
}
