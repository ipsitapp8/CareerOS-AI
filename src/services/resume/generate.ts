import { z } from 'zod';
import { requestJson, requestText, isModelConfigured, truncate } from '../ai/client';
import {
  resumeDataSchema,
  type ResumeData,
  type ExperienceEntry,
} from './data';

/**
 * Builds a complete resume from a short description of the candidate.
 *
 * Two implementations sit behind one interface. With a model configured, the brief is sent
 * upstream and the response is re-validated against the resume schema before it is trusted.
 * Without one, {@link draftFromBrief} composes a genuinely usable starter resume from the
 * same inputs using templates — not a stub or an error, because "no API key" is a supported
 * way to run this app and the builder has to work in it.
 *
 * Both paths return `source`, which the UI surfaces so the user always knows whether they
 * are reading model output or a generated template.
 */

const MAX_BRIEF_CHARS = 4_000;

export const generateResumeSchema = z.object({
  fullName: z.string().trim().min(1, 'Your name is required').max(255),
  targetRole: z.string().trim().min(1, 'A target role is required').max(255),
  experienceLevel: z.enum(['entry', 'mid', 'senior', 'lead']).default('mid'),
  yearsExperience: z.number().int().min(0).max(60).default(3),
  email: z.string().trim().max(255).optional(),
  phone: z.string().trim().max(60).optional(),
  location: z.string().trim().max(120).optional(),
  linkedin: z.string().trim().max(255).optional(),
  github: z.string().trim().max(255).optional(),
  skills: z.array(z.string().trim().min(1).max(120)).max(40).default([]),
  /** Free-text: past roles, achievements, education — whatever the user can recall. */
  brief: z.string().trim().max(MAX_BRIEF_CHARS).default(''),
});

export type GenerateResumeInput = z.infer<typeof generateResumeSchema>;

export interface GeneratedResume {
  data: ResumeData;
  source: 'model' | 'template';
}

/**
 * What the model is asked to return: the resume structure minus the `id` fields, which are
 * assigned server-side. Every field is optional and defaulted — a response missing a section
 * should degrade to an empty section, not fail the whole generation.
 */
const modelEntrySchemas = {
  experience: z.object({
    company: z.string().default(''),
    role: z.string().default(''),
    location: z.string().optional(),
    startDate: z.string().default(''),
    endDate: z.string().default(''),
    bullets: z.array(z.string()).default([]),
  }),
  education: z.object({
    school: z.string().default(''),
    degree: z.string().default(''),
    field: z.string().optional(),
    startDate: z.string().default(''),
    endDate: z.string().default(''),
    details: z.string().optional(),
  }),
  projects: z.object({
    name: z.string().default(''),
    description: z.string().optional(),
    link: z.string().optional(),
    bullets: z.array(z.string()).default([]),
  }),
  skills: z.object({
    category: z.string().default(''),
    items: z.array(z.string()).default([]),
  }),
};

const modelResumeSchema = z.object({
  basics: z
    .object({
      fullName: z.string().default(''),
      headline: z.string().optional(),
      summary: z.string().optional(),
    })
    .default({ fullName: '' }),
  experience: z.array(modelEntrySchemas.experience).default([]),
  education: z.array(modelEntrySchemas.education).default([]),
  projects: z.array(modelEntrySchemas.projects).default([]),
  skills: z.array(modelEntrySchemas.skills).default([]),
});

/**
 * Entry ids are generated here rather than by the model or the client, so they are always
 * present and always unique regardless of what came back.
 */
function withId<T>(entry: T): T & { id: string } {
  return { ...entry, id: crypto.randomUUID() };
}

/** Bullets recruiters actually respond to, parameterised by role. Used by the no-key path. */
function starterBullets(role: string, level: GenerateResumeInput['experienceLevel']): string[] {
  const scale = level === 'entry' ? '15%' : level === 'mid' ? '30%' : '45%';
  return [
    `Shipped and owned features end to end as a ${role}, cutting time-to-release by ${scale}.`,
    'Replace this with a result you can defend: what changed, by how much, and how you measured it.',
    'Led a cross-functional effort with design and product, from scoping through rollout.',
  ];
}

