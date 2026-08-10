import { db } from '../../db';
import { aiAnalyses, resumes, applications, companies } from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { z } from 'zod';
import { env } from '../../config/env';
import { AppError } from '../../lib/errors';

// ----- Zod Schemas -----
export const createAnalysisSchema = z.object({
  resumeId: z.uuid('Invalid resume ID'),
  applicationId: z.uuid('Invalid application ID'),
});

export type CreateAnalysisInput = z.infer<typeof createAnalysisSchema>;

export interface AnalysisResult {
  matchScore: number;
  missingKeywords: string[];
  suggestions: string;
}

/** `missing_keywords` is a varchar(100)[] column; anything longer would fail the insert. */
const MAX_KEYWORD_LENGTH = 100;
const MAX_KEYWORDS = 10;
/** Ceiling on resume text sent to the model, to bound token cost on pathological inputs. */
const MAX_RESUME_CHARS = 20_000;
const OPENAI_TIMEOUT_MS = 30_000;

/**
 * Normalises whatever the model returned into a shape the database will accept.
 * Models drift, so nothing here trusts the response structure.
 */
export function normalizeAnalysis(raw: unknown, fallback: AnalysisResult): AnalysisResult {
  if (typeof raw !== 'object' || raw === null) return fallback;
  const candidate = raw as Record<string, unknown>;

  const score = Number(candidate.matchScore);
  const keywords = Array.isArray(candidate.missingKeywords) ? candidate.missingKeywords : [];

  return {
    matchScore: Number.isFinite(score)
      ? Math.round(Math.min(100, Math.max(0, score)))
      : fallback.matchScore,
    missingKeywords: keywords
      .filter((keyword): keyword is string | number => ['string', 'number'].includes(typeof keyword))
      .map((keyword) => String(keyword).trim().slice(0, MAX_KEYWORD_LENGTH))
      .filter(Boolean)
      .slice(0, MAX_KEYWORDS),
    suggestions:
      typeof candidate.suggestions === 'string' && candidate.suggestions.trim()
        ? candidate.suggestions
        : fallback.suggestions,
  };
}

/** Skills the heuristic analyser scans for when no model is configured. */
const TRACKED_SKILLS = [
  'react', 'next.js', 'typescript', 'javascript', 'node.js', 'postgresql', 'sql', 'aws',
  'docker', 'kubernetes', 'python', 'ci/cd', 'agile', 'testing', 'rest api', 'graphql',
  'system design', 'scalability', 'git', 'redis',
];

const QUANTIFIED_IMPACT = /\b\d+(\.\d+)?\s?(%|x\b|percent|users|customers|requests|ms\b|seconds|hours|k\b|m\b|million|billion)/i;
const ACTION_VERBS = /\b(built|led|shipped|designed|reduced|increased|improved|migrated|architected|automated|launched|owned|scaled)\b/i;

/**
 * Deterministic ATS-style analyser used when no model API key is configured, and as the
 * floor for a malformed model response.
 *
 * It is intentionally transparent rather than clever: it scores keyword coverage against a
 * tracked skill list and checks two things recruiters consistently look for — quantified
 * impact and strong action verbs — so the score is explainable and the suggestions are
 * actionable. It is a heuristic, not a real ATS simulation.
 */
export function heuristicAnalysis(
  resumeTitle: string,
  resumeContent: string,
  jobTitle: string,
  companyName: string
): AnalysisResult {
  const text = `${resumeTitle} ${resumeContent}`.toLowerCase();

  const present = TRACKED_SKILLS.filter((skill) => text.includes(skill));
  const missing = TRACKED_SKILLS.filter((skill) => !text.includes(skill));

  const coverage = present.length / TRACKED_SKILLS.length;
  const hasMetrics = QUANTIFIED_IMPACT.test(resumeContent);
  const hasActionVerbs = ACTION_VERBS.test(resumeContent);
  const mentionsRole = text.includes(jobTitle.toLowerCase());

  // 50 points of keyword coverage plus explicit credit for the qualitative signals.
  const matchScore = Math.round(
    Math.min(
      95,
      Math.max(
        40,
        40 + coverage * 50 + (hasMetrics ? 8 : 0) + (hasActionVerbs ? 5 : 0) + (mentionsRole ? 5 : 0)
      )
    )
  );

  const missingKeywords = missing.slice(0, 5);

  const improvements = [
    missingKeywords.length > 0 &&
      `**Close keyword gaps.** This resume does not mention ${missingKeywords
        .map((keyword) => `\`${keyword}\``)
        .join(', ')}. Add the ones you have genuinely worked with to your experience bullets — ATS filters match on exact terms.`,
    !hasMetrics &&
      '**Quantify your impact.** No numeric results were detected. Convert at least three bullets to the XYZ form: *"Accomplished [X] as measured by [Y], by doing [Z]"* — for example "cut p95 latency 40% by adding a Redis read-through cache".',
    !hasActionVerbs &&
      '**Lead with strong verbs.** Start bullets with *built, led, shipped, reduced, migrated* rather than "responsible for" or "helped with".',
    !mentionsRole &&
      `**Mirror the target title.** The phrase "${jobTitle}" does not appear anywhere in this resume. Work it into your summary so keyword-matching filters score it higher.`,
    '**Keep it scannable.** One page for under ten years of experience, consistent tense, and no tables or multi-column layouts — most parsers mangle them.',
  ].filter((item): item is string => Boolean(item));

  const suggestions = `### Tailoring **${resumeTitle}** for ${jobTitle} at ${companyName}

