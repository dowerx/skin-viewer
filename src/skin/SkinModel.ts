import {
  Box3,
  BoxGeometry,
  FrontSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  type Material,
  type Texture,
} from "three";
import {
  PARTS,
  PART_BY_LAYER,
  partPivotX,
  partSize,
  type LayerName,
  type PartName,
  type PartSpec,
} from "./layout";
import type { ModelType } from "./types";
import { applySkinUVs } from "./uv";

export type Shading = "flat" | "shaded";
export type AnimationName = "idle" | "sneak" | "swim" | "run" | "punch";

interface PartObjects {
  spec: PartSpec;
  pivot: Group;
  inner: Mesh;
  outer: Mesh;
}

/**
 * The character mesh. Every part is a Group at its joint, with the box offset
 * inside, so posing can be added later without rebuilding the hierarchy.
 */
export class SkinModel {
  readonly group = new Group();

  private readonly parts = new Map<PartName, PartObjects>();
  private readonly flatMaterial: MeshBasicMaterial;
  private readonly shadedMaterial: MeshLambertMaterial;
  private material: Material;

  private modelType: ModelType = "classic";
  private animation: AnimationName = "idle";
  private animationTime = 0;
  private readonly layers: Record<LayerName, boolean> = {
    hat: true,
    jacket: true,
    rightSleeve: true,
    leftSleeve: true,
    rightPant: true,
    leftPant: true,
  };
  private baseVisible = true;

  constructor() {
    this.flatMaterial = new MeshBasicMaterial({ alphaTest: 0.1, side: FrontSide });
    this.shadedMaterial = new MeshLambertMaterial({ alphaTest: 0.1, side: FrontSide });
    this.material = this.flatMaterial;
    this.rebuild();
  }

  setTexture(texture: Texture | null): void {
    for (const mat of [this.flatMaterial, this.shadedMaterial]) {
      mat.map = texture;
      mat.needsUpdate = true;
    }
  }

  setShading(shading: Shading): void {
    this.material = shading === "shaded" ? this.shadedMaterial : this.flatMaterial;
    for (const part of this.parts.values()) {
      part.inner.material = this.material;
      part.outer.material = this.material;
    }
  }

  getModelType(): ModelType {
    return this.modelType;
  }

  setModelType(type: ModelType): void {
    if (type === this.modelType) return;
    this.modelType = type;
    this.rebuild();
  }

  setLayerVisible(layer: LayerName, visible: boolean): void {
    this.layers[layer] = visible;
    const part = this.parts.get(PART_BY_LAYER[layer]);
    if (part) part.outer.visible = visible;
  }

  setOverlaysVisible(visible: boolean): void {
    for (const layer of Object.keys(this.layers) as LayerName[]) {
      this.setLayerVisible(layer, visible);
    }
  }

  setBaseVisible(visible: boolean): void {
    this.baseVisible = visible;
    for (const part of this.parts.values()) part.inner.visible = visible;
  }

  setAnimation(name: AnimationName): void {
    if (this.animation === name) return;
    this.animation = name;
    this.animationTime = 0;
    this.applyPose();
  }

  getAnimation(): AnimationName {
    return this.animation;
  }

  isAnimating(): boolean {
    return this.animation === "run" || this.animation === "swim" || this.animation === "punch";
  }

  update(dt: number): void {
    if (this.isAnimating()) this.animationTime += dt;
    this.applyPose();
  }

