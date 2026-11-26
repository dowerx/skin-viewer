import { MathUtils } from "three";

export type ViewName = "front" | "back" | "left" | "right" | "top" | "bottom" | "iso";

export interface ViewPreset {
  azimuth: number;
  elevation: number;
}

const HALF_PI = Math.PI / 2;
const DEG = MathUtils.DEG2RAD;

/**
 * Names describe what the user sees (the character's side), not the world axis.
 * Scene front is +Z and the character's right side is -X.
 */
export const VIEW_PRESETS: Record<ViewName, ViewPreset> = {
  front: { azimuth: 0, elevation: 0 },
  back: { azimuth: Math.PI, elevation: 0 },
  right: { azimuth: -HALF_PI, elevation: 0 },
  left: { azimuth: HALF_PI, elevation: 0 },
  top: { azimuth: 0, elevation: HALF_PI },
  bottom: { azimuth: 0, elevation: -HALF_PI },
  iso: { azimuth: -40 * DEG, elevation: 20 * DEG },
};

export const VIEW_LABELS: Record<ViewName, string> = {
  front: "Front",
  back: "Back",
  left: "Left",
  right: "Right",
  top: "Top",
  bottom: "Bottom",
  iso: "Iso",
};

/** Step size of the numpad orbit keys, matching Blender's default. */
export const ORBIT_STEP = 15 * DEG;
