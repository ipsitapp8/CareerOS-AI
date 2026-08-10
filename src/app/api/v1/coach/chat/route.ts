import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import {
  getChatHistory,
  sendMessageToCoach,
  clearChatLogs,
  sendMessageSchema,
} from '@/services/tracker/coach';
import { aiRateLimiter } from '@/lib/rateLimit';
import {
  handleRouteError,
  rateLimitedResponse,
  unauthorizedResponse,
  validationResponse,
} from '@/lib/errors';

export async function GET() {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const history = await getChatHistory(session.userId);
    return NextResponse.json({ history });
  } catch (error) {
    return handleRouteError('GET /coach/chat', error);
  }
}

export async function POST(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const limit = aiRateLimiter.check(session.userId);
  if (!limit.allowed) {
    return rateLimitedResponse(
      limit.retryAfter,
      'You have exceeded the limit of 5 AI requests per minute. Please try again shortly.'
    );
  }

  try {
    const parsed = sendMessageSchema.safeParse(await req.json());
    if (!parsed.success) return validationResponse(parsed.error);

    const message = await sendMessageToCoach(session.userId, parsed.data);
    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    return handleRouteError('POST /coach/chat', error);
  }
}

export async function DELETE() {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    await clearChatLogs(session.userId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return handleRouteError('DELETE /coach/chat', error);
  }
}
