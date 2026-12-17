/**
 * Generates binary assets (premium UI sounds + app icons) so the repo
 * stays text-only. Runs automatically via `postinstall`, or manually:
 *   node scripts/generate-assets.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = path.join(__dirname, '..');
const soundsDir = path.join(root, 'assets', 'sounds');
const assetsDir = path.join(root, 'assets');
fs.mkdirSync(soundsDir, { recursive: true });

// ---------- WAV sounds: soft sine envelopes, subtle and premium ----------
function wavBuffer(notes, sampleRate = 44100) {
  const totalDur = Math.max(...notes.map((n) => n.start + n.dur));
  const samples = Math.ceil(totalDur * sampleRate);
  const data = new Int16Array(samples);
  for (const n of notes) {
    const start = Math.floor(n.start * sampleRate);
    const len = Math.floor(n.dur * sampleRate);
    for (let i = 0; i < len && start + i < samples; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * (n.decay || 18)) * Math.min(1, t * 220);
      const v = Math.sin(2 * Math.PI * n.freq * t) * env * (n.gain || 0.5);
      data[start + i] += Math.max(-1, Math.min(1, v)) * 32767;
    }
  }
  const buf = Buffer.alloc(44 + data.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + data.length * 2, 4);
  buf.write('WAVE', 8); buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28); buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34); buf.write('data', 36);
  buf.writeUInt32LE(data.length * 2, 40);
  data.forEach((s, i) => buf.writeInt16LE(s, 44 + i * 2));
  return buf;
}

const sounds = {
  tap: [{ freq: 880, start: 0, dur: 0.09, decay: 42, gain: 0.32 }],
  tick: [{ freq: 1320, start: 0, dur: 0.05, decay: 60, gain: 0.22 }],
  toggle: [
    { freq: 660, start: 0, dur: 0.08, decay: 34, gain: 0.3 },
    { freq: 990, start: 0.045, dur: 0.1, decay: 30, gain: 0.3 },
  ],
  open: [
    { freq: 523.25, start: 0, dur: 0.16, decay: 16, gain: 0.34 },
    { freq: 783.99, start: 0.07, dur: 0.2, decay: 14, gain: 0.32 },
  ],
  success: [
    { freq: 659.25, start: 0, dur: 0.18, decay: 14, gain: 0.36 },
    { freq: 987.77, start: 0.09, dur: 0.26, decay: 11, gain: 0.36 },
  ],
};
for (const [name, notes] of Object.entries(sounds)) {
  fs.writeFileSync(path.join(soundsDir, `${name}.wav`), wavBuffer(notes));
}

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
console.log('Hisab assets generated: sounds + icons');
