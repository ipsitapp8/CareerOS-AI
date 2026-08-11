import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import { rewriteBullet, rewriteBulletSchema } from '@/services/resume/generate';
import { aiRateLimiter } from '@/lib/rateLimit';
import {
  handleRouteError,
  rateLimitedResponse,
  unauthorizedResponse,
  validationResponse,
} from '@/lib/errors';

/**
 * Rewrites a single resume bullet into stronger, quantified phrasing.
 *
 * Stateless by design: the bullet is sent and three alternatives come back, and nothing is
 * written until the user picks one and the builder saves the resume. That keeps a rejected
 * suggestion from ever touching the stored draft.
 */
export async function POST(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const limit = aiRateLimiter.check(session.userId);
  if (!limit.allowed) {
    return rateLimitedResponse(
      limit.retryAfter,
      'You have exceeded the limit of 5 AI requests per minute. Please try again shortly.'
    );
  }

  try {
    const parsed = rewriteBulletSchema.safeParse(await req.json());
    if (!parsed.success) return validationResponse(parsed.error);

    const result = await rewriteBullet(parsed.data);
    return NextResponse.json(result);
  } catch (error) {
    return handleRouteError('POST /resumes/rewrite', error);
  }
}
