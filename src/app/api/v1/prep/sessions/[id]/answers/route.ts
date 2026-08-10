import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession } from '@/services/auth/helpers';
import { submitAnswer, submitAnswerSchema } from '@/services/prep/session';
import { handleRouteError, unauthorizedResponse, validationResponse } from '@/lib/errors';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await getAuthSession();
  if (!auth) return unauthorizedResponse();

  try {
    const { id } = await params;
    const parsed = submitAnswerSchema.safeParse(await req.json());
    if (!parsed.success) return validationResponse(parsed.error);

    const result = await submitAnswer(auth.userId, id, parsed.data);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleRouteError('POST /prep/sessions/[id]/answers', error);
  }
}
