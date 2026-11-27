import type { ModelType } from "./types";

export type PartName = "head" | "body" | "rightArm" | "leftArm" | "rightLeg" | "leftLeg";
export type LayerName =
  | "hat"
  | "jacket"
  | "rightSleeve"
  | "leftSleeve"
  | "rightPant"
  | "leftPant";

/** A rectangle in 64-space skin pixels (origin top-left). */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PartSpec {
  name: PartName;
  /** Layer-2 region controlled by this part. */
  layer: LayerName;
  /** Base texture slot origin, in 64-space pixels. */
  slot: readonly [number, number];
  /** Overlay texture slot origin, in 64-space pixels. */
  overlaySlot: readonly [number, number];
  /** Joint position, in Minecraft units (1 unit = 1/16 block). */
  pivot: readonly [number, number, number];
  /** Box centre relative to the pivot. */
  offset: readonly [number, number, number];
  /** Box size for classic arms; slim arms use `slimWidth`. */
  size: readonly [number, number, number];
  slimWidth?: number;
  /** Pivot X for slim arms. */
  slimPivotX?: number;
  /** Extra size on every side of the overlay box (vanilla CubeDeformation). */
  inflate: number;
}

/**
 * Sizes and pivots match vanilla HumanoidModel. The model is 32 units tall with
 * its feet on y = 0; scene front is +Z, so the character's right side is -X.
 */
export const PARTS: readonly PartSpec[] = [
  {
    name: "head",
    layer: "hat",
    slot: [0, 0],
    overlaySlot: [32, 0],
    pivot: [0, 24, 0],
    offset: [0, 4, 0],
    size: [8, 8, 8],
    inflate: 0.5,
  },
  {
    name: "body",
    layer: "jacket",
    slot: [16, 16],
    overlaySlot: [16, 32],
    pivot: [0, 24, 0],
    offset: [0, -6, 0],
    size: [8, 12, 4],
    inflate: 0.25,
  },
  {
    name: "rightArm",
    layer: "rightSleeve",
    slot: [40, 16],
    overlaySlot: [40, 32],
    pivot: [-6, 24, 0],
    slimPivotX: -5.5,
    offset: [0, -6, 0],
    size: [4, 12, 4],
    slimWidth: 3,
    inflate: 0.25,
  },
  {
    name: "leftArm",
    layer: "leftSleeve",
    slot: [32, 48],
    overlaySlot: [48, 48],
    pivot: [6, 24, 0],
    slimPivotX: 5.5,
    offset: [0, -6, 0],
    size: [4, 12, 4],
    slimWidth: 3,
    inflate: 0.25,
  },
  {
    name: "rightLeg",
    layer: "rightPant",
    slot: [0, 16],
    overlaySlot: [0, 32],
    pivot: [-2, 12, 0],
    offset: [0, -6, 0],
    size: [4, 12, 4],
    inflate: 0.25,
  },
  {
    name: "leftLeg",
    layer: "leftPant",
    slot: [16, 48],
    overlaySlot: [0, 48],
    pivot: [2, 12, 0],
    offset: [0, -6, 0],
    size: [4, 12, 4],
    inflate: 0.25,
  },
];

export const PART_BY_LAYER: Record<LayerName, PartName> = {
  hat: "head",
  jacket: "body",
  rightSleeve: "rightArm",
  leftSleeve: "leftArm",
  rightPant: "rightLeg",
  leftPant: "leftLeg",
};

export const LAYER_LABELS: Record<LayerName, string> = {
  hat: "Hat",
  jacket: "Jacket",
  rightSleeve: "Right sleeve",
  leftSleeve: "Left sleeve",
  rightPant: "Right pant",
  leftPant: "Left pant",
};

/** Box size of a part for a given model type. */
export function partSize(part: PartSpec, model: ModelType): [number, number, number] {
  const [w, h, d] = part.size;
  return [model === "slim" && part.slimWidth ? part.slimWidth : w, h, d];
}

export function partPivotX(part: PartSpec, model: ModelType): number {
  return model === "slim" && part.slimPivotX !== undefined ? part.slimPivotX : part.pivot[0];
}

/**
 * The six face regions of a box whose texture slot starts at (u, v).
 * Layout order is the one skin editors use: right side, front, left side, back.
 */
export function faceRects(u: number, v: number, w: number, h: number, d: number) {
  return {
    top: { x: u + d, y: v, w: w, h: d },
    bottom: { x: u + d + w, y: v, w: w, h: d },
    right: { x: u, y: v + d, w: d, h: h },
    front: { x: u + d, y: v + d, w: w, h: h },
    left: { x: u + d + w, y: v + d, w: d, h: h },
    back: { x: u + d + w + d, y: v + d, w: w, h: h },
  } satisfies Record<string, Rect>;
}

/** All overlay regions, using classic dimensions so slim skins are covered too. */
export function overlayRects(): Rect[] {
  const rects: Rect[] = [];
  for (const part of PARTS) {
    const [u, v] = part.overlaySlot;
    const [w, h, d] = part.size;
    rects.push(...Object.values(faceRects(u, v, w, h, d)));
  }
  return rects;
}
