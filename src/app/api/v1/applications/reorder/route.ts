import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession, unauthorizedResponse } from '../../../../../services/auth/helpers';
import { reorderApplications, reorderSchema } from '../../../../../services/tracker/service';

export async function PUT(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const body = await req.json();
    const parsed = reorderSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_FAILED', message: parsed.error.issues[0].message } },
        { status: 400 }
      );
    }

    await reorderApplications(session.userId, parsed.data);

    return NextResponse.json({ status: 'success', message: 'Pipeline positions updated' });
  } catch (error) {
    console.error('PUT /applications/reorder error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to reorder applications' } },
      { status: 500 }
    );
  }
}
