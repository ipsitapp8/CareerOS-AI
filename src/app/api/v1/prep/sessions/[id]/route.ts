import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import { getSession, completeSession, deleteSession } from '@/services/prep/session';
import { handleRouteError, notFoundResponse, unauthorizedResponse } from '@/lib/errors';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthSession();
  if (!auth) return unauthorizedResponse();

  try {
    const { id } = await params;
    const session = await getSession(auth.userId, id);
    if (!session) return notFoundResponse('Session');
    return NextResponse.json({ session });
  } catch (error) {
    return handleRouteError('GET /prep/sessions/[id]', error);
  }
}

/** Marks the session complete and returns it with its final score. */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthSession();
  if (!auth) return unauthorizedResponse();

  try {
    const { id } = await params;
    const session = await completeSession(auth.userId, id);
    return NextResponse.json({ session });
  } catch (error) {
    return handleRouteError('POST /prep/sessions/[id]', error);
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthSession();
  if (!auth) return unauthorizedResponse();

  try {
    const { id } = await params;
    const deleted = await deleteSession(auth.userId, id);
    if (!deleted) return notFoundResponse('Session');
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return handleRouteError('DELETE /prep/sessions/[id]', error);
  }
}
