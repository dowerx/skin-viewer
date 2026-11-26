import { clearRect, copyImage, hasTransparency, isAreaColor, isRegionOpaque } from "./image";
import { overlayRects } from "./layout";
import { convertLegacy } from "./legacyToModern";
import type { ModelType, SkinImage } from "./types";

export class SkinError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SkinError";
  }
}

export interface SkinSize {
  /** Pixels per 64-space pixel. */
  scale: number;
  legacy: boolean;
}

export function validateSkinSize(width: number, height: number): SkinSize {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new SkinError("That image has no usable size.");
  }
  if (width % 64 !== 0) {
    throw new SkinError(
      `Expected a skin texture that is a multiple of 64px wide, got ${width}×${height}.`,
    );
  }
  if (width === height) return { scale: width / 64, legacy: false };
  if (width === 2 * height) return { scale: width / 64, legacy: true };
  throw new SkinError(`Expected a square or 2:1 skin texture, got ${width}×${height}.`);
}

/**
 * The four 2-pixel columns that a classic 4px arm fills but a slim 3px arm leaves
 * empty. Transparent pixels there mean slim; some editors strip alpha, so all-black
 * or all-white also means slim.
 */
const SLIM_PROBES = [
  [50, 16, 2, 4],
  [54, 20, 2, 12],
  [42, 48, 2, 4],
  [46, 52, 2, 12],
] as const;

const BLACK = [0, 0, 0, 255] as const;
const WHITE = [255, 255, 255, 255] as const;

export function inferModelType(img: SkinImage): ModelType {
  if (SLIM_PROBES.some(([x, y, w, h]) => hasTransparency(img, x, y, w, h))) return "slim";
  const all = (c: readonly [number, number, number, number]) =>
    SLIM_PROBES.every(([x, y, w, h]) => isAreaColor(img, x, y, w, h, c));
  if (all(BLACK) || all(WHITE)) return "slim";
  return "classic";
}

export interface NormalizedSkin {
  /** Always a square texture with the full modern layout. */
  image: SkinImage;
  scale: number;
  legacy: boolean;
  modelType: ModelType;
  /** True when overlay slots were cleared because the source had no alpha at all. */
  opaqueFixed: boolean;
}

/**
 * Validates, expands legacy skins, and repairs skins whose alpha channel was
 * stripped by an editor. Returns a fresh image; the input is never mutated.
 */
export function normalizeSkin(input: SkinImage): NormalizedSkin {
  const { scale, legacy } = validateSkinSize(input.width, input.height);
  let image = copyImage(input);
  let opaqueFixed = false;

  if (legacy) {
    // A 64×32 skin only has a hat overlay; if the whole source is opaque, that
    // region is junk and would render as a solid slab.
    if (isRegionOpaque(image, 0, 0, 64, 32)) {
      clearRect(image, 32, 0, 32, 16);
      opaqueFixed = true;
    }
    image = convertLegacy(image);
  } else if (isRegionOpaque(image, 0, 0, 64, 64)) {
    for (const r of overlayRects()) clearRect(image, r.x, r.y, r.w, r.h);
    opaqueFixed = true;
  }

  return {
    image,
    scale,
    legacy,
    // Legacy skins predate slim arms; the mirror copy also makes the probes
    // unreliable, so never infer from them.
    modelType: legacy ? "classic" : inferModelType(image),
    opaqueFixed,
  };
}
