// Generates the chat's own icons and iOS launch screens (PNG, no dependencies):
// the Doctiling four-tile mark with its red tile turned into a speech bubble, so
// the chat is recognisably Doctiling and distinguishable from the studio icon.
// Brand colours are read from @doctiling/brand; the two logo-only greys mirror
// doctiling-studio public/icon.svg. Edges are 4×4 supersampled (no jaggies).
// Run: npm run icons (output is committed; sizes come from src/pwa.ts).
import { deflateSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tokens = readFileSync(path.join(root, 'node_modules/@doctiling/brand/src/tokens.ts'), 'utf8');
const light = tokens.slice(tokens.indexOf('lightColors'), tokens.indexOf('darkColors'));
const hex = (name) => {
  const m = new RegExp(`${name}:\\s*'#([0-9A-Fa-f]{6})'`).exec(light);
  if (!m) throw new Error(`token ${name} not found in @doctiling/brand`);
  return rgb(m[1]);
};
function rgb(h) {
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
const INK = hex('accent'); // #2C3D4E, top-left tile
const SAGE = hex('primary'); // #798A75, top-right tile
const RED = hex('destructive'); // #BE4037, the bubble
const DOTS = hex('primaryForeground');
const BACKGROUND = hex('background'); // splash background = manifest background_color
const LOGO_TILE = rgb('B0B7A8'); // bottom-left tile (logo only)
const LOGO_BG = rgb('EBECEF'); // icon plate (logo only)

// iOS launch screens: one per portrait iPhone viewport, mirrored by APPLE_STARTUP_IMAGES in src/pwa.ts.
const pwaSrc = readFileSync(path.join(root, 'src/pwa.ts'), 'utf8');
const SPLASH = [...pwaSrc.matchAll(/\{ width: (\d+), height: (\d+), ratio: (\d) \}/g)].map((m) => ({ w: +m[1], h: +m[2], r: +m[3] }));
if (SPLASH.length === 0) throw new Error('no APPLE_STARTUP_IMAGES sizes found in src/pwa.ts');

const CRC_TABLE = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc32 = (buf) => {
  let c = -1;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

function png(width, height, pixel) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0; // filter: none
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = pixel(x, y);
      const o = y * (width * 4 + 1) + 1 + x * 4;
      raw[o] = r;
      raw[o + 1] = g;
      raw[o + 2] = b;
      raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Geometry in the 512-unit space of doctiling-studio public/icon.svg.
const inRoundedRect = (x, y, x0, y0, x1, y1, r) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.max(x0 + r, Math.min(x, x1 - r));
  const cy = Math.max(y0 + r, Math.min(y, y1 - r));
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};
const inTriangle = (px, py, [ax, ay], [bx, by], [cx, cy]) => {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
};

/** Colour at (x, y) in 0..512, or null (transparent). `maskable`: full-bleed plate, art in the safe zone. */
function mark(x, y, maskable) {
  if (!maskable && !inRoundedRect(x, y, 0, 0, 512, 512, 112)) return null;
  // Same layout as icon.svg (any) / icon-maskable.svg (maskable).
  const [a, size, gap, r] = maskable ? [112, 132, 22, 24] : [75, 168, 26, 30];
  const b = a + size + gap;
  const tile = (x0, y0) => inRoundedRect(x, y, x0, y0, x0 + size, y0 + size, r);
  if (tile(a, a)) return INK;
  if (tile(b, a)) return SAGE;
  if (tile(a, b)) return LOGO_TILE;
  // The red tile is a speech bubble: tile + a tail leaving its bottom-left edge, three dots inside.
  // Square bottom-left corner so the tail grows out of it without a notch.
  const corner = x >= b && x <= b + r && y >= b + size - r && y <= b + size;
  const tail = inTriangle(x, y, [b, b + size - 1], [b + size * 0.36, b + size - 1], [b + size * 0.02, b + size + size * 0.2]);
  if (tile(b, b) || corner || tail) {
    const cy = b + size / 2;
    const dr = size * 0.075;
    for (const f of [0.28, 0.5, 0.72]) if ((x - (b + size * f)) ** 2 + (y - cy) ** 2 <= dr * dr) return DOTS;
    return RED;
  }
  return LOGO_BG;
}

/** 4×4 supersampled RGBA of the mark at pixel (px, py) of a `size`-px icon. */
const SS = 4;
function sample(px, py, size, maskable) {
  let r = 0, g = 0, bl = 0, a = 0;
  for (let j = 0; j < SS; j += 1)
    for (let i = 0; i < SS; i += 1) {
      const c = mark(((px + (i + 0.5) / SS) / size) * 512, ((py + (j + 0.5) / SS) / size) * 512, maskable);
      if (!c) continue;
      r += c[0]; g += c[1]; bl += c[2]; a += 1;
    }
  if (a === 0) return [0, 0, 0, 0];
  return [Math.round(r / a), Math.round(g / a), Math.round(bl / a), Math.round((255 * a) / (SS * SS))];
}

const icon = (size, maskable) => png(size, size, (x, y) => sample(x, y, size, maskable));

/** Launch screen: the manifest background with the mark centred (~28% of the short side). */
function splash(w, h) {
  const s = Math.round(Math.min(w, h) * 0.28);
  const x0 = Math.round((w - s) / 2);
  const y0 = Math.round((h - s) / 2);
  return png(w, h, (x, y) => {
    if (x < x0 || y < y0 || x >= x0 + s || y >= y0 + s) return [...BACKGROUND, 255];
    const [r, g, b, a] = sample(x - x0, y - y0, s, false);
    const k = a / 255;
    return [Math.round(r * k + BACKGROUND[0] * (1 - k)), Math.round(g * k + BACKGROUND[1] * (1 - k)), Math.round(b * k + BACKGROUND[2] * (1 - k)), 255];
  });
}

const out = path.join(root, 'public', 'icons');
mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, 'icon-192.png'), icon(192, false));
writeFileSync(path.join(out, 'icon-512.png'), icon(512, false));
writeFileSync(path.join(out, 'maskable-192.png'), icon(192, true));
writeFileSync(path.join(out, 'maskable-512.png'), icon(512, true));
// iOS ignores transparency and rounds the corners itself: the full-bleed plate.
writeFileSync(path.join(out, 'apple-touch-icon.png'), icon(180, true));
for (const { w, h, r } of SPLASH) writeFileSync(path.join(out, `splash-${w * r}x${h * r}.png`), splash(w * r, h * r));
console.info(`icons: written to public/icons (192, 512, maskable 192/512, apple-touch 180, ${SPLASH.length} iOS splash screens)`);
