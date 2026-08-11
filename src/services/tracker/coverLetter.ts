import { z } from 'zod';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db';
import { applications, companies, coverLetters, resumes } from '../../db/schema';
import { requestText, isModelConfigured, truncate } from '../ai/client';
import { AppError } from '../../lib/errors';
import { parseResumeData } from '../resume/data';
import { resumeDataToPlainText } from '../resume/render';
import { extractSkills } from './skills';

/**
 * Drafts a cover letter for a specific application from a specific resume.
 *
 * Letters are stored rather than streamed and forgotten, because the useful version of this
 * feature is "what did I tell them?" three weeks later when the recruiter calls back.
 */

const MAX_RESUME_CHARS = 8_000;
const MAX_POSTING_CHARS = 6_000;

export const TONES = ['professional', 'warm', 'direct'] as const;
export type Tone = (typeof TONES)[number];

export const createCoverLetterSchema = z.object({
  applicationId: z.uuid('Invalid application ID'),
  /** Defaults to the active resume when omitted. */
  resumeId: z.uuid('Invalid resume ID').optional(),
  tone: z.enum(TONES).default('professional'),
});

export type CreateCoverLetterInput = z.infer<typeof createCoverLetterSchema>;

const TONE_GUIDANCE: Record<Tone, string> = {
  professional: 'Measured and businesslike. No exclamation marks, no superlatives.',
  warm: 'Personable and human, still professional. Show genuine interest in the work.',
  direct: 'Short and blunt. Lead with the strongest evidence and cut every hedge.',
};

/**
 * Composes a letter without a model.
 *
 * Built from real inputs — the overlapping skills between the resume and the posting, the
 * actual job title and company — with square-bracket prompts wherever a human has to add
 * something only they know. It is a strong first draft to edit, and it never claims anything
 * the resume did not already say.
 */
export function templateLetter(params: {
  candidateName: string;
  jobTitle: string;
  companyName: string;
  overlappingSkills: string[];
  tone: Tone;
}): string {
  const { candidateName, jobTitle, companyName, overlappingSkills, tone } = params;

  const skillSentence =
    overlappingSkills.length > 0
      ? `My background lines up closely with what you are asking for, particularly ${overlappingSkills
          .slice(0, 5)
          .join(', ')}.`
      : 'My background lines up closely with what the role calls for — [name the two or three requirements you match most strongly].';

  const opener =
    tone === 'direct'
      ? `I am applying for the ${jobTitle} role at ${companyName}.`
      : tone === 'warm'
        ? `I was glad to see the ${jobTitle} opening at ${companyName} — it is the kind of work I have been looking for.`
        : `I am writing to apply for the ${jobTitle} position at ${companyName}.`;

  return `Dear ${companyName} hiring team,

${opener} ${skillSentence}

In my most recent role I [describe the single most relevant thing you built or led, and the
measurable result — this is the paragraph that decides whether they read on].

What draws me to ${companyName} specifically is [name something concrete: a product decision,
a technical problem they have written about, something a person there said]. Generic praise
is obvious, so replace this sentence with something only someone who looked would write.

I would welcome the chance to talk it through.

Best regards,
${candidateName || '[Your name]'}`;
}

/**
 * Generates and stores a cover letter.
 *
 * Every lookup is scoped by `userId`, so a caller cannot draft a letter from someone else's
 * resume or against someone else's application.
 */
