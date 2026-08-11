import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import {
  createCoverLetter,
  createCoverLetterSchema,
  listCoverLetters,
} from '@/services/tracker/coverLetter';
import { aiRateLimiter } from '@/lib/rateLimit';
import {
  handleRouteError,
  rateLimitedResponse,
  unauthorizedResponse,
  validationResponse,
} from '@/lib/errors';

export async function GET(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const applicationId = req.nextUrl.searchParams.get('applicationId') ?? undefined;

  try {
    const letters = await listCoverLetters(session.userId, applicationId);
    return NextResponse.json({ coverLetters: letters });
  } catch (error) {
    return handleRouteError('GET /cover-letters', error);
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
    const parsed = createCoverLetterSchema.safeParse(await req.json());
    if (!parsed.success) return validationResponse(parsed.error);

    const letter = await createCoverLetter(session.userId, parsed.data);
    return NextResponse.json({ coverLetter: letter }, { status: 201 });
  } catch (error) {
    return handleRouteError('POST /cover-letters', error);
  }
}
