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
