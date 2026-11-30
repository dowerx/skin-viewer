import {
  Box3,
  BoxGeometry,
  FrontSide,
  Quaternion,
  Vector3,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NearestFilter,
  SRGBColorSpace,
  TextureLoader,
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
import {
  createDragonHeadGeometry,
  DRAGON_HEAD_LAYER_SCALE,
  DRAGON_HEAD_PIVOT_Y,
  DRAGON_HEAD_SCALE,
} from "./dragonHead";

export type Shading = "flat" | "shaded";
export type AnimationName = "idle" | "sneak" | "swim" | "run" | "punch";
export type ArmorSlot = "helmet" | "chestplate" | "leggings" | "boots";
export type ArmorType =
  | "none"
  | "leather"
  | "iron"
  | "gold"
  | "diamond"
  | "netherite"
  | "chainmail"
  | "pumpkin"
  | "dragon";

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

  private readonly onDirty?: () => void;
  private readonly textureCache = new Map<string, Texture>();
  private readonly parts = new Map<PartName, PartObjects>();
  private readonly flatMaterial: MeshBasicMaterial;
  private readonly shadedMaterial: MeshLambertMaterial;
  private material: Material;

  private modelType: ModelType = "classic";
  private animation: AnimationName = "idle";
  private animationTime = 0;
  private swimLocked = false;
  private armor: Record<ArmorSlot, ArmorType> = {
    helmet: "none",
    chestplate: "none",
    leggings: "none",
    boots: "none",
  };
  private leatherColor = "#a06540";
  private armorMeshes: Mesh[] = [];
  private readonly layers: Record<LayerName, boolean> = {
    hat: true,
    jacket: true,
    rightSleeve: true,
    leftSleeve: true,
    rightPant: true,
    leftPant: true,
  };
  private baseVisible = true;

  constructor(onDirty?: () => void) {
    this.onDirty = onDirty;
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
    this.swimLocked = false;
    this.applyPose();
  }

  getAnimation(): AnimationName {
    return this.animation;
  }

  setArmor(slot: ArmorSlot, type: ArmorType): void {
    this.armor[slot] = type;
    this.buildArmor();
  }

  getArmor(slot: ArmorSlot): ArmorType {
    return this.armor[slot];
  }

  setLeatherColor(color: string): void {
    this.leatherColor = color;
    this.buildArmor();
  }

  getLeatherColor(): string {
    return this.leatherColor;
  }

  private armorTextureUrl(type: ArmorType, layer: 1 | 2): string | null {
    if (type === "none" || type === "dragon") return null;
    return `/armor/${type}_layer_${layer}.png`;
  }

  private armorColor(type: ArmorType): string {
    if (type === "leather") return this.leatherColor;
    switch (type) {
      case "iron":
        return "#d8d8d8";
      case "gold":
        return "#faee4d";
      case "diamond":
        return "#6eecd2";
      case "netherite":
        return "#443a3b";
      case "chainmail":
        return "#9a9a9a";
      case "pumpkin":
        // The texture carries the pumpkin's colours; keep the tint neutral.
        return "#ffffff";
      case "dragon":
        return "#2b1a3a";
      default:
        return "#ffffff";
    }
  }

  private textureFor(url: string): Texture {
    let texture = this.textureCache.get(url);
    if (!texture) {
      texture = new TextureLoader().load(url, () => this.onDirty?.());
      texture.magFilter = NearestFilter;
      texture.minFilter = NearestFilter;
      texture.generateMipmaps = false;
      texture.colorSpace = SRGBColorSpace;
      this.textureCache.set(url, texture);
    }
    return texture;
  }

  private buildArmor(): void {
    // Remove previous armor meshes.
    for (const mesh of this.armorMeshes) {
      mesh.parent?.remove(mesh);
      mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
      else mesh.material.dispose();
    }
    this.armorMeshes = [];

    const make = (
      parent: any,
      geo: BoxGeometry,
      offset: [number, number, number],
      type: ArmorType,
      layer: 1 | 2,
      uv: { u: number; v: number; w: number; h: number; d: number },
      mirror = false,
    ) => {
      const color = this.armorColor(type);
      const mat = new MeshBasicMaterial({ color, alphaTest: 0.1, side: FrontSide });
      const mesh = new Mesh(geo, mat);
      applySkinUVs(mesh.geometry, uv.u, uv.v, uv.w, uv.h, uv.d, 64, 32, mirror);
      mesh.position.set(...offset);
      parent.add(mesh);
      this.armorMeshes.push(mesh);

      const url = this.armorTextureUrl(type, layer);
      if (url) {
        mat.map = this.textureFor(url);
        mat.needsUpdate = true;
      }
    };

    const inflate = (w: number, h: number, d: number, pad: number) => new BoxGeometry(w + pad * 2, h + pad * 2, d + pad * 2);

    // Helmet
    if (this.armor.helmet !== "none") {
      const type = this.armor.helmet;
      const part = this.parts.get("head")!;
      if (type === "dragon") {
        this.buildDragonHead(part.pivot);
      } else {
        const [w, h, d] = [8, 8, 8];
        const pad = 0.5;
        make(part.pivot, inflate(w, h, d, pad), [0, 4, 0], type, 1, { u: 0, v: 0, w, h, d });
      }
    }

    // Chestplate
    if (this.armor.chestplate !== "none") {
      const type = this.armor.chestplate;
      const pad = 0.25;
      // body
      const body = this.parts.get("body")!;
      make(body.pivot, inflate(8, 14, 4, pad), [0, -7, 0], type, 1, { u: 16, v: 16, w: 8, h: 12, d: 4 });
      // arms
      for (const name of ["rightArm", "leftArm"] as const) {
        const part = this.parts.get(name)!;
        const spec = part.spec;
        const [w, , d] = partSize(spec, this.modelType); // height 12
        const mirror = name === "leftArm";
        const slotU = mirror ? 40 : spec.slot[0];
        const slotV = mirror ? 16 : spec.slot[1];
        make(part.pivot, inflate(w, 13, d, pad), [0, -6.5, 0], type, 1, { u: slotU, v: slotV, w: 4, h: 12, d: 4 }, mirror);
      }
    }

    // Leggings
    if (this.armor.leggings !== "none") {
      const type = this.armor.leggings;
      const pad = 0.25;
      for (const name of ["rightLeg", "leftLeg"] as const) {
        const part = this.parts.get(name)!;
        const spec = part.spec;
        const [w, , d] = partSize(spec, this.modelType);
        const mirror = name === "leftLeg";
        make(part.pivot, inflate(w, 12, d, pad), [0, -6, 0], type, 2, { u: 0, v: 16, w: 4, h: 12, d: 4 }, mirror);
      }
    }

    // Boots
    if (this.armor.boots !== "none") {
      const type = this.armor.boots;
      const pad = 0.25;
      for (const name of ["rightLeg", "leftLeg"] as const) {
        const part = this.parts.get(name)!;
        const spec = part.spec;
        const [w, , d] = partSize(spec, this.modelType);
        const geo = inflate(w, 8, d, pad);
        const mirror = name === "leftLeg";
        make(part.pivot, geo, [0, -8, 0], type, 1, { u: 0, v: 16, w: 4, h: 12, d: 4 }, mirror);
      }
    }
  }

  private buildDragonHead(parent: Group): void {
    const material = new MeshBasicMaterial({ color: 0xffffff, alphaTest: 0.1, side: FrontSide });
    material.map = this.textureFor("/armor/dragon.png");

    const mesh = new Mesh(createDragonHeadGeometry(), material);
    mesh.position.set(0, DRAGON_HEAD_PIVOT_Y, 0);
    mesh.scale.setScalar(DRAGON_HEAD_SCALE * DRAGON_HEAD_LAYER_SCALE);
    parent.add(mesh);
    this.armorMeshes.push(mesh);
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
      part.pivot.quaternion.identity();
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
        // Minecraft HumanoidModel crouch pose.
        const body = this.parts.get("body")!;
        body.pivot.rotation.x = 0.5;
        const ra = this.parts.get("rightArm")!;
        const la = this.parts.get("leftArm")!;
        ra.pivot.rotation.x += 0.4;
        la.pivot.rotation.x += 0.4;
        const rl = this.parts.get("rightLeg")!;
        const ll = this.parts.get("leftLeg")!;
        rl.pivot.position.z -= 4.0;
        ll.pivot.position.z -= 4.0;
        const head = this.parts.get("head")!;
        head.pivot.position.y = 24 - 4.2;
        body.pivot.position.y = 24 - 3.2;
        ra.pivot.position.y = 24 - 3.2;
        la.pivot.position.y = 24 - 3.2;
        break;
      }
      case "swim": {
        const player = this.group;
        const head = this.parts.get("head")!;
        const la = this.parts.get("leftArm")!;
        const ra = this.parts.get("rightArm")!;
        const rl = this.parts.get("rightLeg")!;
        const ll = this.parts.get("leftLeg")!;

        if (this.animationTime === 0) this.swimLocked = false;

        const period = 1.3;
        const tt = this.animationTime % period;
        const phase = tt / period;
        const times = [0, 0.7 / period, 1.1 / period, 1.0];
        const leftEulerDeg = [
          { z: 180, y: 180, x: 0 },
          { z: 287.2, y: 180, x: 0 },
          { z: 180, y: 180, x: 90 },
          { z: 180, y: 180, x: 0 },
        ];
        const rightEulerDeg = [
          { z: -180, y: 180, x: 0 },
          { z: -287.2, y: 180, x: 0 },
          { z: -180, y: 180, x: 90 },
          { z: -180, y: 180, x: 0 },
        ];
        const toRad = Math.PI / 180;
        const eulerToQuat = (z: number, y: number, x: number) => {
          const qz = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), z);
          const qy = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), y);
          const qx = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), x);
          return qx.multiply(qy).multiply(qz);
        };
        const leftQuats = leftEulerDeg.map((e) => eulerToQuat(e.z * toRad, e.y * toRad, e.x * toRad));
        const rightQuats = rightEulerDeg.map((e) => eulerToQuat(e.z * toRad, e.y * toRad, e.x * toRad));

        const findSegment = (ph: number) => {
          for (let i = 0; i < times.length - 1; i++) {
            if (ph >= times[i] && ph <= times[i + 1]) return { i, t0: times[i], t1: times[i + 1] };
          }
          return { i: times.length - 2, t0: times[times.length - 2], t1: times[times.length - 1] };
        };
        const seg = findSegment(phase);
        const p = (phase - seg.t0) / (seg.t1 - seg.t0);
        const i = seg.i;

        if (!this.swimLocked) {
          const k = 1.3;
          if (i === 0 && p * k < 1) {
            player.position.y = -5 * p * k;
            player.rotation.x = (1.3 * p * Math.PI) / 2;
            head.pivot.rotation.x = (-Math.PI / 4) * p * k;
          } else {
            this.swimLocked = true;
          }
        }
        if (this.swimLocked) {
          player.position.y = -5 * 1.3;
          player.rotation.x = (1.3 * Math.PI) / 2;
          head.pivot.rotation.x = -Math.PI / 4;
        }

        const qLeft = new Quaternion().copy(leftQuats[i]).slerp(leftQuats[i + 1], p);
        const qRight = new Quaternion().copy(rightQuats[i]).slerp(rightQuats[i + 1], p);
        la.pivot.quaternion.copy(qLeft);
        ra.pivot.quaternion.copy(qRight);

        const legFreq = 390 * toRad;
        const legAmp = 17.2 * toRad;
        const leftLegX = legAmp * Math.cos(this.animationTime * legFreq + Math.PI);
        const rightLegX = legAmp * Math.cos(this.animationTime * legFreq);
        ll.pivot.rotation.x = leftLegX;
        ll.pivot.rotation.y = -0.1 * toRad;
        ll.pivot.rotation.z = -0.1 * toRad;
        rl.pivot.rotation.x = rightLegX;
        rl.pivot.rotation.y = 0.1 * toRad;
        rl.pivot.rotation.z = 0.1 * toRad;
        break;
      }
      case "run": {
        const player = this.group;
        const t2 = t * 15 + Math.PI / 2;
        player.position.y = Math.cos(t2 * 2);
        player.position.x = Math.cos(t2) * 0.15;
        player.rotation.z = Math.cos(t2 + Math.PI) * 0.01;
        const rl = this.parts.get("rightLeg")!;
        const ll = this.parts.get("leftLeg")!;
        const ra = this.parts.get("rightArm")!;
        const la = this.parts.get("leftArm")!;
        rl.pivot.rotation.x = Math.cos(t2) * 1.3;
        ll.pivot.rotation.x = Math.cos(t2 + Math.PI) * 1.3;
        ra.pivot.rotation.x = Math.cos(t2 + Math.PI) * 1.5;
        la.pivot.rotation.x = Math.cos(t2) * 1.5;
        const basicArmRotationZ = Math.PI * 0.1;
        ra.pivot.rotation.z = Math.cos(t2 + Math.PI) * 0.1 - basicArmRotationZ;
        la.pivot.rotation.z = Math.cos(t2) * 0.1 + basicArmRotationZ;
        break;
      }
      case "punch": {
        const t2 = t * 18;
        const ra = this.parts.get("rightArm")!;
        const la = this.parts.get("leftArm")!;
        const body = this.parts.get("body")!;
        const head = this.parts.get("head")!;
        ra.pivot.rotation.x = -0.4537860552 * 2 + 2 * Math.sin(t2 + Math.PI) * 0.3;
        const basicArmRotationZ = 0.01 * Math.PI + 0.06;
        ra.pivot.rotation.z = -Math.cos(t2) * 0.403 + basicArmRotationZ;
        body.pivot.rotation.y = -Math.cos(t2) * 0.06;
        la.pivot.rotation.x = Math.sin(t2 + Math.PI) * 0.077;
        la.pivot.rotation.z = -Math.cos(t2) * 0.015 + 0.13 - 0.05;
        const baseLeftX = partPivotX(this.parts.get("leftArm")!.spec, this.modelType);
        la.pivot.position.z = Math.cos(t2) * 0.3;
        la.pivot.position.x = baseLeftX - Math.cos(t2) * 0.05;
        head.pivot.rotation.y = -Math.cos(t2) * 0.03;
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
    for (const mesh of this.armorMeshes) {
      mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
      else mesh.material.dispose();
    }
    this.armorMeshes = [];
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
    this.buildArmor();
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
