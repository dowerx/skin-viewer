import type { BoxGeometry } from "three";
import { faceRects, type Rect } from "./layout";
import type { BufferAttribute } from "three";

/** The four corners of a texture rect in three.js UV space (origin bottom-left). */
function corners(rect: Rect, size: number) {
  const x1 = rect.x / size;
  const x2 = (rect.x + rect.w) / size;
  // Plan convention: TL/TR sit at the lower v (image bottom of the rect),
  // BL/BR at the higher v (image top). See plan.md §3.3.
  const vLow = 1 - (rect.y + rect.h) / size;
  const vHigh = 1 - rect.y / size;
  return {
    tl: [x1, vLow] as const,
    tr: [x2, vLow] as const,
    bl: [x1, vHigh] as const,
    br: [x2, vHigh] as const,
  };
}

function order(rect: Rect, size: number, bottomFace: boolean): number[] {
  const c = corners(rect, size);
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
  size = 64,
): void {
  const r = faceRects(u, v, w, h, d);
  const uv = geo.getAttribute("uv") as BufferAttribute;
  const faces = [
    order(r.left, size, false), // +X
    order(r.right, size, false), // -X
    order(r.top, size, false), // +Y
    order(r.bottom, size, true), // -Y
    order(r.front, size, false), // +Z
    order(r.back, size, false), // -Z
  ];
  uv.set(faces.flat());
  uv.needsUpdate = true;
}
