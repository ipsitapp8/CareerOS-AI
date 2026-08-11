import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { after } from 'next/server';
import { getPublicResume, recordResumeView } from '@/services/resume/publish';
import { parseMarkdownToResumeData } from '@/services/resume/import';
import ResumeDocument from '@/components/resume/ResumeDocument';
import PublicResumeActions from './PublicResumeActions';
import styles from './PublicResume.module.css';

/**
 * The public resume page: `/r/<slug>`.
 *
 * Rendered per request rather than cached. Unpublishing has to take effect immediately — a
 * cached copy of a resume the user has taken down would keep serving their contact details
 * after they revoked the link, which is the one failure mode this feature cannot have.
 */
export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const resume = await getPublicResume(slug);

  if (!resume) {
    return { title: 'Resume not found', robots: { index: false, follow: false } };
  }

  const name = resume.data?.basics.fullName || resume.title;
  const headline = resume.data?.basics.headline;

  return {
    title: headline ? `${name} — ${headline}` : name,
    description:
      resume.data?.basics.summary?.slice(0, 200) ??
      `The professional resume of ${name}.`,
    // The owner chose to share a link, which is not the same as choosing to be indexed:
    // these pages carry an email address and phone number. See also `robots.ts`.
    robots: { index: false, follow: false },
    openGraph: {
      type: 'profile',
      title: name,
      description: headline ?? `Resume of ${name}`,
    },
  };
}

export default async function PublicResumePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const resume = await getPublicResume(slug);

  // Also the response for a resume that exists but has been unpublished — the two are
  // indistinguishable from outside, so an old link cannot be used to confirm one existed.
  if (!resume) notFound();

  // Counted after the response is sent, and failure is swallowed: a view counter must never
  // be able to break the page it is counting.
  after(async () => {
    try {
      await recordResumeView(slug);
    } catch (error) {
      console.error('Failed to record resume view:', error);
    }
  });

  // `data` is populated on publish, so the Markdown path is only reachable for a row written
  // before that guarantee existed.
  const data = resume.data ?? parseMarkdownToResumeData(resume.content);

  return (
    <main id="main" className={styles.page}>
      <PublicResumeActions name={data.basics.fullName || resume.title} />

      <div className={styles.sheet}>
        <ResumeDocument
          data={data}
          template={resume.template}
          accentColor={resume.accentColor}
        />
      </div>

      <footer className={styles.footer}>
        <p>
          Last updated{' '}
          <time dateTime={resume.updatedAt.toISOString()}>
            {resume.updatedAt.toLocaleDateString('en-US', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            })}
          </time>
        </p>
        <p className={styles.credit}>
          Built with <Link href="/">CareerOS AI</Link>
        </p>
      </footer>
    </main>
  );
}
