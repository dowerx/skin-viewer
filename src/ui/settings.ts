import type { LayerName } from "../skin/layout";
import type { Shading } from "../skin/SkinModel";
import type { Projection } from "../viewer/CameraRig";
import type { ModelPreference } from "../viewer/Viewer";
import type { AnimationName, ArmorSlot, ArmorType } from "../skin/SkinModel";

export const LAYER_NAMES: readonly LayerName[] = [
  "hat",
  "jacket",
  "rightSleeve",
  "leftSleeve",
  "rightPant",
  "leftPant",
];

export interface Settings {
  /** Manual override or auto-detect. */
  model: ModelPreference;
  shading: Shading;
  /** Viewport background when `transparent` is false. */
  background: string;
  transparent: boolean;
  grid: boolean;
  /** Plain left-drag orbits; off by default so MMB stays the only orbit button. */
  lmbOrbit: boolean;
  base: boolean;
  layers: Record<LayerName, boolean>;
  projection: Projection;
  animation: AnimationName;
  armor: Record<ArmorSlot, ArmorType>;
  leatherColor: string;
  lastUrl: string;
  autoReload: boolean;
  reloadInterval: number;
}

export const DEFAULT_SETTINGS: Settings = {
  model: "auto",
  shading: "shaded",
  background: "#1b2028",
  transparent: false,
  grid: true,
  lmbOrbit: true,
  base: true,
  layers: {
    hat: true,
    jacket: true,
    rightSleeve: true,
    leftSleeve: true,
    rightPant: true,
    leftPant: true,
  },
  projection: "perspective",
  animation: "idle",
  armor: { helmet: "none", chestplate: "none", leggings: "none", boots: "none" },
  leatherColor: "#a06540",
  lastUrl: "",
  autoReload: false,
  reloadInterval: 60,
};

const SETTINGS_KEY = "skin-maker.settings.v1";

/** Reads settings, merging over the defaults so old or partial data still works. */
export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<Settings> | null;
    if (!parsed || typeof parsed !== "object") return DEFAULT_SETTINGS;

    const layers = { ...DEFAULT_SETTINGS.layers };
    for (const name of LAYER_NAMES) {
      const value = parsed.layers?.[name];
      if (typeof value === "boolean") layers[name] = value;
    }

    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      layers,
      reloadInterval: clampInterval(
        typeof parsed.reloadInterval === "number" ? parsed.reloadInterval : DEFAULT_SETTINGS.reloadInterval,
      ),
      animation:
        parsed.animation === "idle" ||
        parsed.animation === "sneak" ||
        parsed.animation === "swim" ||
        parsed.animation === "run" ||
        parsed.animation === "punch"
          ? parsed.animation
          : DEFAULT_SETTINGS.animation,
      armor: {
        helmet: parsed.armor?.helmet ?? DEFAULT_SETTINGS.armor.helmet,
        chestplate: parsed.armor?.chestplate ?? DEFAULT_SETTINGS.armor.chestplate,
        leggings: parsed.armor?.leggings ?? DEFAULT_SETTINGS.armor.leggings,
        boots: parsed.armor?.boots ?? DEFAULT_SETTINGS.armor.boots,
      },
      leatherColor: typeof parsed.leatherColor === "string" ? parsed.leatherColor : DEFAULT_SETTINGS.leatherColor,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be unavailable (private mode, quota); settings just won't persist.
  }
}

export function clampInterval(seconds: number): number {
  if (!Number.isFinite(seconds)) return DEFAULT_SETTINGS.reloadInterval;
  return Math.min(86400, Math.max(1, Math.round(seconds)));
}
