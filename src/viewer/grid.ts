import { GridHelper, type LineBasicMaterial } from "three";

/** Optional floor grid. Off by default; purely a spatial reference. */
export function createGrid(): GridHelper {
  const grid = new GridHelper(64, 32, 0x4a5160, 0x2e333d);
  // Just below the feet so it never z-fights with the leg bottoms.
  grid.position.y = -0.01;
  grid.visible = false;

  const material = grid.material as LineBasicMaterial;
  material.transparent = true;
  material.opacity = 0.55;
  material.depthWrite = false;
  return grid;
}
