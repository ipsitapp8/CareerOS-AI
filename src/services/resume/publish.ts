import { z } from 'zod';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../../db';
import { resumes } from '../../db/schema';
import { AppError, hasPostgresCode } from '../../lib/errors';
import { parseResumeData, type ResumeTemplate } from './data';
import { parseMarkdownToResumeData } from './import';

/**
 * Publishing turns a resume into a page anyone with the link can read, at `/r/<slug>`.
 *
 * Two rules shape everything here:
 *
 * 1. **Private by default, and unpublishing is immediate.** A resume carries a real name,
 *    email and phone number. `getPublicResume` filters on `is_public` in the `WHERE` clause
 *    on every request, and the public route opts out of caching, so revoking a link takes
 *    effect on the next load rather than whenever a cache expires.
 * 2. **The slug namespace is global**, because the URL has no user segment. A unique index
 *    enforces that; the insert path below translates the resulting constraint violation into
 *    a 409 rather than letting it surface as a 500.
 */

/** Segments that would collide with real routes if someone claimed them as a slug. */
const RESERVED_SLUGS = new Set([
  'api', 'dashboard', 'login', 'signup', 'admin', 'settings', 'new', 'edit',
  'r', 'robots', 'sitemap', 'health', 'about', 'privacy', 'terms', 'null', 'undefined',
]);

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Link must be at least 3 characters')
  .max(60, 'Link must be 60 characters or fewer')
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Link can use lowercase letters, numbers and single hyphens only'
  )
  .refine((value) => !RESERVED_SLUGS.has(value), 'That link is reserved — pick another');

export const publishResumeSchema = z.object({
  isPublic: z.boolean(),
  /** Omit to keep the existing slug, or to auto-generate one on first publish. */
  slug: slugSchema.optional(),
});

export type PublishResumeInput = z.infer<typeof publishResumeSchema>;

/** Turns a display name into a URL-safe stem, stripping accents and punctuation. */
export function slugifyName(value: string): string {
  const stem = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');

  return stem || 'resume';
}

/**
 * Appends a short random suffix.
 *
 * This is not only for collision avoidance: without it, published URLs would be guessable
 * from a person's name, which would make every published resume on the instance
 * enumerable. Four bytes of randomness is enough to prevent that while keeping the link
 * short enough to say out loud.
 */
function withRandomSuffix(stem: string): string {
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  return `${stem}-${suffix}`.slice(0, 80);
}

/**
 * Publishes or unpublishes a resume, assigning a slug the first time it is published.
 *
 * Retries once on a slug collision with a freshly randomised suffix. A user-supplied slug is
 * never retried — silently publishing to a different URL than the one they asked for would
 * be worse than telling them it is taken.
 */
export async function setResumeVisibility(
  userId: string,
  resumeId: string,
  input: PublishResumeInput
) {
  const [existing] = await db
    .select({
      id: resumes.id,
      title: resumes.title,
      publicSlug: resumes.publicSlug,
      data: resumes.data,
      content: resumes.content,
    })
    .from(resumes)
    .where(and(eq(resumes.id, resumeId), eq(resumes.userId, userId)))
    .limit(1);

  if (!existing) throw new AppError('NOT_FOUND', 'Resume not found');

  // Unpublishing keeps the slug, so re-publishing later restores the same URL rather than
  // breaking a link the user may already have shared.
  if (!input.isPublic) {
    const [updated] = await db
      .update(resumes)
      .set({ isPublic: false, updatedAt: new Date() })
      .where(and(eq(resumes.id, resumeId), eq(resumes.userId, userId)))
      .returning({ id: resumes.id, publicSlug: resumes.publicSlug, isPublic: resumes.isPublic });
    return updated;
  }

  /**
   * The public page renders structured fields only, so a Markdown-only resume is converted
   * on its way out rather than being refused. Publishing is the one moment the user has
   * clearly asked for this document to be readable as a page, and making them run a separate
   * "convert" step first would be a dead end for every resume written before the builder.
   */
  const structured = parseResumeData(existing.data) ?? parseMarkdownToResumeData(existing.content);

  const stem = slugifyName(input.slug ?? structured.basics.fullName ?? existing.title);

  const attempts = input.slug
    ? [input.slug]
    : existing.publicSlug
      ? [existing.publicSlug]
      : [withRandomSuffix(stem), withRandomSuffix(stem)];

  let lastError: unknown = null;

  for (const slug of attempts) {
    try {
      const [updated] = await db
        .update(resumes)
        .set({
          publicSlug: slug,
          isPublic: true,
          // Persisted so the conversion happens once, not on every page view.
          data: structured,
          updatedAt: new Date(),
        })
        .where(and(eq(resumes.id, resumeId), eq(resumes.userId, userId)))
        .returning({ id: resumes.id, publicSlug: resumes.publicSlug, isPublic: resumes.isPublic });

      return updated;
    } catch (error) {
      // 23505 = unique_violation.
      if (!hasPostgresCode(error, '23505')) throw error;
      lastError = error;
    }
  }

  if (input.slug) {
    throw new AppError('CONFLICT', 'That link is already taken — try another');
  }

  throw lastError instanceof Error
    ? lastError
    : new AppError('INTERNAL_SERVER_ERROR', 'Could not publish this resume');
}

export interface PublicResume {
  title: string;
  template: ResumeTemplate;
  accentColor: string;
  data: ReturnType<typeof parseResumeData>;
  /** Markdown, used to render resumes written before the builder existed. */
  content: string;
  updatedAt: Date;
  viewCount: number;
}

/**
 * Loads a resume for the public page.
 *
 * Returns null for an unknown slug *and* for a resume that exists but is not published, so
 * the two are indistinguishable to a caller — an unpublished resume must not be detectable
 * by probing its old URL.
 */
export async function getPublicResume(slug: string): Promise<PublicResume | null> {
  const [record] = await db
    .select({
      title: resumes.title,
      template: resumes.template,
      accentColor: resumes.accentColor,
      data: resumes.data,
      content: resumes.content,
      updatedAt: resumes.updatedAt,
      viewCount: resumes.viewCount,
    })
    .from(resumes)
    .where(and(eq(resumes.publicSlug, slug), eq(resumes.isPublic, true)))
    .limit(1);

  if (!record) return null;

  return {
    ...record,
    template: record.template as ResumeTemplate,
    data: parseResumeData(record.data),
  };
}

/**
 * Counts a view.
 *
 * Incremented in SQL rather than read-modify-write so concurrent readers can't lose counts,
 * and deliberately fire-and-forget at the call site: a failed counter must never take down
 * the page it is counting.
 */
export async function recordResumeView(slug: string): Promise<void> {
  await db
    .update(resumes)
    .set({ viewCount: sql`${resumes.viewCount} + 1` })
    .where(and(eq(resumes.publicSlug, slug), eq(resumes.isPublic, true)));
}
