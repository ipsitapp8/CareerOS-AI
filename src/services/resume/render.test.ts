import { describe, it, expect } from 'vitest';
import { resumeDataToMarkdown, resumeDataToPlainText } from './render';
import { emptyResumeData, type ResumeData } from './data';

function build(overrides: Partial<ResumeData> = {}): ResumeData {
  return { ...emptyResumeData('Ada Lovelace'), ...overrides };
}

describe('resumeDataToMarkdown', () => {
  it('renders the name as the H1', () => {
    expect(resumeDataToMarkdown(build())).toContain('# Ada Lovelace');
  });

  it('falls back to a placeholder rather than emitting a bare "#"', () => {
    expect(resumeDataToMarkdown(emptyResumeData())).toContain('# Your Name');
  });

  it('joins only the contact fields that are filled in', () => {
    const markdown = resumeDataToMarkdown(
      build({
        basics: {
          fullName: 'Ada Lovelace',
          email: 'ada@example.com',
          location: 'London',
        },
      })
    );

    expect(markdown).toContain('ada@example.com | London');
    // No leading or doubled separators from the blank fields between them.
    expect(markdown).not.toContain('| |');
    expect(markdown).not.toMatch(/^\s*\|/m);
  });

  it('omits sections that have no content, rather than leaving a bare heading', () => {
    const markdown = resumeDataToMarkdown(build());

    expect(markdown).not.toContain('## Experience');
    expect(markdown).not.toContain('## Skills');
    expect(markdown).not.toContain('## Education');
  });

  it('renders a role with its date range, location and bullets', () => {
    const markdown = resumeDataToMarkdown(
      build({
        experience: [
          {
            id: 'a',
            company: 'Acme',
            role: 'Staff Engineer',
            location: 'Remote',
            startDate: 'Jan 2022',
            endDate: 'Present',
            bullets: ['Cut p95 latency 40%', 'Led the migration'],
          },
        ],
      })
    );

    expect(markdown).toContain('### Staff Engineer | Acme');
    expect(markdown).toContain('*Jan 2022 - Present · Remote*');
    expect(markdown).toContain('- Cut p95 latency 40%');
    expect(markdown).toContain('- Led the migration');
  });

  it('renders a one-sided date range without a dangling separator', () => {
    const markdown = resumeDataToMarkdown(
      build({
        experience: [
          {
            id: 'a',
            company: 'Acme',
            role: 'Engineer',
            startDate: '2022',
            endDate: '',
            bullets: [],
          },
        ],
      })
    );

    expect(markdown).toContain('*2022*');
    expect(markdown).not.toContain('2022 -');
  });

  it('drops blank bullets instead of emitting empty list items', () => {
    const markdown = resumeDataToMarkdown(
      build({
        experience: [
          {
            id: 'a',
            company: 'Acme',
            role: 'Engineer',
            startDate: '',
            endDate: '',
            bullets: ['Real bullet', '   ', ''],
          },
        ],
      })
    );

    expect(markdown).toContain('- Real bullet');
    expect(markdown).not.toMatch(/^- *$/m);
  });

  it('renders skill groups as bold-labelled lists', () => {
    const markdown = resumeDataToMarkdown(
      build({ skills: [{ id: 's', category: 'Languages', items: ['Go', 'TypeScript'] }] })
    );

    expect(markdown).toContain('- **Languages:** Go, TypeScript');
  });

  it('skips a skill group whose items are all blank', () => {
    const markdown = resumeDataToMarkdown(
      build({ skills: [{ id: 's', category: 'Languages', items: [] }] })
    );

    expect(markdown).not.toContain('## Skills');
  });

  it('never leaves a run of three or more newlines', () => {
    const markdown = resumeDataToMarkdown(
      build({
        basics: { fullName: 'Ada', summary: 'Summary here' },
        experience: [
          { id: 'a', company: 'Acme', role: 'Eng', startDate: '', endDate: '', bullets: [] },
        ],
        skills: [{ id: 's', category: 'Core', items: ['Go'] }],
      })
    );

    expect(markdown).not.toMatch(/\n{3}/);
  });
});

describe('resumeDataToPlainText', () => {
  it('strips Markdown syntax so the model sees prose, not markup', () => {
    const text = resumeDataToPlainText(
      build({
        skills: [{ id: 's', category: 'Languages', items: ['Go'] }],
      })
    );

    expect(text).not.toContain('#');
    expect(text).not.toContain('**');
    expect(text).toContain('Languages: Go');
  });
});
