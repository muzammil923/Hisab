/**
 * Generates binary assets (app icons) so the repo stays text-only.
 * Runs automatically via `postinstall`, or manually:
 *   node scripts/generate-assets.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = path.join(__dirname, '..');
const assetsDir = path.join(root, 'assets');
fs.mkdirSync(assetsDir, { recursive: true });

// ---------- PNG icons: ink rounded square, lime sparkle ----------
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
      const [r, g, b, a] = pixel(x / size, y / size);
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
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const ink = [23, 22, 27, 255], lime = [210, 252, 89, 255], clear = [0, 0, 0, 0];
function sparkle(u, v, scale = 1) {
  const x = Math.abs(u - 0.5) * 2 / scale, y = Math.abs(v - 0.5) * 2 / scale;
  return x + y < 0.62 && (x < 0.16 || y < 0.16 || x + y < 0.34);
}
const icon = (u, v) => (sparkle(u, v) ? lime : ink);
const fg = (u, v) => (sparkle(u, v, 0.72) ? lime : clear);
const bg = () => ink;
const mono = (u, v) => (sparkle(u, v, 0.72) ? [255, 255, 255, 255] : clear);
fs.writeFileSync(path.join(assetsDir, 'icon.png'), png(1024, icon));
fs.writeFileSync(path.join(assetsDir, 'splash-icon.png'), png(512, fg));
fs.writeFileSync(path.join(assetsDir, 'favicon.png'), png(64, icon));
fs.writeFileSync(path.join(assetsDir, 'android-icon-foreground.png'), png(512, fg));
fs.writeFileSync(path.join(assetsDir, 'android-icon-background.png'), png(512, bg));
fs.writeFileSync(path.join(assetsDir, 'android-icon-monochrome.png'), png(512, mono));
console.log('Hisab assets generated: icons');
