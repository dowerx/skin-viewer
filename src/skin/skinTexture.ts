import { CanvasTexture, NearestFilter, SRGBColorSpace } from "three";
import { SkinError } from "./normalize";
import type { SkinImage } from "./types";

export function skinImageToCanvas(image: SkinImage): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new SkinError("Canvas 2D is not available in this browser.");
  ctx.putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
  return canvas;
}

export function textureFromSkin(image: SkinImage): CanvasTexture {
  const texture = new CanvasTexture(skinImageToCanvas(image));
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** Decodes an image blob into raw RGBA pixels. */
export async function decodeImage(blob: Blob): Promise<SkinImage> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob, {
      colorSpaceConversion: "none",
      premultiplyAlpha: "none",
    });
  } catch {
    throw new SkinError("That file isn't an image the browser can decode.");
  }

  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new SkinError("Canvas 2D is not available in this browser.");
    ctx.drawImage(bitmap, 0, 0);
    const data = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    return { width: bitmap.width, height: bitmap.height, data: data.data };
  } finally {
    bitmap.close();
  }
}

export function skinImageFromFile(file: File): Promise<SkinImage> {
  return decodeImage(file);
}

/** FNV-1a, used to skip redundant texture uploads during auto-reload. */
export function hashBytes(bytes: Uint8Array): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export interface FetchedSkin {
  image: SkinImage;
  hash: number;
}

export async function fetchSkin(url: string, signal?: AbortSignal): Promise<FetchedSkin> {
  let response: Response;
  try {
    response = await fetch(url, { signal, mode: "cors", cache: "no-store" });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new SkinError(
      "Couldn't reach that URL. If it is on another site, that site must allow cross-origin requests (CORS).",
    );
  }

  if (!response.ok) {
    throw new SkinError(`The server returned HTTP ${response.status} for that URL.`);
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  const type = response.headers.get("content-type") ?? "";
  const image = await decodeImage(new Blob([bytes], { type }));
  return { image, hash: hashBytes(bytes) };
}

/** Adds a cache-busting parameter without clobbering existing query strings. */
export function withCacheBust(url: string, stamp: number): string {
  try {
    const parsed = new URL(url, window.location.href);
    parsed.searchParams.set("_skin", String(stamp));
    return parsed.toString();
  } catch {
    return url;
  }
}
