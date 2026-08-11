'use client';

import React, { useMemo, useState } from 'react';
import { Target, FileSignature, Loader2, X, Check, Copy } from 'lucide-react';
import type { Application } from '../../types';
import { useApiResource } from '@/hooks/useApiResource';
import { useToast } from '../ui/ToastProvider';
import ErrorBanner from '../ui/ErrorBanner';
import styles from './jobIntel.module.css';

/**
 * Per-application intelligence: how well a resume covers the posting, and a cover letter
 * drawn from both.
 *
 * The two tabs share this panel because they answer the same question from opposite ends —
 * "what does this posting want that I have not said?" and "say it". Keeping them together
 * means the gap is on screen while the letter is being drafted.
 */

interface KeywordGap {
  jobTitle: string;
  companyName: string;
  matched: string[];
  missing: string[];
  coverage: number;
  resumeTitle: string | null;
}

interface CoverLetter {
  id: string;
  tone: string;
  content: string;
  createdAt: string;
}

interface ResumeOption {
  id: string;
  title: string;
  isActive: boolean;
}

const EMPTY_RESUMES: ResumeOption[] = [];
const EMPTY_LETTERS: CoverLetter[] = [];

const TONES = [
  { value: 'professional', label: 'Professional' },
  { value: 'warm', label: 'Warm' },
  { value: 'direct', label: 'Direct' },
] as const;

function coverageColor(coverage: number): string {
  if (coverage >= 70) return 'var(--status-success)';
  if (coverage >= 40) return 'var(--status-warning)';
  return 'var(--status-error)';
}

