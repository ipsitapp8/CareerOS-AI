import type { AuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { db } from '../db';
import { users } from '../db/schema';
import { eq } from 'drizzle-orm';
import bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { env } from '../config/env';

/** Work factor for password hashing. Kept here so sign-up and sign-in stay in sync. */
export const BCRYPT_ROUNDS = 12;

const credentialsSchema = z.object({
  email: z.email(),
  password: z.string().min(8),
});

/**
 * A bcrypt hash of a random value no user can log in with. When the email is unknown we
 * still run a comparison against it, so "no such user" and "wrong password" take the same
 * time and the sign-in endpoint can't be used to enumerate registered email addresses.
 *
 * Built lazily so hashing cost lands on the first sign-in attempt rather than every cold start.
 */
let decoyHash: string | undefined;
function getDecoyHash() {
  decoyHash ??= bcrypt.hashSync(randomUUID(), BCRYPT_ROUNDS);
  return decoyHash;
}

export const authOptions: AuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const { email, password } = parsed.data;

        try {
          const [user] = await db
            .select()
            .from(users)
            .where(eq(users.email, email.toLowerCase()))
            .limit(1);

          const isMatch = await bcrypt.compare(password, user?.passwordHash ?? getDecoyHash());
          if (!user || !isMatch) return null;

          return { id: user.id, email: user.email };
        } catch (error) {
          console.error('Authorize error:', error);
          return null;
        }
      },
    }),
  ],
  session: {
    strategy: 'jwt',
    maxAge: 7 * 24 * 60 * 60, // 7 days
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.id) {
        session.user.id = token.id;
      }
      return session;
    },
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  secret: env.NEXTAUTH_SECRET,
};