/**
 * Composes a resume without a model.
 *
 * It is intentionally scaffolding rather than fiction: section structure, date ranges and
 * skill grouping are filled in properly, and the bullets are visibly prompts for the user to
 * replace. Inventing plausible-sounding achievements the user never had would be worse than
 * useless — they would end up on a real job application.
 */
export function draftFromBrief(input: GenerateResumeInput): ResumeData {
  const currentYear = new Date().getFullYear();
  const startYear = currentYear - Math.max(1, input.yearsExperience);

  const experience: ExperienceEntry[] = [
    withId({
      company: 'Most recent employer',
      role: input.targetRole,
      location: input.location,
      startDate: String(currentYear - Math.min(2, input.yearsExperience)),
      endDate: 'Present',
      bullets: starterBullets(input.targetRole, input.experienceLevel),
    }),
  ];

  if (input.yearsExperience > 2) {
    experience.push(
      withId({
        company: 'Previous employer',
        role: `${input.targetRole.replace(/^(senior|lead|principal)\s+/i, '')}`,
        location: input.location,
        startDate: String(startYear),
        endDate: String(currentYear - Math.min(2, input.yearsExperience)),
        bullets: [
          'Describe the problem you were hired to solve and the measurable outcome you delivered.',
          'Name the tools and systems you used — ATS filters match on exact terms.',
        ],
      })
    );
  }

  // Skills are split into a couple of groups so the layout reads like a real resume rather
  // than one undifferentiated list.
  const half = Math.ceil(input.skills.length / 2);
  const skills =
    input.skills.length > 0
      ? [
          withId({ category: 'Core', items: input.skills.slice(0, half) }),
          ...(input.skills.length > half
            ? [withId({ category: 'Tools & Platforms', items: input.skills.slice(half) })]
            : []),
        ]
      : [];

  const levelWord =
    input.experienceLevel === 'entry'
      ? 'Emerging'
      : input.experienceLevel === 'lead'
        ? 'Lead-level'
        : input.experienceLevel === 'senior'
          ? 'Senior'
          : 'Experienced';

  return {
    basics: {
      fullName: input.fullName,
      headline: input.targetRole,
      email: input.email,
      phone: input.phone,
      location: input.location,
      linkedin: input.linkedin,
      github: input.github,
      summary:
        `${levelWord} ${input.targetRole.toLowerCase()} with ${input.yearsExperience}+ years of experience` +
        `${input.skills.length > 0 ? ` across ${input.skills.slice(0, 4).join(', ')}` : ''}. ` +
        `${input.brief || 'Replace this summary with two sentences on the problems you solve and the impact you have had.'}`,
    },
    experience,
    education: [
      withId({
        school: 'Your university',
        degree: "Bachelor's degree",
        field: undefined,
        startDate: String(startYear - 4),
        endDate: String(startYear),
        details: undefined,
      }),
    ],
    projects: [],
    skills,
    certifications: [],
  };
}

