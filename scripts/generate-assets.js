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

// ---------- WAV sounds: premium, soft, classy ----------
// Warm triangle-ish tones (sine + a whisper of 2nd/3rd harmonic),
// slow raised-cosine attacks so nothing clicks or beeps, gentle
// exponential decays, low master level. Think Apple Pay / super.money:
// a soft tick, a warm two-note chime, a subtle pop. No harsh buzzes.
function wavBuffer(notes, sampleRate = 44100) {
  const totalDur = Math.max(...notes.map((n) => n.start + n.dur)) + 0.02;
  const samples = Math.ceil(totalDur * sampleRate);
  const mix = new Float64Array(samples);
  for (const n of notes) {
    const start = Math.floor(n.start * sampleRate);
    const len = Math.floor(n.dur * sampleRate);
    const attack = n.attack ?? 0.012; // seconds of smooth fade-in
    const decay = n.decay ?? 16; // exponential decay rate
    let phase = 0;
    let lp = 0; // one-pole lowpass state for noise whooshes
    for (let i = 0; i < len && start + i < samples; i++) {
      const t = i / sampleRate;
      const attackEnv =
        t < attack ? 0.5 - 0.5 * Math.cos((Math.PI * t) / attack) : 1;
      const env = attackEnv * Math.exp(-Math.max(0, t - attack) * decay);
      let v;
      if (n.noise) {
        // Filtered noise swell: a soft whoosh, never hiss.
        const white = Math.random() * 2 - 1;
        const a = 1 - Math.exp((-2 * Math.PI * (n.cutoff ?? 900)) / sampleRate);
        lp += a * (white - lp);
        v = lp * env * (n.gain ?? 0.1);
      } else {
        const freq = n.freqEnd
          ? n.freq + (n.freqEnd - n.freq) * Math.min(1, t / n.dur)
          : n.freq;
        phase += (2 * Math.PI * freq) / sampleRate;
        // Triangle-ish warmth: fundamental + soft harmonics, rolled off.
        v =
          (Math.sin(phase) +
            0.18 * Math.sin(2 * phase) +
            0.06 * Math.sin(3 * phase)) *
          env *
          (n.gain ?? 0.2);
      }
      mix[start + i] += v;
    }
  }
  // Soft-clip and normalise to a low, premium master level; fade the
  // last 6ms to absolute silence so playback never clicks off.
  let peak = 0;
  for (const v of mix) peak = Math.max(peak, Math.abs(Math.tanh(v)));
  const master = peak > 0 ? Math.min(1, 0.42 / peak) : 1;
  const fade = Math.floor(0.006 * sampleRate);
  const data = new Int16Array(samples);
  for (let i = 0; i < samples; i++) {
    let v = Math.tanh(mix[i]) * master;
    if (i > samples - fade) v *= (samples - i) / fade;
    data[i] = Math.round(Math.max(-1, Math.min(1, v)) * 32767);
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
  // Nav tab: a soft, low wooden tick.
  tap: [{ freq: 523.25, start: 0, dur: 0.09, attack: 0.008, decay: 34, gain: 0.2 }],
  // Keypad: even softer, shorter tick.
  tick: [{ freq: 698.46, start: 0, dur: 0.06, attack: 0.006, decay: 48, gain: 0.13 }],
  // Chips / segmented / toggle: gentle two-step lift.
  toggle: [
    { freq: 587.33, start: 0, dur: 0.1, attack: 0.01, decay: 30, gain: 0.15 },
    { freq: 880, start: 0.05, dur: 0.12, attack: 0.012, decay: 26, gain: 0.14 },
  ],
  // Centre Add: subtle pop-whoosh, pitch gliding up under filtered air.
  open: [
    { freq: 392, freqEnd: 659.25, start: 0, dur: 0.18, attack: 0.02, decay: 15, gain: 0.2 },
    { noise: true, cutoff: 750, start: 0, dur: 0.16, attack: 0.045, decay: 18, gain: 0.16 },
  ],
  // Save success: warm E6 -> A6 chime, soft attack, long gentle tail.
  success: [
    { freq: 1318.51, start: 0, dur: 0.16, attack: 0.014, decay: 17, gain: 0.16 },
    { freq: 1760, start: 0.08, dur: 0.17, attack: 0.016, decay: 15, gain: 0.15 },
    { freq: 659.25, start: 0.08, dur: 0.17, attack: 0.02, decay: 15, gain: 0.07 },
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
