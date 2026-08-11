import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '../../db';
import { profiles, users } from '../../db/schema';
import { AppError } from '../../lib/errors';

export const weeklyGoalSchema = z.object({
  weeklyApplicationGoal: z
    .number()
    .int('Set a whole number of applications')
    .min(1, 'Aim for at least one application a week')
    .max(100, 'That is more than anyone can tailor properly — pick 100 or fewer'),
});

export type WeeklyGoalInput = z.infer<typeof weeklyGoalSchema>;

/**
 * Sets the weekly application goal.
 *
 * Signup creates a profile row, so the update below normally succeeds outright. The insert
 * fallback covers accounts created before that was true — without it, those users could
 * change the goal in the UI and have it silently not persist.
 */
export async function setWeeklyGoal(userId: string, goal: number): Promise<void> {
  const updated = await db
    .update(profiles)
    .set({ weeklyApplicationGoal: goal, updatedAt: new Date() })
    .where(eq(profiles.id, userId))
    .returning({ id: profiles.id });

  if (updated.length > 0) return;

  const [user] = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) throw new AppError('NOT_FOUND', 'Account not found');

  await db.insert(profiles).values({
    id: userId,
    // `fullName` is NOT NULL and this path has nothing better to use. The user can correct
    // it wherever their name is displayed; blocking the goal update over it would be worse.
    fullName: user.email.split('@')[0],
    weeklyApplicationGoal: goal,
  });
}
