import {
  AmbientLight,
  Color,
  DirectionalLight,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
  type GridHelper,
  type Material,
  type Texture,
} from "three";
import type { LayerName } from "../skin/layout";
import type { NormalizedSkin } from "../skin/normalize";
import { SkinModel, type Shading, type AnimationName, type ArmorSlot, type ArmorType } from "../skin/SkinModel";
import { textureFromSkin } from "../skin/skinTexture";
import type { ModelType } from "../skin/types";
import { BlenderControls } from "./BlenderControls";
import { CameraRig, type Projection } from "./CameraRig";
import { createGrid } from "./grid";
import { VIEW_PRESETS, type ViewName } from "./viewPresets";

export type ModelPreference = "auto" | ModelType;

export interface ViewerEvents {
  onToggleHelp(): void;
  onProjectionChange(projection: Projection): void;
  onModelTypeChange(modelType: ModelType): void;
}

/**
 * Owns the renderer, scene, model and camera. Renders on demand: a frame is
 * scheduled for interactions and while the camera is damping.
 */
export class Viewer {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly rig = new CameraRig();
  private readonly model: SkinModel;
  private readonly grid: GridHelper;
  private readonly controls: BlenderControls;
  private readonly resizeObserver: ResizeObserver;

  private texture: Texture | null = null;
  private detected: ModelType = "classic";
  private preference: ModelPreference = "auto";
  private baseAnimation: AnimationName = "idle";
  private sneakHeld = false;

  private frameHandle = 0;
  private lastTime = 0;
  private disposed = false;
  private keyDownHandler: ((e: KeyboardEvent) => void) | null = null;
  private keyUpHandler: ((e: KeyboardEvent) => void) | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly events: ViewerEvents,
  ) {
    this.model = new SkinModel(() => this.requestRender());
    this.renderer = new WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.domElement.className = "viewer-canvas";
    container.appendChild(this.renderer.domElement);

    this.scene.add(this.model.group);
    this.grid = createGrid();
    this.scene.add(this.grid);

    const ambient = new AmbientLight(0xffffff, 1.4);
    const key = new DirectionalLight(0xffffff, 2.1);
    key.position.set(0.5, 1, 0.8);
    const fill = new DirectionalLight(0xffffff, 0.8);
    fill.position.set(-0.8, 0.3, -0.6);
    this.scene.add(ambient, key, fill);

    this.rig.setViewport(container.clientWidth, container.clientHeight);
    this.rig.snapView(VIEW_PRESETS.iso.azimuth, VIEW_PRESETS.iso.elevation);
    this.rig.frame(this.model.boundingBox(), true);

    this.controls = new BlenderControls(
      this.renderer.domElement,
      this.rig,
      {
        frame: () => this.frame(),
        setView: (name) => this.setView(name),
        oppositeView: () => this.oppositeView(),
        toggleProjection: () => this.toggleProjection(),
        toggleHelp: () => this.events.onToggleHelp(),
      },
      () => this.requestRender(),
    );

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.keyDownHandler = (e) => this.handleKeyDown(e);
    this.keyUpHandler = (e) => this.handleKeyUp(e);
    window.addEventListener("keydown", this.keyDownHandler);
    window.addEventListener("keyup", this.keyUpHandler);
    this.resize();
    this.requestRender();
  }

  setSkin(skin: NormalizedSkin): void {
    const texture = textureFromSkin(skin.image);
    const previous = this.texture;
    this.texture = texture;
    this.model.setTexture(texture);
    previous?.dispose();

    this.detected = skin.modelType;
    this.applyModelType();
    this.requestRender();
  }

  setModelPreference(preference: ModelPreference): void {
    this.preference = preference;
    this.applyModelType();
    this.requestRender();
  }

  setShading(shading: Shading): void {
    this.model.setShading(shading);
    this.requestRender();
  }

  setLayer(layer: LayerName, visible: boolean): void {
    this.model.setLayerVisible(layer, visible);
    this.requestRender();
  }

  setOverlaysVisible(visible: boolean): void {
    this.model.setOverlaysVisible(visible);
    this.requestRender();
  }

  setBaseVisible(visible: boolean): void {
    this.model.setBaseVisible(visible);
    this.requestRender();
  }

  setAnimation(name: AnimationName): void {
    this.baseAnimation = name;
    if (!this.sneakHeld) {
      this.model.setAnimation(name);
      this.requestRender();
    }
  }

  setArmor(slot: ArmorSlot, type: ArmorType): void {
    this.model.setArmor(slot, type);
    this.requestRender();
  }

  setLeatherColor(color: string): void {
    this.model.setLeatherColor(color);
    this.requestRender();
  }

  setGrid(visible: boolean): void {
    this.grid.visible = visible;
    this.requestRender();
  }

  setBackground(background: "transparent" | string): void {
    if (background === "transparent") {
      this.scene.background = null;
      this.renderer.setClearColor(0x000000, 0);
    } else {
      const color = new Color(background);
      this.scene.background = color;
      this.renderer.setClearColor(color, 1);
    }
    this.requestRender();
  }

  setProjection(projection: Projection): void {
    this.rig.setProjection(projection);
    this.events.onProjectionChange(projection);
    this.requestRender();
  }

  toggleProjection(): void {
    this.setProjection(this.rig.projection === "perspective" ? "orthographic" : "perspective");
  }

  frame(): void {
    this.rig.frame(this.model.boundingBox());
    this.requestRender();
  }

  setView(name: ViewName): void {
    const preset = VIEW_PRESETS[name];
    this.rig.setView(preset.azimuth, preset.elevation);
    this.requestRender();
  }

  oppositeView(): void {
    this.rig.setView(this.rig.goalAzimuth + Math.PI, -this.rig.goalElevation);
    this.requestRender();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (e.code !== "ShiftLeft" && e.code !== "ShiftRight") return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
    if (this.sneakHeld) return;
    this.sneakHeld = true;
    this.model.setAnimation("sneak");
    this.requestRender();
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if (e.code !== "ShiftLeft" && e.code !== "ShiftRight") return;
    if (!this.sneakHeld) return;
    this.sneakHeld = false;
    this.model.setAnimation(this.baseAnimation);
    this.requestRender();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameHandle);
    this.resizeObserver.disconnect();
    if (this.keyDownHandler) window.removeEventListener("keydown", this.keyDownHandler);
    if (this.keyUpHandler) window.removeEventListener("keyup", this.keyUpHandler);
    this.controls.dispose();
    this.model.dispose();
    this.texture?.dispose();
    this.texture = null;
    this.grid.geometry.dispose();
    (this.grid.material as Material).dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private applyModelType(): void {
    const effective = this.preference === "auto" ? this.detected : this.preference;
    this.model.setModelType(effective);
    this.events.onModelTypeChange(effective);
  }

  private resize(): void {
    const width = this.container.clientWidth || window.innerWidth || 1;
    const height = this.container.clientHeight || window.innerHeight || 1;
    if (width <= 1 || height <= 1) return;
    this.renderer.setSize(width, height, false);
    this.rig.setViewport(width, height);
    this.requestRender();
  }

  private requestRender(): void {
    this.requestFrame();
  }

  private requestFrame(): void {
    if (this.disposed || this.frameHandle !== 0) return;
    this.lastTime = performance.now();
    this.frameHandle = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number): void => {
    this.frameHandle = 0;
    if (this.disposed) return;

    const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;

    const cameraAnimating = this.rig.update(dt);
    this.model.update(dt);
    const modelAnimating = this.model.isAnimating();
    this.renderer.render(this.scene, this.rig.camera);
    if (cameraAnimating || modelAnimating) this.requestFrame();
  };
}
