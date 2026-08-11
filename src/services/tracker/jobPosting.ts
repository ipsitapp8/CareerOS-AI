import { z } from 'zod';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db';
import { applications, companies, resumes } from '../../db/schema';
import { requestJson, isModelConfigured, truncate } from '../ai/client';
import { AppError } from '../../lib/errors';
import { extractSkills, JOB_POSTING_SKILLS } from './skills';
import { createApplication } from './service';

/**
 * Turns a pasted job description into a tracked application.
 *
 * The point is to remove the step everybody skips: copying a posting into five separate
 * fields. Paste the text, and the title, company, salary and required skills are pulled out,
 * the application is created, and the posting is kept so a tailored resume or cover letter
 * can be regenerated from it later.
 *
 * As everywhere else here, the model is an optimisation. {@link heuristicParse} handles the
 * same job with regexes and a skill vocabulary, and its output goes through the same
 * validation, so the feature works with no API key configured.
 */

const MAX_POSTING_CHARS = 20_000;

export const parseJobPostingSchema = z.object({
  text: z
    .string()
    .trim()
    .min(40, 'Paste the full job description — that looks too short to parse')
    .max(MAX_POSTING_CHARS),
  jobUrl: z.url().max(2048).optional().or(z.literal('')),
  stage: z
    .enum(['wishlist', 'applied', 'interviewing', 'offer', 'rejected'])
    .default('wishlist'),
});

export type ParseJobPostingInput = z.infer<typeof parseJobPostingSchema>;

export interface ParsedPosting {
  jobTitle: string;
  companyName: string;
  salaryRange: string;
  skills: string[];
  source: 'model' | 'heuristic';
}

/** Matches `$120,000 - $150,000`, `£90k–£110k`, `EUR 80.000`, `120k-150k`. */
const SALARY_PATTERN =
  /(?:[$£€]|\b(?:usd|eur|gbp|inr)\s*)\s?\d[\d,.\s]*k?\s*(?:[-–—]|to)\s*(?:[$£€]|\b(?:usd|eur|gbp|inr)\s*)?\s?\d[\d,.\s]*k?|\b\d{2,3}k\s*(?:[-–—]|to)\s*\d{2,3}k\b/i;

/** Labelled fields many boards emit, e.g. "Company: Acme" or "Job Title: Engineer". */
function labelledValue(text: string, labels: string[]): string {
  const pattern = new RegExp(`^\\s*(?:${labels.join('|')})\\s*[:\\-–]\\s*(.+)$`, 'im');
  return pattern.exec(text)?.[1]?.trim() ?? '';
}

/** Strips the boilerplate a heading picks up: "(Remote)", "- Full time", trailing commas. */
function cleanTitle(value: string): string {
  return value
    .replace(/\((?:remote|hybrid|on-?site)[^)]*\)/gi, '')
    .replace(/[-–—|,]\s*(?:full[- ]?time|part[- ]?time|contract|permanent|remote|hybrid).*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 255);
}

/**
 * Parses a posting without a model.
 *
 * Job descriptions are not structured, so this leans on the conventions most of them share:
 * the title is at the top, the company is named right after it or on a labelled line, and
 * the requirements are a bullet list. Anything it cannot find comes back empty rather than
 * guessed, and the caller surfaces the blank field for the user to complete.
 */
export function heuristicParse(text: string): ParsedPosting {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const labelledTitle = labelledValue(text, ['job title', 'position', 'role', 'title']);
  const labelledCompany = labelledValue(text, ['company', 'employer', 'organisation', 'organization']);

  // Without a label, the first substantial line is almost always the title.
  const firstLine = lines.find((line) => line.length > 2 && line.length < 120) ?? '';
  const jobTitle = cleanTitle(labelledTitle || firstLine);

  let companyName = labelledCompany;
  if (!companyName) {
    // "Senior Engineer at Acme" / "Acme is hiring a Senior Engineer".
    const atMatch = /\bat\s+([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,3})/.exec(text);
    const hiringMatch = /\b([A-Z][\w&.'-]*(?:\s+[A-Z][\w&.'-]*){0,3})\s+is\s+(?:hiring|looking|seeking)/.exec(
      text
    );
    companyName = (hiringMatch?.[1] ?? atMatch?.[1] ?? '').trim();
  }

  return {
    jobTitle,
    companyName: companyName.slice(0, 255),
    salaryRange: (SALARY_PATTERN.exec(text)?.[0] ?? '').replace(/\s{2,}/g, ' ').trim().slice(0, 100),
    skills: extractSkills(text).slice(0, 25),
    source: 'heuristic',
  };
}

const modelPostingSchema = z.object({
  jobTitle: z.string().default(''),
  companyName: z.string().default(''),
  salaryRange: z.string().default(''),
  skills: z.array(z.string()).default([]),
});

