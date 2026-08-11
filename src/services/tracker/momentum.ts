import { and, eq, gte, sql, count, desc } from 'drizzle-orm';
import { db } from '../../db';
import { applications, interviews, mockSessions, profiles } from '../../db/schema';

/**
 * A weekly momentum score for the job search.
 *
 * Job searching has no natural feedback loop — offers are rare and slow, so the only signal
 * most people get for months is silence. This scores the things that are actually within
 * their control that week: applications sent, interviews booked, practice done. It is a
 * behaviour tracker, not a prediction, which is why nothing here is weighted by outcome.
 *
 * The maths lives in {@link calculateMomentum} as a pure function so it can be tested
 * without a database, and so the weighting is legible in one place rather than spread across
 * a query.
 */

/** How many trailing weeks are considered when counting a streak. */
const STREAK_LOOKBACK_WEEKS = 26;

export interface MomentumInput {
  /** Applications the user intends to submit each week. */
  weeklyGoal: number;
  /** Applications moved out of the wishlist in the last 7 days. */
  applicationsThisWeek: number;
  /** Interviews scheduled in the future. */
  upcomingInterviews: number;
  /** Mock interview sessions completed in the last 7 days. */
  practiceSessionsThisWeek: number;
  /** Applications currently sitting in `applied` or `interviewing`. */
  liveApplications: number;
  /** Consecutive weeks, ending this week, with at least one application. */
  streakWeeks: number;
}

export type MomentumBand = 'stalled' | 'building' | 'strong';

export interface MomentumComponent {
  label: string;
  /** Points earned. */
  score: number;
  /** Points available. */
  max: number;
  detail: string;
}

export interface Momentum {
  score: number;
  band: MomentumBand;
  streakWeeks: number;
  /** Echoed back so the goal editor can seed itself without a second request. */
  weeklyGoal: number;
  components: MomentumComponent[];
  /** The single most useful next action, given where the points were lost. */
  nextAction: string;
}

/**
 * Weightings. Applying is worth the most because it is the only input that reliably creates
 * the others: interviews and offers are downstream of it, and a week with no applications
 * cannot be a good week however much practice went into it.
 */
const WEIGHTS = {
  applications: 45,
  pipeline: 20,
  interviews: 20,
  practice: 15,
} as const;

/** Live applications considered a healthy pipeline. Beyond this, the component maxes out. */
const HEALTHY_PIPELINE = 8;
/** Upcoming interviews considered a full slate. */
const FULL_INTERVIEW_SLATE = 3;
/** Practice sessions per week past which more adds nothing to the score. */
const ENOUGH_PRACTICE = 2;

function band(score: number): MomentumBand {
  if (score >= 70) return 'strong';
  if (score >= 35) return 'building';
  return 'stalled';
}

/** Proportional credit, capped at the maximum and rounded to a whole point. */
function share(actual: number, target: number, max: number): number {
  if (target <= 0) return max;
  return Math.round(Math.min(1, Math.max(0, actual) / target) * max);
}

export function calculateMomentum(input: MomentumInput): Momentum {
  // A zero or negative goal would make the applications component meaningless, so it is
  // floored rather than trusted — the column has a default but the value is user-editable.
  const goal = Math.max(1, input.weeklyGoal);

  const components: MomentumComponent[] = [
    {
      label: 'Applications this week',
      score: share(input.applicationsThisWeek, goal, WEIGHTS.applications),
      max: WEIGHTS.applications,
      detail: `${input.applicationsThisWeek} of ${goal} sent`,
    },
    {
      label: 'Live pipeline',
      score: share(input.liveApplications, HEALTHY_PIPELINE, WEIGHTS.pipeline),
      max: WEIGHTS.pipeline,
      detail: `${input.liveApplications} awaiting a response`,
    },
    {
      label: 'Interviews booked',
      score: share(input.upcomingInterviews, FULL_INTERVIEW_SLATE, WEIGHTS.interviews),
      max: WEIGHTS.interviews,
      detail:
        input.upcomingInterviews === 1
          ? '1 coming up'
          : `${input.upcomingInterviews} coming up`,
    },
    {
      label: 'Practice',
      score: share(input.practiceSessionsThisWeek, ENOUGH_PRACTICE, WEIGHTS.practice),
      max: WEIGHTS.practice,
      detail: `${input.practiceSessionsThisWeek} mock ${
        input.practiceSessionsThisWeek === 1 ? 'session' : 'sessions'
      } this week`,
    },
  ];

  const score = components.reduce((total, component) => total + component.score, 0);

  // The advice points at the component with the largest *absolute* shortfall, so it tracks
  // the weighting: missing 40 of 45 application points outranks missing all 15 practice ones.
  const weakest = components.reduce((worst, component) =>
    component.max - component.score > worst.max - worst.score ? component : worst
  );

  const ADVICE: Record<string, string> = {
    'Applications this week': `Send ${Math.max(1, goal - input.applicationsThisWeek)} more application${
      goal - input.applicationsThisWeek === 1 ? '' : 's'
    } this week to hit your goal.`,
    'Live pipeline': 'Your pipeline is thin — add more roles so a single rejection matters less.',
    'Interviews booked':
      'Nothing booked yet. Follow up on applications older than a week, and ask contacts for referrals.',
    Practice: 'Run a mock interview — it is the cheapest way to fix an answer before it costs you a round.',
  };

  return {
    score,
    band: band(score),
    streakWeeks: input.streakWeeks,
    weeklyGoal: goal,
    components,
    nextAction:
      score >= 95
        ? 'You are on top of this. Keep the cadence and protect your interview prep time.'
        : (ADVICE[weakest.label] ?? 'Keep going.'),
  };
}

