import { SKIN_SIZE, type SkinImage } from "./types";

/** Scale factor between 64-space skin pixels and actual pixels. */
export function skinScale(img: SkinImage): number {
  return img.width / SKIN_SIZE;
}

export function createImage(width: number, height: number): SkinImage {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

export function copyImage(img: SkinImage): SkinImage {
  return { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) };
}

function index(img: SkinImage, x: number, y: number): number {
  return (y * img.width + x) * 4;
}

/** Reads a pixel at 64-space coordinates. */
export function getPixel(img: SkinImage, x: number, y: number): [number, number, number, number] {
  const s = skinScale(img);
  const px = Math.floor(x * s);
  const py = Math.floor(y * s);
  if (px < 0 || py < 0 || px >= img.width || py >= img.height) return [0, 0, 0, 0];
  const i = index(img, px, py);
  return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
}

export function clearRect(img: SkinImage, x: number, y: number, w: number, h: number): void {
  const s = skinScale(img);
  for (let py = Math.max(0, y * s); py < Math.min(img.height, (y + h) * s); py++) {
    for (let px = Math.max(0, x * s); px < Math.min(img.width, (x + w) * s); px++) {
      const i = index(img, px, py);
      img.data[i] = 0;
      img.data[i + 1] = 0;
      img.data[i + 2] = 0;
      img.data[i + 3] = 0;
    }
  }
}

/** True if any pixel in the region (64-space) is not fully opaque. */
export function hasTransparency(
  img: SkinImage,
  x: number,
  y: number,
  w: number,
  h: number,
): boolean {
  const s = skinScale(img);
  for (let py = Math.max(0, y * s); py < Math.min(img.height, (y + h) * s); py++) {
    for (let px = Math.max(0, x * s); px < Math.min(img.width, (x + w) * s); px++) {
      if (img.data[index(img, px, py) + 3] !== 0xff) return true;
    }
  }
  return false;
}

export function isRegionOpaque(img: SkinImage, x: number, y: number, w: number, h: number): boolean {
  return !hasTransparency(img, x, y, w, h);
}

/** True if every pixel in the region equals the given RGBA. */
export function isAreaColor(
  img: SkinImage,
  x: number,
  y: number,
  w: number,
  h: number,
  rgba: readonly [number, number, number, number],
): boolean {
  const s = skinScale(img);
  for (let py = Math.max(0, y * s); py < Math.min(img.height, (y + h) * s); py++) {
    for (let px = Math.max(0, x * s); px < Math.min(img.width, (x + w) * s); px++) {
      const i = index(img, px, py);
      if (
        img.data[i] !== rgba[0] ||
        img.data[i + 1] !== rgba[1] ||
        img.data[i + 2] !== rgba[2] ||
        img.data[i + 3] !== rgba[3]
      ) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Copies a region horizontally flipped. Coordinates are in 64-space skin pixels.
 * Used to mirror the right limbs into the left limb slots of a legacy skin.
 */
export function blitMirrored(
  src: SkinImage,
  dst: SkinImage,
  sx: number,
  sy: number,
  w: number,
  h: number,
  dx: number,
  dy: number,
): void {
  const s = skinScale(src);
  const dw = dst.width;
  for (let y = 0; y < h * s; y++) {
    for (let x = 0; x < w * s; x++) {
      const si = index(src, sx * s + x, sy * s + y);
      const dpx = dx * s + (w * s - 1 - x);
      const dpy = dy * s + y;
      if (dpx < 0 || dpy < 0 || dpx >= dst.width || dpy >= dst.height) continue;
      const di = (dpy * dw + dpx) * 4;
      dst.data[di] = src.data[si];
      dst.data[di + 1] = src.data[si + 1];
      dst.data[di + 2] = src.data[si + 2];
      dst.data[di + 3] = src.data[si + 3];
    }
  }
}
