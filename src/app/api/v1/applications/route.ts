import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession, unauthorizedResponse } from '../../../../services/auth/helpers';
import {
  getApplicationsByUser,
  createApplication,
  createApplicationSchema,
} from '../../../../services/tracker/service';

export async function GET() {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const apps = await getApplicationsByUser(session.userId);
    return NextResponse.json({ applications: apps });
  } catch (error) {
    console.error('GET /applications error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to fetch applications' } },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const body = await req.json();
    const parsed = createApplicationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_FAILED', message: parsed.error.issues[0].message } },
        { status: 400 }
      );
    }

    const newApp = await createApplication(session.userId, parsed.data);
    return NextResponse.json({ application: newApp }, { status: 201 });
  } catch (error) {
    console.error('POST /applications error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to create application' } },
      { status: 500 }
    );
  }
}
