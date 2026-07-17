import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession, unauthorizedResponse } from '@/services/auth/helpers';
import { getAnalytics } from '@/services/tracker/analytics';

export async function GET(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const analytics = await getAnalytics(session.userId);
    return NextResponse.json({ analytics });
  } catch (error) {
    console.error('GET /analytics error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to fetch analytics' } },
      { status: 500 }
    );
  }
}
