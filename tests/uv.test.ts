import { BoxGeometry } from "three";
import { describe, expect, it } from "vitest";
import { applySkinUVs } from "../src/skin/uv";

function faceUVs(geo: BoxGeometry, face: number): number[][] {
  const uv = geo.getAttribute("uv");
  const out: number[][] = [];
  for (let i = 0; i < 4; i++) {
    out.push([uv.getX(face * 4 + i), uv.getY(face * 4 + i)]);
  }
  return out;
}

// Face order: +X, -X, +Y, -Y, +Z, -Z
describe("applySkinUVs", () => {
  it("maps the head's six faces to the correct layout regions", () => {
    const geo = new BoxGeometry(8, 8, 8);
    applySkinUVs(geo, 0, 0, 8, 8, 8);

    // +X is the character's left: third side region at (16, 8).
    expect(faceUVs(geo, 0)).toEqual([
      [0.25, 0.75],
      [0.375, 0.75],
      [0.25, 0.875],
      [0.375, 0.875],
    ]);
    // -X is the character's right: first region at (0, 8).
    expect(faceUVs(geo, 1)).toEqual([
      [0, 0.75],
      [0.125, 0.75],
      [0, 0.875],
      [0.125, 0.875],
    ]);
    // +Y top at (8, 0).
    expect(faceUVs(geo, 2)).toEqual([
      [0.125, 0.875],
      [0.25, 0.875],
      [0.125, 1],
      [0.25, 1],
    ]);
    // -Y bottom at (16, 0), rotated 180°.
    expect(faceUVs(geo, 3)).toEqual([
      [0.25, 1],
      [0.375, 1],
      [0.25, 0.875],
      [0.375, 0.875],
    ]);
    // +Z front at (8, 8).
    expect(faceUVs(geo, 4)).toEqual([
      [0.125, 0.75],
      [0.25, 0.75],
      [0.125, 0.875],
      [0.25, 0.875],
    ]);
    // -Z back at (24, 8).
    expect(faceUVs(geo, 5)).toEqual([
      [0.375, 0.75],
      [0.5, 0.75],
      [0.375, 0.875],
      [0.5, 0.875],
    ]);
  });

  it("handles slim arm slots (3px wide, 4px deep)", () => {
    const geo = new BoxGeometry(3, 12, 4);
    applySkinUVs(geo, 40, 16, 3, 12, 4);

    // Front region is (44, 20, 3, 12).
    expect(faceUVs(geo, 4)).toEqual([
      [44 / 64, 32 / 64],
      [47 / 64, 32 / 64],
      [44 / 64, 44 / 64],
      [47 / 64, 44 / 64],
    ]);
    // Left region is (47, 20, 4, 12) — still 4px wide.
    expect(faceUVs(geo, 0)).toEqual([
      [47 / 64, 32 / 64],
      [51 / 64, 32 / 64],
      [47 / 64, 44 / 64],
      [51 / 64, 44 / 64],
    ]);
  });

  it("uses base dimensions for inflated overlay geometry", () => {
    const base = new BoxGeometry(8, 8, 8);
    const inflated = new BoxGeometry(9, 9, 9);
    applySkinUVs(base, 32, 0, 8, 8, 8);
    applySkinUVs(inflated, 32, 0, 8, 8, 8);
    expect(faceUVs(inflated, 0)).toEqual(faceUVs(base, 0));
    expect(faceUVs(inflated, 4)).toEqual(faceUVs(base, 4));
  });

  it("keeps every UV inside the unit square", () => {
    const geo = new BoxGeometry(4, 12, 4);
    applySkinUVs(geo, 40, 20, 4, 12, 4);
    const uv = geo.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) {
      expect(uv.getX(i)).toBeGreaterThanOrEqual(0);
      expect(uv.getX(i)).toBeLessThanOrEqual(1);
      expect(uv.getY(i)).toBeGreaterThanOrEqual(0);
      expect(uv.getY(i)).toBeLessThanOrEqual(1);
    }
  });
});
