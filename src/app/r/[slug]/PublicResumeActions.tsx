'use client';

import { useState } from 'react';
import { Printer, Link2, Check } from 'lucide-react';
import styles from './PublicResume.module.css';

/**
 * The floating action bar on a published resume.
 *
 * Client-side because printing and clipboard access are browser APIs, and kept separate from
 * the page so the resume itself stays a server component. `styles.noPrint` removes this bar
 * from the printed output — a "Print" button rendered onto the PDF would be absurd.
 */
export default function PublicResumeActions({ name }: { name: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be denied outright; the URL is in the address bar regardless.
      setCopied(false);
    }
  };

  return (
    <div className={`${styles.actions} ${styles.noPrint}`}>
      <span className={styles.actionsLabel}>{name}</span>

      <div className={styles.actionsButtons}>
        <button type="button" onClick={handleCopy} className={styles.actionButton}>
          {copied ? <Check size={15} aria-hidden="true" /> : <Link2 size={15} aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy link'}
        </button>

        <button
          type="button"
          onClick={() => window.print()}
          className={`${styles.actionButton} ${styles.actionPrimary}`}
        >
          <Printer size={15} aria-hidden="true" />
          Download PDF
        </button>
      </div>
    </div>
  );
}