**Match score: ${matchScore}/100** — based on ${present.length} of ${TRACKED_SKILLS.length} tracked skills detected${hasMetrics ? ', quantified impact present' : ''}${hasActionVerbs ? ', strong action verbs present' : ''}.

${improvements.map((item, index) => `${index + 1}. ${item}`).join('\n\n')}

> Generated by the built-in heuristic analyser. Configure \`OPENAI_API_KEY\` for a model-backed review.`;

  return { matchScore, missingKeywords, suggestions };
}

/**
 * Asks the configured model to grade the resume against the job, falling back to
 * {@link heuristicAnalysis} whenever the key is absent, the call fails, or the response
 * cannot be parsed. The endpoint therefore always returns a usable analysis.
 */
async function analyzeResume(
  resumeTitle: string,
  resumeContent: string,
  jobTitle: string,
  companyName: string
): Promise<AnalysisResult> {
  const fallback = heuristicAnalysis(resumeTitle, resumeContent, jobTitle, companyName);
  const apiKey = env.OPENAI_API_KEY;
  if (!apiKey) return fallback;

  const prompt = `Analyze this candidate resume against the job below.

Resume title: ${resumeTitle}
Resume content (Markdown):
${resumeContent.slice(0, MAX_RESUME_CHARS)}

Job title: ${jobTitle}
Company: ${companyName}

Respond with a JSON object containing exactly these keys:
- matchScore: number between 0 and 100
- missingKeywords: array of at most ${MAX_KEYWORDS} important skills/keywords absent from the resume, each under ${MAX_KEYWORD_LENGTH} characters
- suggestions: markdown string with specific, actionable tailoring advice`;

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        max_tokens: 2000,
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You are an expert ATS resume optimizer. Respond with a single valid JSON object and nothing else.',
          },
          { role: 'user', content: prompt },
        ],
      }),
      // Without a timeout a stalled upstream would hold the request open indefinitely.
      signal: AbortSignal.timeout(OPENAI_TIMEOUT_MS),
    });

    if (!res.ok) {
      console.error('Resume analysis provider returned %d', res.status);
      return fallback;
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string') return fallback;

    return normalizeAnalysis(JSON.parse(content), fallback);
  } catch (error) {
    console.error('Resume analysis provider call failed, using heuristic fallback:', error);
    return fallback;
  }
}

/**
 * Runs an analysis and stores it. Both lookups are scoped to `userId`, so a caller can only
 * analyse resumes and applications they own.
 */
export async function runAnalysis(userId: string, input: CreateAnalysisInput) {
  const [resume] = await db
    .select()
    .from(resumes)
    .where(and(eq(resumes.id, input.resumeId), eq(resumes.userId, userId)))
    .limit(1);

  if (!resume) throw new AppError('NOT_FOUND', 'Resume not found');

  const [app] = await db
    .select({
      id: applications.id,
      jobTitle: applications.jobTitle,
      companyName: companies.name,
    })
    .from(applications)
    .innerJoin(companies, eq(applications.companyId, companies.id))
    .where(and(eq(applications.id, input.applicationId), eq(applications.userId, userId)))
    .limit(1);

  if (!app) throw new AppError('NOT_FOUND', 'Job application not found');

  const result = await analyzeResume(resume.title, resume.content, app.jobTitle, app.companyName);

  const [record] = await db
    .insert(aiAnalyses)
    .values({
      userId,
      resumeId: input.resumeId,
      applicationId: input.applicationId,
      matchScore: result.matchScore,
      missingKeywords: result.missingKeywords,
      suggestions: result.suggestions,
    })
    .returning();

  return record;
}

/**
 * Lists analysis history for a user, optionally narrowed to a single application.
 */
export async function listAnalyses(userId: string, applicationId?: string) {
  const conditions = [eq(aiAnalyses.userId, userId)];
  if (applicationId) {
    conditions.push(eq(aiAnalyses.applicationId, applicationId));
  }

  return db
    .select({
      id: aiAnalyses.id,
      resumeId: aiAnalyses.resumeId,
      applicationId: aiAnalyses.applicationId,
      matchScore: aiAnalyses.matchScore,
      missingKeywords: aiAnalyses.missingKeywords,
      suggestions: aiAnalyses.suggestions,
      createdAt: aiAnalyses.createdAt,
      resumeTitle: resumes.title,
    })
    .from(aiAnalyses)
    .innerJoin(resumes, eq(aiAnalyses.resumeId, resumes.id))
    .where(and(...conditions))
    .orderBy(desc(aiAnalyses.createdAt));
}
