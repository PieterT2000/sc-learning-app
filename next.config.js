/** @type {import('next').NextConfig} */

// Applied to every response. HSTS is intentionally omitted — Vercel adds it on
// HTTPS deployments, and forcing it would break `npm run dev:https` (self-signed).
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // The app records the mic; deny every other powerful feature.
  { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(self)' },
];

const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // Only the main address belongs in search results, not previews or the host's own address for the site.
      {
        source: '/:path*',
        missing: [{ type: 'host', value: 'catechesis.co.uk' }],
        headers: [{ key: 'X-Robots-Tag', value: 'noindex' }],
      },
      // The service worker file must never be served from a stale copy, or a bad one could not be replaced.
      {
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
