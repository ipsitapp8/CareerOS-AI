import { describe, it, expect } from 'vitest';
import { draftFromBrief, rewriteBulletLocally, generateResumeSchema } from './generate';
import { slugifyName, slugSchema } from './publish';
import { resumeDataSchema } from './data';

const BASE = generateResumeSchema.parse({
  fullName: 'Ada Lovelace',
  targetRole: 'Senior Backend Engineer',
  experienceLevel: 'senior',
  yearsExperience: 6,
  skills: ['Go', 'PostgreSQL', 'Kubernetes', 'Redis'],
});

describe('draftFromBrief', () => {
  it('produces a document that satisfies the strict resume schema', () => {
    // The offline path writes straight to the jsonb column, so it has to clear the same
    // validation the model path does.
    expect(resumeDataSchema.safeParse(draftFromBrief(BASE)).success).toBe(true);
  });

  it('carries the contact details through from the form', () => {
    const draft = draftFromBrief(
      generateResumeSchema.parse({
        ...BASE,
        email: 'ada@example.com',
        location: 'London',
      })
    );

    expect(draft.basics.fullName).toBe('Ada Lovelace');
    expect(draft.basics.email).toBe('ada@example.com');
    expect(draft.basics.location).toBe('London');
    expect(draft.basics.headline).toBe('Senior Backend Engineer');
  });

  it('splits skills into more than one group when there are enough of them', () => {
    const draft = draftFromBrief(BASE);

    expect(draft.skills.length).toBe(2);
    expect(draft.skills.flatMap((group) => group.items)).toEqual(BASE.skills);
  });

  it('keeps a short skill list in a single group', () => {
    const draft = draftFromBrief(generateResumeSchema.parse({ ...BASE, skills: ['Go'] }));

    expect(draft.skills).toHaveLength(1);
    expect(draft.skills[0].items).toEqual(['Go']);
  });

  it('emits no skills section when none were given', () => {
    const draft = draftFromBrief(generateResumeSchema.parse({ ...BASE, skills: [] }));
    expect(draft.skills).toEqual([]);
  });

  it('adds a second role only when there is enough history for one', () => {
    const junior = draftFromBrief(
      generateResumeSchema.parse({ ...BASE, yearsExperience: 1, experienceLevel: 'entry' })
    );
    const senior = draftFromBrief(BASE);

    expect(junior.experience).toHaveLength(1);
    expect(senior.experience).toHaveLength(2);
  });

  it('marks invented content as a placeholder rather than asserting it as fact', () => {
    const draft = draftFromBrief(BASE);
    const bullets = draft.experience.flatMap((entry) => entry.bullets);

    // Nothing here should read as a claim the user did not make. Every bullet either
    // instructs them to replace it or is explicitly generic.
    expect(bullets.some((bullet) => /replace|describe|name the/i.test(bullet))).toBe(true);
    expect(draft.education[0].school).toBe('Your university');
  });

  it('gives every entry a unique id', () => {
    const draft = draftFromBrief(BASE);
    const ids = [
      ...draft.experience.map((e) => e.id),
      ...draft.education.map((e) => e.id),
      ...draft.skills.map((e) => e.id),
    ];

    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('rewriteBulletLocally', () => {
  it('returns three alternatives', () => {
    expect(rewriteBulletLocally('Responsible for the checkout service')).toHaveLength(3);
  });

  it('strips a passive opener', () => {
    const variants = rewriteBulletLocally('Responsible for the checkout service');

    for (const variant of variants) {
      expect(variant.toLowerCase()).not.toContain('responsible for');
    }
    expect(variants[0]).toContain('the checkout service');
  });

  it('asks for a metric when the original has no number', () => {
    const variants = rewriteBulletLocally('Worked on the billing system');
    expect(variants.some((variant) => /\[X\]%|\[metric\]/.test(variant))).toBe(true);
  });

  it('asks for a baseline instead when the original already has a number', () => {
    const variants = rewriteBulletLocally('Cut latency by 40%');
    expect(variants.some((variant) => /baseline/i.test(variant))).toBe(true);
  });
});

describe('slugifyName', () => {
  it('lowercases and hyphenates', () => {
    expect(slugifyName('Ada Lovelace')).toBe('ada-lovelace');
  });

  it('strips accents rather than dropping the letters', () => {
    expect(slugifyName('Renée Müller')).toBe('renee-muller');
  });

  it('collapses punctuation runs into single hyphens', () => {
    expect(slugifyName('Ada   —  Lovelace!!')).toBe('ada-lovelace');
  });

  it('never returns a leading or trailing hyphen', () => {
    expect(slugifyName('  Ada  ')).toBe('ada');
    expect(slugifyName('!!!Ada!!!')).toBe('ada');
  });

  it('falls back to a usable stem when nothing survives', () => {
    expect(slugifyName('!!!')).toBe('resume');
    expect(slugifyName('')).toBe('resume');
  });

  it('produces a stem that its own slug validator accepts', () => {
    for (const name of ['Ada Lovelace', 'Renée Müller', "O'Brien-Smith", '李 明']) {
      const stem = slugifyName(name);
      // The generated slug always has a random suffix appended, so a short stem is fine as
      // long as the characters are legal.
      expect(slugSchema.safeParse(`${stem}-abcd1234`).success).toBe(true);
    }
  });
});

describe('slugSchema', () => {
  it('rejects a reserved segment that would shadow a real route', () => {
    expect(slugSchema.safeParse('dashboard').success).toBe(false);
    expect(slugSchema.safeParse('api').success).toBe(false);
  });

  it('rejects characters that would need escaping in a URL', () => {
    expect(slugSchema.safeParse('ada lovelace').success).toBe(false);
    expect(slugSchema.safeParse('ada/lovelace').success).toBe(false);
    expect(slugSchema.safeParse('ada..lovelace').success).toBe(false);
  });

  it('rejects leading, trailing and doubled hyphens', () => {
    expect(slugSchema.safeParse('-ada').success).toBe(false);
    expect(slugSchema.safeParse('ada-').success).toBe(false);
    expect(slugSchema.safeParse('ada--lovelace').success).toBe(false);
  });

  it('accepts a normal custom link and lowercases it', () => {
    const parsed = slugSchema.safeParse('Ada-Lovelace-2026');
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data).toBe('ada-lovelace-2026');
  });
});
