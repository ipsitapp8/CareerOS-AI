import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession, unauthorizedResponse } from '../../../../../services/auth/helpers';
import {
  updateInterview,
  deleteInterview,
  updateInterviewSchema,
} from '../../../../../services/tracker/interview';

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { id } = await params;

  try {
    const body = await req.json();
    const parsed = updateInterviewSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_FAILED', message: parsed.error.issues[0].message } },
        { status: 400 }
      );
    }

    const updated = await updateInterview(session.userId, id, parsed.data);

    if (!updated) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Interview not found' } },
        { status: 404 }
      );
    }

    return NextResponse.json({ interview: updated });
  } catch (error) {
    console.error('PUT /interviews/:id error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to update interview' } },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { id } = await params;

  try {
    const deleted = await deleteInterview(session.userId, id);

    if (!deleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Interview not found' } },
        { status: 404 }
      );
    }

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error('DELETE /interviews/:id error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to delete interview' } },
      { status: 500 }
    );
  }
}
