import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '..', 'public');
const iconsDir = path.join(publicDir, 'icons');
await mkdir(iconsDir, { recursive: true });

/**
 * The brand mark: a dark pine tile with an orange clock ring, cream hands,
 * a lime stamp head and a small orange punch mark.
 * `safe` keeps the mark inside the maskable safe zone.
 */
function markSvg({ size, rounded = true, safe = false }) {
  const scale = safe ? 0.72 : 1;
  const offset = (size - size * scale) / 2;
  const radius = rounded ? Math.round(size * 0.225) : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <radialGradient id="glow" cx="82%" cy="10%" r="75%">
      <stop offset="0" stop-color="#2f5a45"/>
      <stop offset="0.55" stop-color="#16271f"/>
      <stop offset="1" stop-color="#0f1b15"/>
    </radialGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${radius}" fill="#16271f"/>
  <rect width="${size}" height="${size}" rx="${radius}" fill="url(#glow)"/>
  <g transform="translate(${offset} ${offset}) scale(${scale})">
    <g transform="scale(${size / 64})">
      <circle cx="32" cy="34" r="17" fill="#f7f2e7" fill-opacity="0.04" stroke="#ff6a3d" stroke-width="5"/>
      <path d="M32 24v11l7 4" fill="none" stroke="#f7f2e7" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="25" y="7" width="14" height="7" rx="3.5" fill="#c9f26b"/>
      <rect x="45" y="9" width="9" height="9" rx="3" fill="#ff6a3d"/>
      <circle cx="49.5" cy="49.5" r="2.5" fill="#c9f26b"/>
    </g>
  </g>
</svg>`;
}

async function writeIcon(name, size, options = {}) {
  const svg = markSvg({ size, ...options });
  await sharp(Buffer.from(svg)).png().toFile(path.join(iconsDir, name));
  console.log(`✓ icons/${name}`);
}

const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="18" fill="#16271f"/>
  <circle cx="32" cy="34" r="17" fill="none" stroke="#ff6a3d" stroke-width="5"/>
  <path d="M32 24v11l7 4" fill="none" stroke="#f7f2e7" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="25" y="7" width="14" height="7" rx="3.5" fill="#c9f26b"/>
  <rect x="45" y="9" width="9" height="9" rx="3" fill="#ff6a3d"/>
</svg>`;
await import('node:fs/promises').then(({ writeFile }) => writeFile(path.join(publicDir, 'favicon.svg'), faviconSvg));

await writeIcon('icon-192.png', 192);
await writeIcon('icon-512.png', 512);
await writeIcon('maskable-512.png', 512, { rounded: false, safe: true });
await writeIcon('apple-touch-icon.png', 180, { rounded: false });
console.log('Icons erstellt.');
