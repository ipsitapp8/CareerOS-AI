import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession, unauthorizedResponse } from '../../../../services/auth/helpers';
import {
  getInterviewsByUser,
  createInterview,
  createInterviewSchema,
} from '../../../../services/tracker/interview';

export async function GET(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { searchParams } = new URL(req.url);
  const applicationId = searchParams.get('applicationId') || undefined;

  try {
    const list = await getInterviewsByUser(session.userId, applicationId);
    return NextResponse.json({ interviews: list });
  } catch (error) {
    console.error('GET /interviews error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to fetch interviews' } },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const body = await req.json();
    const parsed = createInterviewSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_FAILED', message: parsed.error.issues[0].message } },
        { status: 400 }
      );
    }

    const result = await createInterview(session.userId, parsed.data);

    if (!result) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Application not found' } },
        { status: 404 }
      );
    }

    return NextResponse.json({ interview: result }, { status: 201 });
  } catch (error) {
    console.error('POST /interviews error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to create interview' } },
      { status: 500 }
    );
  }
}
