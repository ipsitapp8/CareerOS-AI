import { NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import { seedDemoData, resetDemoData } from '@/services/demo/seed';
import { handleRouteError, rateLimitedResponse, unauthorizedResponse } from '@/lib/errors';
import { RateLimiter } from '@/lib/rateLimit';

/**
 * Seeding rewrites the caller's whole workspace, so it is limited more tightly than the
 * read endpoints — this is a demo affordance, not something to hammer.
 */
const seedLimiter = new RateLimiter({ limit: 3, windowMs: 60_000 });

/** Replaces the signed-in user's workspace with the sample dataset. */
export async function POST() {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const limit = seedLimiter.check(session.userId);
  if (!limit.allowed) {
    return rateLimitedResponse(limit.retryAfter, 'Please wait a moment before seeding again.');
  }

  try {
    const summary = await seedDemoData(session.userId);
    return NextResponse.json({ seeded: summary }, { status: 201 });
  } catch (error) {
    return handleRouteError('POST /demo', error);
  }
}

/** Clears everything the seeder creates, leaving the account itself in place. */
export async function DELETE() {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const limit = seedLimiter.check(session.userId);
  if (!limit.allowed) {
    return rateLimitedResponse(limit.retryAfter, 'Please wait a moment before resetting again.');
  }

  try {
    await resetDemoData(session.userId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return handleRouteError('DELETE /demo', error);
  }
}
