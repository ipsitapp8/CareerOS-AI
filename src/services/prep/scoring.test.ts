import { describe, it, expect } from 'vitest';
import {
  analyzeAnswer,
  detectStarCoverage,
  countFillers,
  countQuantifiedClaims,
  calculateSessionScore,
  scoreBand,
} from './scoring';

const FULL_STAR = `At Northwind our checkout page was taking over three seconds to load. My goal was
to get it under two. So I profiled the render path and moved the catalogue behind a paginated API,
then added a Redis cache. As a result p95 load time dropped to 1.2 seconds and cart abandonment
fell 14%.`;

const OPTS = { durationSeconds: 90, secondsAllowed: 120 };

describe('detectStarCoverage', () => {
  it('detects all four components in a well-structured answer', () => {
    expect(detectStarCoverage(FULL_STAR)).toEqual({
      situation: true,
      task: true,
      action: true,
      result: true,
    });
  });

  it('detects nothing in an empty answer', () => {
    expect(detectStarCoverage('')).toEqual({
      situation: false,
      task: false,
      action: false,
      result: false,
    });
  });

  it('credits narration rather than the literal STAR keywords', () => {
    // Never says "situation" or "action", but does both.
    const coverage = detectStarCoverage(
      'When I joined the team the deploy was manual. So I built a pipeline for it.'
    );

    expect(coverage.situation).toBe(true);
    expect(coverage.action).toBe(true);
  });

  it('does not credit a result for a vague ending', () => {
    expect(detectStarCoverage('I built a thing and it was fine.').result).toBe(false);
  });

  it('is case-insensitive', () => {
    expect(detectStarCoverage('AS A RESULT we shipped it.').result).toBe(true);
  });
});

describe('countFillers', () => {
  it('counts single-word fillers', () => {
    expect(countFillers('I basically just actually did it')).toBe(3);
  });

  it('counts a multi-word filler once, not as its parts', () => {
    expect(countFillers('you know it was fine')).toBe(1);
  });

  it('returns zero for clean prose', () => {
    expect(countFillers('I designed and shipped the migration.')).toBe(0);
  });

  it('does not match fillers inside larger words', () => {
    // "justify" contains "just"; "umbrella" contains "um".
    expect(countFillers('I had to justify the umbrella approach')).toBe(0);
  });
});

describe('countQuantifiedClaims', () => {
  it('finds percentages and unit-bearing numbers', () => {
    expect(countQuantifiedClaims('cut latency 40% for 2000 users')).toBe(2);
  });

  it('de-duplicates a figure repeated in one answer', () => {
    expect(countQuantifiedClaims('improved 40% — yes, a full 40%')).toBe(1);
  });

  it('ignores bare numbers with no unit', () => {
    expect(countQuantifiedClaims('there were 3 of us in a room')).toBe(0);
  });
});