export async function createCoverLetter(userId: string, input: CreateCoverLetterInput) {
  const [application] = await db
    .select({
      id: applications.id,
      jobTitle: applications.jobTitle,
      jobDescription: applications.jobDescription,
      extractedSkills: applications.extractedSkills,
      companyName: companies.name,
    })
    .from(applications)
    .innerJoin(companies, eq(applications.companyId, companies.id))
    .where(and(eq(applications.id, input.applicationId), eq(applications.userId, userId)))
    .limit(1);

  if (!application) throw new AppError('NOT_FOUND', 'Job application not found');

  const [resume] = await db
    .select({
      id: resumes.id,
      title: resumes.title,
      content: resumes.content,
      data: resumes.data,
    })
    .from(resumes)
    .where(
      input.resumeId
        ? and(eq(resumes.id, input.resumeId), eq(resumes.userId, userId))
        : eq(resumes.userId, userId)
    )
    // Active first, then most recently touched, so the default is the resume they are using.
    .orderBy(desc(resumes.isActive), desc(resumes.updatedAt))
    .limit(1);

  if (!resume) {
    throw new AppError(
      'VALIDATION_FAILED',
      'Create a resume first — a cover letter is drawn from it.'
    );
  }

  const structured = parseResumeData(resume.data);
  // Markdown syntax is noise in a prompt; the structured form flattens to cleaner prose.
  const resumeText = structured ? resumeDataToPlainText(structured) : resume.content;
  const candidateName = structured?.basics.fullName ?? '';

  const requirements =
    application.extractedSkills && application.extractedSkills.length > 0
      ? application.extractedSkills
      : extractSkills(application.jobDescription ?? '');
  const resumeSkills = new Set(extractSkills(resumeText));
  const overlappingSkills = requirements.filter((skill) => resumeSkills.has(skill));

  const content = await draftLetter({
    tone: input.tone,
    jobTitle: application.jobTitle,
    companyName: application.companyName,
    jobDescription: application.jobDescription ?? '',
    resumeText,
    candidateName,
    overlappingSkills,
  });

  const [record] = await db
    .insert(coverLetters)
    .values({
      userId,
      applicationId: input.applicationId,
      resumeId: resume.id,
      tone: input.tone,
      content,
    })
    .returning();

  return record;
}

async function draftLetter(params: {
  tone: Tone;
  jobTitle: string;
  companyName: string;
  jobDescription: string;
  resumeText: string;
  candidateName: string;
  overlappingSkills: string[];
}): Promise<string> {
  const fallback = templateLetter({
    candidateName: params.candidateName,
    jobTitle: params.jobTitle,
    companyName: params.companyName,
    overlappingSkills: params.overlappingSkills,
    tone: params.tone,
  });

  if (!isModelConfigured()) return fallback;

  const text = await requestText({
    context: 'cover-letter',
    temperature: 0.6,
    maxTokens: 1200,
    system:
      'You write cover letters that hiring managers actually finish reading: four short ' +
      'paragraphs, specific, no throat-clearing. You draw only on the candidate resume you ' +
      'are given — you never invent an employer, a metric or a qualification. Where the ' +
      'letter needs something only the candidate knows, leave a short instruction in square ' +
      'brackets. Return the letter body only, with no subject line and no commentary.',
    prompt: `Role: ${params.jobTitle}
Company: ${params.companyName}
Tone: ${TONE_GUIDANCE[params.tone]}

Candidate resume:
${truncate(params.resumeText, MAX_RESUME_CHARS)}

${
  params.jobDescription
    ? `Job posting:\n${truncate(params.jobDescription, MAX_POSTING_CHARS)}`
    : 'No job posting was provided — work from the role title and the resume.'
}`,
  });

  return text ?? fallback;
}

/** Lists a user's letters, newest first, optionally narrowed to one application. */
export async function listCoverLetters(userId: string, applicationId?: string) {
  const conditions = [eq(coverLetters.userId, userId)];
  if (applicationId) conditions.push(eq(coverLetters.applicationId, applicationId));

  return db
    .select({
      id: coverLetters.id,
      applicationId: coverLetters.applicationId,
      resumeId: coverLetters.resumeId,
      tone: coverLetters.tone,
      content: coverLetters.content,
      createdAt: coverLetters.createdAt,
      jobTitle: applications.jobTitle,
      companyName: companies.name,
    })
    .from(coverLetters)
    .innerJoin(applications, eq(coverLetters.applicationId, applications.id))
    .innerJoin(companies, eq(applications.companyId, companies.id))
    .where(and(...conditions))
    .orderBy(desc(coverLetters.createdAt));
}

/** Deletes a letter. Returns false when it does not exist or belongs to someone else. */
export async function deleteCoverLetter(userId: string, id: string): Promise<boolean> {
  const deleted = await db
    .delete(coverLetters)
    .where(and(eq(coverLetters.id, id), eq(coverLetters.userId, userId)))
    .returning({ id: coverLetters.id });

  return deleted.length > 0;
}
