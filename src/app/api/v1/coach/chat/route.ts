import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession, unauthorizedResponse } from '@/services/auth/helpers';
import { getChatHistory, sendMessageToCoach, clearChatLogs, sendMessageSchema } from '@/services/tracker/coach';
import { aiRateLimiter } from '@/services/tracker/rateLimiter';


export async function GET(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const history = await getChatHistory(session.userId);
    return NextResponse.json({ history });
  } catch (error) {
    console.error('GET /coach/chat error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to fetch chat logs' } },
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
    const parsed = sendMessageSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_FAILED', message: parsed.error.issues[0].message } },
        { status: 400 }
      );
    }

    const reply = await sendMessageToCoach(session.userId, parsed.data);
    return NextResponse.json({ message: reply }, { status: 201 });
  } catch (error) {
    console.error('POST /coach/chat error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to process message' } },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    await clearChatLogs(session.userId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error('DELETE /coach/chat error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to clear chat logs' } },
      { status: 500 }
    );
  }
}
