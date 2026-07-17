import { db } from '../../db';
import { applications, interviews, companies, contacts } from '../../db/schema';
import { eq, sql, count } from 'drizzle-orm';

export interface AnalyticsSummary {
  totalApplications: number;
  totalInterviews: number;
  totalCompanies: number;
  totalContacts: number;
  pipelineBreakdown: { stage: string; count: number }[];
  interviewStatusBreakdown: { status: string; count: number }[];
  weeklyApplications: { week: string; count: number }[];
}

/**
 * Computes funnel metrics and aggregated stats for the analytics dashboard.
 */
export async function getAnalytics(userId: string): Promise<AnalyticsSummary> {
  // 1. Total counts
  const [appCount] = await db
    .select({ value: count() })
    .from(applications)
    .where(eq(applications.userId, userId));

  const [intCount] = await db
    .select({ value: count() })
    .from(interviews)
    .where(eq(interviews.userId, userId));

  const [compCount] = await db
    .select({ value: count() })
    .from(companies)
    .where(eq(companies.userId, userId));

  const [contCount] = await db
    .select({ value: count() })
    .from(contacts)
    .where(eq(contacts.userId, userId));

  // 2. Pipeline stage breakdown
  const pipelineRows = await db
    .select({
      stage: applications.stage,
      count: count(),
    })
    .from(applications)
    .where(eq(applications.userId, userId))
    .groupBy(applications.stage);

  const pipelineBreakdown = pipelineRows.map((r) => ({
    stage: r.stage,
    count: Number(r.count),
  }));

  // 3. Interview status breakdown
  const interviewRows = await db
    .select({
      status: interviews.status,
      count: count(),
    })
    .from(interviews)
    .where(eq(interviews.userId, userId))
    .groupBy(interviews.status);

  const interviewStatusBreakdown = interviewRows.map((r) => ({
    status: r.status,
    count: Number(r.count),
  }));

  // 4. Weekly application trend (last 8 weeks)
  const weeklyRows = await db
    .select({
      week: sql<string>`to_char(date_trunc('week', ${applications.createdAt}), 'YYYY-MM-DD')`,
      count: count(),
    })
    .from(applications)
    .where(eq(applications.userId, userId))
    .groupBy(sql`date_trunc('week', ${applications.createdAt})`)
    .orderBy(sql`date_trunc('week', ${applications.createdAt})`)
    .limit(8);

  const weeklyApplications = weeklyRows.map((r) => ({
    week: r.week,
    count: Number(r.count),
  }));

  return {
    totalApplications: Number(appCount.value),
    totalInterviews: Number(intCount.value),
    totalCompanies: Number(compCount.value),
    totalContacts: Number(contCount.value),
    pipelineBreakdown,
    interviewStatusBreakdown,
    weeklyApplications,
  };
}
