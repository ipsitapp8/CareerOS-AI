import { describe, it, expect } from 'vitest';
import { parseMarkdownToResumeData } from './import';
import { resumeDataToMarkdown } from './render';
import { DEFAULT_RESUME_TEMPLATE } from '../tracker/resume';

describe('parseMarkdownToResumeData', () => {
  it('reads the name from the H1', () => {
    const data = parseMarkdownToResumeData('# Ada Lovelace\n');
    expect(data.basics.fullName).toBe('Ada Lovelace');
  });

  it('classifies each part of a contact line by shape, not by position', () => {
    const data = parseMarkdownToResumeData(
      '# Ada\nada@example.com | +1 555 0100 | London | linkedin.com/in/ada | github.com/ada\n'
    );

    expect(data.basics.email).toBe('ada@example.com');
    expect(data.basics.phone).toBe('+1 555 0100');
    expect(data.basics.location).toBe('London');
    expect(data.basics.linkedin).toBe('linkedin.com/in/ada');
    expect(data.basics.github).toBe('github.com/ada');
  });

  it('strips "Email:" style prefixes', () => {
    const data = parseMarkdownToResumeData('# Ada\nEmail: ada@example.com | Phone: 555-0100\n');

    expect(data.basics.email).toBe('ada@example.com');
    expect(data.basics.phone).toBe('555-0100');
  });

  it('parses experience blocks with dates, location and bullets', () => {
    const data = parseMarkdownToResumeData(`# Ada
## Experience

### Staff Engineer | Acme
*Jan 2022 - Present · Remote*
- Cut p95 latency 40%
- Led the migration
`);

    expect(data.experience).toHaveLength(1);
    expect(data.experience[0]).toMatchObject({
      role: 'Staff Engineer',
      company: 'Acme',
      startDate: 'Jan 2022',
      endDate: 'Present',
      location: 'Remote',
      bullets: ['Cut p95 latency 40%', 'Led the migration'],
    });
  });

  it('parses grouped skills', () => {
    const data = parseMarkdownToResumeData(`# Ada
## Skills
- **Languages:** Go, TypeScript
- **Tools:** Docker
`);

    expect(data.skills).toHaveLength(2);
    expect(data.skills[0]).toMatchObject({ category: 'Languages', items: ['Go', 'TypeScript'] });
    expect(data.skills[1]).toMatchObject({ category: 'Tools', items: ['Docker'] });
  });

  it('collects an ungrouped skill list under a single heading', () => {
    const data = parseMarkdownToResumeData('# Ada\n## Skills\n- Go, TypeScript, SQL\n');

    expect(data.skills).toHaveLength(1);
    expect(data.skills[0].items).toEqual(['Go', 'TypeScript', 'SQL']);
  });

  it('recognises heading synonyms', () => {
    const data = parseMarkdownToResumeData(`# Ada
## Profile
A short summary.
## Work History

### Engineer | Acme
- Did the thing
`);

    expect(data.basics.summary).toContain('A short summary.');
    expect(data.experience).toHaveLength(1);
  });

  it('keeps text under an unrecognised heading instead of dropping it', () => {
    const data = parseMarkdownToResumeData(`# Ada
## Volunteering
Ran a coding club for two years.
`);

    expect(data.basics.summary).toContain('Ran a coding club for two years.');
  });

  it('splits a degree written as "X in Y"', () => {
    const data = parseMarkdownToResumeData(`# Ada
## Education

### BSc in Computer Science | State University
*2018 - 2022*
`);

    expect(data.education[0]).toMatchObject({
      degree: 'BSc',
      field: 'Computer Science',
      school: 'State University',
      startDate: '2018',
      endDate: '2022',
    });
  });

  it('gives every entry a distinct id', () => {
    const data = parseMarkdownToResumeData(`# Ada
## Experience

### A | X
- one

### B | Y
- two
`);

    const ids = data.experience.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('does not throw on an empty document', () => {
    const data = parseMarkdownToResumeData('');
    expect(data.basics.fullName).toBe('');
    expect(data.experience).toEqual([]);
  });

  it('imports the resume template the app ships with', () => {
    const data = parseMarkdownToResumeData(DEFAULT_RESUME_TEMPLATE);

    expect(data.basics.fullName).toBe('John Doe');
    expect(data.basics.email).toBe('john.doe@example.com');
    expect(data.experience).toHaveLength(2);
    expect(data.experience[0].bullets.length).toBeGreaterThan(0);
    expect(data.education).toHaveLength(1);
    expect(data.skills.length).toBeGreaterThan(0);
    expect(data.basics.summary).toContain('software engineer');
  });
});

describe('round trip', () => {
  /**
   * The importer and the renderer are inverses, and the publish path relies on that: a
   * Markdown resume is parsed on publish and re-rendered on every save, so a lossy pass
   * would quietly erode the document over time.
   */
  it('preserves the structure through render → parse → render', () => {
    const first = parseMarkdownToResumeData(DEFAULT_RESUME_TEMPLATE);
    const markdown = resumeDataToMarkdown(first);
    const second = parseMarkdownToResumeData(markdown);

    expect(second.basics.fullName).toBe(first.basics.fullName);
    expect(second.basics.email).toBe(first.basics.email);
    expect(second.experience).toHaveLength(first.experience.length);
    expect(second.experience.map((e) => e.role)).toEqual(first.experience.map((e) => e.role));
    expect(second.experience.map((e) => e.company)).toEqual(
      first.experience.map((e) => e.company)
    );
    expect(second.experience[0].bullets).toEqual(first.experience[0].bullets);
    expect(second.skills.map((s) => s.category)).toEqual(first.skills.map((s) => s.category));
    expect(second.skills.map((s) => s.items)).toEqual(first.skills.map((s) => s.items));
  });

  it('is stable across a second round trip', () => {
    const once = resumeDataToMarkdown(parseMarkdownToResumeData(DEFAULT_RESUME_TEMPLATE));
    const twice = resumeDataToMarkdown(parseMarkdownToResumeData(once));

    expect(twice).toBe(once);
  });
});
