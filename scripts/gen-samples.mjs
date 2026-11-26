// Generates the sample skins in public/skins. Dependency-free PNG encoder.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "skins");

// ---------------------------------------------------------------- PNG writer

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([length, typeBuf, data, crc]);
}

function encodePng(image) {
  const { w, h, data } = image;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    Buffer.from(data.buffer, data.byteOffset + y * stride, stride).copy(
      raw,
      y * (stride + 1) + 1,
    );
  }

  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------------ drawing

function makeImage(w, h) {
  return { w, h, data: new Uint8Array(w * h * 4) };
}

function px(img, x, y, [r, g, b, a = 255]) {
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  const i = (y * img.w + x) * 4;
  img.data[i] = r;
  img.data[i + 1] = g;
  img.data[i + 2] = b;
  img.data[i + 3] = a;
}

function rect(img, x, y, w, h, color) {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) px(img, xx, yy, color);
}

function faceRects(u, v, w, h, d) {
  return {
    top: [u + d, v, w, d],
    bottom: [u + d + w, v, w, d],
    right: [u, v + d, d, h],
    front: [u + d, v + d, w, h],
    left: [u + d + w, v + d, d, h],
    back: [u + d + w + d, v + d, w, h],
  };
}

function fillSlot(img, u, v, w, h, d, color, faces = null) {
  const rects = faceRects(u, v, w, h, d);
  for (const [name, r] of Object.entries(rects)) {
    if (faces && !faces.includes(name)) continue;
    rect(img, r[0], r[1], r[2], r[3], color);
  }
}

const hex = (s) => [
  parseInt(s.slice(1, 3), 16),
  parseInt(s.slice(3, 5), 16),
  parseInt(s.slice(5, 7), 16),
  255,
];

const SKIN = hex("#c99568");
const SKIN_DARK = hex("#b07f55");
const HAIR = hex("#3a2a1f");
const HAIR_DARK = hex("#2b1e16");
const SHIRT = hex("#2f7f8c");
const SHIRT_DARK = hex("#256975");
const BELT = hex("#3a3226");
const PANTS_R = hex("#33405c");
const PANTS_L = hex("#3c4a3a");
const SHOE = hex("#2b2b2b");
const SLEEVE_R = hex("#3d6fb0");
const SLEEVE_L = hex("#b8443c");
const HAT = hex("#c8453a");
const EYE_WHITE = hex("#f4f4f4");
const EYE = hex("#2b4c7e");
const MOUTH = hex("#7a4a37");
const VEST = hex("#20262f");

function drawHead(img) {
  fillSlot(img, 0, 0, 8, 8, 8, SKIN);
  // Hair: top, back, upper sides, and a fringe on the front.
  rect(img, 8, 0, 8, 8, HAIR);
  rect(img, 24, 8, 8, 8, HAIR);
  rect(img, 0, 8, 8, 3, HAIR);
  rect(img, 16, 8, 8, 3, HAIR);
  rect(img, 8, 8, 8, 2, HAIR);
  rect(img, 8, 10, 8, 1, HAIR_DARK);
  // Sideburns.
  rect(img, 0, 11, 1, 3, HAIR);
  rect(img, 23, 11, 1, 3, HAIR);
  // Face.
  rect(img, 10, 12, 1, 1, EYE_WHITE);
  rect(img, 11, 12, 1, 1, EYE);
  rect(img, 13, 12, 1, 1, EYE);
  rect(img, 14, 12, 1, 1, EYE_WHITE);
  rect(img, 10, 13, 2, 1, SKIN_DARK);
  rect(img, 13, 13, 2, 1, SKIN_DARK);
  rect(img, 11, 15, 2, 1, MOUTH);
}

function drawHat(img) {
  // Red cap: full top, two rows around the front/sides, three at the back.
  fillSlot(img, 32, 0, 8, 8, 8, HAT, ["top"]);
  const r = faceRects(32, 0, 8, 8, 8);
  rect(img, r.front[0], r.front[1], 8, 2, HAT);
  rect(img, r.right[0], r.right[1], 8, 2, HAT);
  rect(img, r.left[0], r.left[1], 8, 2, HAT);
  rect(img, r.back[0], r.back[1], 8, 3, HAT);
  // Brim.
  rect(img, r.front[0], r.front[1] + 2, 8, 1, HAT);
}

function drawBody(img) {
  fillSlot(img, 16, 16, 8, 12, 4, SHIRT);
  const r = faceRects(16, 16, 8, 12, 4);
  rect(img, r.front[0], r.front[1], 8, 1, SHIRT_DARK); // collar
  rect(img, r.front[0], r.front[1] + 11, 8, 1, BELT);
  rect(img, r.back[0], r.back[1] + 11, 8, 1, BELT);
  rect(img, r.right[0], r.right[1] + 11, 4, 1, BELT);
  rect(img, r.left[0], r.left[1] + 11, 4, 1, BELT);
  // Pocket.
  rect(img, r.front[0] + 1, r.front[1] + 7, 2, 2, SHIRT_DARK);
}

