import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import { getMomentum } from '@/services/tracker/momentum';
import { setWeeklyGoal, weeklyGoalSchema } from '@/services/tracker/profile';
import { handleRouteError, unauthorizedResponse, validationResponse } from '@/lib/errors';

export async function GET() {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const momentum = await getMomentum(session.userId);
    return NextResponse.json({ momentum });
  } catch (error) {
    return handleRouteError('GET /momentum', error);
  }
}

/**
 * Updates the weekly application goal, then returns the rescored momentum so the card can
 * update in one round trip rather than a write followed by a refetch.
 */
export async function PUT(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const parsed = weeklyGoalSchema.safeParse(await req.json());
    if (!parsed.success) return validationResponse(parsed.error);

    await setWeeklyGoal(session.userId, parsed.data.weeklyApplicationGoal);
    const momentum = await getMomentum(session.userId);

    return NextResponse.json({ momentum });
  } catch (error) {
    return handleRouteError('PUT /momentum', error);
  }
}
