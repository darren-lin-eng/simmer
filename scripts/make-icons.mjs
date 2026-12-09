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
 * Aero icon: a sky-gradient tile with a glossy green pot at a simmer. Bubbles break on the
 * water, a leaf floats on top, and steam curls up. `inset` shrinks the motif for the
 * maskable safe zone.
 */
function iconSvg(size, inset = 0) {
  const s = 512;
  const k = 1 - inset / 200;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${s} ${s}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#5cc4ff"/>
      <stop offset="0.55" stop-color="#bfeaff"/>
      <stop offset="1" stop-color="#d4f7b8"/>
    </linearGradient>
    <radialGradient id="pot" cx="0.42" cy="0.2" r="1.1">
      <stop offset="0" stop-color="#8ff07a"/>
      <stop offset="0.45" stop-color="#2fa83a"/>
      <stop offset="1" stop-color="#0c5214"/>
    </radialGradient>
    <linearGradient id="rim" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#b9f7a6"/>
      <stop offset="1" stop-color="#1b7a25"/>
    </linearGradient>
    <radialGradient id="water" cx="0.5" cy="0.35" r="0.8">
      <stop offset="0" stop-color="#e9fbff"/>
      <stop offset="0.6" stop-color="#7fd8ff"/>
      <stop offset="1" stop-color="#1f8fd6"/>
    </radialGradient>
    <linearGradient id="gloss" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.8"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="steam" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.95"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0.1"/>
    </linearGradient>
    <radialGradient id="bub" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0.6" stop-color="#ffffff" stop-opacity="0.08"/>
      <stop offset="0.92" stop-color="#ffffff" stop-opacity="0.8"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${s}" height="${s}" fill="url(#sky)"/>
  <g transform="translate(256 256) scale(${k}) translate(-256 -256)">
    <g fill="none" stroke="url(#steam)" stroke-width="17" stroke-linecap="round">
      <path d="M206 214 C186 186 226 166 206 136 C190 112 214 96 210 76"/>
      <path d="M258 208 C238 176 280 156 258 122 C242 96 268 80 262 58"/>
      <path d="M310 214 C292 188 330 168 310 140 C296 118 318 104 314 86"/>
    </g>
    <ellipse cx="256" cy="420" rx="150" ry="16" fill="#0a4a7a" opacity="0.2"/>
    <rect x="90" y="262" width="58" height="28" rx="14" fill="url(#rim)"/>
    <rect x="364" y="262" width="58" height="28" rx="14" fill="url(#rim)"/>
    <path d="M128 252 L142 366 Q148 408 192 410 L320 410 Q364 408 370 366 L384 252 Z" fill="url(#pot)"/>
    <path d="M160 270 Q156 330 170 382" stroke="url(#gloss)" stroke-width="16" stroke-linecap="round" fill="none"/>
    <path d="M140 282 L368 282 L366 300 Q256 322 146 300 Z" fill="#ffffff" opacity="0.28"/>
    <ellipse cx="300" cy="350" rx="38" ry="22" fill="#ffffff" opacity="0.1"/>
    <ellipse cx="256" cy="252" rx="132" ry="30" fill="url(#rim)"/>
    <ellipse cx="256" cy="254" rx="116" ry="21" fill="url(#water)"/>
    <circle cx="214" cy="250" r="9" fill="url(#bub)"/>
    <circle cx="242" cy="258" r="6" fill="url(#bub)"/>
    <circle cx="300" cy="252" r="7" fill="url(#bub)"/>
    <path d="M262 258 C254 248 262 238 276 236 C282 246 276 256 262 258 Z" fill="#2fa83a"/>
    <path d="M263 257 L276 237" stroke="#b9f7a6" stroke-width="2"/>
  </g>
  <circle cx="404" cy="118" r="30" fill="url(#bub)"/>
  <circle cx="110" cy="150" r="17" fill="url(#bub)"/>
</svg>`;
}

/** Favicon: the pot, simplified for 16 px. */
function faviconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <defs>
    <radialGradient id="p" cx="0.42" cy="0.2" r="1.1"><stop offset="0" stop-color="#8ff07a"/><stop offset="0.45" stop-color="#2fa83a"/><stop offset="1" stop-color="#0c5214"/></radialGradient>
  </defs>
  <rect width="32" height="32" rx="7" fill="#8fd6ff"/>
  <path d="M12 11 C10 9 13 8 12 5 M17 11 C15 9 18 8 17 5" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" fill="none"/>
  <rect x="3" y="15" width="5" height="3" rx="1.5" fill="#1b7a25"/>
  <rect x="24" y="15" width="5" height="3" rx="1.5" fill="#1b7a25"/>
  <path d="M6 14 L7.2 24 Q7.6 27 11 27 L21 27 Q24.4 27 24.8 24 L26 14 Z" fill="url(#p)"/>
  <ellipse cx="16" cy="14" rx="10.5" ry="2.6" fill="#7fd8ff" stroke="#1b7a25" stroke-width="1.2"/>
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
