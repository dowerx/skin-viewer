import {
  Euler,
  MathUtils,
  OrthographicCamera,
  PerspectiveCamera,
  Quaternion,
  Vector3,
  type Box3,
} from "three";
import { clamp, damp, shortestAngle } from "./tween";

export type Projection = "perspective" | "orthographic";

export const FOV = 45;
const MIN_DISTANCE = 15;
const MAX_DISTANCE = 1200;
const MAX_ELEVATION = MathUtils.degToRad(90);
const DEFAULT_DISTANCE = 55;
const LAMBDA = 16;

interface OrbitState {
  azimuth: number;
  elevation: number;
  distance: number;
}

/**
 * One shared orbit state drives both cameras. The orthographic frustum is derived
 * from `distance`, so switching projection never changes apparent size or framing.
 *
 * Camera orientation is built from a quaternion instead of `lookAt`, so the poles
 * (top/bottom views) are not degenerate.
 */
export class CameraRig {
  readonly perspective: PerspectiveCamera;
  readonly orthographic: OrthographicCamera;
  readonly target = new Vector3(0, 16, 0);

  projection: Projection = "perspective";

  private readonly targetGoal = new Vector3(0, 16, 0);
  private current: OrbitState = {
    azimuth: 0,
    elevation: 0,
    distance: DEFAULT_DISTANCE,
  };
  private goal: OrbitState = {
    azimuth: 0,
    elevation: 0,
    distance: DEFAULT_DISTANCE,
  };

  private width = 1;
  private height = 1;

  private readonly euler = new Euler(0, 0, 0, "YXZ");
  private readonly quat = new Quaternion();
  private readonly offset = new Vector3();

  constructor() {
    this.perspective = new PerspectiveCamera(FOV, 1, 0.1, 5000);
    this.orthographic = new OrthographicCamera(-1, 1, 1, -1, -2000, 2000);
    this.applyToCameras();
    this.updateProjections();
  }

  get camera(): PerspectiveCamera | OrthographicCamera {
    return this.projection === "perspective" ? this.perspective : this.orthographic;
  }

  get aspect(): number {
    return this.width / this.height;
  }

  get distance(): number {
    return this.current.distance;
  }

  get azimuth(): number {
    return this.current.azimuth;
  }

  get elevation(): number {
    return this.current.elevation;
  }

  get goalAzimuth(): number {
    return this.goal.azimuth;
  }

  get goalElevation(): number {
    return this.goal.elevation;
  }

  /** Jumps to a view without animating (used for the initial view). */
  snapView(azimuth: number, elevation: number): void {
    this.goal.azimuth = azimuth;
    this.current.azimuth = azimuth;
    this.goal.elevation = clamp(elevation, -MAX_ELEVATION, MAX_ELEVATION);
    this.current.elevation = this.goal.elevation;
    this.applyToCameras();
    this.updateProjections();
  }

  setViewport(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.updateProjections();
  }

  /** Advances damping. Returns true while the view is still moving. */
  update(dt: number): boolean {
    const k = 1 - Math.exp(-LAMBDA * dt);
    this.current.azimuth += shortestAngle(this.current.azimuth, this.goal.azimuth) * k;
    this.current.elevation = damp(this.current.elevation, this.goal.elevation, LAMBDA, dt);
    this.current.distance = damp(this.current.distance, this.goal.distance, LAMBDA, dt);
    this.target.lerp(this.targetGoal, k);

    const settled =
      Math.abs(shortestAngle(this.current.azimuth, this.goal.azimuth)) < 1e-4 &&
      Math.abs(this.current.elevation - this.goal.elevation) < 1e-4 &&
      Math.abs(this.current.distance - this.goal.distance) < 1e-2 &&
      this.target.distanceToSquared(this.targetGoal) < 1e-6;

    if (settled) {
      this.current.azimuth = this.goal.azimuth;
      this.current.elevation = this.goal.elevation;
      this.current.distance = this.goal.distance;
      this.target.copy(this.targetGoal);
    }

    this.applyToCameras();
    this.updateProjections();
    return !settled;
  }

  /** Animated view change. */
  setView(azimuth: number, elevation: number, distance?: number): void {
    this.goal.azimuth = azimuth;
    this.goal.elevation = clamp(elevation, -MAX_ELEVATION, MAX_ELEVATION);
    if (distance !== undefined) {
      this.goal.distance = clamp(distance, MIN_DISTANCE, MAX_DISTANCE);
    }
  }

  /** Immediate orbit (used while dragging). */
  orbitBy(deltaAzimuth: number, deltaElevation: number): void {
    this.snapGoal();
    const az = this.current.azimuth + deltaAzimuth;
    const el = clamp(this.current.elevation + deltaElevation, -MAX_ELEVATION, MAX_ELEVATION);
    this.current.azimuth = az;
    this.current.elevation = el;
    this.goal.azimuth = az;
    this.goal.elevation = el;
  }

