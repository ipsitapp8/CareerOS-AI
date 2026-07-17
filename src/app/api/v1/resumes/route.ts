import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession, unauthorizedResponse } from '@/services/auth/helpers';
import { listResumes, createResume, createResumeSchema } from '@/services/tracker/resume';

export async function GET(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const list = await listResumes(session.userId);
    return NextResponse.json({ resumes: list });
  } catch (error) {
    console.error('GET /resumes error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to fetch resumes' } },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const body = await req.json();
    const parsed = createResumeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_FAILED', message: parsed.error.issues[0].message } },
        { status: 400 }
      );
    }

    const result = await createResume(session.userId, parsed.data);
    return NextResponse.json({ resume: result }, { status: 201 });
  } catch (error) {
    console.error('POST /resumes error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to create resume' } },
      { status: 500 }
    );
  }
}
