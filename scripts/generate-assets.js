/**
 * Generates binary assets (app icons) so the repo stays text-only.
 * Runs automatically via `postinstall`, or manually:
 *   node scripts/generate-assets.js
 *
 * Icon (chosen by Muzammil, 18 Dec 2026): lime-green face — black dot
 * eye, winking dash eye, smile looping up like the leg of ₹.
 * Drawn with signed-distance fields for smooth anti-aliased edges.
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = path.join(__dirname, '..');
const assetsDir = path.join(root, 'assets');
fs.mkdirSync(assetsDir, { recursive: true });

// ---------- PNG encoder ----------
function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (const b of buf) c = table[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function png(size, pixel) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel((x + 0.5) / size, (y + 0.5) / size, size);
      const o = row + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- Lime face geometry (unit square, matches chosen icon) ----------
const BLACK = [5, 5, 5];
// Lime background: soft light from top-left, as in the chosen artwork.
function limeAt(u, v) {
  const t = Math.min(1, Math.max(0, (u * 0.55 + v * 0.75) / 1.3));
  const hi = [216, 242, 106], lo = [163, 214, 28];
  return hi.map((c, i) => Math.round(c + (lo[i] - c) * t));
}
// Smile centreline: cubic segments, last ones form the rupee loop.
const SMILE = [
  [[0.332, 0.562], [0.385, 0.650], [0.470, 0.672], [0.545, 0.638]],
  [[0.545, 0.638], [0.625, 0.602], [0.682, 0.535], [0.650, 0.482]],
  [[0.650, 0.482], [0.625, 0.442], [0.580, 0.452], [0.562, 0.520]],
  [[0.562, 0.520], [0.550, 0.575], [0.545, 0.625], [0.520, 0.645]],
];
const smilePts = [];
for (const [p0, p1, p2, p3] of SMILE) {
  for (let i = 0; i <= 60; i++) {
    const t = i / 60, s = 1 - t;
    smilePts.push([
      s*s*s*p0[0] + 3*s*s*t*p1[0] + 3*s*t*t*p2[0] + t*t*t*p3[0],
      s*s*s*p0[1] + 3*s*s*t*p1[1] + 3*s*t*t*p2[1] + t*t*t*p3[1],
    ]);
  }
}
function distSeg(u, v, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((u - a[0]) * dx + (v - a[1]) * dy) / (dx*dx + dy*dy)));
  return Math.hypot(u - (a[0] + dx * t), v - (a[1] + dy * t));
}
/** Signed distance to the black face shapes (<0 inside). */
function faceSdf(u, v) {
  // Dot eye
  let d = Math.hypot(u - 0.371, v - 0.410) - 0.057;
  // Winking dash: rotated rectangle, slanted up to the right
  const ang = 0.085, ca = Math.cos(ang), sa = Math.sin(ang);
  const dx = u - 0.592, dy = v - 0.390;
  const rx = Math.abs(dx * ca - dy * sa) - 0.074;
  const ry = Math.abs(dx * sa + dy * ca) - 0.031;
  const dash = Math.hypot(Math.max(rx, 0), Math.max(ry, 0)) + Math.min(Math.max(rx, ry), 0);
  d = Math.min(d, dash);
  // Smile stroke (bounding-box shortcut keeps postinstall fast)
  let sm = Infinity;
  const inBox = u >= 0.27 && u <= 0.74 && v >= 0.40 && v <= 0.73;
  if (!inBox) {
    sm = Math.hypot(Math.max(0.27 - u, u - 0.74, 0), Math.max(0.40 - v, v - 0.73, 0)) + 0.03;
  }
  for (let i = 0; inBox && i < smilePts.length - 1; i++) {
    const dd = distSeg(u, v, smilePts[i], smilePts[i + 1]);
    if (dd < sm) sm = dd;
  }
  // Flat start cap: clip the stroke start like the artwork
  const cap = (u - 0.332) * 0.62 + (v - 0.562) * 0.78;
  sm = Math.max(sm - 0.0285, -cap);
  return Math.min(d, sm);
}
const cover = (sdf, size) => Math.max(0, Math.min(1, 0.5 - sdf * size));
const blend = (fg, bg, a) => fg.map((c, i) => Math.round(c * a + bg[i] * (1 - a)));

/** Full icon: lime gradient + black face. scale<1 shrinks face (safe zone). */
function faceIcon(scale = 1, transparentBg = false, faceColor = BLACK) {
  return (u, v, size) => {
    const fu = 0.5 + (u - 0.5) / scale, fv = 0.5 + (v - 0.5) / scale;
    const a = cover(faceSdf(fu, fv) * scale, size);
    if (transparentBg) return [...faceColor, Math.round(255 * a)];
    const bg = limeAt(u, v);
    return [...blend(faceColor, bg, a), 255];
  };
}
const limeBg = (u, v) => [...limeAt(u, v), 255];

fs.writeFileSync(path.join(assetsDir, 'icon.png'), png(1024, faceIcon(1)));
fs.writeFileSync(path.join(assetsDir, 'apple-touch-icon.png'), png(180, faceIcon(1)));
fs.writeFileSync(path.join(assetsDir, 'icon-192.png'), png(192, faceIcon(1)));
fs.writeFileSync(path.join(assetsDir, 'icon-512.png'), png(512, faceIcon(1)));
fs.writeFileSync(path.join(assetsDir, 'favicon.png'), png(64, faceIcon(1)));
fs.writeFileSync(path.join(assetsDir, 'splash-icon.png'), png(512, faceIcon(0.92, true)));
fs.writeFileSync(path.join(assetsDir, 'android-icon-foreground.png'), png(512, faceIcon(0.68, true)));
fs.writeFileSync(path.join(assetsDir, 'android-icon-background.png'), png(512, limeBg));
fs.writeFileSync(path.join(assetsDir, 'android-icon-monochrome.png'), png(512, faceIcon(0.68, true)));
console.log('Hisab assets generated: lime face icons');
