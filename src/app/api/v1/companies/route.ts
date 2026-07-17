import { NextResponse } from 'next/server';
import { getAuthSession, unauthorizedResponse } from '../../../../services/auth/helpers';
import { getCompaniesByUser } from '../../../../services/tracker/company';

export async function GET() {
  const session = await getAuthSession();
  if (!session) return unauthorizedResponse();

  try {
    const list = await getCompaniesByUser(session.userId);
    return NextResponse.json({ companies: list });
  } catch (error) {
    console.error('GET /companies error:', error);
    return NextResponse.json(
      { error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to fetch companies' } },
      { status: 500 }
    );
  }
}
