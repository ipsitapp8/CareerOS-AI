import { describe, it, expect } from 'vitest';
import { heuristicParse, parseJobPostingSchema } from './jobPosting';
import { extractSkills, TRACKED_SKILLS, JOB_POSTING_SKILLS } from './skills';

const POSTING = `Senior Backend Engineer (Remote)

Acme Robotics is hiring a Senior Backend Engineer to own our payments platform.

Salary: $150,000 - $185,000

What you'll do:
- Design and build services in Go and TypeScript
- Own our PostgreSQL schemas and Redis caching layer
- Deploy to AWS with Terraform and Kubernetes

Requirements:
- 5+ years building production backends
- Strong experience with system design and observability
- Comfortable with on-call and incident response`;

describe('heuristicParse', () => {
  it('takes the job title from the first line', () => {
    expect(heuristicParse(POSTING).jobTitle).toBe('Senior Backend Engineer');
  });

  it('strips work-arrangement noise from the title', () => {
    expect(heuristicParse('Staff Engineer (Hybrid, London)\nAcme is hiring.').jobTitle).toBe(
      'Staff Engineer'
    );
    expect(heuristicParse('Data Analyst - Full Time\nAcme is hiring.').jobTitle).toBe(
      'Data Analyst'
    );
  });

  it('finds the company from an "X is hiring" sentence', () => {
    expect(heuristicParse(POSTING).companyName).toBe('Acme Robotics');
  });

  it('prefers an explicitly labelled company', () => {
    const parsed = heuristicParse('Engineer\nCompany: Globex Corporation\nWe do things.');
    expect(parsed.companyName).toBe('Globex Corporation');
  });

  it('prefers an explicitly labelled title', () => {
    const parsed = heuristicParse('Careers at Acme\nJob Title: Platform Engineer\n');
    expect(parsed.jobTitle).toBe('Platform Engineer');
  });

  it('extracts a salary range', () => {
    expect(heuristicParse(POSTING).salaryRange).toBe('$150,000 - $185,000');
  });

  it.each([
    ['£90k - £110k', '£90k - £110k'],
    ['Compensation: 120k-150k depending on level', '120k-150k'],
    ['€80.000 to €95.000', '€80.000 to €95.000'],
  ])('recognises the salary format %s', (text, expected) => {
    expect(heuristicParse(`Engineer\n${text}`).salaryRange).toBe(expected);
  });

  it('returns an empty salary rather than guessing when none is stated', () => {
    expect(heuristicParse('Engineer\nAcme is hiring.\nWe pay well.').salaryRange).toBe('');
  });

  it('pulls the required skills out of the body', () => {
    const { skills } = heuristicParse(POSTING);

    expect(skills).toContain('go');
    expect(skills).toContain('typescript');
    expect(skills).toContain('postgresql');
    expect(skills).toContain('redis');
    expect(skills).toContain('aws');
    expect(skills).toContain('terraform');
    expect(skills).toContain('kubernetes');
    expect(skills).toContain('system design');
    expect(skills).toContain('incident response');
  });

  it('caps the skill list', () => {
    expect(heuristicParse(JOB_POSTING_SKILLS.join(' ')).skills.length).toBeLessThanOrEqual(25);
  });

  it('does not throw on text with no recognisable structure', () => {
    expect(() => heuristicParse('...')).not.toThrow();
    expect(heuristicParse('...').companyName).toBe('');
  });
});

describe('parseJobPostingSchema', () => {
  it('rejects a paste too short to be a real posting', () => {
    expect(parseJobPostingSchema.safeParse({ text: 'Engineer wanted' }).success).toBe(false);
  });

  it('accepts a posting with no URL', () => {
    const parsed = parseJobPostingSchema.safeParse({ text: POSTING });
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.stage).toBe('wishlist');
  });

  it('accepts an empty string for the optional URL', () => {
    expect(parseJobPostingSchema.safeParse({ text: POSTING, jobUrl: '' }).success).toBe(true);
  });

  it('rejects a malformed URL', () => {
    expect(parseJobPostingSchema.safeParse({ text: POSTING, jobUrl: 'not a url' }).success).toBe(
      false
    );
  });
});

describe('extractSkills', () => {
  it('matches whole tokens only', () => {
    // "go" must not match inside "going", and "java" must not match "javascript".
    expect(extractSkills('We are going to ship')).not.toContain('go');
    expect(extractSkills('We write javascript')).not.toContain('java');
  });

  it('matches terms containing regex metacharacters', () => {
    expect(extractSkills('We use C++ and C# and Node.js and CI/CD')).toEqual(
      expect.arrayContaining(['c++', 'c#', 'node.js', 'ci/cd'])
    );
  });

  it('claims a compound term before its components', () => {
    const skills = extractSkills('Experience with React Native required');

    expect(skills).toContain('react native');
    expect(skills).not.toContain('react');
  });

  it('still reports the component when it appears on its own', () => {
    const skills = extractSkills('We use React Native for mobile and React for web');

    expect(skills).toContain('react native');
    expect(skills).toContain('react');
  });

  it('is case insensitive', () => {
    expect(extractSkills('KUBERNETES and Docker')).toEqual(
      expect.arrayContaining(['kubernetes', 'docker'])
    );
  });

  it('reports each skill at most once', () => {
    const skills = extractSkills('docker docker docker');
    expect(skills.filter((skill) => skill === 'docker')).toHaveLength(1);
  });

  it('accepts a narrower vocabulary', () => {
    const skills = extractSkills('We use Rust and TypeScript', TRACKED_SKILLS);

    expect(skills).toContain('typescript');
    // 'rust' is not in the scored list, so it must not appear.
    expect(skills).not.toContain('rust');
  });

  it('returns nothing for empty input', () => {
    expect(extractSkills('')).toEqual([]);
  });
});
