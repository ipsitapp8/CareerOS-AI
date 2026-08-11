import { z } from 'zod';

/**
 * The structured representation of a resume.
 *
 * A resume is stored twice, deliberately and in one direction only: `resumes.data` holds
 * this structure and is the source of truth for builder-authored resumes, while
 * `resumes.content` holds a Markdown projection regenerated from it on every write (see
 * `render.ts`). Everything downstream — the ATS analyser, the live preview, the existing
 * Markdown editor — keeps reading `content` and needs no knowledge of this shape.
 *
 * Resumes created before the builder existed have `data: null`, which is what
 * `isStructured()` tests for. Those stay Markdown-only until the user converts them.
 */

/** Bounds chosen so a pathological payload can't blow up the jsonb column or a print layout. */
const SHORT = 120;
const MEDIUM = 255;
const LONG = 2000;

const MAX_ITEMS = 20;
const MAX_BULLETS = 12;
const MAX_SKILL_ITEMS = 40;

const shortText = z.string().trim().max(SHORT);
const mediumText = z.string().trim().max(MEDIUM);

/**
 * Free text rather than a date: resumes say "Jan 2022", "2022", "Summer 2021" and
 * "Present" interchangeably, and forcing a real date would lose that and add a timezone
 * problem to a field that is never sorted or compared.
 */
const dateText = z.string().trim().max(40);

/**
 * Optional string field that treats "" as absent, so empty form inputs don't persist blanks.
 *
 * `.optional()` comes last on purpose: applied before the transform it would still produce a
 * required key typed `string | undefined`, forcing every caller to spell out fields the user
 * never filled in.
 */
function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value ? value : undefined))
    .optional();
}

/**
 * A stable client-generated id per entry. The builder reorders and removes list items, and
 * React keys based on array index make an inserted row adopt the previous row's DOM state.
 */
const entryId = z.string().min(1).max(64);

export const experienceEntrySchema = z.object({
  id: entryId,
  company: mediumText,
  role: mediumText,
  location: optionalText(SHORT),
  startDate: dateText,
  endDate: dateText,
  bullets: z.array(z.string().trim().max(LONG)).max(MAX_BULLETS).default([]),
});

export const educationEntrySchema = z.object({
  id: entryId,
  school: mediumText,
  degree: mediumText,
  field: optionalText(MEDIUM),
  startDate: dateText,
  endDate: dateText,
  details: optionalText(LONG),
});

export const projectEntrySchema = z.object({
  id: entryId,
  name: mediumText,
  description: optionalText(LONG),
  link: optionalText(MEDIUM),
  bullets: z.array(z.string().trim().max(LONG)).max(MAX_BULLETS).default([]),
});

export const skillGroupSchema = z.object({
  id: entryId,
  category: shortText,
  items: z.array(z.string().trim().max(SHORT)).max(MAX_SKILL_ITEMS).default([]),
});

export const certificationEntrySchema = z.object({
  id: entryId,
  name: mediumText,
  issuer: optionalText(MEDIUM),
  date: optionalText(40),
});

export const resumeBasicsSchema = z.object({
  fullName: mediumText,
  headline: optionalText(MEDIUM),
  email: optionalText(MEDIUM),
  phone: optionalText(60),
  location: optionalText(SHORT),
  website: optionalText(MEDIUM),
  linkedin: optionalText(MEDIUM),
  github: optionalText(MEDIUM),
  summary: optionalText(LONG),
});

export const resumeDataSchema = z.object({
  basics: resumeBasicsSchema,
  experience: z.array(experienceEntrySchema).max(MAX_ITEMS).default([]),
  education: z.array(educationEntrySchema).max(MAX_ITEMS).default([]),
  projects: z.array(projectEntrySchema).max(MAX_ITEMS).default([]),
  skills: z.array(skillGroupSchema).max(MAX_ITEMS).default([]),
  certifications: z.array(certificationEntrySchema).max(MAX_ITEMS).default([]),
});

export type ExperienceEntry = z.infer<typeof experienceEntrySchema>;
export type EducationEntry = z.infer<typeof educationEntrySchema>;
export type ProjectEntry = z.infer<typeof projectEntrySchema>;
export type SkillGroup = z.infer<typeof skillGroupSchema>;
export type CertificationEntry = z.infer<typeof certificationEntrySchema>;
export type ResumeBasics = z.infer<typeof resumeBasicsSchema>;
export type ResumeData = z.infer<typeof resumeDataSchema>;

/** Templates the public page and print stylesheet know how to render. */
export const RESUME_TEMPLATES = ['classic', 'modern', 'compact'] as const;
export type ResumeTemplate = (typeof RESUME_TEMPLATES)[number];
export const resumeTemplateSchema = z.enum(RESUME_TEMPLATES);

/**
 * Accent colours are rendered into a `style` attribute on the public page, so the value is
 * constrained to a literal hex triple rather than accepting arbitrary CSS. A free-form
 * string here would let a published resume inject declarations into the page.
 */
export const accentColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Accent colour must be a hex value like #4f46e5');

export const DEFAULT_ACCENT_COLOR = '#4f46e5';
export const DEFAULT_TEMPLATE: ResumeTemplate = 'classic';

/** Narrows a jsonb column read, which Drizzle types as `unknown`-ish, to a usable structure. */
export function parseResumeData(value: unknown): ResumeData | null {
  if (value === null || value === undefined) return null;
  const parsed = resumeDataSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** An empty structure, used as the starting point for a new builder resume. */
export function emptyResumeData(fullName = ''): ResumeData {
  return {
    basics: { fullName },
    experience: [],
    education: [],
    projects: [],
    skills: [],
    certifications: [],
  };
}
