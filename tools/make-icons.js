// Generates the app icons used by the web app manifest.
//   node tools/make-icons.js
// Written by hand (no image libraries) so the icons are reproducible from source.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT = path.join(__dirname, '..', 'public', 'icons');

// ---------- the smallest PNG encoder that does the job ----------
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = c ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;                                  // filter: none
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;  // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- a tiny painter ----------
function canvas(size) {
  const px = Buffer.alloc(size * size * 4);
  const put = (x, y, r, g, b, a = 255) => {
    x |= 0; y |= 0;
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    if (a >= 255) { px[i] = r; px[i+1] = g; px[i+2] = b; px[i+3] = 255; return; }
    const k = a / 255, ik = 1 - k;                              // simple alpha blend
    px[i] = r * k + px[i] * ik; px[i+1] = g * k + px[i+1] * ik;
    px[i+2] = b * k + px[i+2] * ik; px[i+3] = Math.max(px[i+3], a);
  };
  return {
    px,
    fill(r, g, b) { for (let i = 0; i < px.length; i += 4) { px[i]=r; px[i+1]=g; px[i+2]=b; px[i+3]=255; } },
    rect(x, y, w, h, c, a) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) put(i, j, c[0], c[1], c[2], a); },
    // rounded rect, anti-aliased on the corners
    round(x, y, w, h, rad, c) {
      for (let j = Math.floor(y); j < y + h; j++) {
        for (let i = Math.floor(x); i < x + w; i++) {
          const dx = Math.max(x + rad - i, i - (x + w - rad - 1), 0);
          const dy = Math.max(y + rad - j, j - (y + h - rad - 1), 0);
          const d = Math.hypot(dx, dy);
          if (d <= rad - 0.5) put(i, j, c[0], c[1], c[2], 255);
          else if (d < rad + 0.5) put(i, j, c[0], c[1], c[2], Math.round(255 * (rad + 0.5 - d)));
        }
      }
    },
    glow(cx, cy, rad, c, strength) {
      for (let j = Math.max(0, cy - rad); j < Math.min(size, cy + rad); j++) {
        for (let i = Math.max(0, cx - rad); i < Math.min(size, cx + rad); i++) {
          const d = Math.hypot(i - cx, j - cy);
          if (d > rad) continue;
          put(i, j, c[0], c[1], c[2], Math.round(255 * strength * (1 - d / rad) ** 2));
        }
      }
    },
  };
}

// ---------- the Lap Rush icon ----------
function makeIcon(size, maskable) {
  const cv = canvas(size);
  const S = size / 512;
  // maskable icons get their corners cropped to a circle, so shrink the art
  const k = maskable ? 0.78 : 1;
  const px = (v) => Math.round(v * S);
  const art = (v) => Math.round((256 + (v - 256) * k) * S);
  const len = (v) => Math.max(1, Math.round(v * S * k));

  cv.fill(0x12, 0x16, 0x1d);
  cv.glow(px(256), px(300), px(300), [255, 190, 11], 0.30);

  // chequered band
  const sq = len(38), bandY = art(344);
  for (let r = 0; r < 2; r++) {
    for (let x = 0, n = 0; x < size; x += sq, n++) {
      const c = (n + r) % 2 ? [255, 255, 255] : [27, 32, 39];
      cv.rect(x, bandY + r * sq, sq, sq, c, 255);
    }
  }

  // kart
  cv.round(art(110), art(198), len(300), len(84), len(22), [230, 57, 70]);   // body
  cv.round(art(190), art(150), len(148), len(58), len(18), [255, 107, 118]); // cabin
  cv.round(art(208), art(163), len(112), len(34), len(12), [21, 34, 47]);    // glass
  cv.round(art(120), art(262), len(76), len(44), len(16), [21, 24, 29]);     // wheels
  cv.round(art(320), art(262), len(76), len(44), len(16), [21, 24, 29]);
  cv.round(art(398), art(214), len(16), len(26), len(6), [255, 241, 176]);   // headlight

  // speed streaks
  for (let i = 0; i < 3; i++) {
    cv.round(art(26 + i * 12), art(206 + i * 32), len(80 - i * 16), len(14), len(7), [255, 190, 11]);
  }
  return encodePNG(size, size, cv.px);
}

fs.mkdirSync(OUT, { recursive: true });
const files = [
  ['icon-192.png', makeIcon(192, false)],
  ['icon-512.png', makeIcon(512, false)],
  ['icon-maskable-512.png', makeIcon(512, true)],
  ['apple-touch-icon.png', makeIcon(180, false)],
];
for (const [name, buf] of files) {
  fs.writeFileSync(path.join(OUT, name), buf);
  console.log('  wrote public/icons/' + name, (buf.length / 1024).toFixed(1) + ' KB');
}
