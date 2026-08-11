import type { MetadataRoute } from 'next';
import { env } from '@/config/env';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Everything behind these paths is per-account data or an API surface. Crawlers get a
      // 401 there anyway; excluding them keeps the crawl budget on the pages that matter.
      //
      // `/r/` is different: those pages are deliberately public, but they carry a real
      // person's email address and phone number. Publishing one is consent to share a link,
      // not consent to be indexed and scraped, so they are excluded here and additionally
      // send `noindex` per page.
      disallow: ['/dashboard/', '/api/', '/r/'],
    },
    sitemap: new URL('/sitemap.xml', env.NEXTAUTH_URL).toString(),
  };
}
