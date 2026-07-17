import { db } from '../../db';
import { applications, companies } from '../../db/schema';
import { eq, and, sql } from 'drizzle-orm';
import { z } from 'zod';

// --- Zod Schemas ---

export const createApplicationSchema = z.object({
  jobTitle: z.string().min(1, 'Job title is required').max(255),
  companyName: z.string().min(1, 'Company name is required').max(255),
  stage: z.enum(['wishlist', 'applied', 'interviewing', 'offer', 'rejected']).default('wishlist'),
  jobUrl: z.string().url().max(2048).optional().or(z.literal('')),
  salaryRange: z.string().max(100).optional().or(z.literal('')),
  targetDate: z.string().optional().or(z.literal('')),
  referralInfo: z.string().optional().or(z.literal('')),
});

export const updateApplicationSchema = z.object({
  jobTitle: z.string().min(1).max(255).optional(),
  stage: z.enum(['wishlist', 'applied', 'interviewing', 'offer', 'rejected']).optional(),
  jobUrl: z.string().url().max(2048).optional().nullable().or(z.literal('')),
  salaryRange: z.string().max(100).optional().nullable().or(z.literal('')),
  targetDate: z.string().optional().nullable().or(z.literal('')),
  referralInfo: z.string().optional().nullable().or(z.literal('')),
  position: z.number().int().min(0).optional(),
});

export const reorderSchema = z.object({
  reorders: z.array(z.object({
    id: z.string().uuid(),
    stage: z.enum(['wishlist', 'applied', 'interviewing', 'offer', 'rejected']),
    position: z.number().int().min(0),
  })),
});

export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;
export type UpdateApplicationInput = z.infer<typeof updateApplicationSchema>;
export type ReorderInput = z.infer<typeof reorderSchema>;

// --- Service Functions ---

/**
 * Fetches all applications for a given user, joining company info.
 */
export async function getApplicationsByUser(userId: string) {
  const results = await db
    .select({
      id: applications.id,
      jobTitle: applications.jobTitle,
      jobUrl: applications.jobUrl,
      salaryRange: applications.salaryRange,
      stage: applications.stage,
      position: applications.position,
      referralInfo: applications.referralInfo,
      targetDate: applications.targetDate,
      createdAt: applications.createdAt,
      updatedAt: applications.updatedAt,
      companyId: companies.id,
      companyName: companies.name,
    })
    .from(applications)
    .innerJoin(companies, eq(applications.companyId, companies.id))
    .where(eq(applications.userId, userId))
    .orderBy(applications.position);

  return results.map((r) => ({
    id: r.id,
    jobTitle: r.jobTitle,
    jobUrl: r.jobUrl,
    salaryRange: r.salaryRange,
    stage: r.stage,
    position: r.position,
    referralInfo: r.referralInfo,
    targetDate: r.targetDate,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    company: {
      id: r.companyId,
      name: r.companyName,
    },
  }));
}

/**
 * Creates a new application, upserting the company record if needed.
 */
export async function createApplication(userId: string, input: CreateApplicationInput) {
  const normalizedCompanyName = input.companyName.trim();

  return await db.transaction(async (tx) => {
    // Upsert company: find existing or create new
    const [existingCompany] = await tx
      .select({ id: companies.id })
      .from(companies)
      .where(
        and(
          eq(companies.userId, userId),
          eq(companies.name, normalizedCompanyName)
        )
      )
      .limit(1);

    let companyId: string;

    if (existingCompany) {
      companyId = existingCompany.id;
    } else {
      const [newCompany] = await tx
        .insert(companies)
        .values({
          userId,
          name: normalizedCompanyName,
        })
        .returning({ id: companies.id });
      companyId = newCompany.id;
    }

    // Get max position in the target stage
    const [maxPos] = await tx
      .select({ maxPosition: sql<number>`COALESCE(MAX(${applications.position}), -1)` })
      .from(applications)
      .where(
        and(
          eq(applications.userId, userId),
          eq(applications.stage, input.stage)
        )
      );

    const nextPosition = (maxPos?.maxPosition ?? -1) + 1;

    const [newApp] = await tx
      .insert(applications)
      .values({
        userId,
        companyId,
        jobTitle: input.jobTitle,
        jobUrl: input.jobUrl || null,
        salaryRange: input.salaryRange || null,
        stage: input.stage,
        position: nextPosition,
        targetDate: input.targetDate || null,
        referralInfo: input.referralInfo || null,
      })
      .returning();

    return {
      ...newApp,
      company: { id: companyId, name: normalizedCompanyName },
    };
  });
}

/**
 * Updates an existing application owned by the user.
 */
export async function updateApplication(userId: string, appId: string, input: UpdateApplicationInput) {
  const [existing] = await db
    .select({ id: applications.id })
    .from(applications)
    .where(
      and(
        eq(applications.id, appId),
        eq(applications.userId, userId)
      )
    )
    .limit(1);

  if (!existing) {
    return null;
  }

  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  if (input.jobTitle !== undefined) updateData.jobTitle = input.jobTitle;
  if (input.stage !== undefined) updateData.stage = input.stage;
  if (input.jobUrl !== undefined) updateData.jobUrl = input.jobUrl || null;
  if (input.salaryRange !== undefined) updateData.salaryRange = input.salaryRange || null;
  if (input.targetDate !== undefined) updateData.targetDate = input.targetDate || null;
  if (input.referralInfo !== undefined) updateData.referralInfo = input.referralInfo || null;
  if (input.position !== undefined) updateData.position = input.position;

  const [updated] = await db
    .update(applications)
    .set(updateData)
    .where(
      and(
        eq(applications.id, appId),
        eq(applications.userId, userId)
      )
    )
    .returning();

  return updated;
}

/**
 * Deletes an application owned by the user.
 */
export async function deleteApplication(userId: string, appId: string) {
  const [existing] = await db
    .select({ id: applications.id })
    .from(applications)
    .where(
      and(
        eq(applications.id, appId),
        eq(applications.userId, userId)
      )
    )
    .limit(1);

  if (!existing) {
    return false;
  }

  await db
    .delete(applications)
    .where(
      and(
        eq(applications.id, appId),
        eq(applications.userId, userId)
      )
    );

  return true;
}

/**
 * Bulk reorder applications (stage + position updates).
 */
export async function reorderApplications(userId: string, input: ReorderInput) {
  await db.transaction(async (tx) => {
    for (const item of input.reorders) {
      await tx
        .update(applications)
        .set({
          stage: item.stage,
          position: item.position,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(applications.id, item.id),
            eq(applications.userId, userId)
          )
        );
    }
  });
}
