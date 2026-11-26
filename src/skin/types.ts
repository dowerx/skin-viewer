/** A decoded skin image in RGBA order, 4 bytes per pixel. */
export interface SkinImage {
  width: number;
  height: number;
  data: Uint8ClampedArray<ArrayBuffer>;
}

export type ModelType = "classic" | "slim";

/** Width of a texture in skin pixels (the canonical layout is 64×64). */
export const SKIN_SIZE = 64;
