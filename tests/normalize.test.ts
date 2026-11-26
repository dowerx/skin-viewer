import { describe, expect, it } from "vitest";
import {
  inferModelType,
  normalizeSkin,
  SkinError,
  validateSkinSize,
} from "../src/skin/normalize";
import { makeSkin, px, setPx } from "./helpers";

const MAGENTA = [255, 0, 255, 255] as const;

describe("validateSkinSize", () => {
  it("accepts square and 2:1 skins in multiples of 64", () => {
    expect(validateSkinSize(64, 64)).toEqual({ scale: 1, legacy: false });
    expect(validateSkinSize(128, 128)).toEqual({ scale: 2, legacy: false });
    expect(validateSkinSize(64, 32)).toEqual({ scale: 1, legacy: true });
    expect(validateSkinSize(128, 64)).toEqual({ scale: 2, legacy: true });
  });

  it("rejects non-multiples and other aspect ratios", () => {
    expect(() => validateSkinSize(63, 63)).toThrow(SkinError);
    expect(() => validateSkinSize(65, 65)).toThrow(/multiple of 64/);
    expect(() => validateSkinSize(64, 128)).toThrow(/square or 2:1/);
    expect(() => validateSkinSize(64, 96)).toThrow(/square or 2:1/);
    expect(() => validateSkinSize(0, 0)).toThrow(SkinError);
  });
});

describe("inferModelType", () => {
  it("defaults to classic", () => {
    expect(inferModelType(makeSkin())).toBe("classic");
  });

  it("detects slim from transparent unused arm columns", () => {
    const skin = makeSkin();
    setPx(skin, 50, 16, [0, 0, 0, 0]);
    expect(inferModelType(skin)).toBe("slim");
  });

  it("detects slim from an all-black opaque unused area", () => {
    const skin = makeSkin();
    for (const [x, y, w, h] of [
      [50, 16, 2, 4],
      [54, 20, 2, 12],
      [42, 48, 2, 4],
      [46, 52, 2, 12],
    ] as const) {
      for (let yy = y; yy < y + h; yy++) {
        for (let xx = x; xx < x + w; xx++) setPx(skin, xx, yy, [0, 0, 0, 255]);
      }
    }
    expect(inferModelType(skin)).toBe("slim");
  });

  it("detects slim at HD scale", () => {
    const skin = makeSkin(128, 128);
    setPx(skin, 100, 32, [0, 0, 0, 0]);
    expect(inferModelType(skin)).toBe("slim");
  });
});

describe("normalizeSkin", () => {
  it("clears overlay slots of a fully opaque skin", () => {
    const skin = makeSkin();
    setPx(skin, 40, 8, MAGENTA); // hat front
    setPx(skin, 20, 36, MAGENTA); // jacket front
    setPx(skin, 0, 52, MAGENTA); // left pant right
    const out = normalizeSkin(skin);

    expect(out.opaqueFixed).toBe(true);
    expect(px(out.image, 40, 8)[3]).toBe(0);
    expect(px(out.image, 20, 36)[3]).toBe(0);
    expect(px(out.image, 0, 52)[3]).toBe(0);
    // Base layer untouched.
    expect(px(out.image, 8, 8)).toEqual([200, 100, 50, 255]);
    expect(px(out.image, 20, 20)).toEqual([200, 100, 50, 255]);
  });

  it("keeps overlay data when the skin has alpha", () => {
    const skin = makeSkin();
    setPx(skin, 40, 8, [0, 0, 0, 0]);
    setPx(skin, 41, 8, MAGENTA);
    const out = normalizeSkin(skin);
    expect(out.opaqueFixed).toBe(false);
    expect(px(out.image, 41, 8)).toEqual(MAGENTA);
  });

  it("does not mutate the input", () => {
    const skin = makeSkin();
    setPx(skin, 32, 0, MAGENTA);
    const before = new Uint8ClampedArray(skin.data);
    normalizeSkin(skin);
    expect(skin.data).toEqual(before);
  });

  it("always returns a square image with the modern layout", () => {
    const out = normalizeSkin(makeSkin(64, 32));
    expect(out.image.width).toBe(64);
    expect(out.image.height).toBe(64);
    expect(out.legacy).toBe(true);
    expect(out.modelType).toBe("classic");
  });

  it("clears the hat slot of a fully opaque legacy skin", () => {
    const skin = makeSkin(64, 32);
    setPx(skin, 40, 8, MAGENTA); // hat front
    const out = normalizeSkin(skin);
    expect(out.opaqueFixed).toBe(true);
    expect(px(out.image, 40, 8)[3]).toBe(0);
  });
});
