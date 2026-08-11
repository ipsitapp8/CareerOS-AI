import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import { generateResume, generateResumeSchema } from '@/services/resume/generate';
import { createResume } from '@/services/tracker/resume';
import { aiRateLimiter } from '@/lib/rateLimit';
import {
  handleRouteError,
  rateLimitedResponse,
  unauthorizedResponse,
  validationResponse,
} from '@/lib/errors';

/**
 * Builds a resume from a short brief and saves it as a new draft.
 *
 * Generation and persistence are one call rather than two because a generated resume the
 * user never gets to keep is worse than useless — a dropped connection between "generate"
 * and "save" would lose work that cost a model call to produce.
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
    const parsed = generateResumeSchema.safeParse(await req.json());
    if (!parsed.success) return validationResponse(parsed.error);

    const generated = await generateResume(parsed.data);

    const resume = await createResume(session.userId, {
      title: `${parsed.data.targetRole} — ${parsed.data.fullName}`,
      data: generated.data,
    });

    // `source` tells the client whether this came from the model or the offline template
    // path, so the UI can label it honestly instead of implying an AI wrote every draft.
    return NextResponse.json({ resume, source: generated.source }, { status: 201 });
  } catch (error) {
    return handleRouteError('POST /resumes/generate', error);
  }
}
