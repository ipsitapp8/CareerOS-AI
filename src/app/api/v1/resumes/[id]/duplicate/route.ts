import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession, unauthorizedResponse } from '@/services/auth/helpers';
import { duplicateResume } from '@/services/tracker/resume';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { id } = await params;

  try {
    const duplicated = await duplicateResume(session.userId, id);
    if (!duplicated) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Resume not found' } },
        { status: 404 }
      );
    }
    return NextResponse.json({ resume: duplicated }, { status: 201 });
  } catch (error) {
    console.error('POST /resumes/:id/duplicate error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to duplicate resume' } },
      { status: 500 }
    );
  }
}
