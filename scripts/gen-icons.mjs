// Regenerates the app icons from assets/brand/icon-source.webp (a rounded square
// with transparent corners). Run only when the source art changes - the outputs
// are committed. `sharp` is not a project dependency; install it just for this:
//
//   npm i -D sharp && node scripts/gen-icons.mjs && npm uninstall sharp
//
// Next.js App Router picks these up automatically:
//   app/icon.png        -> <link rel="icon">            (browser tab / favicon)
//   app/apple-icon.png  -> <link rel="apple-touch-icon"> (iOS home screen)
// The web app manifest (app/manifest.ts) lists the other three:
//   public/icons/icon-192.png, icon-512.png   (any shape)
//   public/icons/icon-maskable-512.png        (Android crops it to a circle or
//                                              squircle, so the art is shrunk to
//                                              80% on a full-bleed background)
// The tab and manifest icons keep the source's transparent corners. iOS fills
// transparency with black, so the apple icon is flattened onto the navy.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync } from 'node:fs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'assets', 'brand', 'icon-source.webp');
mkdirSync(join(root, 'public', 'icons'), { recursive: true });

const png = { compressionLevel: 9, palette: true, quality: 90 };
// The icon's navy runs from lighter at the top to darker at the bottom.
const NAVY_TOP = '#2a5578';
const NAVY_BOTTOM = '#0b1f41';
const navyBackground = (size) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${NAVY_TOP}"/><stop offset="1" stop-color="${NAVY_BOTTOM}"/></linearGradient></defs><rect width="${size}" height="${size}" fill="url(#g)"/></svg>`
  );
const square = (size) => sharp(src).resize(size, size, { fit: 'cover' });

const report = (out, size, info) => console.log(`wrote ${out} (${size}x${size}, ${(info.size / 1024).toFixed(0)} KB)`);

for (const { out, size } of [
  { out: 'app/icon.png', size: 256 },
  { out: 'public/icons/icon-192.png', size: 192 },
  { out: 'public/icons/icon-512.png', size: 512 },
]) {
  report(out, size, await square(size).png(png).toFile(join(root, out)));
}

// iOS home screen: no transparency.
{
  const size = 180;
  const art = await square(size).toBuffer();
  const info = await sharp(navyBackground(size)).composite([{ input: art }]).png(png).toFile(join(root, 'app/apple-icon.png'));
  report('app/apple-icon.png', size, info);
}

// Maskable: the art takes the middle 80% on the navy, which reaches every edge.
{
  const size = 512;
  const inner = Math.round(size * 0.8);
  const pad = (size - inner) / 2;
  const art = await square(inner).toBuffer();
  const info = await sharp(navyBackground(size))
    .composite([{ input: art, top: pad, left: pad }])
    .png(png)
    .toFile(join(root, 'public/icons/icon-maskable-512.png'));
  report('public/icons/icon-maskable-512.png', size, info);
}
