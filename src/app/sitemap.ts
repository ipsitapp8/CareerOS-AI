import type { MetadataRoute } from 'next';
import { env } from '@/config/env';

/** Only the publicly reachable pages — the dashboard requires a session. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = env.NEXTAUTH_URL;
  const lastModified = new Date();

  return [
    { url: base, lastModified, changeFrequency: 'monthly', priority: 1 },
    { url: new URL('/login', base).toString(), lastModified, changeFrequency: 'yearly', priority: 0.5 },
    { url: new URL('/signup', base).toString(), lastModified, changeFrequency: 'yearly', priority: 0.7 },
  ];
}
