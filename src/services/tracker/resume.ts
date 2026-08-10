import { db } from '../../db';
import { resumes } from '../../db/schema';
import { eq, and, not } from 'drizzle-orm';
import { z } from 'zod';

export const createResumeSchema = z.object({
  title: z.string().min(1, 'Title is required').max(255),
  content: z.string().optional(),
});

export const updateResumeSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  content: z.string().optional(),
  isActive: z.boolean().optional(),
});

export type CreateResumeInput = z.infer<typeof createResumeSchema>;
export type UpdateResumeInput = z.infer<typeof updateResumeSchema>;

export const DEFAULT_RESUME_TEMPLATE = `# John Doe
Email: john.doe@example.com | Phone: (123) 456-7890 | LinkedIn: linkedin.com/in/johndoe

## Professional Summary
Detail-oriented and results-driven software engineer with 3+ years of experience building scalable web applications. Proven track record of optimizing database queries, implementing modern responsive frontends, and deploying microservices.

## Experience

### Senior Software Engineer | Tech Corp
*June 2024 - Present*
- Led a team of 4 engineers to rebuild the analytics dashboard, reducing page load latency by 45%.
- Integrated AI features utilizing Claude API to dynamically summarize profile activity streams.
- Designed database schemas in PostgreSQL with Drizzle ORM to maintain clean relations.

### Software Engineer | Startup Inc
*January 2022 - May 2024*
- Developed and maintained frontends using React, TypeScript, and standard CSS modules.
- Written automated tests in Playwright and Jest to cover critical auth and application funnels.
- Maintained CI/CD pipelines, optimizing build times by 30%.

## Education

### Bachelor of Science in Computer Science | State University
*2018 - 2022*
- GPA: 3.8/4.0
- Key coursework: Data Structures, Algorithms, Software Engineering, Database Systems.

## Skills
- **Languages:** JavaScript, TypeScript, HTML, CSS, SQL, Python
- **Frameworks & Libs:** Next.js, React, Node.js, Express
- **Tools:** Git, Docker, AWS, PostgreSQL, Drizzle ORM
`;

/**
 * Lists all resumes for a user.
 */
export async function listResumes(userId: string) {
  return db
    .select({
      id: resumes.id,
      title: resumes.title,
      isActive: resumes.isActive,
      createdAt: resumes.createdAt,
      updatedAt: resumes.updatedAt,
    })
    .from(resumes)
    .where(eq(resumes.userId, userId))
    .orderBy(resumes.updatedAt);
}

/**
 * Gets a single resume for a user.
 */
export async function getResume(userId: string, id: string) {
  const [record] = await db
    .select()
    .from(resumes)
    .where(and(eq(resumes.id, id), eq(resumes.userId, userId)))
    .limit(1);
  return record ?? null;
}

/**
 * Creates a new resume draft.
 * If isActive is true, updates other resumes to inactive.
 */
export async function createResume(userId: string, input: CreateResumeInput) {
  const content = input.content ?? DEFAULT_RESUME_TEMPLATE;

  const [newResume] = await db
    .insert(resumes)
    .values({
      userId,
      title: input.title,
      content,
      isActive: false,
    })
    .returning();

  return newResume;
}

/**
 * Updates a resume.
 * If setting isActive: true, updates all other user resumes to isActive: false.
 */
export async function updateResume(userId: string, id: string, input: UpdateResumeInput) {
  // Verify ownership
  const [existing] = await db
    .select({ id: resumes.id })
    .from(resumes)
    .where(and(eq(resumes.id, id), eq(resumes.userId, userId)))
    .limit(1);

  if (!existing) return null;

  // Only the fields actually present in the request are written, so a partial update never
  // clobbers untouched columns.
  const updateData: Partial<typeof resumes.$inferInsert> = { updatedAt: new Date() };
  if (input.title !== undefined) updateData.title = input.title;
  if (input.content !== undefined) updateData.content = input.content;
  if (input.isActive !== undefined) updateData.isActive = input.isActive;

  // Perform updates
  return await db.transaction(async (tx) => {
    if (input.isActive === true) {
      // Set all other resumes to inactive
      await tx
        .update(resumes)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(eq(resumes.userId, userId), not(eq(resumes.id, id))));
    }

    const [updated] = await tx
      .update(resumes)
      .set(updateData)
      .where(and(eq(resumes.id, id), eq(resumes.userId, userId)))
      .returning();

    return updated;
  });
}

/**
 * Deletes a resume.
 */
export async function deleteResume(userId: string, id: string) {
  // Verify ownership
  const [existing] = await db
    .select({ id: resumes.id })
    .from(resumes)
    .where(and(eq(resumes.id, id), eq(resumes.userId, userId)))
    .limit(1);

  if (!existing) return false;

  await db
    .delete(resumes)
    .where(and(eq(resumes.id, id), eq(resumes.userId, userId)));

  return true;
}

/**
 * Duplicates a resume.
 */
export async function duplicateResume(userId: string, id: string) {
  const original = await getResume(userId, id);
  if (!original) return null;

  const [duplicated] = await db
    .insert(resumes)
    .values({
      userId,
      title: `Copy of ${original.title}`,
      content: original.content,
      isActive: false,
    })
    .returning();

  return duplicated;
}
