import type { MetadataRoute } from 'next';
import { env } from '@/config/env';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Everything behind these paths is per-account data or an API surface. Crawlers get a
      // 401 there anyway; excluding them keeps the crawl budget on the pages that matter.
      disallow: ['/dashboard/', '/api/'],
    },
    sitemap: new URL('/sitemap.xml', env.NEXTAUTH_URL).toString(),
  };
}
