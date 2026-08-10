import { describe, it, expect } from 'vitest';
import { heuristicAnalysis, normalizeAnalysis, createAnalysisSchema } from './ai';

const STRONG_RESUME = `
# Jane Doe — Senior Software Engineer

## Experience
- Built a React and TypeScript dashboard on Next.js, cutting p95 load time by 40%.
- Led a migration from REST API endpoints to GraphQL across 12 services.
- Designed the PostgreSQL schema and Redis caching layer serving 2000000 requests/day.
- Shipped CI/CD pipelines on AWS with Docker and Kubernetes; reduced deploys to 5 minutes.
- Improved system design review practices and grew testing coverage to 85%.
- Automated Python data jobs and scaled Node.js workers for 50000 users.
- Owned scalability planning and git-based release management under agile delivery.
`;

const WEAK_RESUME = `
# Sam Smith

## Experience
- Responsible for various tasks.
- Helped with some projects.
`;

describe('heuristicAnalysis', () => {
  it('scores a keyword-rich, metric-heavy resume higher than a sparse one', () => {
    const strong = heuristicAnalysis('Senior Engineer CV', STRONG_RESUME, 'Senior Engineer', 'Acme');
    const weak = heuristicAnalysis('Basic CV', WEAK_RESUME, 'Senior Engineer', 'Acme');

    expect(strong.matchScore).toBeGreaterThan(weak.matchScore);
  });

  it('keeps the score inside the documented 40–95 band', () => {
    for (const [title, content] of [
      ['Empty', ''],
      ['Weak', WEAK_RESUME],
      ['Strong', STRONG_RESUME],
    ] as const) {
      const { matchScore } = heuristicAnalysis(title, content, 'Engineer', 'Acme');
      expect(matchScore).toBeGreaterThanOrEqual(40);
      expect(matchScore).toBeLessThanOrEqual(95);
    }
  });

  it('returns an integer score', () => {
    const { matchScore } = heuristicAnalysis('CV', STRONG_RESUME, 'Engineer', 'Acme');
    expect(Number.isInteger(matchScore)).toBe(true);
  });

  it('reports at most five missing keywords', () => {
    const { missingKeywords } = heuristicAnalysis('Empty', '', 'Engineer', 'Acme');

    expect(missingKeywords.length).toBe(5);
    expect(new Set(missingKeywords).size).toBe(5);
  });

  it('does not report a skill the resume already mentions', () => {
    const { missingKeywords } = heuristicAnalysis(
      'CV',
      'Experienced with React and TypeScript and GraphQL.',
      'Engineer',
      'Acme'
    );

    expect(missingKeywords).not.toContain('react');
    expect(missingKeywords).not.toContain('typescript');
    expect(missingKeywords).not.toContain('graphql');
  });

  it('matches skills case-insensitively', () => {
    const upper = heuristicAnalysis('CV', 'REACT TYPESCRIPT DOCKER', 'Engineer', 'Acme');
    const lower = heuristicAnalysis('CV', 'react typescript docker', 'Engineer', 'Acme');

    expect(upper.matchScore).toBe(lower.matchScore);
  });

  it('rewards a resume that mentions the target job title', () => {
    const withTitle = heuristicAnalysis('CV', 'Staff Engineer at Acme.', 'Staff Engineer', 'Acme');
    const withoutTitle = heuristicAnalysis('CV', 'Worked at Acme.', 'Staff Engineer', 'Acme');

    expect(withTitle.matchScore).toBeGreaterThan(withoutTitle.matchScore);
  });

  it('rewards quantified impact', () => {
    const quantified = heuristicAnalysis('CV', 'Reduced latency by 40%.', 'Engineer', 'Acme');
    const vague = heuristicAnalysis('CV', 'Reduced latency a lot.', 'Engineer', 'Acme');

    expect(quantified.matchScore).toBeGreaterThan(vague.matchScore);
  });

  it('tells a resume with no numbers to quantify its impact', () => {
    const { suggestions } = heuristicAnalysis('CV', WEAK_RESUME, 'Engineer', 'Acme');
    expect(suggestions).toContain('Quantify your impact');
  });

  it('omits the quantify advice when metrics are already present', () => {
    const { suggestions } = heuristicAnalysis('CV', STRONG_RESUME, 'Senior Engineer', 'Acme');
    expect(suggestions).not.toContain('Quantify your impact');
  });

  it('names the role and company in the suggestions', () => {
    const { suggestions } = heuristicAnalysis('My CV', WEAK_RESUME, 'Data Analyst', 'Globex');

    expect(suggestions).toContain('Data Analyst');
    expect(suggestions).toContain('Globex');
    expect(suggestions).toContain('My CV');
  });

  it('is deterministic for the same input', () => {
    const first = heuristicAnalysis('CV', STRONG_RESUME, 'Engineer', 'Acme');
    const second = heuristicAnalysis('CV', STRONG_RESUME, 'Engineer', 'Acme');

    expect(first).toEqual(second);
  });

  it('handles empty content without throwing', () => {
    expect(() => heuristicAnalysis('', '', '', '')).not.toThrow();
  });
});

