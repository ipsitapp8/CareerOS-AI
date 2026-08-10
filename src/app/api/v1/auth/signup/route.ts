import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { users, profiles } from '@/db/schema';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { BCRYPT_ROUNDS } from '@/lib/auth';
import { clientKey, signupRateLimiter } from '@/lib/rateLimit';
import {
  errorResponse,
  handleRouteError,
  rateLimitedResponse,
  validationResponse,
} from '@/lib/errors';

const signupSchema = z.object({
  email: z.email('Invalid email address').max(255, 'Email is too long'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    // bcrypt only considers the first 72 bytes; rejecting longer input avoids the
    // surprise of two different long passwords both being accepted.
    .max(72, 'Password must be 72 characters or fewer'),
});

/** Postgres unique-violation code — two concurrent signups can race past the SELECT. */
const UNIQUE_VIOLATION = '23505';

export async function POST(req: NextRequest) {
  const limit = signupRateLimiter.check(clientKey(req));
  if (!limit.allowed) {
    return rateLimitedResponse(limit.retryAfter, 'Too many signup attempts. Please try again later.');
  }

  try {
    const parsed = signupSchema.safeParse(await req.json());
    if (!parsed.success) return validationResponse(parsed.error);

    const email = parsed.data.email.toLowerCase().trim();
    const passwordHash = await bcrypt.hash(parsed.data.password, BCRYPT_ROUNDS);
    const localPart = email.split('@')[0];

    const newUser = await db.transaction(async (tx) => {
      const [insertedUser] = await tx
        .insert(users)
        .values({ email, passwordHash })
        .returning({ id: users.id, email: users.email });

      await tx.insert(profiles).values({
        id: insertedUser.id,
        fullName: localPart.charAt(0).toUpperCase() + localPart.slice(1),
        experienceLevel: 'entry',
        skills: [],
      });

      return insertedUser;
    });

    return NextResponse.json(
      { user: { id: newUser.id, email: newUser.email } },
      { status: 201 }
    );
  } catch (error) {
    // Let the database's unique constraint be the single source of truth for "already
    // registered", rather than a check-then-insert that two requests can both pass.
    if (isUniqueViolation(error)) {
      return errorResponse('CONFLICT', 'Email is already registered');
    }
    return handleRouteError('POST /auth/signup', error);
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === UNIQUE_VIOLATION
  );
}
