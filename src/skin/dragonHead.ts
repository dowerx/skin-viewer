import { BoxGeometry, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { applySkinUVs } from "./uv";

/** The vanilla ender dragon texture is 256 x 256. */
const TEXTURE_SIZE = 256;

/** Vanilla DragonHeadModel renders its cuboids at 0.75 scale. */
export const DRAGON_HEAD_SCALE = 0.75;

/**
 * Skull models are rendered at 1.1875 scale in the 1.21 custom head layer, so
 * the dragon head ends up 16 * 0.75 * 1.1875 = 14.25 units wide.
 */
export const DRAGON_HEAD_LAYER_SCALE = 1.1875;

/**
 * Vanilla puts the dragon head part at (0, -7.986666, 0) and then calls
 * `PartPose.b(0.75)`, which scales the part's position as well as its cuboids
 * (`gfg.d()` multiplies x/y/z). The resulting offset is then scaled by the
 * 1.1875 skull layer, so the head rests on the player's shoulders instead of
 * floating above the head.
 */
export const DRAGON_HEAD_PIVOT_Y = 7.986666 * DRAGON_HEAD_SCALE * DRAGON_HEAD_LAYER_SCALE;

/** `DragonHeadModel.setupAnim` opens the jaw by 0.2 rad when the mouth is idle. */
const JAW_ANGLE = 0.2;

interface DragonBox {
  /** Texture offset into the 256 x 256 dragon texture. */
  uv: readonly [number, number];
  /** Minimum corner in vanilla model space (Y down, front -Z). */
  origin: readonly [number, number, number];
  size: readonly [number, number, number];
  /** Vanilla `CubeListBuilder.mirror()`. */
  mirror?: boolean;
  jaw?: boolean;
}

/**
 * Cuboids from vanilla `DragonHeadModel.createHeadLayer()` (1.21.4).
 * The jaw cube is stored in absolute head space here even though vanilla
 * attaches it to its own part.
 */
const BOXES: readonly DragonBox[] = [
  { uv: [176, 44], origin: [-6, -1, -24], size: [12, 5, 16] }, // upper lip
  { uv: [112, 30], origin: [-8, -8, -10], size: [16, 16, 16] }, // skull
  { uv: [0, 0], origin: [-5, -12, -4], size: [2, 4, 6], mirror: true }, // left horn
  { uv: [112, 0], origin: [-5, -3, -22], size: [2, 2, 4], mirror: true }, // left nostril
  { uv: [0, 0], origin: [3, -12, -4], size: [2, 4, 6] }, // right horn
  { uv: [112, 0], origin: [3, -3, -22], size: [2, 2, 4] }, // right nostril
  { uv: [176, 65], origin: [-6, 4, -24], size: [12, 4, 16], jaw: true }, // lower jaw
];

/** Jaw hinge in the Y-up, +Z-forward space used by this project. */
const JAW_PIVOT: readonly [number, number, number] = [0, -4, 8];

/**
 * Builds the dragon head as one merged geometry.
 *
 * Vanilla model space is Y-down with the front at -Z. Turning it into this
 * project's Y-up, +Z-forward space is a 180-degree rotation about X,
 * (x, y, z) -> (x, -y, -z). Boxes are built directly in project orientation
 * with `applySkinUVs`, then moved to their rotated positions.
 */
export function createDragonHeadGeometry(): BufferGeometry {
  const boxes = BOXES.map((box) => {
    const [w, h, d] = box.size;
    const geometry = new BoxGeometry(w, h, d);
    applySkinUVs(geometry, box.uv[0], box.uv[1], w, h, d, TEXTURE_SIZE, TEXTURE_SIZE, box.mirror);

    const [x, y, z] = box.origin;
    geometry.translate(x + w / 2, -(y + h / 2), -(z + d / 2));

    if (box.jaw) {
      geometry.translate(-JAW_PIVOT[0], -JAW_PIVOT[1], -JAW_PIVOT[2]);
      geometry.rotateX(JAW_ANGLE);
      geometry.translate(JAW_PIVOT[0], JAW_PIVOT[1], JAW_PIVOT[2]);
    }
    return geometry;
  });

  const merged = mergeGeometries(boxes, false);
  for (const geometry of boxes) geometry.dispose();
  if (!merged) throw new Error("Could not build the dragon head geometry");
  return merged;
}
