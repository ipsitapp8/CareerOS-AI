import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import { startSession, listSessions, startSessionSchema } from '@/services/prep/session';
import { handleRouteError, unauthorizedResponse, validationResponse } from '@/lib/errors';

export async function GET() {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const sessions = await listSessions(session.userId);
    return NextResponse.json({ sessions });
  } catch (error) {
    return handleRouteError('GET /prep/sessions', error);
  }
}

export async function POST(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const parsed = startSessionSchema.safeParse(await req.json());
    if (!parsed.success) return validationResponse(parsed.error);

    const created = await startSession(session.userId, parsed.data);
    return NextResponse.json({ session: created }, { status: 201 });
  } catch (error) {
    return handleRouteError('POST /prep/sessions', error);
  }
}
