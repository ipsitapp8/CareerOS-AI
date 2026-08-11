import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import { getResume, updateResume } from '@/services/tracker/resume';
import { parseMarkdownToResumeData } from '@/services/resume/import';
import { handleRouteError, notFoundResponse, unauthorizedResponse } from '@/lib/errors';

/**
 * Parses a Markdown resume into the structured form so it can be opened in the builder.
 *
 * Idempotent: converting an already-structured resume returns it untouched rather than
 * re-parsing the generated Markdown, which would be a lossy round trip.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { id } = await params;

  try {
    const resume = await getResume(session.userId, id);
    if (!resume) return notFoundResponse('Resume');

    if (resume.data) {
      return NextResponse.json({ resume, converted: false });
    }

    const data = parseMarkdownToResumeData(resume.content);
    const updated = await updateResume(session.userId, id, { data });

    return NextResponse.json({ resume: updated, converted: true });
  } catch (error) {
    return handleRouteError('POST /resumes/:id/convert', error);
  }
}
