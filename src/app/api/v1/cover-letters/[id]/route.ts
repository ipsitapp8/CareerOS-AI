import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import { deleteCoverLetter } from '@/services/tracker/coverLetter';
import { handleRouteError, notFoundResponse, unauthorizedResponse } from '@/lib/errors';

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { id } = await params;

  try {
    const deleted = await deleteCoverLetter(session.userId, id);
    if (!deleted) return notFoundResponse('Cover letter');

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return handleRouteError('DELETE /cover-letters/:id', error);
  }
}
