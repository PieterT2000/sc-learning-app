// Regenerates the app icons from assets/brand/icon-source.png: the window with no
// progress, round on a transparent background, saved from windowImage() in
// lib/windowGlass.ts. Run only when the source art changes - the outputs are
// committed. `sharp` is not a project dependency; install it just for this:
//
//   npm i --no-save sharp && node scripts/gen-icons.mjs
//
// Next.js App Router picks these up automatically:
//   app/icon.png        -> <link rel="icon">            (browser tab / favicon)
//   app/apple-icon.png  -> <link rel="apple-touch-icon"> (iOS home screen)
// The web app manifest (app/manifest.ts) lists the other three:
//   public/icons/icon-192.png, icon-512.png   (any shape)
//   public/icons/icon-maskable-512.png        (Android crops it to a circle or
//                                              squircle, so the window is shrunk
//                                              to 80% to stay inside the crop)
// Every icon keeps the transparent background round the window, except the
// apple icon: iOS fills transparency with black, so it goes on the page colour.
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync } from 'node:fs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'assets', 'brand', 'icon-source.png');
mkdirSync(join(root, 'public', 'icons'), { recursive: true });

const png = { compressionLevel: 9, palette: true, quality: 90 };
const clear = { r: 0, g: 0, b: 0, alpha: 0 };
const PAGE = '#f8f7f4'; // bg-page

for (const { out, size, scale = 1, flatten } of [
  { out: 'app/icon.png', size: 256 },
  { out: 'app/apple-icon.png', size: 180, flatten: PAGE },
  { out: 'public/icons/icon-192.png', size: 192 },
  { out: 'public/icons/icon-512.png', size: 512 },
  { out: 'public/icons/icon-maskable-512.png', size: 512, scale: 0.8 },
]) {
  const inner = Math.round(size * scale);
  const pad = (size - inner) / 2;
  let img = sharp(src).resize(inner, inner);
  if (flatten) img = img.flatten({ background: flatten });
  const info = await img
    .extend({ top: Math.floor(pad), bottom: Math.ceil(pad), left: Math.floor(pad), right: Math.ceil(pad), background: clear })
    .png(png)
    .toFile(join(root, out));
  console.log(`wrote ${out} (${size}x${size}, ${(info.size / 1024).toFixed(0)} KB)`);
}
