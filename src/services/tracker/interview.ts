import { db } from '../../db';
import { interviews, applications, companies } from '../../db/schema';
import { eq, and } from 'drizzle-orm';
import { z } from 'zod';

// --- Zod Schemas ---

export const createInterviewSchema = z.object({
  applicationId: z.string().uuid('Invalid application ID'),
  roundName: z.string().min(1, 'Round name is required').max(255),
  scheduledAt: z.string().min(1, 'Scheduled date/time is required'),
  interviewerNames: z.array(z.string().max(255)).optional().default([]),
  notes: z.string().optional().or(z.literal('')),
});

export const updateInterviewSchema = z.object({
  roundName: z.string().min(1).max(255).optional(),
  scheduledAt: z.string().optional(),
  interviewerNames: z.array(z.string().max(255)).optional(),
  notes: z.string().optional().nullable(),
  status: z.enum(['scheduled', 'completed', 'cancelled']).optional(),
});

export type CreateInterviewInput = z.infer<typeof createInterviewSchema>;
export type UpdateInterviewInput = z.infer<typeof updateInterviewSchema>;

// --- Service Functions ---

/**
 * Lists all interviews for a user, optionally filtered by applicationId.
 * Joins application + company for context display.
 */
export async function getInterviewsByUser(userId: string, applicationId?: string) {
  const baseConditions = [eq(interviews.userId, userId)];
  if (applicationId) {
    baseConditions.push(eq(interviews.applicationId, applicationId));
  }

  const results = await db
    .select({
      id: interviews.id,
      applicationId: interviews.applicationId,
      roundName: interviews.roundName,
      scheduledAt: interviews.scheduledAt,
      interviewerNames: interviews.interviewerNames,
      notes: interviews.notes,
      status: interviews.status,
      createdAt: interviews.createdAt,
      updatedAt: interviews.updatedAt,
      jobTitle: applications.jobTitle,
      companyName: companies.name,
      companyId: companies.id,
    })
    .from(interviews)
    .innerJoin(applications, eq(interviews.applicationId, applications.id))
    .innerJoin(companies, eq(applications.companyId, companies.id))
    .where(and(...baseConditions))
    .orderBy(interviews.scheduledAt);

  return results.map((r) => ({
    id: r.id,
    applicationId: r.applicationId,
    roundName: r.roundName,
    scheduledAt: r.scheduledAt,
    interviewerNames: r.interviewerNames,
    notes: r.notes,
    status: r.status,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    application: {
      jobTitle: r.jobTitle,
      company: { id: r.companyId, name: r.companyName },
    },
  }));
}

/**
 * Creates a new interview round for an application owned by the user.
 */
export async function createInterview(userId: string, input: CreateInterviewInput) {
  // Verify the application belongs to this user
  const [app] = await db
    .select({ id: applications.id })
    .from(applications)
    .where(
      and(
        eq(applications.id, input.applicationId),
        eq(applications.userId, userId)
      )
    )
    .limit(1);

  if (!app) {
    return null; // Application not found or not owned
  }

  const [newInterview] = await db
    .insert(interviews)
    .values({
      userId,
      applicationId: input.applicationId,
      roundName: input.roundName,
      scheduledAt: new Date(input.scheduledAt),
      interviewerNames: input.interviewerNames?.length ? input.interviewerNames : null,
      notes: input.notes || null,
    })
    .returning();

  return newInterview;
}

/**
 * Updates an existing interview owned by the user.
 */
export async function updateInterview(userId: string, interviewId: string, input: UpdateInterviewInput) {
  const [existing] = await db
    .select({ id: interviews.id })
    .from(interviews)
    .where(
      and(
        eq(interviews.id, interviewId),
        eq(interviews.userId, userId)
      )
    )
    .limit(1);

  if (!existing) return null;

  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  if (input.roundName !== undefined) updateData.roundName = input.roundName;
  if (input.scheduledAt !== undefined) updateData.scheduledAt = new Date(input.scheduledAt);
  if (input.interviewerNames !== undefined) updateData.interviewerNames = input.interviewerNames;
  if (input.notes !== undefined) updateData.notes = input.notes || null;
  if (input.status !== undefined) updateData.status = input.status;

  const [updated] = await db
    .update(interviews)
    .set(updateData)
    .where(
      and(
        eq(interviews.id, interviewId),
        eq(interviews.userId, userId)
      )
    )
    .returning();

  return updated;
}

/**
 * Deletes an interview owned by the user.
 */
export async function deleteInterview(userId: string, interviewId: string) {
  const [existing] = await db
    .select({ id: interviews.id })
    .from(interviews)
    .where(
      and(
        eq(interviews.id, interviewId),
        eq(interviews.userId, userId)
      )
    )
    .limit(1);

  if (!existing) return false;

  await db
    .delete(interviews)
    .where(
      and(
        eq(interviews.id, interviewId),
        eq(interviews.userId, userId)
      )
    );

  return true;
}
