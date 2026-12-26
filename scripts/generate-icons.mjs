import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(__dirname, '..', 'public');
const iconsDir = path.join(publicDir, 'icons');
await mkdir(iconsDir, { recursive: true });

/**
 * Das neue Markenzeichen: Limetten-Kachel mit Tinten-Uhr, kobaltblauer
 * Stempelkappe und korallfarbenem Punch-Punkt.
 */
function markSvg({ size, rounded = true, safe = false }) {
  const scale = safe ? 0.7 : 1;
  const offset = (size - size * scale) / 2;
  const radius = rounded ? Math.round(size * 0.225) : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${radius}" fill="#d8ff4f"/>
  <g transform="translate(${offset} ${offset}) scale(${scale})">
    <g transform="scale(${size / 40})">
      <rect width="40" height="40" fill="#d8ff4f"/>
      <circle cx="20" cy="22" r="10.5" fill="#121318"/>
      <path d="M20 16.2V22L24.2 24.4" fill="none" stroke="#f7f5ef" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="15.6" y="5.8" width="8.8" height="4.6" rx="2.3" fill="#2b3bff"/>
      <circle cx="32.5" cy="9.4" r="3.2" fill="#ff5c35"/>
    </g>
  </g>
</svg>`;
}

async function writeIcon(name, size, options = {}) {
  const svg = markSvg({ size, ...options });
  await sharp(Buffer.from(svg)).png().toFile(path.join(iconsDir, name));
  console.log(`✓ icons/${name}`);
}

const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">
  <rect width="40" height="40" rx="12" fill="#d8ff4f"/>
  <circle cx="20" cy="22" r="10.5" fill="#121318"/>
  <path d="M20 16.2V22L24.2 24.4" fill="none" stroke="#f7f5ef" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="15.6" y="5.8" width="8.8" height="4.6" rx="2.3" fill="#2b3bff"/>
  <circle cx="32.5" cy="9.4" r="3.2" fill="#ff5c35"/>
</svg>`;
await writeFile(path.join(publicDir, 'favicon.svg'), faviconSvg);

await writeIcon('icon-192.png', 192);
await writeIcon('icon-512.png', 512);
await writeIcon('maskable-512.png', 512, { rounded: false, safe: true });
await writeIcon('apple-touch-icon.png', 180, { rounded: false });
console.log('Icons erstellt.');
