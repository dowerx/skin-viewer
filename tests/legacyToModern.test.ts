import { describe, expect, it } from "vitest";
import { convertLegacy } from "../src/skin/legacyToModern";
import { normalizeSkin } from "../src/skin/normalize";
import { makeSkin, px, setPx } from "./helpers";

const RED = [255, 0, 0, 255] as const;
const GREEN = [0, 255, 0, 255] as const;
const BLUE = [0, 0, 255, 255] as const;
const YELLOW = [255, 255, 0, 255] as const;
const CLEAR = [0, 0, 0, 0] as const;

function legacySkin() {
  const skin = makeSkin(64, 32);
  // Make the image non-opaque so the opaque-slot repair does not kick in.
  setPx(skin, 32, 0, CLEAR);

  // Right leg: outer / front / inner / back distinct colours.
  setPx(skin, 0, 20, RED);
  setPx(skin, 4, 20, GREEN);
  setPx(skin, 8, 20, BLUE);
  setPx(skin, 12, 20, YELLOW);
  // Right leg top face.
  setPx(skin, 4, 16, RED);

  // Right arm: same pattern.
  setPx(skin, 40, 20, RED);
  setPx(skin, 44, 20, GREEN);
  setPx(skin, 48, 20, BLUE);
  setPx(skin, 52, 20, YELLOW);

  // Head front pixel that must survive untouched.
  setPx(skin, 10, 12, [10, 20, 30, 255]);
  return skin;
}

describe("convertLegacy", () => {
  it("expands to a square texture and keeps the original top half", () => {
    const out = convertLegacy(legacySkin());
    expect(out.width).toBe(64);
    expect(out.height).toBe(64);
    expect(px(out, 10, 12)).toEqual([10, 20, 30, 255]);
    expect(px(out, 0, 20)).toEqual(RED);
  });

  it("mirrors the right leg into the left leg, swapping outer and inner", () => {
    const out = convertLegacy(legacySkin());
    // Mirrored horizontally inside each 4px face.
    expect(px(out, 27, 52)).toEqual(RED); // outer  (24..28)
    expect(px(out, 23, 52)).toEqual(GREEN); // front (20..24)
    expect(px(out, 19, 52)).toEqual(BLUE); // inner  (16..20)
    expect(px(out, 31, 52)).toEqual(YELLOW); // back  (28..32)
    expect(px(out, 23, 48)).toEqual(RED); // top face (20,48)
  });

  it("mirrors the right arm into the left arm", () => {
    const out = convertLegacy(legacySkin());
    expect(px(out, 43, 52)).toEqual(RED); // outer  (40..44)
    expect(px(out, 39, 52)).toEqual(GREEN); // front (36..40)
    expect(px(out, 35, 52)).toEqual(BLUE); // inner  (32..36)
    expect(px(out, 47, 52)).toEqual(YELLOW); // back (44..48)
  });

  it("leaves the rest of the new area transparent", () => {
    const out = convertLegacy(legacySkin());
    expect(px(out, 0, 40)).toEqual([0, 0, 0, 0]);
    expect(px(out, 60, 60)).toEqual([0, 0, 0, 0]);
  });

  it("scales HD legacy skins", () => {
    const skin = makeSkin(128, 64);
    setPx(skin, 0, 40, RED);
    const out = convertLegacy(skin);
    expect(out.width).toBe(128);
    expect(out.height).toBe(128);
    expect(px(out, 24 * 2 + 7, 52 * 2)).toEqual(RED);
  });
});

describe("normalizeSkin on legacy input", () => {
  it("produces a classic modern skin", () => {
    const out = normalizeSkin(legacySkin());
    expect(out.legacy).toBe(true);
    expect(out.modelType).toBe("classic");
    expect(out.image.width).toBe(64);
    expect(out.image.height).toBe(64);
    expect(px(out.image, 43, 52)).toEqual(RED);
  });
});
