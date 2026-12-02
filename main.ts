// Cutest Kitten Picture Showdown — u-rainaaprilia-cutest-kitten-picture-showdown-f4a97115
// main.ts — Node stdlib only, no network, no external files.
// Generates a 1024x1024 picture of a ginger kitten sitting in a teacup and
// writes it deterministically to /output/entry.png (pure-JS PNG encoder).
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const buf = Buffer.alloc(W * H * 3); // RGB

type RGB = [number, number, number];

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
// Deterministic 2D hash in [0,1) — no Math.random anywhere.
function hash2(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  h = (h ^ (h >> 16)) >>> 0;
  return h / 4294967296;
}

function setPx(x: number, y: number, c: RGB, a: number): void {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  const i = (y * W + x) * 3;
  if (a >= 1) {
    buf[i] = c[0];
    buf[i + 1] = c[1];
    buf[i + 2] = c[2];
  } else {
    buf[i] = Math.round(c[0] * a + buf[i] * (1 - a));
    buf[i + 1] = Math.round(c[1] * a + buf[i + 1] * (1 - a));
    buf[i + 2] = Math.round(c[2] * a + buf[i + 2] * (1 - a));
  }
}

// Fill a shape over its bounding box. inside(x,y) is true when the point is
// in the shape; 2x2 supersampling gives smooth anti-aliased edges.
function fill(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  inside: (x: number, y: number) => boolean,
  c: RGB,
  a: number,
): void {
  const xa = Math.max(0, Math.floor(x0));
  const xb = Math.min(W - 1, Math.ceil(x1));
  const ya = Math.max(0, Math.floor(y0));
  const yb = Math.min(H - 1, Math.ceil(y1));
  for (let y = ya; y <= yb; y++) {
    for (let x = xa; x <= xb; x++) {
      let hits = 0;
      if (inside(x + 0.25, y + 0.25)) hits++;
      if (inside(x + 0.75, y + 0.25)) hits++;
      if (inside(x + 0.25, y + 0.75)) hits++;
      if (inside(x + 0.75, y + 0.75)) hits++;
      if (hits > 0) setPx(x, y, c, a * (hits / 4));
    }
  }
}