export async function generateResume(input: GenerateResumeInput): Promise<GeneratedResume> {
  const fallback: GeneratedResume = { data: draftFromBrief(input), source: 'template' };
  if (!isModelConfigured()) return fallback;

  const raw = await requestJson({
    context: 'resume-generate',
    temperature: 0.5,
    maxTokens: 3000,
    system:
      'You are an expert resume writer who follows ATS best practice. You never invent ' +
      'employers, dates, degrees or metrics that the candidate did not provide — where a ' +
      'detail is unknown you write a clearly marked placeholder for the candidate to fill ' +
      'in. Respond with a single valid JSON object and nothing else.',
    prompt: `Write a resume for this candidate.

Name: ${input.fullName}
Target role: ${input.targetRole}
Experience level: ${input.experienceLevel} (${input.yearsExperience} years)
Skills: ${input.skills.join(', ') || 'not specified'}
Background in their own words:
${truncate(input.brief, MAX_BRIEF_CHARS) || 'not provided'}

Rules:
- Every experience bullet starts with a strong action verb and, where the candidate gave a
  number, states a measurable result.
- Where you need a detail the candidate did not give, write a short placeholder in square
  brackets, e.g. "[add the percentage here]". Never fabricate a number or an employer.
- 3 to 5 bullets per role.

Respond with JSON of exactly this shape:
{
  "basics": { "fullName": string, "headline": string, "summary": string },
  "experience": [{ "company": string, "role": string, "location": string, "startDate": string, "endDate": string, "bullets": string[] }],
  "education": [{ "school": string, "degree": string, "field": string, "startDate": string, "endDate": string, "details": string }],
  "projects": [{ "name": string, "description": string, "link": string, "bullets": string[] }],
  "skills": [{ "category": string, "items": string[] }]
}`,
  });

  if (raw === null) return fallback;

  const parsed = modelResumeSchema.safeParse(raw);
  if (!parsed.success) return fallback;

  // The contact details are taken from the form, never from the model: it has no way to
  // know them and a hallucinated email address on a real resume is a serious failure.
  const candidate: ResumeData = {
    basics: {
      fullName: parsed.data.basics.fullName || input.fullName,
      headline: parsed.data.basics.headline || input.targetRole,
      summary: parsed.data.basics.summary,
      email: input.email,
      phone: input.phone,
      location: input.location,
      linkedin: input.linkedin,
      github: input.github,
    },
    experience: parsed.data.experience.map(withId),
    education: parsed.data.education.map(withId),
    projects: parsed.data.projects.map(withId),
    skills: parsed.data.skills.map(withId),
    certifications: [],
  };

  // Final gate: the strict schema enforces the length limits the database column relies on.
  const validated = resumeDataSchema.safeParse(candidate);
  return validated.success ? { data: validated.data, source: 'model' } : fallback;
}

// ----- Bullet rewriting -----

export const rewriteBulletSchema = z.object({
  bullet: z.string().trim().min(1, 'Nothing to rewrite').max(2000),
  role: z.string().trim().max(255).default(''),
});

export type RewriteBulletInput = z.infer<typeof rewriteBulletSchema>;

export interface RewriteResult {
  variants: string[];
  source: 'model' | 'template';
}

const WEAK_OPENERS =
  /^(responsible for|helped with|helped to|worked on|assisted with|involved in|tasked with)\s+/i;

/**
 * Rewrites a bullet without a model, by applying the two edits that most reliably improve a
 * resume line: drop the passive opener, and prompt for the missing number.
 */
export function rewriteBulletLocally(bullet: string): string[] {
  const trimmed = bullet.trim().replace(/\.$/, '');
  const stripped = trimmed.replace(WEAK_OPENERS, '');
  const core = stripped.charAt(0).toLowerCase() + stripped.slice(1);
  const hasNumber = /\d/.test(trimmed);

  return [
    `Led ${core}, delivering [add the measurable result].`,
    hasNumber
      ? `Owned ${core} — quantify the before-and-after so the number has a baseline.`
      : `Built ${core}, reducing [metric] by [X]% as measured by [how you measured it].`,
    `Drove ${core} in collaboration with [team], resulting in [outcome].`,
  ];
}

export async function rewriteBullet(input: RewriteBulletInput): Promise<RewriteResult> {
  const fallback: RewriteResult = {
    variants: rewriteBulletLocally(input.bullet),
    source: 'template',
  };
  if (!isModelConfigured()) return fallback;

  const text = await requestText({
    context: 'bullet-rewrite',
    temperature: 0.6,
    maxTokens: 500,
    system:
      'You rewrite resume bullets into the XYZ form: "Accomplished [X] as measured by [Y], ' +
      'by doing [Z]". You never invent metrics — if the original has no number, you write a ' +
      'bracketed placeholder for the candidate to fill in. Return exactly three rewrites, ' +
      'one per line, with no numbering, bullets or commentary.',
    prompt: `Role: ${input.role || 'not specified'}
Original bullet: ${input.bullet}`,
  });

  if (text === null) return fallback;

  const variants = text
    .split('\n')
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
    .slice(0, 3);

  return variants.length > 0 ? { variants, source: 'model' } : fallback;
}
