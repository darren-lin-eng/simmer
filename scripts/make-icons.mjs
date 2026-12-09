// Builds the app icon and favicon from SVG source and rasterizes PNGs with sharp.
// Run with: npm run icons
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = `${root}public/icons/`;
mkdirSync(out, { recursive: true });

const PAPER = '#fff1b8';
const INK = '#2b2100';
const ACCENT = '#b7390a';
const RULE = '#c9b356';

/**
 * An index card: one heavy orange heading rule, a short olive title stroke,
 * and three hairline rules. `inset` shrinks the motif for the maskable safe zone.
 */
function iconSvg(size, inset = 0) {
  const s = 512;
  const pad = 96 + inset;
  const w = s - pad * 2;
  const x = pad;
  const unit = w / 320;
  const y0 = pad + 40 * unit;
  const line = (y, h, color, width = w) =>
    `<rect x="${x}" y="${y.toFixed(1)}" width="${width.toFixed(1)}" height="${h.toFixed(1)}" fill="${color}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" fill="${PAPER}"/>
  ${line(y0, 34 * unit, ACCENT)}
  ${line(y0 + 74 * unit, 22 * unit, INK, w * 0.62)}
  ${line(y0 + 136 * unit, 6 * unit, RULE)}
  ${line(y0 + 186 * unit, 6 * unit, RULE)}
  ${line(y0 + 236 * unit, 6 * unit, RULE)}
</svg>`;
}

/** Favicon: same card, heavier rules so it reads at 16 px. */
function faviconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="2" fill="${PAPER}"/>
  <rect x="5" y="6" width="22" height="5" fill="${ACCENT}"/>
  <rect x="5" y="14" width="13" height="3" fill="${INK}"/>
  <rect x="5" y="20" width="22" height="2" fill="${RULE}"/>
  <rect x="5" y="25" width="22" height="2" fill="${RULE}"/>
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
