import { describe, it, expect } from 'vitest';
import { calculateMomentum, countStreak, type MomentumInput } from './momentum';

const IDLE: MomentumInput = {
  weeklyGoal: 5,
  applicationsThisWeek: 0,
  upcomingInterviews: 0,
  practiceSessionsThisWeek: 0,
  liveApplications: 0,
  streakWeeks: 0,
};

const BUSY: MomentumInput = {
  weeklyGoal: 5,
  applicationsThisWeek: 5,
  upcomingInterviews: 3,
  practiceSessionsThisWeek: 2,
  liveApplications: 8,
  streakWeeks: 4,
};

describe('calculateMomentum', () => {
  it('scores an idle week at zero', () => {
    const result = calculateMomentum(IDLE);
    expect(result.score).toBe(0);
    expect(result.band).toBe('stalled');
  });

  it('scores a fully met week at 100', () => {
    expect(calculateMomentum(BUSY).score).toBe(100);
  });

  it('never exceeds 100, however far past the targets the user goes', () => {
    const result = calculateMomentum({
      ...BUSY,
      applicationsThisWeek: 500,
      upcomingInterviews: 40,
      practiceSessionsThisWeek: 30,
      liveApplications: 200,
    });

    expect(result.score).toBe(100);
  });

  it('never drops below zero on negative input', () => {
    const result = calculateMomentum({ ...IDLE, applicationsThisWeek: -5, liveApplications: -2 });
    expect(result.score).toBeGreaterThanOrEqual(0);
  });

  it('weights applications above every other component', () => {
    const applied = calculateMomentum({ ...IDLE, applicationsThisWeek: 5 });
    const practised = calculateMomentum({ ...IDLE, practiceSessionsThisWeek: 2 });
    const interviewed = calculateMomentum({ ...IDLE, upcomingInterviews: 3 });

    expect(applied.score).toBeGreaterThan(practised.score);
    expect(applied.score).toBeGreaterThan(interviewed.score);
  });

  it('awards partial credit proportionally', () => {
    const half = calculateMomentum({ ...IDLE, applicationsThisWeek: 2, weeklyGoal: 4 });
    const applications = half.components.find((c) => c.label === 'Applications this week');

    expect(applications?.score).toBe(Math.round(applications!.max / 2));
  });

  it('treats a zero goal as one rather than dividing by it', () => {
    const result = calculateMomentum({ ...IDLE, weeklyGoal: 0, applicationsThisWeek: 1 });

    expect(Number.isFinite(result.score)).toBe(true);
    expect(result.weeklyGoal).toBe(1);
    expect(result.components[0].score).toBe(result.components[0].max);
  });

  it('reports bands at the documented thresholds', () => {
    // 45 application points alone clears the 35-point "building" line but not "strong".
    expect(calculateMomentum({ ...IDLE, applicationsThisWeek: 5 }).band).toBe('building');
    expect(calculateMomentum(BUSY).band).toBe('strong');
    expect(calculateMomentum({ ...IDLE, practiceSessionsThisWeek: 2 }).band).toBe('stalled');
  });

  it('component scores always sum to the total', () => {
    for (const input of [IDLE, BUSY, { ...BUSY, applicationsThisWeek: 3 }]) {
      const result = calculateMomentum(input);
      const sum = result.components.reduce((total, c) => total + c.score, 0);
      expect(sum).toBe(result.score);
    }
  });

  it('advises on the component with the largest shortfall, not the smallest score', () => {
    // Practice is at zero, but the application gap is worth far more points.
    const result = calculateMomentum({
      ...IDLE,
      applicationsThisWeek: 1,
      weeklyGoal: 10,
      practiceSessionsThisWeek: 0,
    });

    expect(result.nextAction).toMatch(/application/i);
  });

  it('advises on practice when everything else is covered', () => {
    const result = calculateMomentum({ ...BUSY, practiceSessionsThisWeek: 0 });
    expect(result.nextAction).toMatch(/mock interview/i);
  });

  it('congratulates rather than nagging at a full score', () => {
    expect(calculateMomentum(BUSY).nextAction).toMatch(/on top of this/i);
  });

  it('passes the streak through', () => {
    expect(calculateMomentum({ ...IDLE, streakWeeks: 7 }).streakWeeks).toBe(7);
  });
});

describe('countStreak', () => {
  const WEEKS = ['2026-08-10', '2026-08-03', '2026-07-27', '2026-07-20'];

  it('counts consecutive weeks back from the current one', () => {
    expect(countStreak(WEEKS, '2026-08-10')).toBe(4);
  });

  it('stops at the first gap', () => {
    // 2026-07-27 is missing, so only the two most recent weeks count.
    expect(countStreak(['2026-08-10', '2026-08-03', '2026-07-20'], '2026-08-10')).toBe(2);
  });

  it('does not break the streak just because the current week is still empty', () => {
    // Monday morning: nothing sent yet this week, but last week's run should survive.
    expect(countStreak(['2026-08-03', '2026-07-27'], '2026-08-10')).toBe(2);
  });

  it('returns zero when the previous week is also empty', () => {
    expect(countStreak(['2026-07-27'], '2026-08-10')).toBe(0);
  });

  it('returns zero for a user with no applications', () => {
    expect(countStreak([], '2026-08-10')).toBe(0);
  });

  it('ignores weeks in the future', () => {
    expect(countStreak(['2026-08-17', '2026-08-10'], '2026-08-10')).toBe(1);
  });

  it('is bounded rather than looping forever on a long history', () => {
    // 60 consecutive weeks, but the lookback caps what is counted.
    const many = Array.from({ length: 60 }, (_, index) => {
      const date = new Date('2026-08-10T00:00:00Z');
      date.setUTCDate(date.getUTCDate() - index * 7);
      return date.toISOString().slice(0, 10);
    });

    expect(countStreak(many, '2026-08-10')).toBe(26);
  });
});