export async function parseJobPosting(text: string): Promise<ParsedPosting> {
  const fallback = heuristicParse(text);
  if (!isModelConfigured()) return fallback;

  const raw = await requestJson({
    context: 'job-posting-parse',
    temperature: 0.1,
    maxTokens: 1000,
    system:
      'You extract structured fields from job postings. You only report what the posting ' +
      'actually says — if a field is absent, you return an empty string rather than ' +
      'guessing. Respond with a single valid JSON object and nothing else.',
    prompt: `Extract the following from this job posting.

${truncate(text, MAX_POSTING_CHARS)}

Respond with JSON of exactly this shape:
{
  "jobTitle": string,
  "companyName": string,
  "salaryRange": string,
  "skills": string[]
}

"skills" should list at most 25 concrete technologies, tools and competencies the posting
asks for, lowercase, most important first. Omit soft filler like "team player".`,
  });

  if (raw === null) return fallback;

  const parsed = modelPostingSchema.safeParse(raw);
  if (!parsed.success) return fallback;

  const skills = parsed.data.skills
    .map((skill) => skill.trim().toLowerCase().slice(0, 100))
    .filter(Boolean)
    .slice(0, 25);

  return {
    // Each field falls back independently: a response that found the title but not the
    // company should not throw away the title. Note the explicit length check on `skills` —
    // an empty array is truthy, so `||` would silently keep it over the fallback.
    jobTitle: cleanTitle(parsed.data.jobTitle) || fallback.jobTitle,
    companyName: parsed.data.companyName.trim().slice(0, 255) || fallback.companyName,
    salaryRange: parsed.data.salaryRange.trim().slice(0, 100) || fallback.salaryRange,
    skills: skills.length > 0 ? skills : fallback.skills,
    source: 'model',
  };
}

/**
 * Parses a posting and creates the application in one step.
 *
 * The posting text and the extracted skills are stored on the application so the keyword gap
 * view and the cover letter generator can use them later without asking the user to paste
 * the same text again.
 */
export async function createApplicationFromPosting(
  userId: string,
  input: ParseJobPostingInput
) {
  const parsed = await parseJobPosting(input.text);

  // A posting with no recognisable title is almost always a bad paste — a cookie banner, or
  // a page that failed to load. Better to say so than to create "Untitled" in the pipeline.
  if (!parsed.jobTitle) {
    throw new AppError(
      'VALIDATION_FAILED',
      'Could not find a job title in that text. Check the paste, or add the role manually.'
    );
  }

  const application = await createApplication(userId, {
    jobTitle: parsed.jobTitle,
    companyName: parsed.companyName || 'Unknown company',
    stage: input.stage,
    jobUrl: input.jobUrl || '',
    salaryRange: parsed.salaryRange,
    targetDate: '',
    referralInfo: '',
  });

  await db
    .update(applications)
    .set({
      jobDescription: input.text,
      extractedSkills: parsed.skills,
      updatedAt: new Date(),
    })
    .where(and(eq(applications.id, application.id), eq(applications.userId, userId)));

  return { application, parsed };
}

// ----- Keyword gap -----

export interface KeywordGap {
  jobTitle: string;
  companyName: string;
  /** Requirements found in the posting that also appear in the resume. */
  matched: string[];
  /** Requirements the resume never mentions. */
  missing: string[];
  /** Share of the posting's requirements the resume covers, 0-100. */
  coverage: number;
  resumeTitle: string | null;
}

/**
 * Compares a stored posting against a resume, term by term.
 *
 * Coverage is the share of the *posting's* requirements the resume mentions, not a rating of
 * the resume — a short posting with three requirements is easy to fully cover and that means
 * very little, which is why the UI shows the matched and missing lists rather than leading
 * with the number.
 */
export async function getKeywordGap(
  userId: string,
  applicationId: string,
  resumeId?: string
): Promise<KeywordGap> {
  const [application] = await db
    .select({
      jobTitle: applications.jobTitle,
      jobDescription: applications.jobDescription,
      extractedSkills: applications.extractedSkills,
      companyName: companies.name,
    })
    .from(applications)
    .innerJoin(companies, eq(applications.companyId, companies.id))
    .where(and(eq(applications.id, applicationId), eq(applications.userId, userId)))
    .limit(1);

  if (!application) throw new AppError('NOT_FOUND', 'Job application not found');

  // Named resume, else the active one, else the most recently updated.
  const [resume] = await db
    .select({ title: resumes.title, content: resumes.content })
    .from(resumes)
    .where(
      resumeId
        ? and(eq(resumes.id, resumeId), eq(resumes.userId, userId))
        : eq(resumes.userId, userId)
    )
    // Descending on both: `true` sorts above `false`, and the newest edit wins the tie.
    .orderBy(desc(resumes.isActive), desc(resumes.updatedAt))
    .limit(1);

  const requirements =
    application.extractedSkills && application.extractedSkills.length > 0
      ? application.extractedSkills
      : extractSkills(application.jobDescription ?? '', JOB_POSTING_SKILLS);

  const resumeSkills = new Set(extractSkills(resume?.content ?? '', JOB_POSTING_SKILLS));
  const resumeText = (resume?.content ?? '').toLowerCase();

  // A requirement counts as matched if the vocabulary scan found it, or — for model-supplied
  // terms that are not in the vocabulary at all — if the phrase appears verbatim.
  const matched = requirements.filter(
    (skill) => resumeSkills.has(skill) || resumeText.includes(skill.toLowerCase())
  );
  const missing = requirements.filter((skill) => !matched.includes(skill));

  return {
    jobTitle: application.jobTitle,
    companyName: application.companyName,
    matched,
    missing,
    coverage:
      requirements.length === 0 ? 0 : Math.round((matched.length / requirements.length) * 100),
    resumeTitle: resume?.title ?? null,
  };
}
