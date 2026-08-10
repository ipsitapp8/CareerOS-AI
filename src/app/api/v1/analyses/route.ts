import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import { runAnalysis, listAnalyses, createAnalysisSchema } from '@/services/tracker/ai';
import { aiRateLimiter } from '@/lib/rateLimit';
import {
  errorResponse,
  handleRouteError,
  rateLimitedResponse,
  unauthorizedResponse,
  validationResponse,
} from '@/lib/errors';
import { z } from 'zod';

export async function GET(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const rawId = new URL(req.url).searchParams.get('applicationId');
  // Guard the filter before it reaches a uuid column, where a malformed value would
  // surface as a database error rather than a 400.
  if (rawId !== null && !z.uuid().safeParse(rawId).success) {
    return errorResponse('VALIDATION_FAILED', 'applicationId must be a valid UUID');
  }
  const applicationId = rawId ?? undefined;

  try {
    const analyses = await listAnalyses(session.userId, applicationId);
    return NextResponse.json({ analyses });
  } catch (error) {
    return handleRouteError('GET /analyses', error);
  }
}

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
    const parsed = createAnalysisSchema.safeParse(await req.json());
    if (!parsed.success) return validationResponse(parsed.error);

    const analysis = await runAnalysis(session.userId, parsed.data);
    return NextResponse.json({ analysis }, { status: 201 });
  } catch (error) {
    return handleRouteError('POST /analyses', error);
  }
}
