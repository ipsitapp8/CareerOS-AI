import { describe, it, expect } from 'vitest';
import { selectQuestions, availableQuestionCount } from './questions';

describe('selectQuestions', () => {
  it('returns the requested number of questions', () => {
    expect(selectQuestions('seed-a', 'standard', 5)).toHaveLength(5);
  });

  it('is deterministic for the same seed, so a saved report stays coherent', () => {
    expect(selectQuestions('session-123', 'standard', 5)).toEqual(
      selectQuestions('session-123', 'standard', 5)
    );
  });

  it('produces different sets for different seeds', () => {
    const a = selectQuestions('session-a', 'standard', 5);
    const b = selectQuestions('session-b', 'standard', 5);

    expect(a).not.toEqual(b);
  });

  it('never repeats a question within a session', () => {
    const questions = selectQuestions('seed', 'standard', 8);

    expect(new Set(questions).size).toBe(questions.length);
  });

  it('caps at the size of the available pool', () => {
    const available = availableQuestionCount('warmup');
    const questions = selectQuestions('seed', 'warmup', 99);

    expect(questions).toHaveLength(available);
  });

  it('returns at least one question even when asked for none', () => {
    expect(selectQuestions('seed', 'standard', 0).length).toBeGreaterThanOrEqual(1);
  });

  it('draws warm-up sessions only from the warm-up pool', () => {
    const warmupOnly = selectQuestions('seed', 'warmup', availableQuestionCount('warmup'));
    const hard = selectQuestions('seed', 'hard', availableQuestionCount('hard'));

    // No warm-up question should appear in a hard session.
    for (const question of warmupOnly) {
      expect(hard).not.toContain(question);
    }
  });

  it('offers a larger pool as difficulty widens', () => {
    expect(availableQuestionCount('standard')).toBeGreaterThan(availableQuestionCount('warmup'));
  });

  it('returns non-empty question text', () => {
    for (const question of selectQuestions('seed', 'hard', 5)) {
      expect(question.trim().length).toBeGreaterThan(10);
    }
  });
});
