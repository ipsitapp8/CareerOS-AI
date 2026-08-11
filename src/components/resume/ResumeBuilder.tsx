'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Printer, Share2 } from 'lucide-react';
import {
  RESUME_TEMPLATES,
  type ResumeData,
  type ResumeTemplate,
} from '@/services/resume/data';
import ResumeDocument from './ResumeDocument';
import { BuilderForm } from './BuilderSections';
import PublishPanel, { type PublishState } from './PublishPanel';
import styles from './builder.module.css';

/**
 * The structured resume builder: form on the left, live document on the right.
 *
 * It owns the entire {@link ResumeData} document and autosaves it. The preview renders with
 * the same `ResumeDocument` component the public page and the print stylesheet use, so what
 * is on screen is what gets published — there is no second rendering path to drift.
 */

const ACCENT_SWATCHES = [
  '#4f46e5', // indigo
  '#0f766e', // teal
  '#b91c1c', // red
  '#a16207', // amber
  '#1e40af', // blue
  '#18181b', // near-black
];

const TEMPLATE_LABELS: Record<ResumeTemplate, string> = {
  classic: 'Classic',
  modern: 'Modern',
  compact: 'Compact',
};

const AUTOSAVE_DELAY_MS = 1200;

type SaveStatus = 'saved' | 'saving' | 'unsaved';

export interface BuilderResume {
  title: string;
  data: ResumeData;
  template: ResumeTemplate;
  accentColor: string;
  publish: PublishState;
}

export default function ResumeBuilder({
  resumeId,
  initial,
}: {
  resumeId: string;
  /** Loaded by the page, which has to read the resume anyway to choose this editor. */
  initial: BuilderResume;
}) {
  const router = useRouter();

  const [resume, setResume] = useState<BuilderResume>(initial);
  const [status, setStatus] = useState<SaveStatus>('saved');
  const [showPublish, setShowPublish] = useState(false);

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Held in a ref so the debounced save always writes the newest document, not the one
  // captured when the timer was scheduled.
  const pending = useRef<BuilderResume | null>(null);

  const save = useCallback(
    async (next: BuilderResume) => {
      setStatus('saving');
      try {
        const res = await fetch(`/api/v1/resumes/${resumeId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: next.title,
            data: next.data,
            template: next.template,
            accentColor: next.accentColor,
          }),
        });
        if (res.ok) {
          // Cleared so the unmount flush below doesn't re-send a document already stored.
          pending.current = null;
          setStatus('saved');
        } else {
          setStatus('unsaved');
        }
      } catch {
        setStatus('unsaved');
      }
    },
    [resumeId]
  );

  /** Applies an edit optimistically and schedules the debounced write. */
  const edit = useCallback(
    (patch: Partial<BuilderResume>) => {
      setResume((current) => {
        const next = { ...current, ...patch };
        pending.current = next;
        return next;
      });

      setStatus('unsaved');
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        if (pending.current) void save(pending.current);
      }, AUTOSAVE_DELAY_MS);
    },
    [save]
  );

  // A debounced edit that never fires would be lost on navigation, so any pending write is
  // flushed on unmount rather than cancelled.
  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      if (pending.current) void save(pending.current);
    };
  }, [save]);

  return (
    <div className={styles.builder}>
      <div className={`${styles.topbar} ${styles.noPrint}`}>
        <div className={styles.topbarLeft}>
          <button
            type="button"
            className={styles.backButton}
            onClick={() => router.push('/dashboard/resumes')}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Resumes
          </button>

          <input
            className={styles.titleInput}
            value={resume.title}
            onChange={(event) => edit({ title: event.target.value })}
            placeholder="Untitled resume"
            aria-label="Resume title"
          />

          <span className={styles.saveStatus} role="status">
            {status === 'saved' && 'Saved'}
            {status === 'saving' && 'Saving…'}
            {status === 'unsaved' && 'Unsaved changes'}
          </span>
        </div>

        <div className={styles.topbarRight}>
          <div className={styles.templatePicker} role="group" aria-label="Template">
            {RESUME_TEMPLATES.map((template) => (
              <button
                key={template}
                type="button"
                className={`${styles.templateButton} ${
                  resume.template === template ? styles.templateActive : ''
                }`}
                onClick={() => edit({ template })}
                aria-pressed={resume.template === template}
              >
                {TEMPLATE_LABELS[template]}
              </button>
            ))}
          </div>

          <div className={styles.swatches} role="group" aria-label="Accent colour">
            {ACCENT_SWATCHES.map((color) => (
              <button
                key={color}
                type="button"
                className={`${styles.swatch} ${
                  resume.accentColor === color ? styles.swatchActive : ''
                }`}
                style={{ backgroundColor: color }}
                onClick={() => edit({ accentColor: color })}
                aria-label={`Accent colour ${color}`}
                aria-pressed={resume.accentColor === color}
              />
            ))}
          </div>

          <button
            type="button"
            className={styles.toolbarButton}
            onClick={() => setShowPublish((open) => !open)}
            aria-expanded={showPublish}
          >
            <Share2 size={15} aria-hidden="true" />
            Share
          </button>

          <button
            type="button"
            className={`${styles.toolbarButton} ${styles.toolbarPrimary}`}
            onClick={() => window.print()}
          >
            <Printer size={15} aria-hidden="true" />
            PDF
          </button>
        </div>
      </div>

      {showPublish && (
        <div className={styles.noPrint}>
          <PublishPanel
            resumeId={resumeId}
            state={resume.publish}
            onChange={(publish) =>
              // Visibility is written by its own endpoint, so this only mirrors the result
              // into local state — routing it through `edit` would queue a redundant save.
              setResume((current) => (current ? { ...current, publish } : current))
            }
          />
        </div>
      )}

      <div className={styles.workspace}>
        <div className={`${styles.formPane} ${styles.noPrint}`}>
          <BuilderForm
            data={resume.data}
            onChange={(patch) => edit({ data: { ...resume.data, ...patch } })}
          />
        </div>

        <div className={styles.previewPane}>
          <div className={styles.previewScroll}>
            <ResumeDocument
              data={resume.data}
              template={resume.template}
              accentColor={resume.accentColor}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