  private applyPose(): void {
    // Reset to bind pose.
    for (const part of this.parts.values()) {
      const spec = part.spec;
      part.pivot.position.set(partPivotX(spec, this.modelType), spec.pivot[1], spec.pivot[2]);
      part.pivot.rotation.set(0, 0, 0);
      part.inner.position.set(...spec.offset);
      part.outer.position.copy(part.inner.position);
    }
    this.group.position.set(0, 0, 0);
    this.group.rotation.set(0, 0, 0);

    const t = this.animationTime;
    switch (this.animation) {
      case "idle":
        break;
      case "sneak": {
        this.group.position.y = -4;
        this.parts.get("body")!.pivot.rotation.x = 0.35;
        this.parts.get("head")!.pivot.rotation.x = -0.25;
        this.parts.get("rightArm")!.pivot.rotation.x = 0.4;
        this.parts.get("leftArm")!.pivot.rotation.x = 0.4;
        this.parts.get("rightLeg")!.pivot.rotation.x = 0.7;
        this.parts.get("leftLeg")!.pivot.rotation.x = 0.7;
        break;
      }
      case "swim": {
        this.group.rotation.x = -Math.PI / 2;
        this.group.position.y = 8;
        this.parts.get("rightArm")!.pivot.rotation.x = -1.2;
        this.parts.get("leftArm")!.pivot.rotation.x = -1.2;
        const k = Math.sin(t * 4) * 0.4;
        this.parts.get("rightLeg")!.pivot.rotation.x = k;
        this.parts.get("leftLeg")!.pivot.rotation.x = -k;
        break;
      }
      case "run": {
        const s = Math.sin(t * 8);
        this.group.position.y = Math.abs(s) * 1.5;
        this.parts.get("rightArm")!.pivot.rotation.x = s * 1.0;
        this.parts.get("leftArm")!.pivot.rotation.x = -s * 1.0;
        this.parts.get("rightLeg")!.pivot.rotation.x = -s * 1.0;
        this.parts.get("leftLeg")!.pivot.rotation.x = s * 1.0;
        this.parts.get("head")!.pivot.rotation.x = Math.abs(s) * 0.1;
        break;
      }
      case "punch": {
        const cycle = (t * 2) % 1;
        let angle = 0;
        if (cycle < 0.35) angle = -(cycle / 0.35) * 2.6;
        else angle = -2.6 * (1 - (cycle - 0.35) / 0.65);
        this.parts.get("rightArm")!.pivot.rotation.x = angle;
        this.parts.get("body")!.pivot.rotation.y = -0.2 * Math.sin(t * 4);
        this.parts.get("head")!.pivot.rotation.y = -0.15 * Math.sin(t * 4);
        break;
      }
    }
  }

  getLayerVisibility(): Readonly<Record<LayerName, boolean>> {
    return this.layers;
  }

  boundingBox(target = new Box3()): Box3 {
    this.group.updateMatrixWorld(true);
    return target.setFromObject(this.group);
  }

  dispose(): void {
    for (const part of this.parts.values()) {
      part.inner.geometry.dispose();
      part.outer.geometry.dispose();
    }
    this.parts.clear();
    this.flatMaterial.dispose();
    this.shadedMaterial.dispose();
  }

  private rebuild(): void {
    for (const part of this.parts.values()) {
      this.group.remove(part.pivot);
      part.inner.geometry.dispose();
      part.outer.geometry.dispose();
    }
    this.parts.clear();

    for (const spec of PARTS) this.buildPart(spec);
    this.applyPose();
  }

  private buildPart(spec: PartSpec): void {
    const [w, h, d] = partSize(spec, this.modelType);
    const pivot = new Group();
    pivot.position.set(partPivotX(spec, this.modelType), spec.pivot[1], spec.pivot[2]);

    const innerGeometry = new BoxGeometry(w, h, d);
    applySkinUVs(innerGeometry, spec.slot[0], spec.slot[1], w, h, d);
    const inner = new Mesh(innerGeometry, this.material);

    const inflate = spec.inflate;
    // Inflated geometry, but UVs keep the base dimensions.
    const outerGeometry = new BoxGeometry(w + inflate * 2, h + inflate * 2, d + inflate * 2);
    applySkinUVs(outerGeometry, spec.overlaySlot[0], spec.overlaySlot[1], w, h, d);
    const outer = new Mesh(outerGeometry, this.material);

    inner.position.set(...spec.offset);
    outer.position.copy(inner.position);
    inner.visible = this.baseVisible;
    outer.visible = this.layers[spec.layer];

    pivot.add(inner, outer);
    this.group.add(pivot);
    this.parts.set(spec.name, { spec, pivot, inner, outer });
  }
}
