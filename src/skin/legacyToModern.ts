import { blitMirrored, createImage } from "./image";
import type { SkinImage } from "./types";

/**
 * Legacy 64×32 skins only contain the right arm and right leg. The left limbs are
 * the horizontal mirror of the right ones, but the texture layout is *not*
 * symmetric: the right limb's outer side is region 1 (u), while the left limb's
 * outer side is region 3 (u + w + d). So the outer/inner regions must swap, and
 * every face is copied horizontally flipped.
 *
 * Source/destination rects are in 64-space pixels.
 */
const LEGACY_COPIES: ReadonlyArray<{
  s: readonly [number, number, number, number];
  d: readonly [number, number];
}> = [
  // right leg slot (0,16) -> left leg slot (16,48)
  { s: [4, 16, 4, 4], d: [20, 48] }, // top
  { s: [8, 16, 4, 4], d: [24, 48] }, // bottom
  { s: [0, 20, 4, 12], d: [24, 52] }, // outer
  { s: [4, 20, 4, 12], d: [20, 52] }, // front
  { s: [8, 20, 4, 12], d: [16, 52] }, // inner
  { s: [12, 20, 4, 12], d: [28, 52] }, // back
  // right arm slot (40,16) -> left arm slot (32,48)
  { s: [44, 16, 4, 4], d: [36, 48] }, // top
  { s: [48, 16, 4, 4], d: [40, 48] }, // bottom
  { s: [40, 20, 4, 12], d: [40, 52] }, // outer
  { s: [44, 20, 4, 12], d: [36, 52] }, // front
  { s: [48, 20, 4, 12], d: [32, 52] }, // inner
  { s: [52, 20, 4, 12], d: [44, 52] }, // back
];

/** Expands a 64×32 (or 128×64, …) legacy skin to a square modern texture. */
export function convertLegacy(img: SkinImage): SkinImage {
  const size = img.width;
  const out = createImage(size, size);

  // Copy the original top half verbatim (head, hat, body, right arm, right leg).
  out.data.set(img.data);

  for (const { s, d } of LEGACY_COPIES) {
    blitMirrored(img, out, s[0], s[1], s[2], s[3], d[0], d[1]);
  }
  return out;
}
