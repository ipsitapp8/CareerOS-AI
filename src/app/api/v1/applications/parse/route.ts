import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import {
  createApplicationFromPosting,
  parseJobPostingSchema,
} from '@/services/tracker/jobPosting';
import { aiRateLimiter } from '@/lib/rateLimit';
import {
  handleRouteError,
  rateLimitedResponse,
  unauthorizedResponse,
  validationResponse,
} from '@/lib/errors';

/**
 * Creates an application from a pasted job description.
 *
 * Rate limited alongside the other model-backed endpoints: parsing calls out to the provider
 * when one is configured, and the fallback path is cheap enough that a shared limit costs
 * nothing.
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
    const parsed = parseJobPostingSchema.safeParse(await req.json());
    if (!parsed.success) return validationResponse(parsed.error);

    const result = await createApplicationFromPosting(session.userId, parsed.data);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleRouteError('POST /applications/parse', error);
  }
}
