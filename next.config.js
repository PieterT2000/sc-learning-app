/** @type {import('next').NextConfig} */

// Applied to every response.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // The app records the mic; deny every other powerful feature.
  { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(self)' },
];

const nextConfig = {
  poweredByHeader: false,
  // One address only: saved progress belongs to the exact address it was made on.
  async redirects() {
    const toMain = (has) => ({ source: '/:path*', has, destination: 'https://catechesis.co.uk/:path*', permanent: true });
    return [
      toMain([{ type: 'host', value: 'www.catechesis.co.uk' }]),
      // The microphone only works over HTTPS.
      toMain([{ type: 'host', value: 'catechesis.co.uk' }, { type: 'header', key: 'x-forwarded-proto', value: 'http' }]),
    ];
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // Always use HTTPS. Only on the main address, as it would break `npm run dev:https` (self-signed).
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'catechesis.co.uk' }],
        headers: [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }],
      },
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
