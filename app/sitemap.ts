import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

/** Served at /sitemap.xml: the pages search engines should list. */
export default function sitemap(): MetadataRoute.Sitemap {
  return ['/', '/privacy'].map((path) => ({ url: new URL(path, SITE_URL).href }));
}
