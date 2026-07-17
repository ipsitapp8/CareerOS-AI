import { getServerSession } from 'next-auth';
import { authOptions } from '../../app/api/auth/[...nextauth]/route';
import { NextResponse } from 'next/server';

export interface AuthSession {
  userId: string;
  email: string;
}

/**
 * Extracts the authenticated user's session from the request.
 * Returns null if not authenticated.
 */
export async function getAuthSession(): Promise<AuthSession | null> {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    return null;
  }

  const userId = (session.user as any).id;
  if (!userId) {
    return null;
  }

  return {
    userId,
    email: session.user.email,
  };
}

/**
 * Returns a 401 JSON response for unauthorized requests.
 */
export function unauthorizedResponse() {
  return NextResponse.json(
    { error: { code: 'UNAUTHORIZED', message: 'You must be signed in' } },
    { status: 401 }
  );
}
