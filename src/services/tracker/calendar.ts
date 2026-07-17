import { db } from '../../db';
import { interviews, applications, companies } from '../../db/schema';
import { eq, and, gte, lte } from 'drizzle-orm';

export interface CalendarEvent {
  type: 'interview' | 'deadline';
  id: string;
  title: string;
  date: string;
  status: string;
}

/**
 * Aggregates interview dates and application target dates into a unified
 * calendar event list for a given month/year.
 */
export async function getCalendarEvents(
  userId: string,
  month: number,
  year: number
): Promise<CalendarEvent[]> {
  // Build date range for the given month
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0, 23, 59, 59, 999); // last ms of last day

  const events: CalendarEvent[] = [];

  // 1. Fetch interviews scheduled in this month
  const interviewResults = await db
    .select({
      id: interviews.id,
      roundName: interviews.roundName,
      scheduledAt: interviews.scheduledAt,
      status: interviews.status,
      jobTitle: applications.jobTitle,
      companyName: companies.name,
    })
    .from(interviews)
    .innerJoin(applications, eq(interviews.applicationId, applications.id))
    .innerJoin(companies, eq(applications.companyId, companies.id))
    .where(
      and(
        eq(interviews.userId, userId),
        gte(interviews.scheduledAt, startDate),
        lte(interviews.scheduledAt, endDate)
      )
    )
    .orderBy(interviews.scheduledAt);

  for (const row of interviewResults) {
    events.push({
      type: 'interview',
      id: row.id,
      title: `${row.roundName} — ${row.companyName}`,
      date: row.scheduledAt.toISOString(),
      status: row.status,
    });
  }

  // 2. Fetch applications with target dates in this month
  // target_date is a DATE column (string 'YYYY-MM-DD'), so compare as strings
  const startStr = `${year}-${String(month).padStart(2, '0')}-01`;
  const endDay = endDate.getDate();
  const endStr = `${year}-${String(month).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`;

  const appResults = await db
    .select({
      id: applications.id,
      jobTitle: applications.jobTitle,
      targetDate: applications.targetDate,
      stage: applications.stage,
      companyName: companies.name,
    })
    .from(applications)
    .innerJoin(companies, eq(applications.companyId, companies.id))
    .where(
      and(
        eq(applications.userId, userId),
        gte(applications.targetDate, startStr),
        lte(applications.targetDate, endStr)
      )
    )
    .orderBy(applications.targetDate);

  for (const row of appResults) {
    if (row.targetDate) {
      events.push({
        type: 'deadline',
        id: row.id,
        title: `Apply to ${row.companyName} — ${row.jobTitle}`,
        date: row.targetDate,
        status: row.stage,
      });
    }
  }

  return events;
}
