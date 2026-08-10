import { getServerSession } from 'next-auth';
import { authOptions } from '../../lib/auth';

export { unauthorizedResponse } from '../../lib/errors';

export interface AuthSession {
  userId: string;
  email: string;
}

/**
 * Extracts the authenticated user's session. Returns null when the caller is not signed in.
 */
export async function getAuthSession(): Promise<AuthSession | null> {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id || !session.user.email) {
    return null;
  }

  return {
    userId: session.user.id,
    email: session.user.email,
  };
}