function drawJacket(img) {
  // Open vest: only the front and back are covered, leaving the sides clear.
  const r = faceRects(16, 32, 8, 12, 4);
  rect(img, r.front[0], r.front[1] + 1, 2, 10, VEST);
  rect(img, r.front[0] + 6, r.front[1] + 1, 2, 10, VEST);
  rect(img, r.back[0], r.back[1] + 1, 8, 10, VEST);
  rect(img, r.front[0], r.front[1], 8, 1, VEST);
}

function drawArm(img, u, v, w, sleeve, cuff) {
  fillSlot(img, u, v, w, 12, 4, sleeve);
  const r = faceRects(u, v, w, 12, 4);
  // Hand: bottom four rows of every side face, plus the bottom face.
  for (const name of ["right", "front", "left", "back"]) {
    const [x, y, fw, fh] = r[name];
    rect(img, x, y + fh - 4, fw, 4, SKIN);
  }
  rect(img, r.bottom[0], r.bottom[1], w, 4, SKIN);
  // Cuff.
  for (const name of ["right", "front", "left", "back"]) {
    const [x, y, fw, fh] = r[name];
    rect(img, x, y + fh - 5, fw, 1, cuff);
  }
}

function drawSleeve(img, u, v, w, color) {
  const r = faceRects(u, v, w, 12, 4);
  for (const name of ["right", "front", "left", "back"]) {
    const [x, y, fw, fh] = r[name];
    rect(img, x, y, fw, 2, color);
  }
}

function drawLeg(img, u, v, pants, stripe) {
  fillSlot(img, u, v, 4, 12, 4, pants);
  const r = faceRects(u, v, 4, 12, 4);
  // Shoes.
  for (const name of ["right", "front", "left", "back"]) {
    const [x, y, fw, fh] = r[name];
    rect(img, x, y + fh - 3, fw, 3, SHOE);
  }
  rect(img, r.bottom[0], r.bottom[1], 4, 4, SHOE);
  // Outer stripe: region 1 is the character's right side, region 3 the left.
  rect(img, r.right[0], r.right[1], 1, 9, stripe);
}

function drawPant(img, u, v, color) {
  const r = faceRects(u, v, 4, 12, 4);
  for (const name of ["right", "front", "left", "back"]) {
    const [x, y, fw, fh] = r[name];
    rect(img, x, y, fw, 1, color);
  }
}

function drawCharacter(img, { slim, legacy }) {
  const armW = slim ? 3 : 4;
  drawHead(img);
  drawHat(img);
  drawBody(img);
  drawJacket(img);

  drawArm(img, 40, 16, armW, SLEEVE_R, SLEEVE_R.map((c) => Math.round(c * 0.8)));
  drawSleeve(img, 40, 32, armW, SLEEVE_R);
  drawLeg(img, 0, 16, PANTS_R, SLEEVE_R);
  drawPant(img, 0, 32, PANTS_R.map((c) => Math.round(c * 0.85)));

  if (!legacy) {
    drawArm(img, 32, 48, armW, SLEEVE_L, SLEEVE_L.map((c) => Math.round(c * 0.8)));
    drawSleeve(img, 48, 48, armW, SLEEVE_L);
    drawLeg(img, 16, 48, PANTS_L, SLEEVE_L);
    drawPant(img, 0, 48, PANTS_L.map((c) => Math.round(c * 0.85)));
  }
}

function makeClassic() {
  const img = makeImage(64, 64);
  drawCharacter(img, { slim: false, legacy: false });
  return img;
}

function makeSlim() {
  const img = makeImage(64, 64);
  drawCharacter(img, { slim: true, legacy: false });
  return img;
}

function makeLegacy() {
  const img = makeImage(64, 32);
  drawCharacter(img, { slim: false, legacy: true });
  return img;
}

function makeOpaque() {
  const img = makeClassic();
  // Fill every overlay slot with opaque magenta, as an alpha-stripping editor would.
  for (const [u, v, w, h, d] of [
    [32, 0, 8, 8, 8],
    [16, 32, 8, 12, 4],
    [40, 32, 4, 12, 4],
    [0, 32, 4, 12, 4],
    [0, 48, 4, 12, 4],
    [48, 48, 4, 12, 4],
  ]) {
    fillSlot(img, u, v, w, h, d, hex("#ff00ff"));
  }
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
  return img;
}

mkdirSync(OUT, { recursive: true });
const samples = {
  "classic.png": makeClassic(),
  "slim.png": makeSlim(),
  "legacy.png": makeLegacy(),
  "opaque.png": makeOpaque(),
};
for (const [name, img] of Object.entries(samples)) {
  writeFileSync(join(OUT, name), encodePng(img));
  console.log(`wrote public/skins/${name} (${img.w}×${img.h})`);
}
