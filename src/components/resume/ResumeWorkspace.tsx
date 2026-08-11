'use client';

import { useCallback, useState } from 'react';
import { Loader2, Sparkles, LayoutTemplate } from 'lucide-react';
import {
  DEFAULT_ACCENT_COLOR,
  DEFAULT_TEMPLATE,
  type ResumeData,
  type ResumeTemplate,
} from '@/services/resume/data';
import { useApiResource } from '@/hooks/useApiResource';
import { useToast } from '../ui/ToastProvider';
import ErrorBanner from '../ui/ErrorBanner';
import ResumeEditor from '../tracker/ResumeEditor';
import ResumeBuilder, { type BuilderResume } from './ResumeBuilder';
import styles from './builder.module.css';

/**
 * Chooses the right editor for a resume.
 *
 * A resume with structured `data` opens in the visual builder; one written as raw Markdown
 * keeps the original split-pane editor, with one-click conversion into the builder. Both are
 * kept rather than migrating everyone, because the Markdown editor is genuinely better for
 * someone who already has a resume in Markdown and just wants to paste it in and score it.
 *
 * The fetch lives here so the builder receives its document as a prop instead of repeating
 * the request this routing decision already had to make.
 */

/** `null` while loading; the builder variant carries the parsed document. */
type Workspace = { kind: 'markdown' } | { kind: 'builder'; resume: BuilderResume } | null;

interface ResumePayload {
  title: string;
  data: ResumeData | null;
  template?: ResumeTemplate;
  accentColor?: string;
  isPublic?: boolean;
  publicSlug?: string | null;
  viewCount?: number;
}

function toWorkspace(payload: unknown): Workspace {
  const resume = (payload as { resume?: ResumePayload } | null)?.resume;
  if (!resume) return null;
  if (!resume.data) return { kind: 'markdown' };

  return {
    kind: 'builder',
    resume: {
      title: resume.title,
      data: resume.data,
      template: resume.template ?? DEFAULT_TEMPLATE,
      accentColor: resume.accentColor ?? DEFAULT_ACCENT_COLOR,
      publish: {
        isPublic: Boolean(resume.isPublic),
        publicSlug: resume.publicSlug ?? null,
        viewCount: resume.viewCount ?? 0,
      },
    },
  };
}

export default function ResumeWorkspace({ resumeId }: { resumeId: string }) {
  const { toast } = useToast();
  const [converting, setConverting] = useState(false);

  const {
    data: workspace,
    loading,
    error,
    refresh,
  } = useApiResource<Workspace>(`/api/v1/resumes/${resumeId}`, toWorkspace, null);

  const convert = useCallback(async () => {
    setConverting(true);
    try {
      const res = await fetch(`/api/v1/resumes/${resumeId}/convert`, { method: 'POST' });
      if (!res.ok) {
        const payload = await res.json();
        toast({
          variant: 'error',
          title: 'Could not convert this draft',
          description: payload.error?.message,
        });
        return;
      }

      toast({
        variant: 'success',
        title: 'Opened in the builder',
        description: 'Check each section — anything the parser could not place is in Summary.',
      });
      await refresh();
    } catch {
      toast({ variant: 'error', title: 'Network error', description: 'Please try again.' });
    } finally {
      setConverting(false);
    }
  }, [resumeId, refresh, toast]);

  if (loading || workspace === null) {
    return (
      <div className={styles.loading}>
        {error ? (
          <ErrorBanner message={error} onRetry={refresh} />
        ) : (
          <>
            <Loader2 size={22} className={styles.spin} aria-hidden="true" />
            <span>Loading your resume…</span>
          </>
        )}
      </div>
    );
  }

  if (workspace.kind === 'builder') {
    return <ResumeBuilder resumeId={resumeId} initial={workspace.resume} />;
  }

  return (
    <>
      <div className={`${styles.publishPanel} ${styles.noPrint}`}>
        <div className={styles.publishHead}>
          <span className={styles.publishStatus}>
            <LayoutTemplate size={14} aria-hidden="true" />
            Markdown draft
          </span>
        </div>
        <p className={styles.publishHint}>
          Move this draft into the visual builder to pick a template, restyle it, and publish
          it as a shareable page. Your Markdown is parsed into sections — nothing is deleted,
          and anything that cannot be placed is kept in the summary.
        </p>
        <button
          type="button"
          className={styles.publishButton}
          onClick={convert}
          disabled={converting}
        >
          {converting ? (
            <Loader2 size={13} className={styles.spin} aria-hidden="true" />
          ) : (
            <Sparkles size={13} aria-hidden="true" />
          )}
          Open in builder
        </button>
      </div>

      <ResumeEditor resumeId={resumeId} />
    </>
  );
}