export default function JobIntelPanel({
  application,
  onClose,
}: {
  application: Application;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [tab, setTab] = useState<'gap' | 'letter'>('gap');
  const [resumeId, setResumeId] = useState('');
  const [tone, setTone] = useState<(typeof TONES)[number]['value']>('professional');
  const [drafting, setDrafting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { data: resumes } = useApiResource<ResumeOption[]>(
    '/api/v1/resumes',
    (payload) => (payload as { resumes?: ResumeOption[] }).resumes ?? [],
    EMPTY_RESUMES
  );

  // Re-fetches whenever the chosen resume changes, which is the whole point of the picker.
  const gapUrl = useMemo(
    () =>
      `/api/v1/applications/${application.id}/gap${resumeId ? `?resumeId=${resumeId}` : ''}`,
    [application.id, resumeId]
  );

  const {
    data: gap,
    loading: gapLoading,
    error: gapError,
    refresh: refreshGap,
  } = useApiResource<KeywordGap | null>(
    gapUrl,
    (payload) => (payload as { gap?: KeywordGap }).gap ?? null,
    null
  );

  const {
    data: letters,
    setData: setLetters,
    error: lettersError,
    refresh: refreshLetters,
  } = useApiResource<CoverLetter[]>(
    `/api/v1/cover-letters?applicationId=${application.id}`,
    (payload) => (payload as { coverLetters?: CoverLetter[] }).coverLetters ?? [],
    EMPTY_LETTERS
  );

  const draft = async () => {
    setDrafting(true);
    try {
      const res = await fetch('/api/v1/cover-letters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applicationId: application.id,
          resumeId: resumeId || undefined,
          tone,
        }),
      });
      const payload = await res.json();

      if (!res.ok) {
        toast({
          variant: 'error',
          title: 'Could not draft the letter',
          description: payload.error?.message,
        });
        return;
      }

      setLetters((current) => [payload.coverLetter, ...current]);
      toast({
        variant: 'success',
        title: 'Draft ready',
        description: 'Replace every bracketed prompt before you send it.',
      });
    } catch {
      toast({ variant: 'error', title: 'Network error', description: 'Please try again.' });
    } finally {
      setDrafting(false);
    }
  };

  const copy = async (letter: CoverLetter) => {
    try {
      await navigator.clipboard.writeText(letter.content);
      setCopiedId(letter.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      toast({ variant: 'info', title: 'Copy failed', description: 'Select the text manually.' });
    }
  };

  const remove = async (letter: CoverLetter) => {
    const previous = letters;
    setLetters((current) => current.filter((item) => item.id !== letter.id));

    try {
      const res = await fetch(`/api/v1/cover-letters/${letter.id}`, { method: 'DELETE' });
      if (!res.ok) {
        setLetters(previous);
        toast({ variant: 'error', title: 'Could not delete that draft' });
      }
    } catch {
      setLetters(previous);
      toast({ variant: 'error', title: 'Network error' });
    }
  };

  return (
    <div
      className={styles.backdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="job-intel-title"
    >
      <div className={styles.modal}>
        <header className={styles.modalHead}>
          <div>
            <h2 id="job-intel-title" className={styles.modalTitle}>
              {application.jobTitle}
            </h2>
            <p className={styles.modalSubtitle}>{application.company.name}</p>
          </div>
          <button type="button" className={styles.iconButton} onClick={onClose} aria-label="Close">
            <X size={16} />
          </button>
        </header>

        <div className={styles.tabs} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'gap'}
            className={`${styles.tab} ${tab === 'gap' ? styles.tabActive : ''}`}
            onClick={() => setTab('gap')}
          >
            <Target size={14} aria-hidden="true" />
            Keyword gap
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'letter'}
            className={`${styles.tab} ${tab === 'letter' ? styles.tabActive : ''}`}
            onClick={() => setTab('letter')}
          >
            <FileSignature size={14} aria-hidden="true" />
            Cover letter
          </button>
        </div>

        <div className={styles.controls}>
          <label className={styles.inlineField}>
            <span className={styles.fieldLabel}>Resume</span>
            <select
              className={styles.input}
              value={resumeId}
              onChange={(event) => setResumeId(event.target.value)}
            >
              <option value="">Active resume</option>
              {resumes.map((resume) => (
                <option key={resume.id} value={resume.id}>
                  {resume.title}
                  {resume.isActive ? ' (active)' : ''}
                </option>
              ))}
            </select>
          </label>

          {tab === 'letter' && (
            <label className={styles.inlineField}>
              <span className={styles.fieldLabel}>Tone</span>
              <select
                className={styles.input}
                value={tone}
                onChange={(event) => setTone(event.target.value as typeof tone)}
              >
                {TONES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className={styles.modalBody}>
          {tab === 'gap' ? (
            <>
              <ErrorBanner message={gapError} onRetry={refreshGap} />

              {gapLoading && !gap ? (
                <div className={styles.centered}>
                  <Loader2 size={20} className={styles.spin} aria-hidden="true" />
                </div>
              ) : !gap ? null : gap.matched.length === 0 && gap.missing.length === 0 ? (
                <p className={styles.emptyHint}>
                  No requirements on file for this application. Add it by pasting the job
                  description, and the gap view fills in automatically.
                </p>
              ) : (
                <>
                  <div className={styles.coverageRow}>
                    <div
                      className={styles.coverageMeter}
                      style={{ backgroundColor: coverageColor(gap.coverage) }}
                    >
                      {gap.coverage}%
                    </div>
                    <div>
                      <p className={styles.coverageLabel}>
                        {gap.matched.length} of {gap.matched.length + gap.missing.length}{' '}
                        requirements covered
                      </p>
                      <p className={styles.coverageHint}>
                        Measured against{' '}
                        <strong>{gap.resumeTitle ?? 'no resume yet'}</strong>. Coverage
                        depends on how many requirements the posting lists, so read the lists
                        below rather than chasing the number.
                      </p>
                    </div>
                  </div>

                  {gap.missing.length > 0 && (
                    <section className={styles.keywordGroup}>
                      <h3 className={styles.keywordHeading}>
                        Missing from your resume ({gap.missing.length})
                      </h3>
                      <div className={styles.keywords}>
                        {gap.missing.map((skill) => (
                          <span key={skill} className={`${styles.keyword} ${styles.keywordMissing}`}>
                            {skill}
                          </span>
                        ))}
                      </div>
                      <p className={styles.keywordNote}>
                        Add the ones you have genuinely worked with. Padding a resume with
                        terms you cannot discuss fails at the first interview.
                      </p>
                    </section>
                  )}

                  {gap.matched.length > 0 && (
                    <section className={styles.keywordGroup}>
                      <h3 className={styles.keywordHeading}>
                        Already covered ({gap.matched.length})
                      </h3>
                      <div className={styles.keywords}>
                        {gap.matched.map((skill) => (
                          <span key={skill} className={`${styles.keyword} ${styles.keywordMatched}`}>
                            {skill}
                          </span>
                        ))}
                      </div>
                    </section>
                  )}
                </>
              )}
            </>
          ) : (
            <>
              <ErrorBanner message={lettersError} onRetry={refreshLetters} />

              <button
                type="button"
                className={`${styles.button} ${styles.buttonPrimary}`}
                onClick={draft}
                disabled={drafting}
              >
                {drafting ? (
                  <Loader2 size={15} className={styles.spin} aria-hidden="true" />
                ) : (
                  <FileSignature size={15} aria-hidden="true" />
                )}
                {drafting ? 'Drafting…' : letters.length > 0 ? 'Draft another' : 'Draft a letter'}
              </button>

              {letters.length === 0 ? (
                <p className={styles.emptyHint}>
                  A draft is written from your resume and this posting. It leaves bracketed
                  prompts wherever it needs something only you know — fill those in before
                  sending.
                </p>
              ) : (
                letters.map((letter) => (
                  <article key={letter.id} className={styles.letter}>
                    <header className={styles.letterHead}>
                      <span className={styles.letterMeta}>
                        {letter.tone} · {new Date(letter.createdAt).toLocaleString()}
                      </span>
                      <div className={styles.letterActions}>
                        <button
                          type="button"
                          className={styles.iconButton}
                          onClick={() => copy(letter)}
                          aria-label="Copy letter"
                        >
                          {copiedId === letter.id ? <Check size={14} /> : <Copy size={14} />}
                        </button>
                        <button
                          type="button"
                          className={`${styles.iconButton} ${styles.iconDanger}`}
                          onClick={() => remove(letter)}
                          aria-label="Delete letter"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </header>
                    {/* Model output rendered as a text node — no HTML is interpreted. */}
                    <pre className={styles.letterBody}>{letter.content}</pre>
                  </article>
                ))
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