/**
 * Counts consecutive weeks with at least one application, ending with the current week.
 *
 * The current week is allowed to be empty without breaking the streak — on a Monday morning
 * nobody has applied yet, and resetting the counter then would punish the user for the
 * calendar rather than for their behaviour. Any earlier gap does end it.
 *
 * @param weekStarts `YYYY-MM-DD` week-start dates that had at least one application.
 * @param currentWeekStart The Monday of the week being evaluated.
 */
export function countStreak(weekStarts: string[], currentWeekStart: string): number {
  const weeks = new Set(weekStarts);
  const cursor = new Date(`${currentWeekStart}T00:00:00Z`);

  // Skip an empty current week rather than ending the streak on it.
  if (!weeks.has(currentWeekStart)) {
    cursor.setUTCDate(cursor.getUTCDate() - 7);
  }

  let streak = 0;
  while (streak < STREAK_LOOKBACK_WEEKS) {
    const key = cursor.toISOString().slice(0, 10);
    if (!weeks.has(key)) break;
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 7);
  }

  return streak;
}

/** Loads the inputs and scores them. Every query is scoped to the user. */
export async function getMomentum(userId: string): Promise<Momentum> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const now = new Date();

  const [[profile], [weekApps], [live], [upcoming], [practice], weekRows, currentWeekResult] =
    await Promise.all([
      db
        .select({ weeklyGoal: profiles.weeklyApplicationGoal })
        .from(profiles)
        .where(eq(profiles.id, userId))
        .limit(1),

      // `updatedAt` rather than `createdAt`: a wishlist entry created months ago and
      // submitted today is this week's work, and moving a card is what records that.
      db
        .select({ value: count() })
        .from(applications)
        .where(
          and(
            eq(applications.userId, userId),
            gte(applications.updatedAt, sevenDaysAgo),
            sql`${applications.stage} <> 'wishlist'`
          )
        ),

      db
        .select({ value: count() })
        .from(applications)
        .where(
          and(
            eq(applications.userId, userId),
            sql`${applications.stage} in ('applied', 'interviewing')`
          )
        ),

      db
        .select({ value: count() })
        .from(interviews)
        .where(
          and(
            eq(interviews.userId, userId),
            gte(interviews.scheduledAt, now),
            eq(interviews.status, 'scheduled')
          )
        ),

      db
        .select({ value: count() })
        .from(mockSessions)
        .where(
          and(
            eq(mockSessions.userId, userId),
            gte(mockSessions.startedAt, sevenDaysAgo),
            eq(mockSessions.status, 'completed')
          )
        ),

      db
        .selectDistinct({
          week: sql<string>`to_char(date_trunc('week', ${applications.updatedAt}), 'YYYY-MM-DD')`,
        })
        .from(applications)
        .where(
          and(eq(applications.userId, userId), sql`${applications.stage} <> 'wishlist'`)
        )
        .orderBy(desc(sql`to_char(date_trunc('week', ${applications.updatedAt}), 'YYYY-MM-DD')`))
        .limit(STREAK_LOOKBACK_WEEKS),

      // Derived by Postgres so the week boundary matches the grouping above, rather than
      // being recomputed in JavaScript against a possibly different timezone. Raw `execute`
      // because this is a SELECT with no FROM, which the query builder cannot express.
      db.execute<{ week: string }>(
        sql`select to_char(date_trunc('week', now()), 'YYYY-MM-DD') as week`
      ),
    ]);

  return calculateMomentum({
    weeklyGoal: profile?.weeklyGoal ?? 5,
    applicationsThisWeek: Number(weekApps.value),
    liveApplications: Number(live.value),
    upcomingInterviews: Number(upcoming.value),
    practiceSessionsThisWeek: Number(practice.value),
    streakWeeks: countStreak(
      weekRows.map((row) => row.week),
      currentWeekResult.rows[0].week
    ),
  });
}
