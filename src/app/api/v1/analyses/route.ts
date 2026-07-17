import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession, unauthorizedResponse } from '@/services/auth/helpers';
import { runAnalysis, listAnalyses, createAnalysisSchema } from '@/services/tracker/ai';
import { aiRateLimiter } from '@/services/tracker/rateLimiter';


export async function GET(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { searchParams } = new URL(req.url);
  const applicationId = searchParams.get('applicationId') || undefined;

  try {
    const list = await listAnalyses(session.userId, applicationId);
    return NextResponse.json({ analyses: list });
  } catch (error) {
    console.error('GET /analyses error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to fetch analyses' } },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  if (!aiRateLimiter.checkLimit(session.userId)) {
    return NextResponse.json(
      { error: { code: 'TOO_MANY_REQUESTS', message: 'You have exceeded the maximum limit of 5 AI requests per minute.' } },
      { status: 429 }
    );
  }


  try {
    const body = await req.json();
    const parsed = createAnalysisSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_FAILED', message: parsed.error.issues[0].message } },
        { status: 400 }
      );
    }

    const result = await runAnalysis(session.userId, parsed.data);
    if ('error' in result) {
      return NextResponse.json(
        { error: { code: 'BAD_REQUEST', message: result.error } },
        { status: 400 }
      );
    }

    return NextResponse.json({ analysis: result.analysis }, { status: 201 });
  } catch (error) {
    console.error('POST /analyses error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to run analysis' } },
      { status: 500 }
    );
  }
}
