import type { CameraRig } from "./CameraRig";
import { ORBIT_STEP, type ViewName } from "./viewPresets";

export interface ControlActions {
  frame(): void;
  setView(name: ViewName): void;
  oppositeView(): void;
  toggleProjection(): void;
  toggleHelp(): void;
}

type DragMode = "orbit" | "pan" | "zoom";

interface Drag {
  mode: DragMode;
  pointerId: number;
}

interface Metrics {
  cx: number;
  cy: number;
  dist: number;
}

const NUM_VIEWS = {
  Numpad1: ["front", "back"],
  Numpad3: ["right", "left"],
  Numpad7: ["top", "bottom"],
} as const satisfies Record<string, readonly [ViewName, ViewName]>;

/**
 * Blender-style navigation:
 *   MMB orbit, Shift+MMB pan, Ctrl+MMB zoom, wheel zoom.
 *   Alt+LMB emulates a 3-button mouse; optional plain LMB orbit for trackpads.
 *   Numpad 1/3/7 (+Ctrl) for views, 5 for ortho/persp, 9 opposite,
 *   2/4/6/8 orbit 15°, Ctrl+2/4/6/8 pan, . or Home to frame.
 */
export class BlenderControls {
  private lmbOrbit = false;
  private drag: Drag | null = null;
  private lastX = 0;
  private lastY = 0;
  private readonly touches = new Map<number, { x: number; y: number }>();

  private readonly onPointerDown = (e: PointerEvent) => this.pointerDown(e);
  private readonly onPointerMove = (e: PointerEvent) => this.pointerMove(e);
  private readonly onPointerUp = (e: PointerEvent) => this.pointerUp(e);
  private readonly onWheel = (e: WheelEvent) => this.wheel(e);
  private readonly onKeyDown = (e: KeyboardEvent) => this.keyDown(e);
  private readonly onContextMenu = (e: Event) => e.preventDefault();
  private readonly onMouseDown = (e: MouseEvent) => {
    if (e.button === 1) e.preventDefault();
  };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly rig: CameraRig,
    private readonly actions: ControlActions,
    private readonly requestRender: () => void,
  ) {
    canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    canvas.addEventListener("contextmenu", this.onContextMenu);
    canvas.addEventListener("mousedown", this.onMouseDown);
    window.addEventListener("keydown", this.onKeyDown);
  }

  setLmbOrbit(enabled: boolean): void {
    this.lmbOrbit = enabled;
  }

  dispose(): void {
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerUp);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.canvas.removeEventListener("contextmenu", this.onContextMenu);
    this.canvas.removeEventListener("mousedown", this.onMouseDown);
    window.removeEventListener("keydown", this.onKeyDown);
  }

  private pointerDown(e: PointerEvent): void {
    console.log("[BC] pointerdown", e.button, e.pointerType);
    if (e.button === 1) e.preventDefault();
    if (e.pointerType === "touch") {
      e.preventDefault();
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      return;
    }

    let mode: DragMode | null = null;
    if (e.button === 1) {
      mode = e.shiftKey ? "pan" : e.ctrlKey || e.metaKey ? "zoom" : "orbit";
    } else if (e.button === 0) {
      if (e.altKey) {
        mode = e.shiftKey ? "pan" : e.ctrlKey || e.metaKey ? "zoom" : "orbit";
      } else if (this.lmbOrbit) {
        mode = "orbit";
      }
    }
    if (!mode) return;

    e.preventDefault();
    try { this.canvas.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
    this.drag = { mode, pointerId: e.pointerId };
    this.lastX = e.clientX;
    this.lastY = e.clientY;
  }

  private pointerMove(e: PointerEvent): void {
    if (e.pointerType === "touch") {
      this.touchMove(e);
      return;
    }
    const drag = this.drag;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    if (dx === 0 && dy === 0) return;

    if (drag.mode === "orbit") {
      const perPixel = Math.PI / Math.max(1, this.canvas.clientHeight);
      this.rig.orbitBy(-dx * perPixel, dy * perPixel);
    } else if (drag.mode === "pan") {
      this.rig.panBy(dx, dy);
    } else {
      this.rig.zoomBy(Math.exp(dy * 0.006));
    }
    this.requestRender();
  }

  private pointerUp(e: PointerEvent): void {
    if (e.pointerType === "touch") {
      this.touches.delete(e.pointerId);
      return;
    }
    if (this.drag && this.drag.pointerId === e.pointerId) {
      this.canvas.releasePointerCapture?.(e.pointerId);
      this.drag = null;
    }
  }

  private touchMove(e: PointerEvent): void {
    if (!this.touches.has(e.pointerId)) return;
    e.preventDefault();

    const before = this.metrics();
    this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const after = this.metrics();
    if (!before || !after) return;

    if (this.touches.size === 1) {
      const perPixel = Math.PI / Math.max(1, this.canvas.clientHeight);
      this.rig.orbitBy(-(after.cx - before.cx) * perPixel, (after.cy - before.cy) * perPixel);
    } else {
      this.rig.panBy(after.cx - before.cx, after.cy - before.cy);
      if (before.dist > 0 && after.dist > 0) {
        const ndc = this.toNdc(after.cx, after.cy);
        this.rig.zoomAt(before.dist / after.dist, ndc.x, ndc.y);
      }
    }
    this.requestRender();
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    const scale =
      e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.canvas.clientHeight : 1;
    const ndc = this.toNdc(e.clientX, e.clientY);
    this.rig.zoomAt(Math.exp(e.deltaY * scale * 0.0015), ndc.x, ndc.y);
    this.requestRender();
  }

  private keyDown(e: KeyboardEvent): void {
    if (e.defaultPrevented || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable)
    ) {
      return;
    }

    const code = e.code;
    if (code in NUM_VIEWS) {
      e.preventDefault();
      const [normal, opposite] = NUM_VIEWS[code as keyof typeof NUM_VIEWS];
      this.actions.setView(e.ctrlKey ? opposite : normal);
      return;
    }

    switch (code) {
      case "Numpad5":
        e.preventDefault();
        this.actions.toggleProjection();
        return;
      case "Numpad9":
        e.preventDefault();
        this.actions.oppositeView();
        return;
      case "Numpad4":
      case "Numpad6":
      case "Numpad8":
      case "Numpad2": {
        e.preventDefault();
        const horizontal = code === "Numpad4" ? 1 : code === "Numpad6" ? -1 : 0;
        const vertical = code === "Numpad8" ? 1 : code === "Numpad2" ? -1 : 0;
        if (e.ctrlKey) {
          const step = Math.round(this.canvas.clientHeight * 0.08);
          this.rig.panBy(horizontal * step, vertical * step);
        } else {
          this.rig.orbitBy(horizontal * ORBIT_STEP, vertical * ORBIT_STEP);
        }
        this.requestRender();
        return;
      }
      case "NumpadDecimal":
      case "Period":
      case "Home":
        e.preventDefault();
        this.actions.frame();
        return;
      case "Slash":
        if (e.shiftKey) {
          e.preventDefault();
          this.actions.toggleHelp();
        }
        return;
      default:
        return;
    }
  }

  private metrics(): Metrics | null {
    const points = [...this.touches.values()];
    if (points.length === 0) return null;
    let cx = 0;
    let cy = 0;
    for (const p of points) {
      cx += p.x;
      cy += p.y;
    }
    cx /= points.length;
    cy /= points.length;
    const dist =
      points.length >= 2 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0;
    return { cx, cy, dist };
  }

  private toNdc(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      y: -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
    };
  }
}
