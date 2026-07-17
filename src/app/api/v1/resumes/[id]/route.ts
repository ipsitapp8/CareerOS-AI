import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession, unauthorizedResponse } from '@/services/auth/helpers';
import { getResume, updateResume, deleteResume, updateResumeSchema } from '@/services/tracker/resume';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { id } = await params;

  try {
    const resume = await getResume(session.userId, id);
    if (!resume) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Resume not found' } },
        { status: 404 }
      );
    }
    return NextResponse.json({ resume });
  } catch (error) {
    console.error('GET /resumes/:id error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to fetch resume' } },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { id } = await params;

  try {
    const body = await req.json();
    const parsed = updateResumeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_FAILED', message: parsed.error.issues[0].message } },
        { status: 400 }
      );
    }

    const updated = await updateResume(session.userId, id, parsed.data);
    if (!updated) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Resume not found' } },
        { status: 404 }
      );
    }
    return NextResponse.json({ resume: updated });
  } catch (error) {
    console.error('PUT /resumes/:id error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to update resume' } },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { id } = await params;

  try {
    const success = await deleteResume(session.userId, id);
    if (!success) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Resume not found' } },
        { status: 404 }
      );
    }
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error('DELETE /resumes/:id error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to delete resume' } },
      { status: 500 }
    );
  }
}
