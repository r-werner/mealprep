import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.resolve(process.cwd(), 'public', 'icons');
const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
fs.mkdirSync(OUT_DIR, { recursive: true });

// CRC32 table for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([lenBuf, combined, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // no filter
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const c1 = vx * wx + vy * wy;
  if (c1 <= 0) return Math.hypot(px - ax, py - ay);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(px - bx, py - by);
  const t = c1 / c2;
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function renderIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const bgA = [27, 94, 63]; // #1B5E3F Maastricht Forest Green
  const bgB = [18, 66, 43]; // #12422B deep shade
  const accent = [134, 239, 172]; // #86EFAC fresh leaf mint
  const white = [255, 255, 255];

  const aa = 1.5 / size;
  const cornerR = maskable ? 0 : 0.22;
  const strokeHalf = 0.056;

  // Geometric crisp "M" coordinates (normalized 0..1)
  const scale = maskable ? 0.78 : 0.92;
  const mapPt = (nx, ny) => [0.5 + (nx - 0.5) * scale, 0.5 + (ny - 0.5) * scale];

  const [mBLx, mBLy] = mapPt(0.24, 0.75);
  const [mTLx, mTLy] = mapPt(0.24, 0.34);
  const [mMx, mMy] = mapPt(0.5, 0.58);
  const [mTRx, mTRy] = mapPt(0.76, 0.34);
  const [mBRx, mBRy] = mapPt(0.76, 0.75);

  const [leafCx, leafCy] = mapPt(0.5, 0.22);

  for (let y = 0; y < size; y++) {
    const ny = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5) / size;

      // Rounded rect alpha
      let bgAlpha = 1;
      if (cornerR > 0) {
        const dx = Math.max(Math.abs(nx - 0.5) - (0.5 - cornerR), 0);
        const dy = Math.max(Math.abs(ny - 0.5) - (0.5 - cornerR), 0);
        const d = Math.hypot(dx, dy) - cornerR;
        bgAlpha = clamp01(0.5 - d / aa);
      }

      if (bgAlpha <= 0) continue;

      // Subtle diagonal forest gradient
      const g = clamp01((nx * 0.45 + ny * 0.75));
      let r = bgA[0] * (1 - g) + bgB[0] * g;
      let gr = bgA[1] * (1 - g) + bgB[1] * g;
      let b = bgA[2] * (1 - g) + bgB[2] * g;

      // Subtle inner ring highlight
      const ringD = Math.abs(Math.hypot(nx - 0.5, ny - 0.5) - 0.41 * scale);
      const ringAlpha = clamp01(0.5 - (ringD - 0.008) / aa) * 0.14;
      r = r * (1 - ringAlpha) + accent[0] * ringAlpha;
      gr = gr * (1 - ringAlpha) + accent[1] * ringAlpha;
      b = b * (1 - ringAlpha) + accent[2] * ringAlpha;

      // Small fresh leaf sprout above M
      const lx = (nx - leafCx) / (0.11 * scale);
      const ly = (ny - leafCy) / (0.065 * scale);
      const leafD = Math.hypot(lx * 0.8 + ly * 0.5, -lx * 0.5 + ly * 0.8) - 0.78;
      const leafAlpha = clamp01(0.5 - leafD / (aa * 10));
      if (leafAlpha > 0) {
        r = r * (1 - leafAlpha) + accent[0] * leafAlpha;
        gr = gr * (1 - leafAlpha) + accent[1] * leafAlpha;
        b = b * (1 - leafAlpha) + accent[2] * leafAlpha;
      }

      // Bold white "M" stroke
      const d1 = distToSegment(nx, ny, mBLx, mBLy, mTLx, mTLy);
      const d2 = distToSegment(nx, ny, mTLx, mTLy, mMx, mMy);
      const d3 = distToSegment(nx, ny, mMx, mMy, mTRx, mTRy);
      const d4 = distToSegment(nx, ny, mTRx, mTRy, mBRx, mBRy);
      const mDist = Math.min(d1, d2, d3, d4) - strokeHalf * scale;
      const mAlpha = clamp01(0.5 - mDist / aa);
      if (mAlpha > 0) {
        r = r * (1 - mAlpha) + white[0] * mAlpha;
        gr = gr * (1 - mAlpha) + white[1] * mAlpha;
        b = b * (1 - mAlpha) + white[2] * mAlpha;
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(r);
      rgba[idx + 1] = Math.round(gr);
      rgba[idx + 2] = Math.round(b);
      rgba[idx + 3] = Math.round(bgAlpha * 255);
    }
  }

  return encodePng(size, size, rgba);
}

fs.writeFileSync(path.join(OUT_DIR, 'icon-192.png'), renderIcon(192, false));
fs.writeFileSync(path.join(OUT_DIR, 'icon-512.png'), renderIcon(512, false));
fs.writeFileSync(path.join(OUT_DIR, 'icon-maskable-512.png'), renderIcon(512, true));
fs.writeFileSync(path.join(OUT_DIR, 'apple-touch-icon.png'), renderIcon(180, true));
fs.writeFileSync(path.join(PUBLIC_DIR, 'favicon.png'), renderIcon(64, false));

console.log('Generated MaasPrep PWA icons in public/icons/ and public/favicon.png');
