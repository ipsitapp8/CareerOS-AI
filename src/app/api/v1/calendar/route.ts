import { NextRequest, NextResponse } from 'next/server';
import { getAuthSession, unauthorizedResponse } from '../../../../services/auth/helpers';
import { getCalendarEvents } from '../../../../services/tracker/calendar';

export async function GET(req: NextRequest) {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  const { searchParams } = new URL(req.url);
  const monthStr = searchParams.get('month');
  const yearStr = searchParams.get('year');

  const now = new Date();
  const month = monthStr ? parseInt(monthStr, 10) : now.getMonth() + 1;
  const year = yearStr ? parseInt(yearStr, 10) : now.getFullYear();

  if (isNaN(month) || isNaN(year) || month < 1 || month > 12) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_FAILED', message: 'Invalid month or year' } },
      { status: 400 }
    );
  }

  try {
    const events = await getCalendarEvents(session.userId, month, year);
    return NextResponse.json({ events, month, year });
  } catch (error) {
    console.error('GET /calendar error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to fetch calendar events' } },
      { status: 500 }
    );
  }
}