describe('normalizeAnalysis', () => {
  const fallback = { matchScore: 55, missingKeywords: ['docker'], suggestions: 'fallback text' };

  it('accepts a well-formed model response unchanged', () => {
    const result = normalizeAnalysis(
      { matchScore: 82, missingKeywords: ['rust', 'go'], suggestions: '## Tips' },
      fallback
    );

    expect(result).toEqual({
      matchScore: 82,
      missingKeywords: ['rust', 'go'],
      suggestions: '## Tips',
    });
  });

  it('clamps an out-of-range score into 0–100', () => {
    expect(normalizeAnalysis({ matchScore: 250 }, fallback).matchScore).toBe(100);
    expect(normalizeAnalysis({ matchScore: -30 }, fallback).matchScore).toBe(0);
  });

  it('rounds a fractional score, since the column is an integer', () => {
    expect(normalizeAnalysis({ matchScore: 71.6 }, fallback).matchScore).toBe(72);
  });

  it('falls back when the score is not a number', () => {
    expect(normalizeAnalysis({ matchScore: 'high' }, fallback).matchScore).toBe(55);
    expect(normalizeAnalysis({ matchScore: NaN }, fallback).matchScore).toBe(55);
  });

  it('caps keywords at ten so the response cannot bloat the row', () => {
    const twenty = Array.from({ length: 20 }, (_, i) => `skill-${i}`);
    const result = normalizeAnalysis({ missingKeywords: twenty }, fallback);

    expect(result.missingKeywords).toHaveLength(10);
  });

  it('truncates keywords to the 100-character column limit', () => {
    const result = normalizeAnalysis({ missingKeywords: ['x'.repeat(500)] }, fallback);

    expect(result.missingKeywords[0]).toHaveLength(100);
  });

  it('drops non-string keyword entries and keeps coercible ones', () => {
    const result = normalizeAnalysis(
      { missingKeywords: ['react', null, { a: 1 }, 42, undefined, '  go  '] },
      fallback
    );

    expect(result.missingKeywords).toEqual(['react', '42', 'go']);
  });

  it('falls back when missingKeywords is not an array', () => {
    expect(normalizeAnalysis({ missingKeywords: 'react, go' }, fallback).missingKeywords).toEqual([]);
  });

  it('falls back when suggestions are missing or blank', () => {
    expect(normalizeAnalysis({}, fallback).suggestions).toBe('fallback text');
    expect(normalizeAnalysis({ suggestions: '   ' }, fallback).suggestions).toBe('fallback text');
  });

  it('falls back entirely for a non-object response', () => {
    expect(normalizeAnalysis(null, fallback)).toEqual(fallback);
    expect(normalizeAnalysis('unparseable', fallback)).toEqual(fallback);
    expect(normalizeAnalysis(undefined, fallback)).toEqual(fallback);
  });
});

describe('createAnalysisSchema', () => {
  it('accepts a pair of UUIDs', () => {
    const parsed = createAnalysisSchema.safeParse({
      resumeId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301',
      applicationId: '9c858901-8a57-4791-81fe-4c455b099bc9',
    });

    expect(parsed.success).toBe(true);
  });

  it('rejects a non-UUID id with a readable message', () => {
    const parsed = createAnalysisSchema.safeParse({
      resumeId: 'not-a-uuid',
      applicationId: '9c858901-8a57-4791-81fe-4c455b099bc9',
    });

    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0].message).toBe('Invalid resume ID');
  });

  it('rejects a missing field', () => {
    expect(createAnalysisSchema.safeParse({ resumeId: 'not-a-uuid' }).success).toBe(false);
  });
});
