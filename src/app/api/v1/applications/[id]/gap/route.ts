import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import { getKeywordGap } from '@/services/tracker/jobPosting';
import { handleRouteError, unauthorizedResponse } from '@/lib/errors';

/**
 * Keyword coverage of a resume against a stored job posting.
 *
 * Read-only and computed entirely from data already held, so it runs no model call and is
 * not rate limited — the gap view refreshes whenever the user switches resume.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { id } = await params;
  const resumeId = req.nextUrl.searchParams.get('resumeId') ?? undefined;

  try {
    const gap = await getKeywordGap(session.userId, id, resumeId);
    return NextResponse.json({ gap });
  } catch (error) {
    return handleRouteError('GET /applications/:id/gap', error);
  }
}
