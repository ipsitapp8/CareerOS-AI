import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import { setResumeVisibility, publishResumeSchema } from '@/services/resume/publish';
import { handleRouteError, unauthorizedResponse, validationResponse } from '@/lib/errors';

/**
 * Publishes a resume to `/r/<slug>`, or takes it back down.
 *
 * `setResumeVisibility` scopes its write to the session user, so this cannot be used to
 * publish — or unpublish — somebody else's resume.
 */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { id } = await params;

  try {
    const parsed = publishResumeSchema.safeParse(await req.json());
    if (!parsed.success) return validationResponse(parsed.error);

    const result = await setResumeVisibility(session.userId, id, parsed.data);
    return NextResponse.json({ resume: result });
  } catch (error) {
    return handleRouteError('PUT /resumes/:id/publish', error);
  }
}