describe('analyzeAnswer', () => {
  it('scores a complete, quantified, well-paced answer highly', () => {
    const result = analyzeAnswer(FULL_STAR, OPTS);

    expect(result.score).toBeGreaterThanOrEqual(80);
    expect(result.starCoverage.result).toBe(true);
  });

  it('scores an empty answer zero and says so', () => {
    const result = analyzeAnswer('', OPTS);

    expect(result.score).toBe(0);
    expect(result.feedback[0]).toMatch(/no answer/i);
  });

  it('scores whitespace as empty rather than as a short answer', () => {
    expect(analyzeAnswer('    \n  ', OPTS).score).toBe(0);
  });

  it('keeps every score within 0–100', () => {
    const samples = ['', 'ok', FULL_STAR, FULL_STAR.repeat(12), 'um '.repeat(300)];

    for (const sample of samples) {
      const { score } = analyzeAnswer(sample, OPTS);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    }
  });

  it('is deterministic', () => {
    expect(analyzeAnswer(FULL_STAR, OPTS)).toEqual(analyzeAnswer(FULL_STAR, OPTS));
  });

  it('penalises an answer with no quantified outcome', () => {
    const vague = FULL_STAR.replace('1.2 seconds', 'much better').replace('fell 14%', 'fell a lot');

    expect(analyzeAnswer(vague, OPTS).score).toBeLessThan(analyzeAnswer(FULL_STAR, OPTS).score);
    expect(analyzeAnswer(vague, OPTS).feedback.join(' ')).toMatch(/no numbers/i);
  });

  it('flags an answer dominated by "we" instead of "I"', () => {
    const teamSpeak =
      'When we were behind, our team decided we should refactor, so we did, and as a result we shipped 20% faster.';

    const result = analyzeAnswer(teamSpeak, OPTS);
    expect(result.metrics.ownershipRatio).toBeLessThan(0.4);
    expect(result.feedback.join(' ')).toMatch(/rarely "I"/i);
  });

  it('flags heavy filler use', () => {
    const rambling = `When I was there, I basically just actually sort of you know did the thing,
      and I mean it was literally just kind of obviously fine honestly.`;

    const result = analyzeAnswer(rambling, OPTS);
    expect(result.metrics.fillerCount).toBeGreaterThan(5);
    expect(result.feedback.join(' ')).toMatch(/filler/i);
  });

  it('flags running out of time', () => {
    const result = analyzeAnswer(FULL_STAR, { durationSeconds: 120, secondsAllowed: 120 });

    expect(result.metrics.pacing).toBe(1);
    expect(result.feedback.join(' ')).toMatch(/ran out of time/i);
  });

  it('flags finishing far too early', () => {
    const result = analyzeAnswer(FULL_STAR, { durationSeconds: 10, secondsAllowed: 120 });

    expect(result.feedback.join(' ')).toMatch(/finished well early/i);
  });

  it('names the missing STAR components in its feedback', () => {
    const noResult = 'When I joined, my goal was to fix the deploy. So I built a pipeline.';
    const feedback = analyzeAnswer(noResult, OPTS).feedback.join(' ');

    expect(feedback).toContain('RESULT');
    expect(feedback).not.toContain('ACTION');
  });

  it('does not divide by zero when no time was allowed', () => {
    expect(() => analyzeAnswer(FULL_STAR, { durationSeconds: 5, secondsAllowed: 0 })).not.toThrow();
  });

  it('scores a rambling answer below a concise one with the same structure', () => {
    const padded = `${FULL_STAR} ${'And then we talked about it some more. '.repeat(30)}`;

    expect(analyzeAnswer(padded, OPTS).score).toBeLessThan(analyzeAnswer(FULL_STAR, OPTS).score);
  });
});

describe('calculateSessionScore', () => {
  it('averages the answer scores', () => {
    expect(calculateSessionScore([80, 60, 70])).toBe(70);
  });

  it('returns zero for a session with no answers', () => {
    expect(calculateSessionScore([])).toBe(0);
  });

  it('lets skipped questions (zeroes) drag the average down', () => {
    // Skips must count, or skipping everything hard would score perfectly.
    expect(calculateSessionScore([90, 0])).toBe(45);
  });

  it('rounds to a whole number', () => {
    expect(Number.isInteger(calculateSessionScore([80, 75, 71]))).toBe(true);
  });
});

describe('scoreBand', () => {
  it('bands scores from weak through strong', () => {
    expect(scoreBand(95).tone).toBe('strong');
    expect(scoreBand(80).tone).toBe('strong');
    expect(scoreBand(70).tone).toBe('solid');
    expect(scoreBand(50).tone).toBe('developing');
    expect(scoreBand(20).tone).toBe('weak');
  });

  it('always returns a label', () => {
    for (const score of [0, 44, 45, 64, 65, 79, 80, 100]) {
      expect(scoreBand(score).label.length).toBeGreaterThan(0);
    }
  });
});
