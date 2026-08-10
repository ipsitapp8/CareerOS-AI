import 'next-auth';
import 'next-auth/jwt';

/**
 * The credentials provider puts the database user id on the token and session so that
 * every service call can scope its queries by owner. These augmentations make that
 * contract type-safe instead of requiring casts at each call site.
 */
declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      email?: string | null;
      name?: string | null;
      image?: string | null;
    };
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id?: string;
  }
}
