import type { BoxGeometry } from "three";
import { faceRects, type Rect } from "./layout";
import type { BufferAttribute } from "three";

/** The four corners of a texture rect in three.js UV space (origin bottom-left). */
function corners(rect: Rect, sizeX: number, sizeY: number) {
  const x1 = rect.x / sizeX;
  const x2 = (rect.x + rect.w) / sizeX;
  // Image origin top-left -> three.js UV origin bottom-left: the image top of a
  // rect maps to the higher v. Matches skinview3d's toFaceVertices convention.
  const vTop = 1 - rect.y / sizeY;
  const vBottom = 1 - (rect.y + rect.h) / sizeY;
  return {
    tl: [x1, vTop] as const,
    tr: [x2, vTop] as const,
    bl: [x1, vBottom] as const,
    br: [x2, vBottom] as const,
  };
}

function order(rect: Rect, sizeX: number, sizeY: number, bottomFace: boolean): number[] {
  const c = corners(rect, sizeX, sizeY);
  // BoxGeometry's default winding expects, per face: [TL, TR, BL, BR] for
  // +X, -X, +Y, +Z, -Z and [BL, BR, TL, TR] for -Y.
  const seq = bottomFace ? [c.bl, c.br, c.tl, c.tr] : [c.tl, c.tr, c.bl, c.br];
  return seq.flatMap((p) => [p[0], p[1]]);
}

export function applySkinUVs(
  geo: BoxGeometry,
  u: number,
  v: number,
  w: number,
  h: number,
  d: number,
  sizeX = 64,
  sizeY = sizeX,
): void {
  const r = faceRects(u, v, w, h, d);
  const uv = geo.getAttribute("uv") as BufferAttribute;
  const faces = [
    order(r.left, sizeX, sizeY, false), // +X
    order(r.right, sizeX, sizeY, false), // -X
    order(r.top, sizeX, sizeY, false), // +Y
    order(r.bottom, sizeX, sizeY, true), // -Y
    order(r.front, sizeX, sizeY, false), // +Z
    order(r.back, sizeX, sizeY, false), // -Z
  ];
  uv.set(faces.flat());
  uv.needsUpdate = true;
}
