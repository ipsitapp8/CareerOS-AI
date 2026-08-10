import { db } from '../../db';
import { applications, interviews, companies, contacts } from '../../db/schema';
import { eq, sql, count, desc } from 'drizzle-orm';

export interface StageCount {
  stage: string;
  count: number;
}

export interface ConversionRates {
  /** Share of tracked applications that were actually submitted (i.e. left the wishlist). */
  applicationRate: number;
  /** Share of submitted applications that reached an interview or beyond. */
  interviewRate: number;
  /** Share of submitted applications that produced an offer. */
  offerRate: number;
  /** Share of submitted applications that were rejected. */
  rejectionRate: number;
}

export interface AnalyticsSummary {
  totalApplications: number;
  totalInterviews: number;
  totalCompanies: number;
  totalContacts: number;
  pipelineBreakdown: StageCount[];
  interviewStatusBreakdown: { status: string; count: number }[];
  weeklyApplications: { week: string; count: number }[];
  conversionRates: ConversionRates;
}

/** Number of trailing weeks shown in the applications-per-week trend. */
const TREND_WEEKS = 8;

/**
 * Derives funnel conversion rates from a pipeline stage breakdown.
 *
 * Rates are expressed against *submitted* applications rather than every tracked row —
 * wishlist entries were never sent anywhere, so counting them would understate performance
 * for anyone who keeps a long list of prospects.
 *
 * Pure and total: an empty pipeline yields zeroes rather than NaN from a divide-by-zero.
 */
export function calculateConversionRates(breakdown: StageCount[]): ConversionRates {
  const countFor = (stage: string) => breakdown.find((row) => row.stage === stage)?.count ?? 0;

  const wishlist = countFor('wishlist');
  const applied = countFor('applied');
  const interviewing = countFor('interviewing');
  const offer = countFor('offer');
  const rejected = countFor('rejected');

  const tracked = wishlist + applied + interviewing + offer + rejected;
  // Anything past 'wishlist' represents an application that was actually sent.
  const submitted = applied + interviewing + offer + rejected;
  const reachedInterview = interviewing + offer;

  const percent = (value: number, total: number) =>
    total === 0 ? 0 : Math.round((value / total) * 1000) / 10;

  return {
    applicationRate: percent(submitted, tracked),
    interviewRate: percent(reachedInterview, submitted),
    offerRate: percent(offer, submitted),
    rejectionRate: percent(rejected, submitted),
  };
}

/**
 * Computes funnel metrics and aggregated stats for the analytics dashboard.
 *
 * The six aggregate queries are independent, so they are issued together rather than
 * sequentially — this is the slowest endpoint in the app and the round trips dominate it.
 */
export async function getAnalytics(userId: string): Promise<AnalyticsSummary> {
  const [
    [appCount],
    [intCount],
    [compCount],
    [contCount],
    pipelineRows,
    interviewRows,
    weeklyRows,
  ] = await Promise.all([
    db.select({ value: count() }).from(applications).where(eq(applications.userId, userId)),
    db.select({ value: count() }).from(interviews).where(eq(interviews.userId, userId)),
    db.select({ value: count() }).from(companies).where(eq(companies.userId, userId)),
    db.select({ value: count() }).from(contacts).where(eq(contacts.userId, userId)),

    db
      .select({ stage: applications.stage, count: count() })
      .from(applications)
      .where(eq(applications.userId, userId))
      .groupBy(applications.stage),

    db
      .select({ status: interviews.status, count: count() })
      .from(interviews)
      .where(eq(interviews.userId, userId))
      .groupBy(interviews.status),

    // Ordered newest-first so the limit keeps the most recent weeks. Ordering ascending and
    // then limiting — as this previously did — pins the chart to the user's first eight
    // weeks forever, so the trend stops updating once they pass that point.
    db
      .select({
        week: sql<string>`to_char(date_trunc('week', ${applications.createdAt}), 'YYYY-MM-DD')`,
        count: count(),
      })
      .from(applications)
      .where(eq(applications.userId, userId))
      .groupBy(sql`date_trunc('week', ${applications.createdAt})`)
      .orderBy(desc(sql`date_trunc('week', ${applications.createdAt})`))
      .limit(TREND_WEEKS),
  ]);

  const pipelineBreakdown = pipelineRows.map((row) => ({
    stage: row.stage,
    count: Number(row.count),
  }));

  return {
    totalApplications: Number(appCount.value),
    totalInterviews: Number(intCount.value),
    totalCompanies: Number(compCount.value),
    totalContacts: Number(contCount.value),
    pipelineBreakdown,
    interviewStatusBreakdown: interviewRows.map((row) => ({
      status: row.status,
      count: Number(row.count),
    })),
    // Re-reversed to chronological order for the chart, which reads left-to-right.
    weeklyApplications: weeklyRows
      .map((row) => ({ week: row.week, count: Number(row.count) }))
      .reverse(),
    conversionRates: calculateConversionRates(pipelineBreakdown),
  };
}
