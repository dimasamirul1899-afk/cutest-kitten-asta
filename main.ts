// Cutest Kitten Picture Showdown — entry program.
// Draws one 1024x1024 kitten picture, 100% code-drawn (no assets, no network).
// Usage: node main.ts [output-dir]   (default: /output)
// The grader runs `node main.ts` and reads /output/entry.png.
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { join } from "node:path";

const W = 1024;
const H = 1024;

// ---------- deterministic rng (fixed seed: byte-identical output every run) ----------
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(20261202);

// ---------- color ----------
type RGBA = [number, number, number, number]; // r,g,b 0..255, a 0..1
function hex(h: string, a = 1): RGBA {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
}
function mix(c0: RGBA, c1: RGBA, t: number): RGBA {
  return [
    c0[0] + (c1[0] - c0[0]) * t,
    c0[1] + (c1[1] - c0[1]) * t,
    c0[2] + (c1[2] - c0[2]) * t,
    c0[3] + (c1[3] - c0[3]) * t,
  ];
}
type Fill = RGBA | ((x: number, y: number) => RGBA);
function colorAt(f: Fill, x: number, y: number): RGBA {
  return typeof f === "function" ? f(x, y) : f;
}
function vGrad(y0: number, y1: number, c0: RGBA, c1: RGBA): (x: number, y: number) => RGBA {
  return (_x, y) => mix(c0, c1, Math.min(1, Math.max(0, (y - y0) / (y1 - y0))));
}
function radialGrad(cx: number, cy: number, r0: number, r1: number, c0: RGBA, c1: RGBA): (x: number, y: number) => RGBA {
  return (x, y) => {
    const d = Math.hypot(x - cx, y - cy);
    return mix(c0, c1, Math.min(1, Math.max(0, (d - r0) / (r1 - r0))));
  };
}

// ---------- pixel buffer ----------
const px = new Uint8ClampedArray(W * H * 4);
function put(x: number, y: number, c: RGBA): void {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= W || yi >= H) return;
  const i = (yi * W + xi) * 4;
  const a = c[3];
  if (a <= 0) return;
  if (a >= 1) {
    px[i] = c[0];
    px[i + 1] = c[1];
    px[i + 2] = c[2];
    px[i + 3] = 255;
    return;
  }
  const ia = 1 - a;
  px[i] = c[0] * a + px[i] * ia;
  px[i + 1] = c[1] * a + px[i + 1] * ia;
  px[i + 2] = c[2] * a + px[i + 2] * ia;
  px[i + 3] = 255;
}

// ---------- shapes ----------
function ellipse(cx: number, cy: number, rx: number, ry: number, fill: Fill, rot = 0): void {
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const ex = Math.abs(rx * cos) + Math.abs(ry * sin);
  const ey = Math.abs(rx * sin) + Math.abs(ry * cos);
  const x0 = Math.max(0, Math.floor(cx - ex));
  const x1 = Math.min(W - 1, Math.ceil(cx + ex));
  const y0 = Math.max(0, Math.floor(cy - ey));
  const y1 = Math.min(H - 1, Math.ceil(cy + ey));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const u = dx * cos + dy * sin;
      const v = -dx * sin + dy * cos;
      if ((u * u) / (rx * rx) + (v * v) / (ry * ry) <= 1) put(x, y, colorAt(fill, x, y));
    }
  }
}
function circle(cx: number, cy: number, r: number, fill: Fill): void {
  ellipse(cx, cy, r, r, fill);
}

function poly(pts: Array<[number, number]>, fill: Fill): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
  }
  const yStart = Math.max(0, Math.ceil(minY));
  const yEnd = Math.min(H - 1, Math.floor(maxY));
  for (let y = yStart; y <= yEnd; y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k]));
      const xb = Math.min(W - 1, Math.floor(xs[k + 1]));
      for (let x = xa; x <= xb; x++) put(x, y, colorAt(fill, x, y));
    }
  }
}

function cubic(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  p3: [number, number],
  n = 24,
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const mt = 1 - t;
    out.push([
      mt * mt * mt * p0[0] + 3 * mt * mt * t * p1[0] + 3 * mt * t * t * p2[0] + t * t * t * p3[0],
      mt * mt * mt * p0[1] + 3 * mt * mt * t * p1[1] + 3 * mt * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return out;
}

function stroke(pts: Array<[number, number]>, width: number, col: RGBA): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(1, Math.ceil(len / 0.7));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      circle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, width / 2, col);
    }
  }
}

function arcPoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  a0: number,
  a1: number,
  n = 32,
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return out;
}

// ---------- PNG encode (stdlib only: node:zlib) ----------
const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 255] ^ (c >>> 8);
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
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 4)] = 0;
    Buffer.from(px.buffer, y * W * 4, W * 4).copy(raw, y * (1 + W * 4) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------- scene: a tiny ginger kitten peeking out of a teacup ----------
// One strong idea, readable in a second: a baby ginger kitten sitting inside
// a teal teacup on a sunny morning table, paws draped over the rim, a ball of
// yarn beside it, steam curling up, one butterfly drifting by.
function star4(cx: number, cy: number, r: number, col: RGBA): void {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * i) / 4 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.28;
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
  }
  poly(pts, col);
}

function heart(cx: number, cy: number, s: number, col: RGBA): void {
  circle(cx - s * 0.32, cy - s * 0.18, s * 0.36, col);
  circle(cx + s * 0.32, cy - s * 0.18, s * 0.36, col);
  poly(
    [
      [cx - s * 0.62, cy - s * 0.05],
      [cx + s * 0.62, cy - s * 0.05],
      [cx, cy + s * 0.72],
    ],
    col,
  );
}

function ear(side: -1 | 1): void {
  const bx = 512 + side * 150;
  const tipX = 512 + side * 118;
  const tipY = 198;
  const outer = [
    ...cubic([bx - side * 78, 350], [bx - side * 70, 260], [tipX - side * 14, 220], [tipX, tipY], 12),
    ...cubic([tipX, tipY], [tipX + side * 14, 230], [bx + side * 66, 280], [bx + side * 72, 348], 12),
  ];
  poly(outer, hex("#F3BE8A"));
  const inner = [
    ...cubic([bx - side * 46, 330], [bx - side * 40, 272], [tipX - side * 8, 240], [tipX, 232], 10),
    ...cubic([tipX, 232], [tipX + side * 8, 246], [bx + side * 38, 282], [bx + side * 42, 328], 10),
  ];
  poly(inner, hex("#F6A8A0"));
  // tiny fur tuft at the tip
  stroke(
    [
      [tipX, tipY],
      [tipX - side * 4, tipY - 12],
    ],
    4,
    hex("#E8A06A"),
  );
}

function eye(cx: number, cy: number): void {
  ellipse(cx, cy, 50, 58, hex("#2A180C"));
  ellipse(cx, cy + 2, 44, 52, hex("#4A2E1A"));
  circle(cx - 15, cy - 18, 15, hex("#FFFFFF"));
  circle(cx + 15, cy + 16, 6, hex("#FFFFFF", 0.9));
  star4(cx - 15, cy - 18, 8, hex("#FFFFFF", 0.9));
  // lashes fanning off the top
  stroke(
    [
      [cx - 30, cy - 52],
      [cx - 42, cy - 66],
    ],
    4,
    hex("#2A180C"),
  );
  stroke(
    [
      [cx - 8, cy - 56],
      [cx - 12, cy - 72],
    ],
    4,
    hex("#2A180C"),
  );
  stroke(
    [
      [cx + 16, cy - 54],
      [cx + 26, cy - 68],
    ],
    4,
    hex("#2A180C"),
  );
}

