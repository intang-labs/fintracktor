// Renders the studio's and Fintracktor's marks to PNG at the sizes a PWA needs.
// Chromium does the rasterising, so there is no image library to install.
// Run: node tools/make-icons.mjs [studio|fintracktor]   (both when omitted)
//
// Icons are served cache-first and immutable, so a changed mark needs new
// file names, not new pixels under the old ones.
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
const TEAL = '#0F8A7E';

// The mark: a rising chart line, same shape as the wordmark in the header.
// Drawn on a 24 grid, then mapped into a box inside the icon.
const PTS = [[4, 18], [10, 12], [14, 15], [20, 6]];

function glyph(size, inset) {
  const box = size - inset * 2;
  const s = box / 24;
  const pts = PTS.map(([x, y]) => `${(inset + x * s).toFixed(1)},${(inset + y * s).toFixed(1)}`).join(' ');
  return `<polyline points="${pts}" fill="none" stroke="#fff" stroke-width="${(s * 2.6).toFixed(1)}"
    stroke-linecap="round" stroke-linejoin="round"/>`;
}

// The studio's mark: three app tiles stacked on a desk. Trips' terracotta,
// Fintracktor's teal and a sand tile in front for whatever comes next.
// Drawn on a 17-unit square, then mapped into the box inside the icon.
const TILES = [[6, 0, '#0B7268'], [3, 3, '#9C4A2B'], [0, 6, '#F3EDE4']];
function stack(size, inset) {
  const box = size - inset * 2, s = box / 17;
  return TILES.map(([x, y, c]) =>
    `<rect x="${(inset + x * s).toFixed(1)}" y="${(inset + y * s).toFixed(1)}" width="${(11 * s).toFixed(1)}"
      height="${(11 * s).toFixed(1)}" rx="${(2.6 * s).toFixed(1)}" fill="${c}"/>`).join('');
}

const MARKS = {
  fintracktor: { fill: TEAL, draw: glyph },
  studio: { fill: '#1C1A17', draw: stack },
};

function svg(size, { radius, inset }, mark = MARKS.fintracktor) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <rect width="${size}" height="${size}" rx="${radius}" fill="${mark.fill}"/>
    ${mark.draw(size, inset)}
  </svg>`;
}

// inset is larger on the maskable icon so the glyph survives an aggressive crop.
const ICONS = [
  { set: 'fintracktor', name: 'icon-192.png',       size: 192, radius: 43,  inset: 30 },
  { set: 'fintracktor', name: 'icon-512.png',       size: 512, radius: 114, inset: 80 },
  { set: 'fintracktor', name: 'icon-maskable.png',  size: 512, radius: 0,   inset: 128 },
  { set: 'fintracktor', name: 'apple-touch-icon.png', size: 180, radius: 0, inset: 28 },
  { set: 'studio', name: 'studio-192.png',      size: 192, radius: 43,  inset: 36 },
  { set: 'studio', name: 'studio-512.png',      size: 512, radius: 114, inset: 96 },
  { set: 'studio', name: 'studio-maskable.png', size: 512, radius: 0,   inset: 120 },
  { set: 'studio', name: 'studio-touch.png',    size: 180, radius: 0,   inset: 34 },
];
const only = process.argv[2];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
for (const { set, name, size, radius, inset } of ICONS) {
  if (only && set !== only) continue;
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(
    `<body style="margin:0">${svg(size, { radius, inset }, MARKS[set])}</body>`,
    { waitUntil: 'load' }
  );
  writeFileSync(`${OUT}/${name}`, await page.screenshot({ omitBackground: true }));
  await page.close();
  console.log(`${name}  ${size}x${size}`);
}
await browser.close();

// Vector favicons for browsers that prefer one.
if (!only || only === 'fintracktor') {
  writeFileSync(`${OUT}/favicon.svg`, svg(64, { radius: 14, inset: 10 }) + '\n');
  console.log('favicon.svg');
}
if (!only || only === 'studio') {
  writeFileSync(`${OUT}/studio.svg`, svg(64, { radius: 14, inset: 9 }, MARKS.studio) + '\n');
  console.log('studio.svg');
}
