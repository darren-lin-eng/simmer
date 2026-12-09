// Builds the app icon and favicon from SVG source and rasterizes PNGs with sharp.
// Run with: npm run icons
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = `${root}public/icons/`;
mkdirSync(out, { recursive: true });

const PAPER = '#c9efff';

/**
 * Aero icon: a sky-gradient tile, one glossy green bubble with a white leaf inside,
 * and two small air bubbles. `inset` shrinks the motif for the maskable safe zone.
 */
function iconSvg(size, inset = 0) {
  const s = 512;
  const c = 256;
  const r = 150 - inset * 0.9;
  const leaf = (k) => {
    const w = 62 * k;
    const h = 92 * k;
    return `M ${c} ${c + h} C ${c - w * 1.6} ${c + h * 0.1}, ${c - w * 0.6} ${c - h * 0.9}, ${c + w * 0.2} ${c - h} C ${c + w * 1.5} ${c - h * 0.5}, ${c + w * 1.1} ${c + h * 0.5}, ${c} ${c + h} Z`;
  };
  const k = r / 150;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${s} ${s}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#5cc4ff"/>
      <stop offset="0.55" stop-color="#bfeaff"/>
      <stop offset="1" stop-color="#d4f7b8"/>
    </linearGradient>
    <radialGradient id="orb" cx="0.5" cy="1.1" r="1.05">
      <stop offset="0" stop-color="#8ff07a"/>
      <stop offset="0.55" stop-color="#2fa83a"/>
      <stop offset="1" stop-color="#0f5f18"/>
    </radialGradient>
    <linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.9"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0.05"/>
    </linearGradient>
    <radialGradient id="bub" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0.6" stop-color="#ffffff" stop-opacity="0.08"/>
      <stop offset="0.92" stop-color="#ffffff" stop-opacity="0.75"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${s}" height="${s}" fill="url(#sky)"/>
  <ellipse cx="${c}" cy="${c + r * 0.98}" rx="${r * 0.8}" ry="${r * 0.12}" fill="#0a4a7a" opacity="0.18"/>
  <circle cx="${c}" cy="${c}" r="${r}" fill="url(#orb)"/>
  <path d="${leaf(k * 0.95)}" fill="#ffffff" opacity="0.96"/>
  <path d="M ${c} ${c + 82 * k} Q ${c + 4 * k} ${c - 10 * k} ${c + 22 * k} ${c - 70 * k}" stroke="#2fa83a" stroke-width="${7 * k}" fill="none" stroke-linecap="round"/>
  <ellipse cx="${c}" cy="${c - r * 0.52}" rx="${r * 0.72}" ry="${r * 0.4}" fill="url(#gloss)"/>
  <circle cx="${c + r * 0.98}" cy="${c - r * 0.92}" r="${r * 0.22}" fill="url(#bub)"/>
  <circle cx="${c - r * 1.02}" cy="${c - r * 0.7}" r="${r * 0.13}" fill="url(#bub)"/>
</svg>`;
}

/** Favicon: the green bubble on sky, simplified for 16 px. */
function faviconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <defs>
    <radialGradient id="o" cx="0.5" cy="1.1" r="1.05"><stop offset="0" stop-color="#8ff07a"/><stop offset="0.55" stop-color="#2fa83a"/><stop offset="1" stop-color="#0f5f18"/></radialGradient>
  </defs>
  <rect width="32" height="32" rx="7" fill="#8fd6ff"/>
  <circle cx="16" cy="16" r="12" fill="url(#o)"/>
  <path d="M16 24 C9 19 11 10 17 8 C24 11 22 20 16 24 Z" fill="#ffffff"/>
  <ellipse cx="16" cy="10" rx="8" ry="4.5" fill="#ffffff" opacity="0.45"/>
</svg>
`;
}

const png = (svg, size, file) =>
  sharp(Buffer.from(svg))
    .resize(size, size)
    .flatten({ background: PAPER })
    .png()
    .toFile(out + file);

writeFileSync(`${root}public/favicon.svg`, faviconSvg());
writeFileSync(`${root}scripts/icon-source.svg`, iconSvg(512));
await Promise.all([
  png(iconSvg(512), 192, 'icon-192.png'),
  png(iconSvg(512), 512, 'icon-512.png'),
  png(iconSvg(512, 40), 512, 'maskable-512.png'),
  png(iconSvg(512), 180, 'apple-touch-icon.png'),
  png(faviconSvg(), 32, 'favicon-32.png'),
]);
process.stdout.write('Icons written to public/icons\n');

// Native iPhone app: a 1024 px opaque app icon and a plain sky splash with the icon's bubble.
import { existsSync } from 'node:fs';
const iosAssets = `${root}ios/App/App/Assets.xcassets/`;
if (existsSync(iosAssets)) {
  const splash = `<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732">
  <defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#7ccfff"/><stop offset="0.55" stop-color="#eef9ff"/><stop offset="1" stop-color="#d7f3bf"/>
  </linearGradient></defs>
  <rect width="2732" height="2732" fill="url(#s)"/>
</svg>`;
  // The bubble alone, without the icon's square sky tile.
  const bubbleOnly = iconSvg(512).replace('<rect width="512" height="512" fill="url(#sky)"/>', '');
  const mark = await sharp(Buffer.from(bubbleOnly)).resize(520, 520).png().toBuffer();
  const splashPng = await sharp(Buffer.from(splash))
    .composite([{ input: mark, gravity: 'center' }])
    .png()
    .toBuffer();
  await Promise.all([
    sharp(Buffer.from(iconSvg(512)))
      .resize(1024, 1024)
      .flatten({ background: PAPER })
      .removeAlpha()
      .png()
      .toFile(`${iosAssets}AppIcon.appiconset/AppIcon-512@2x.png`),
    ...['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'].map((f) =>
      sharp(splashPng).toFile(`${iosAssets}Splash.imageset/${f}`),
    ),
  ]);
  process.stdout.write('iOS app icon and splash written\n');
}