function drawScene(): void {
  // --- background: warm morning cream + sun glow + bokeh ---
  poly(
    [
      [0, 0],
      [W, 0],
      [W, H],
      [0, H],
    ],
    vGrad(0, H, hex("#FFF7EA"), hex("#FFDFB8")),
  );
  ellipse(700, 180, 520, 420, radialGrad(700, 180, 0, 520, hex("#FFFFFF", 0.45), hex("#FFFFFF", 0)));
  const bokeh: Array<[number, number, number, RGBA]> = [
    [150, 180, 46, hex("#FFB3C1", 0.18)],
    [880, 150, 60, hex("#FFD166", 0.16)],
    [120, 520, 34, hex("#A8D8C8", 0.18)],
    [920, 470, 40, hex("#FFB3C1", 0.15)],
    [250, 300, 22, hex("#FFD166", 0.2)],
    [830, 640, 26, hex("#A8D8C8", 0.16)],
    [90, 760, 28, hex("#FFD166", 0.14)],
    [180, 880, 20, hex("#FFB3C1", 0.15)],
  ];
  for (const [x, y, r, c] of bokeh) circle(x, y, r, c);

  // --- table ---
  poly(
    [
      [0, 800],
      [W, 800],
      [W, H],
      [0, H],
    ],
    vGrad(800, H, hex("#EFC08C"), hex("#DE9E66")),
  );
  poly(
    [
      [0, 800],
      [W, 800],
      [W, 808],
      [0, 808],
    ],
    hex("#F7D3A6", 0.8),
  );

  // --- soft shadow under the saucer ---
  ellipse(512, 908, 330, 34, hex("#783C1E", 0.18));

  // --- saucer ---
  ellipse(512, 874, 300, 60, hex("#8FC1B5"));
  ellipse(512, 870, 252, 46, hex("#A9D1C6"));
  ellipse(512, 868, 200, 34, hex("#7FB8AD"));

  // --- steam curls (rise from the tea, behind the kitten) ---
  stroke(cubic([410, 330], [378, 285], [438, 240], [402, 195]), 9, hex("#FFFFFF", 0.22));
  stroke(cubic([614, 330], [646, 285], [586, 240], [622, 195]), 9, hex("#FFFFFF", 0.22));

  // --- butterfly drifting by, top right ---
  ellipse(828, 292, 26, 18, hex("#FFB3C1"), -0.5);
  ellipse(862, 292, 26, 18, hex("#FFD166"), 0.5);
  ellipse(830, 312, 16, 12, hex("#FFB3C1"), 0.4);
  ellipse(860, 312, 16, 12, hex("#FFD166"), -0.4);
  stroke(
    [
      [845, 284],
      [845, 316],
    ],
    5,
    hex("#6B4226"),
  );
  stroke(
    [
      [843, 284],
      [834, 268],
    ],
    3,
    hex("#6B4226"),
  );
  stroke(
    [
      [847, 284],
      [856, 268],
    ],
    3,
    hex("#6B4226"),
  );

  // --- sparkles ---
  star4(300, 300, 16, hex("#FFFFFF", 0.85));
  star4(730, 265, 12, hex("#FFD166", 0.9));
  star4(880, 400, 10, hex("#FFFFFF", 0.8));
  star4(170, 430, 9, hex("#FFD166", 0.85));
  star4(760, 180, 8, hex("#FFFFFF", 0.8));

  // --- tail curling out of the cup, resting on the saucer (behind the cup) ---
  // tail outline, then fill, so it reads against the table and saucer
  stroke(
    [
      [305, 815],
      [240, 840],
      [198, 872],
      [208, 908],
      [252, 920],
    ],
    34,
    hex("#D98A4A"),
  );
  stroke(
    [
      [305, 815],
      [240, 840],
      [198, 872],
      [208, 908],
      [252, 920],
    ],
    26,
    hex("#F2B880"),
  );
  ellipse(258, 918, 24, 18, hex("#FBE3C0"), 0.35);

  // --- cup handle (behind the body) ---
  stroke(arcPoints(760, 725, 60, 80, -Math.PI * 0.42, Math.PI * 0.42, 28), 30, hex("#6AA79B"));
  stroke(arcPoints(760, 725, 60, 80, -Math.PI * 0.42, Math.PI * 0.42, 28), 12, hex("#8FC1B5"));

  // --- cup body ---
  const body = [
    ...cubic([254, 600], [240, 700], [300, 800], [362, 852], 20),
    ...cubic([362, 852], [420, 878], [604, 878], [662, 852], 16),
    ...cubic([662, 852], [724, 800], [784, 700], [770, 600], 20),
    ...cubic([770, 600], [700, 622], [324, 622], [254, 600], 16),
  ];
  poly(body, vGrad(600, 860, hex("#86BCB0"), hex("#5C978A")));
  // cup decor: a little heart and dots
  heart(655, 725, 26, hex("#FFFFFF", 0.85));
  circle(618, 782, 6, hex("#FFFFFF", 0.5));
  circle(700, 792, 6, hex("#FFFFFF", 0.5));
  circle(655, 828, 5, hex("#FFFFFF", 0.45));

  // --- rim + tea ---
  ellipse(512, 600, 258, 46, hex("#FFF6E8"));
  ellipse(512, 601, 230, 35, hex("#8A5A38"));

  // --- kitten: soft shadow, ears, head ---
  ellipse(512, 480, 205, 190, hex("#96460F", 0.1));
  ear(-1);
  ear(1);
  ellipse(512, 470, 190, 175, radialGrad(512, 440, 40, 260, hex("#FBE3C0"), hex("#F3BE8A")));
  // forehead stripes
  for (const cx of [468, 512, 556]) {
    stroke(arcPoints(cx, 318, 14, 34, Math.PI, Math.PI * 2, 10), 8, hex("#E8A06A"));
  }
  // fur edge: short strokes around the top of the head
  for (let i = 0; i < 44; i++) {
    const a = Math.PI * (1.05 + (0.9 * i) / 43);
    const bx = 512 + 190 * Math.cos(a);
    const by = 470 + 175 * Math.sin(a);
    const len = 8 + rng() * 7;
    stroke(
      [
        [bx, by],
        [bx + Math.cos(a) * len, by + Math.sin(a) * len],
      ],
      4,
      hex("#E8A06A", 0.75),
    );
  }

  // --- face: muzzle, nose, mouth, eyes, blush, whiskers ---
  ellipse(512, 560, 96, 62, hex("#FFF3DC"));
  poly(
    [
      [490, 520],
      [534, 520],
      [512, 550],
    ],
    hex("#EF8A7E"),
  );
  circle(490, 520, 8, hex("#EF8A7E"));
  circle(534, 520, 8, hex("#EF8A7E"));
  circle(512, 550, 8, hex("#EF8A7E"));
  stroke(arcPoints(497, 556, 16, 12, Math.PI * 0.1, Math.PI * 0.9, 10), 5, hex("#B07A55"));
  stroke(arcPoints(527, 556, 16, 12, Math.PI * 0.1, Math.PI * 0.9, 10), 5, hex("#B07A55"));
  eye(438, 462);
  eye(586, 462);
  ellipse(392, 548, 34, 20, hex("#F6A8A0", 0.5));
  ellipse(632, 548, 34, 20, hex("#F6A8A0", 0.5));
  const whisker = hex("#8A6A4A", 0.6);
  stroke(
    [
      [415, 540],
      [305, 512],
    ],
    3,
    whisker,
  );
  stroke(
    [
      [415, 545],
      [300, 545],
    ],
    3,
    whisker,
  );
  stroke(
    [
      [415, 550],
      [310, 578],
    ],
    3,
    whisker,
  );
  stroke(
    [
      [609, 540],
      [719, 512],
    ],
    3,
    whisker,
  );
  stroke(
    [
      [609, 545],
      [724, 545],
    ],
    3,
    whisker,
  );
  stroke(
    [
      [609, 550],
      [714, 578],
    ],
    3,
    whisker,
  );

  // --- paws draped over the rim + chest tuft ---
  ellipse(428, 612, 52, 32, hex("#FBE3C0"));
  ellipse(596, 612, 52, 32, hex("#FBE3C0"));
  const toe = hex("#D89A68");
  stroke(
    [
      [418, 596],
      [418, 622],
    ],
    4,
    toe,
  );
  stroke(
    [
      [440, 596],
      [440, 622],
    ],
    4,
    toe,
  );
  stroke(
    [
      [584, 596],
      [584, 622],
    ],
    4,
    toe,
  );
  stroke(
    [
      [606, 596],
      [606, 622],
    ],
    4,
    toe,
  );
  poly(
    [
      [486, 646],
      [500, 622],
      [512, 644],
      [524, 622],
      [538, 646],
    ],
    hex("#FBE3C0"),
  );

  // --- ball of yarn beside the cup, loose strand reaching for the paw ---
  circle(800, 838, 58, hex("#F2A0A8"));
  stroke(arcPoints(800, 838, 58, 58, 0.3, 2.2, 20), 5, hex("#D97B86"));
  stroke(arcPoints(800, 838, 44, 44, 2.6, 4.6, 20), 5, hex("#D97B86"));
  stroke(arcPoints(800, 838, 30, 30, 4.8, 6.0, 16), 5, hex("#D97B86"));
  stroke(cubic([772, 792], [720, 730], [690, 690], [668, 640]), 5, hex("#E78A94"));

  // --- petals on the table ---
  ellipse(350, 928, 14, 8, hex("#F6A8A0", 0.5), 0.4);
  ellipse(700, 945, 12, 7, hex("#FFD166", 0.5), -0.3);
  ellipse(250, 905, 10, 6, hex("#FFB3C1", 0.5), 0.8);
}

function main(): void {
  const outDir = process.argv[2] ?? "/output";
  drawScene();
  const png = encodePNG();
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "entry.png"), png);
}

main();

