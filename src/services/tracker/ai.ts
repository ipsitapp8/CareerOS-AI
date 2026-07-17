import { db } from '../../db';
import { aiAnalyses, resumes, applications, companies } from '../../db/schema';
import { eq, and } from 'drizzle-orm';
import { z } from 'zod';
import { env } from '../../config/env';

// ----- Zod Schemas -----
export const createAnalysisSchema = z.object({
  resumeId: z.string().uuid('Invalid resume ID'),
  applicationId: z.string().uuid('Invalid application ID'),
});

export type CreateAnalysisInput = z.infer<typeof createAnalysisSchema>;

export interface AnalysisResult {
  matchScore: number;
  missingKeywords: string[];
  suggestions: string;
}

/**
 * Calls OpenAI API to analyze the resume against the job details.
 * Falls back to a deterministic keyword-based mock analyzer if the API key is not configured.
 */
async function analyzeWithOpenAI(
  resumeTitle: string,
  resumeContent: string,
  jobTitle: string,
  companyName: string
): Promise<AnalysisResult> {
  const apiKey = env.OPENAI_API_KEY || process.env.OPENAI_API_KEY;

  const prompt = `You are an expert ATS (Applicant Tracking System) optimizer. Analyze the following candidate Resume against the Job Application details.

Resume Title: ${resumeTitle}
Resume Content (Markdown):
${resumeContent}

Job Title: ${jobTitle}
Company: ${companyName}

Provide a match rating and analysis. You MUST respond with a JSON object containing precisely these three keys:
- matchScore (a number between 0 and 100)
- missingKeywords (an array of important keywords/skills missing from the resume, maximum 10 items)
- suggestions (detailed suggestions in markdown formatting on how to tailor the resume for this job)

Response must be valid raw JSON only. Do not wrap in markdown blocks, do not explain.`;

  if (apiKey) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          max_tokens: 2000,
          temperature: 0.4,
          messages: [
            { role: 'system', content: 'You are an expert ATS resume optimizer. Respond with valid JSON only.' },
            { role: 'user', content: prompt },
          ],
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content || '';
        // Extract JSON from response
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          return {
            matchScore: typeof parsed.matchScore === 'number' ? parsed.matchScore : 70,
            missingKeywords: Array.isArray(parsed.missingKeywords) ? parsed.missingKeywords.map(String) : [],
            suggestions: typeof parsed.suggestions === 'string' ? parsed.suggestions : 'Try tailoring your skills to match the job listing.',
          };
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        console.error('OpenAI API returned error:', errData);
      }
    } catch (err) {
      console.error('OpenAI API call failed, using fallback:', err);
    }
  }

  // --- Fallback Mock ATS Matcher ---
  // A reasonable keyword check to make the demo feel fully interactive
  const textToScan = `${resumeTitle} ${resumeContent}`.toLowerCase();
  const searchTerms = [
    'react', 'next.js', 'typescript', 'node.js', 'postgresql', 'aws', 'docker', 'kubernetes',
    'python', 'drizzle', 'ci/cd', 'agile', 'jest', 'playwright', 'testing', 'tailwindcss',
    'rest api', 'graphql', 'system design', 'scalability'
  ];

  const foundTerms = searchTerms.filter((term) => textToScan.includes(term));
  const missingTerms = searchTerms.filter((term) => !textToScan.includes(term));

  // Determine a match score between 55 and 95 depending on matching terms
  const matchedCount = foundTerms.length;
  const matchScore = Math.min(95, Math.max(55, 60 + matchedCount * 4));

  // Limit missing keywords to 5
  const missingKeywords = missingTerms.slice(0, 5);

  const suggestions = `### Suggestions for ${jobTitle} at ${companyName}
  
Based on an automated ATS comparison of your resume draft **"${resumeTitle}"** against this application, here are actionable suggestions:

1. **Highlight Missing Core Skills**:
   You appear to be missing references to key technologies: ${missingKeywords.map(k => `\`${k}\``).join(', ')}. Try to integrate these into your experience descriptions if you have worked with them.
   
2. **Action-Oriented Bullet Points**:
   Ensure each bullet point under your experience follows the **XYZ formula** (e.g., *"Accomplished [X] as measured by [Y], by doing [Z]"*).
   
3. **Keyword Optimization**:
   Add **"${jobTitle}"** keywords directly into your Professional Summary to score higher in initial ATS filters.
`;

  return {
    matchScore,
    missingKeywords,
    suggestions,
  };
}

/**
 * Performs analysis and stores in DB.
 */
export async function runAnalysis(userId: string, input: CreateAnalysisInput) {
  // 1. Verify and fetch resume
  const [resume] = await db
    .select()
    .from(resumes)
    .where(and(eq(resumes.id, input.resumeId), eq(resumes.userId, userId)))
    .limit(1);

  if (!resume) return { error: 'Resume not found' };

  // 2. Verify and fetch application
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

  if (!app) return { error: 'Job application not found' };

  // 3. Call OpenAI or Fallback
  const result = await analyzeWithOpenAI(
    resume.title,
    resume.content,
    app.jobTitle,
    app.companyName
  );

  // 4. Save to DB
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

  return { analysis: record };
}

/**
 * Lists analysis history for a given application or user.
 */
export async function listAnalyses(userId: string, applicationId?: string) {
  const baseConditions = [eq(aiAnalyses.userId, userId)];
  if (applicationId) {
    baseConditions.push(eq(aiAnalyses.applicationId, applicationId));
  }

  return db
    .select({
      id: aiAnalyses.id,
      matchScore: aiAnalyses.matchScore,
      missingKeywords: aiAnalyses.missingKeywords,
      suggestions: aiAnalyses.suggestions,
      createdAt: aiAnalyses.createdAt,
      resumeTitle: resumes.title,
    })
    .from(aiAnalyses)
    .innerJoin(resumes, eq(aiAnalyses.resumeId, resumes.id))
    .where(and(...baseConditions))
    .orderBy(aiAnalyses.createdAt);
}