  /** Immediate pan, in screen pixels. */
  panBy(dx: number, dy: number): void {
    this.snapGoal();
    const unitsPerPixel = (2 * this.current.distance * Math.tan((FOV * MathUtils.DEG2RAD) / 2)) / this.height;
    const right = this.axis(1, 0, 0);
    const up = this.axis(0, 1, 0);
    this.target.addScaledVector(right, -dx * unitsPerPixel);
    this.target.addScaledVector(up, dy * unitsPerPixel);
    this.targetGoal.copy(this.target);
  }

  /** Immediate zoom around a point given in NDC (-1..1). */
  zoomAt(factor: number, ndcX = 0, ndcY = 0): void {
    this.snapGoal();
    const previous = this.current.distance;
    const next = clamp(previous * factor, MIN_DISTANCE, MAX_DISTANCE);
    if (next === previous) return;

    const pivot = this.pointUnderCursor(ndcX, ndcY);
    const ratio = next / previous;
    this.target.sub(pivot).multiplyScalar(ratio).add(pivot);
    this.targetGoal.copy(this.target);
    this.current.distance = next;
    this.goal.distance = next;
  }

  zoomBy(factor: number): void {
    this.zoomAt(factor);
  }

  /** Fits the box into the view, keeping the current orientation. */
  frame(box: Box3, immediate = false): void {
    const center = box.getCenter(new Vector3());
    const radius = Math.max(1e-3, box.getSize(new Vector3()).length() / 2);
    const vfov = FOV * MathUtils.DEG2RAD;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * this.aspect);
    const distance = (radius / Math.sin(Math.min(vfov, hfov) / 2)) * 1.05;
    this.targetGoal.copy(center);
    this.goal.distance = clamp(distance, MIN_DISTANCE, MAX_DISTANCE);
    if (immediate) {
      this.target.copy(center);
      this.current.distance = this.goal.distance;
      this.applyToCameras();
      this.updateProjections();
    }
  }

  setProjection(projection: Projection): void {
    this.projection = projection;
    this.updateProjections();
  }

  toggleProjection(): void {
    this.setProjection(this.projection === "perspective" ? "orthographic" : "perspective");
  }

  private snapGoal(): void {
    this.goal.azimuth = this.current.azimuth;
    this.goal.elevation = this.current.elevation;
    this.goal.distance = this.current.distance;
    this.targetGoal.copy(this.target);
  }

  private axis(x: number, y: number, z: number): Vector3 {
    return new Vector3(x, y, z).applyQuaternion(this.quat);
  }

  /** World point under the cursor on the plane through the target. */
  private pointUnderCursor(ndcX: number, ndcY: number): Vector3 {
    const normal = this.axis(0, 0, 1);
    if (this.projection === "orthographic") {
      const halfHeight = this.current.distance * Math.tan((FOV * MathUtils.DEG2RAD) / 2);
      return new Vector3()
        .copy(this.target)
        .addScaledVector(this.axis(1, 0, 0), ndcX * halfHeight * this.aspect)
        .addScaledVector(this.axis(0, 1, 0), ndcY * halfHeight);
    }

    const cam = this.perspective;
    const point = new Vector3(ndcX, ndcY, 0.5).unproject(cam);
    const ray = point.sub(cam.position).normalize();
    const denominator = ray.dot(normal);
    if (Math.abs(denominator) < 1e-6) return this.target.clone();
    const t = (this.target.dot(normal) - cam.position.dot(normal)) / denominator;
    return cam.position.clone().addScaledVector(ray, t);
  }

  private applyToCameras(): void {
    this.euler.set(-this.current.elevation, this.current.azimuth, 0, "YXZ");
    this.quat.setFromEuler(this.euler);
    this.offset.set(0, 0, this.current.distance).applyQuaternion(this.quat);

    for (const cam of [this.perspective, this.orthographic]) {
      cam.position.copy(this.target).add(this.offset);
      cam.quaternion.copy(this.quat);
      cam.updateMatrixWorld();
    }
  }

  private updateProjections(): void {
    this.perspective.aspect = this.aspect;
    this.perspective.updateProjectionMatrix();

    const halfHeight = this.current.distance * Math.tan((FOV * MathUtils.DEG2RAD) / 2);
    const halfWidth = halfHeight * this.aspect;
    this.orthographic.left = -halfWidth;
    this.orthographic.right = halfWidth;
    this.orthographic.top = halfHeight;
    this.orthographic.bottom = -halfHeight;
    this.orthographic.updateProjectionMatrix();
  }
}