function inEllipse(cx: number, cy: number, rx: number, ry: number) {
  return (x: number, y: number): boolean => {
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    return dx * dx + dy * dy <= 1;
  };
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, a = 1): void {
  fill(cx - rx, cy - ry, cx + rx, cy + ry, inEllipse(cx, cy, rx, ry), c, a);
}
function circle(cx: number, cy: number, r: number, c: RGB, a = 1): void {
  ellipse(cx, cy, r, r, c, a);
}
function inRRect(cx: number, cy: number, w: number, h: number, r: number) {
  return (x: number, y: number): boolean => {
    const dx = Math.abs(x - cx) - (w / 2 - r);
    const dy = Math.abs(y - cy) - (h / 2 - r);
    const ax = Math.max(dx, 0);
    const ay = Math.max(dy, 0);
    return ax * ax + ay * ay <= r * r && dx <= r && dy <= r;
  };
}
function rrect(cx: number, cy: number, w: number, h: number, r: number, c: RGB, a = 1): void {
  fill(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, inRRect(cx, cy, w, h, r), c, a);
}
function inPoly(pts: Array<[number, number]>) {
  return (x: number, y: number): boolean => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
}
function poly(pts: Array<[number, number]>, c: RGB, a = 1): void {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  fill(x0, y0, x1, y1, inPoly(pts), c, a);
}
function distSeg(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
  t = clamp(t, 0, 1);
  const qx = x1 + t * dx;
  const qy = y1 + t * dy;
  return Math.hypot(px - qx, py - qy);
}
function line(x1: number, y1: number, x2: number, y2: number, w: number, c: RGB, a = 1): void {
  const r = w / 2 + 1;
  fill(
    Math.min(x1, x2) - r,
    Math.min(y1, y2) - r,
    Math.max(x1, x2) + r,
    Math.max(y1, y2) + r,
    (x, y) => distSeg(x, y, x1, y1, x2, y2) <= w / 2,
    c,
    a,
  );
}
// Smooth curve through points (Catmull-Rom), drawn as a thick polyline.
function curve(pts: Array<[number, number]>, w: number, c: RGB, a = 1): void {
  const n = pts.length;
  const ext: Array<[number, number]> = [pts[0], ...pts, pts[n - 1]];
  const fine: Array<[number, number]> = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = ext[i];
    const p1 = ext[i + 1];
    const p2 = ext[i + 2];
    const p3 = ext[i + 3];
    for (let s = 0; s < 12; s++) {
      const t = s / 12;
      const t2 = t * t;
      const t3 = t2 * t;
      fine.push([
        0.5 *
          (2 * p1[0] +
            (-p0[0] + p2[0]) * t +
            (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
            (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 *
          (2 * p1[1] +
            (-p0[1] + p2[1]) * t +
            (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
            (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  fine.push(pts[n - 1]);
  for (let i = 0; i < fine.length - 1; i++) {
    line(fine[i][0], fine[i][1], fine[i + 1][0], fine[i + 1][1], w, c, a);
  }
}
function heart(cx: number, cy: number, s: number, c: RGB, a = 1): void {
  circle(cx - s * 0.32, cy - s * 0.18, s * 0.36, c, a);
  circle(cx + s * 0.32, cy - s * 0.18, s * 0.36, c, a);
  poly(
    [
      [cx - s * 0.62, cy - s * 0.05],
      [cx + s * 0.62, cy - s * 0.05],
      [cx, cy + s * 0.72],
    ],
    c,
    a,
  );
}

// ---- palette ----
const CREAM: RGB = [255, 243, 224];
const WARM2: RGB = [255, 222, 178];
const GINGER: RGB = [242, 166, 90];
const GINGER_D: RGB = [217, 126, 43];
const GINGER_L: RGB = [250, 196, 130];
const MUZZLE: RGB = [255, 241, 220];
const PINK: RGB = [244, 143, 177];
const PINK_D: RGB = [232, 110, 150];
const TEAL: RGB = [127, 191, 179];
const TEAL_D: RGB = [94, 158, 146];
const WHITE: RGB = [255, 253, 246];
const INK: RGB = [74, 52, 38];
const AMBER: RGB = [232, 150, 60];
const AMBER_D: RGB = [198, 110, 30];

// ---- 1. background: warm vertical gradient + soft glow ----
for (let y = 0; y < H; y++) {
  const t = y / (H - 1);
  const r = Math.round(lerp(255, 255, t));
  const g = Math.round(lerp(246, 214, t));
  const b = Math.round(lerp(232, 170, t));
  for (let x = 0; x < W; x++) {
    // radial glow centred on the kitten
    const d = Math.hypot(x - 512, y - 470) / 620;
    const glow = Math.max(0, 1 - d) * 14;
    const i = (y * W + x) * 3;
    buf[i] = Math.min(255, r + glow);
    buf[i + 1] = Math.min(255, g + glow);
    buf[i + 2] = Math.min(255, b + glow * 0.6);
  }
}
// faint polka dots
for (let gy = 0; gy < 9; gy++) {
  for (let gx = 0; gx < 9; gx++) {
    const cx = 60 + gx * 113 + (gy % 2 ? 56 : 0);
    const cy = 55 + gy * 112;
    if (Math.hypot(cx - 512, cy - 470) < 300) continue; // keep the face clear
    circle(cx, cy, 13, [255, 214, 190], 0.5);
  }
}
// tiny hearts drifting in the background
heart(150, 190, 26, PINK, 0.35);
heart(880, 150, 22, PINK, 0.3);
heart(905, 420, 18, PINK, 0.28);
heart(120, 470, 16, PINK, 0.25);

// ---- 2. soft shadow under the cup ----
ellipse(512, 918, 305, 34, [120, 80, 50], 0.22);
ellipse(512, 914, 260, 26, [120, 80, 50], 0.16);

// ---- 3. saucer ----
ellipse(512, 896, 330, 42, [255, 250, 238], 1);
ellipse(512, 892, 330, 42, TEAL, 0.25);
ellipse(512, 890, 296, 33, [255, 250, 238], 1);

// ---- 4. teacup ----
rrect(512, 780, 430, 240, 58, TEAL, 1); // cup body
// cup shading: soft vertical light on the left, shade on the right
ellipse(400, 780, 90, 105, [255, 255, 255], 0.10);
ellipse(640, 790, 80, 100, [60, 110, 100], 0.10);
// cup pattern: little hearts on the cup, clear of the kitten's body
heart(398, 830, 20, WHITE, 0.85);
heart(626, 830, 20, WHITE, 0.85);
// handle (right side): thick arc
for (let k = 0; k <= 24; k++) {
  const a0 = (-70 + (k / 24) * 140) * (Math.PI / 180);
  const a1 = (-70 + ((k + 1) / 24) * 140) * (Math.PI / 180);
  const x1 = 722 + Math.cos(a0) * 62;
  const y1 = 780 + Math.sin(a0) * 62;
  const x2 = 722 + Math.cos(a1) * 62;
  const y2 = 780 + Math.sin(a1) * 62;
  line(x1, y1, x2, y2, 26, TEAL, 1);
}
// cup rim (interior) — the kitten sits inside it
ellipse(512, 668, 214, 46, [255, 248, 236], 1);
ellipse(512, 668, 214, 46, TEAL_D, 0.35);
ellipse(512, 670, 188, 36, [232, 190, 150], 1); // tea surface peeking out

// ---- 5. steam curls rising beside the kitten (outside the head) ----
curve(
  [
    [268, 640],
    [250, 560],
    [272, 480],
    [252, 400],
    [268, 330],
  ],
  10,
  [255, 255, 255],
  0.45,
);
curve(
  [
    [756, 640],
    [774, 560],
    [752, 480],
    [772, 400],
    [756, 330],
  ],
  10,
  [255, 255, 255],
  0.45,
);
// a little heart floating in the steam
heart(812, 208, 30, PINK, 0.9);

// ---- 6. kitten body inside the cup ----
ellipse(512, 700, 185, 105, GINGER, 1);

// ---- 7. ears (behind the head) ----
poly(
  [
    [338, 330],
    [318, 208],
    [452, 268],
  ],
  GINGER,
  1,
);
poly(
  [
    [686, 330],
    [706, 208],
    [572, 268],
  ],
  GINGER,
  1,
);
poly(
  [
    [352, 312],
    [340, 238],
    [420, 276],
  ],
  PINK,
  1,
);
poly(
  [
    [672, 312],
    [684, 238],
    [604, 276],
  ],
  PINK,
  1,
);

// ---- 8. head ----
ellipse(512, 470, 238, 218, GINGER, 1);
// fur speckle on the head: deterministic light/dark flecks
for (let y = 270; y < 680; y += 2) {
  for (let x = 300; x < 725; x += 2) {
    const dx = (x - 512) / 238;
    const dy = (y - 470) / 218;
    if (dx * dx + dy * dy > 0.92) continue;
    const h = hash2(x, y);
    if (h < 0.06) setPx(x, y, GINGER_D, 0.16);
    else if (h > 0.94) setPx(x, y, GINGER_L, 0.22);
  }
}
// forehead stripes
curve(
  [
    [470, 292],
    [478, 318],
    [474, 344],
  ],
  13,
  GINGER_D,
  0.9,
);
curve(
  [
    [512, 282],
    [512, 312],
    [512, 340],
  ],
  13,
  GINGER_D,
  0.9,
);
curve(
  [
    [554, 292],
    [546, 318],
    [550, 344],
  ],
  13,
  GINGER_D,
  0.9,
);
// (cheek stripes removed: they read as frown marks at small size)

// ---- 9. muzzle ----
ellipse(512, 566, 132, 88, MUZZLE, 1);

// ---- 10. eyes: huge, amber, sparkling ----
function eye(cx: number, cy: number): void {
  circle(cx, cy, 62, WHITE, 1); // sclera
  circle(cx, cy, 50, AMBER, 1); // iris
  circle(cx, cy, 50, AMBER_D, 0.25); // iris shading ring
  circle(cx, cy, 40, [240, 168, 78], 1); // iris inner
  ellipse(cx, cy + 2, 25, 34, [38, 26, 18], 1); // pupil
  circle(cx - 16, cy - 18, 15, WHITE, 1); // big highlight
  circle(cx + 14, cy + 16, 7, WHITE, 0.9); // small highlight
  // upper lid line: a gentle arc hugging the top of the eye (no lashes —
  // straight lash strokes read as angry eyebrows at small size)
  const lid: Array<[number, number]> = [];
  for (let k = 0; k <= 16; k++) {
    const a = ((205 + (k / 16) * 130) * Math.PI) / 180;
    lid.push([cx + Math.cos(a) * 60, cy + Math.sin(a) * 60]);
  }
  curve(lid, 6, INK, 0.85);
}
eye(424, 452);
eye(600, 452);

// ---- 11. nose, mouth, tongue ----
poly(
  [
    [492, 540],
    [532, 540],
    [512, 562],
  ],
  [242, 125, 141],
  1,
);
line(512, 562, 512, 580, 5, INK, 0.8);
curve(
  [
    [512, 580],
    [494, 596],
    [476, 586],
  ],
  5,
  INK,
  0.85,
);
curve(
  [
    [512, 580],
    [530, 596],
    [548, 586],
  ],
  5,
  INK,
  0.85,
);
// tiny tongue peeking out
ellipse(512, 606, 20, 13, PINK_D, 1);

// ---- 12. blush ----
ellipse(356, 556, 34, 20, PINK, 0.5);
ellipse(668, 556, 34, 20, PINK, 0.5);

// ---- 13. whiskers ----
curve(
  [
    [392, 556],
    [330, 550],
    [276, 536],
  ],
  4,
  [255, 250, 240],
  0.85,
);
curve(
  [
    [394, 574],
    [332, 578],
    [280, 582],
  ],
  4,
  [255, 250, 240],
  0.85,
);
curve(
  [
    [632, 556],
    [694, 550],
    [748, 536],
  ],
  4,
  [255, 250, 240],
  0.85,
);
curve(
  [
    [630, 574],
    [692, 578],
    [744, 582],
  ],
  4,
  [255, 250, 240],
  0.85,
);

// ---- 14. paws draped over the cup rim ----
ellipse(418, 668, 52, 34, GINGER, 1);
ellipse(606, 668, 52, 34, GINGER, 1);
ellipse(418, 668, 52, 34, GINGER_L, 0.25);
ellipse(606, 668, 52, 34, GINGER_L, 0.25);
// toe lines
line(402, 646, 402, 678, 4, GINGER_D, 0.7);
line(420, 644, 420, 680, 4, GINGER_D, 0.7);
line(438, 646, 438, 678, 4, GINGER_D, 0.7);
line(588, 646, 588, 678, 4, GINGER_D, 0.7);
line(606, 644, 606, 680, 4, GINGER_D, 0.7);
line(624, 646, 624, 678, 4, GINGER_D, 0.7);

// ---- 15. yarn ball beside the cup ----
circle(838, 838, 72, [232, 155, 176], 1);
circle(838, 838, 72, [255, 255, 255], 0.12);
// yarn wrapped in smooth parallel bands across the ball
curve(
  [
    [780, 802],
    [838, 816],
    [896, 802],
  ],
  6,
  [198, 110, 135],
  0.8,
);
curve(
  [
    [766, 838],
    [838, 850],
    [910, 838],
  ],
  6,
  [198, 110, 135],
  0.8,
);
curve(
  [
    [782, 874],
    [838, 862],
    [894, 874],
  ],
  6,
  [198, 110, 135],
  0.8,
);
curve(
  [
    [838, 768],
    [852, 838],
    [838, 908],
  ],
  6,
  [198, 110, 135],
  0.8,
);
// loose yarn strand curling gently toward the cup
curve(
  [
    [786, 876],
    [736, 902],
    [682, 890],
    [636, 904],
  ],
  6,
  [232, 155, 176],
  0.9,
);

// ---- 16. gentle vignette ----
for (let y = 0; y < H; y += 2) {
  for (let x = 0; x < W; x += 2) {
    const d = Math.hypot(x - 512, y - 512) / 724;
    if (d > 0.82) {
      const a = (d - 0.82) * 0.55;
      setPx(x, y, [150, 90, 50], a);
      setPx(x + 1, y, [150, 90, 50], a);
      setPx(x, y + 1, [150, 90, 50], a);
      setPx(x + 1, y + 1, [150, 90, 50], a);
    }
  }
}

// ---- PNG encoder (color type 2, RGB, 8-bit) ----
const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}
function encodePNG(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  // Per scanline pick the cheapest of filters None / Sub / Up.
  const raw = Buffer.alloc(H * (1 + W * 3));
  const prev = Buffer.alloc(W * 3);
  for (let y = 0; y < H; y++) {
    const row = buf.subarray(y * W * 3, (y + 1) * W * 3);
    const none = Buffer.alloc(W * 3);
    const sub = Buffer.alloc(W * 3);
    const up = Buffer.alloc(W * 3);
    let sNone = 0;
    let sSub = 0;
    let sUp = 0;
    for (let x = 0; x < W * 3; x++) {
      const v = row[x];
      const left = x >= 3 ? row[x - 3] : 0;
      const d0 = v;
      const d1 = (v - left) & 0xff;
      const d2 = (v - prev[x]) & 0xff;
      none[x] = d0;
      sub[x] = d1;
      up[x] = d2;
      sNone += Math.abs(d0 >= 128 ? d0 - 256 : d0);
      sSub += Math.abs(d1 >= 128 ? d1 - 256 : d1);
      sUp += Math.abs(d2 >= 128 ? d2 - 256 : d2);
    }
    const off = y * (1 + W * 3);
    if (sSub <= sNone && sSub <= sUp) {
      raw[off] = 1;
      sub.copy(raw, off + 1);
    } else if (sUp <= sNone) {
      raw[off] = 2;
      up.copy(raw, off + 1);
    } else {
      raw[off] = 0;
      none.copy(raw, off + 1);
    }
    row.copy(prev);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

mkdirSync("/output", { recursive: true });
const png = encodePNG();
writeFileSync("/output/entry.png", png);
console.log(`wrote /output/entry.png ${png.length} bytes ${W}x${H}`);
