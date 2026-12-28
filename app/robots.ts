import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

/** Served at /robots.txt. Every crawler is welcome, including those of AI assistants. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/dev/'] }, sitemap: `${SITE_URL}/sitemap.xml` };
}
