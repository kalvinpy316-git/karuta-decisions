// Draws the app icon (electron/icon.png + electron/icon.ico) with no image libraries.
// Run: node scripts/make-icon.mjs
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const OUT = path.join(import.meta.dirname, "..", "electron");

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

function sdRoundRect(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - (hw - r);
  const qy = Math.abs(y - cy) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
function sdCapsule(x, y, ax, ay, bx, by, r) {
  const px = x - ax, py = y - ay, vx = bx - ax, vy = by - ay;
  const h = clamp((px * vx + py * vy) / (vx * vx + vy * vy));
  return Math.hypot(px - vx * h, py - vy * h) - r;
}
function rotate(x, y, cx, cy, deg) {
  const a = (-deg * Math.PI) / 180, dx = x - cx, dy = y - cy;
  return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)];
}

/** Render at `size` px; geometry is designed on a 256 grid. */
function render(size) {
  const s = 256 / size;
  const px = Buffer.alloc(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) * s, y = (j + 0.5) * s;
      const cov = (d) => clamp(0.5 - d / s);
      let rgb = [0, 0, 0], a = 0;
      const over = (c, al) => {
        rgb = mix(rgb, c, al / Math.max(1e-6, a + al * (1 - a)) * (a > 0 ? 1 : 1));
        a = a + al * (1 - a);
      };
      // Background tile.
      const dBg = sdRoundRect(x, y, 128, 128, 120, 120, 54);
      const bgA = cov(dBg);
      if (bgA > 0) {
        rgb = mix(hex("#15264a"), hex("#060a12"), clamp((y - 8) / 240));
        a = bgA;
        const edge = cov(Math.abs(dBg + 1.5) - 1.2) * 0.35 * clamp(1 - (y - 8) / 160);
        rgb = mix(rgb, hex("#9ccbff"), edge);
        const glow = clamp(1 - Math.hypot(x - 128, y + 20) / 190) * 0.35;
        rgb = mix(rgb, hex("#4c8dff"), glow);
      }
      // Back card outline, tilted.
      const [rx, ry] = rotate(x, y, 140, 122, 12);
      const dBack = Math.abs(sdRoundRect(rx, ry, 140, 122, 48, 66, 14)) - 3.5;
      const backA = cov(dBack) * 0.5;
      if (backA > 0) over(hex("#9ccbff"), backA * bgA);
      // Front card.
      const dFront = sdRoundRect(x, y, 116, 140, 48, 66, 14);
      const frontA = cov(dFront);
      if (frontA > 0) {
        const t = clamp(((x - 68) + (y - 74)) / 228);
        over(mix(hex("#a9d2ff"), hex("#5f6fff"), t), frontA * bgA);
        // K strokes cut into the card.
        const dK = Math.min(
          sdCapsule(x, y, 96, 108, 96, 172, 9),
          sdCapsule(x, y, 98, 142, 134, 106, 9),
          sdCapsule(x, y, 110, 130, 136, 172, 9),
        );
        const kA = cov(dK) * frontA;
        if (kA > 0) rgb = mix(rgb, hex("#060a12"), kA);
      }
      const o = (j * size + i) * 4;
      px[o] = Math.round(rgb[0]);
      px[o + 1] = Math.round(rgb[1]);
      px[o + 2] = Math.round(rgb[2]);
      px[o + 3] = Math.round(a * 255);
    }
  }
  return png(size, px);
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
/** ICO with PNG-compressed entries (supported since Windows Vista). */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, data }, k) => {
    const e = 6 + 16 * k;
    head[e] = size >= 256 ? 0 : size;
    head[e + 1] = size >= 256 ? 0 : size;
    head.writeUInt16LE(1, e + 4);
    head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(data.length, e + 8);
    head.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map((i) => i.data)]);
}

const sizes = [256, 64, 48, 32, 24, 16];
const images = sizes.map((size) => ({ size, data: render(size) }));
fs.writeFileSync(path.join(OUT, "icon.png"), images[0].data);
fs.writeFileSync(path.join(OUT, "icon.ico"), ico(images));
console.log("wrote electron/icon.png and electron/icon.ico");
