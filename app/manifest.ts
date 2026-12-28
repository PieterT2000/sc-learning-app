import type { MetadataRoute } from 'next';

// Served at /manifest.webmanifest; Next adds the <link rel="manifest"> itself.
// The icons are made by scripts/gen-icons.mjs.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Catechesis',
    short_name: 'Catechesis',
    description: 'Voice-first memorisation of the Westminster Shorter and Larger Catechisms',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f8f7f4', // the page colour (bg-page), shown while the app opens
    theme_color: '#f8f7f4',
    categories: ['education'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
