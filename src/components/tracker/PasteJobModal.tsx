'use client';

import React, { useState } from 'react';
import { ClipboardPaste, Loader2, X } from 'lucide-react';
import type { Application, PipelineStage } from '../../types';
import { useToast } from '../ui/ToastProvider';
import styles from './jobIntel.module.css';

/**
 * Creates an application from a pasted job description.
 *
 * The whole point is one paste instead of five fields, so the form is a single textarea and
 * everything else is optional. Whatever the parser could not find is reported back plainly
 * rather than silently left blank — a posting that never named the company should say so, so
 * the user knows to fix it on the card.
 */

const STAGES: { value: PipelineStage; label: string }[] = [
  { value: 'wishlist', label: 'Wishlist' },
  { value: 'applied', label: 'Applied' },
  { value: 'interviewing', label: 'Interviewing' },
];

export default function PasteJobModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (application: Application) => void;
}) {
  const { toast } = useToast();
  const [text, setText] = useState('');
  const [jobUrl, setJobUrl] = useState('');
  const [stage, setStage] = useState<PipelineStage>('wishlist');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;

    setBusy(true);
    setError(null);

    try {
      const res = await fetch('/api/v1/applications/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: text.trim(), jobUrl: jobUrl.trim(), stage }),
      });
      const payload = await res.json();

      if (!res.ok) {
        setError(payload.error?.message ?? 'Could not read that posting.');
        return;
      }

      const { application, parsed } = payload;
      const missing = [
        !parsed.companyName && 'company',
        !parsed.salaryRange && 'salary',
      ].filter(Boolean);

      toast({
        variant: 'success',
        title: `Added ${parsed.jobTitle}`,
        description:
          missing.length > 0
            ? `Found ${parsed.skills.length} required skills. No ${missing.join(' or ')} in the posting — add it on the card.`
            : `Found ${parsed.skills.length} required skills at ${parsed.companyName}.`,
        durationMs: 7000,
      });

      onCreated(application);
      onClose();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="paste-job-title"
    >
      <form className={styles.modal} onSubmit={submit}>
        <header className={styles.modalHead}>
          <h2 id="paste-job-title" className={styles.modalTitle}>
            <ClipboardPaste size={16} aria-hidden="true" />
            Paste a job description
          </h2>
          <button type="button" className={styles.iconButton} onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </header>

        <div className={styles.modalBody}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Job description</span>
            <textarea
              className={styles.textarea}
              rows={12}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Paste the whole posting — title, company, responsibilities, requirements. The title, company, salary and required skills are pulled out for you."
              required
            />
          </label>

          <div className={styles.row}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Link to the posting (optional)</span>
              <input
                type="url"
                className={styles.input}
                value={jobUrl}
                onChange={(event) => setJobUrl(event.target.value)}
                placeholder="https://…"
              />
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>Add to</span>
              <select
                className={styles.input}
                value={stage}
                onChange={(event) => setStage(event.target.value as PipelineStage)}
              >
                {STAGES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {error && <p className={styles.inlineError}>{error}</p>}
        </div>

        <footer className={styles.modalFoot}>
          <button type="button" className={styles.button} onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className={`${styles.button} ${styles.buttonPrimary}`}
            disabled={busy || text.trim().length < 40}
          >
            {busy ? (
              <Loader2 size={15} className={styles.spin} aria-hidden="true" />
            ) : (
              <ClipboardPaste size={15} aria-hidden="true" />
            )}
            {busy ? 'Reading the posting…' : 'Parse and add'}
          </button>
        </footer>
      </form>
    </div>
  );
}
