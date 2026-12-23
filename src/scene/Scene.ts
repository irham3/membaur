import gsap from "gsap";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Flow } from "../lib/sqd.ts";
import { GROUND_FRAGMENT, GROUND_VERTEX, PRINT_FRAGMENT, PRINT_VERTEX, SKY_FRAGMENT, SKY_VERTEX } from "./glsl.ts";
import { MAX, MIN, POLES, share } from "./scale.ts";

const SUN = new THREE.Vector3(0.4, 0.36, -0.9).normalize();
const CABIN = { x: 5, z: -19 };
const NEAR = 5.4;
const STEP = 0.92;
const BOOT = new THREE.Color().setStyle("#d63a16", THREE.LinearSRGBColorSpace);

type Point = { x: number; z: number };
type Print = Point & { heading: number; order: number; size: number; fresh: number; foot: number; amount: number };

const drift = (x: number, z: number) => 0.34 * Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.09) + 0.16 * Math.sin(x * 0.23 + z * 0.17);
const random = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};
/** Boot size grows with the amount, so equal amounts leave equal prints. */
const bootSize = (amount: number) => 0.15 + 0.24 * share(amount);

function walk(path: (s: number) => Point, length: number, look: { size: number; fresh: number; amount: number }): Print[] {
  const phase = random(look.amount * 91.7 + look.fresh * 53.3);
  const count = Math.max(2, Math.round(length / (STEP * (0.86 + 0.3 * phase))));
  return Array.from({ length: count }, (_, i) => {
    const s = Math.min(1, (i + (i > 0 ? phase - 0.5 : 0) * 0.98) / (count - 1));
    const here = path(s);
    const ahead = path(s + 0.01);
    const heading = Math.atan2(ahead.x - here.x, ahead.z - here.z);
    const foot = i % 2 ? 1 : -1;
    const gap = look.size * 0.6 * foot;
    return { x: here.x + Math.cos(heading) * gap, z: here.z - Math.sin(heading) * gap, heading, order: s, foot, ...look };
  });
}

/** A smooth path through the points. Past the end it keeps the last heading. */
function curve(points: Point[]) {
  const line = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p.x, 0, p.z)));
  return (s: number): Point => {
    const p = line.getPoint(Math.min(1, s));
    const back = line.getPoint(Math.max(0, Math.min(1, s) - 0.01));
    return s > 1 ? { x: p.x + (p.x - back.x), z: p.z + (p.z - back.z) } : { x: p.x, z: p.z };
  };
}

class Tracks {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly place: THREE.InstancedBufferAttribute;
  private readonly look: THREE.InstancedBufferAttribute;
  readonly uniforms;

  constructor(capacity: number, shared: Record<string, THREE.IUniform>, tinted: boolean, order: number) {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    geometry.setAttribute("aPlace", this.place);
    geometry.setAttribute("aLook", this.look);
    geometry.instanceCount = 0;
    this.uniforms = {
      ...shared,
      uProgress: { value: 1 },
      uVisible: { value: 1 },
      uLift: { value: 0 },
      uTinted: { value: tinted ? 1 : 0 },
      uTint: { value: BOOT },
      uPicked: { value: new THREE.Vector4() },
    };
    const material = new THREE.ShaderMaterial({
      vertexShader: PRINT_VERTEX, fragmentShader: PRINT_FRAGMENT, uniforms: this.uniforms,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
  }

  set(prints: Print[]) {
    prints.forEach((p, i) => {
      this.place.setXYZW(i, p.x, p.z, p.heading, p.order);
      this.look.setXYZW(i, p.size, p.fresh, p.foot, p.amount);
    });
    this.mesh.geometry.instanceCount = prints.length;
    this.place.needsUpdate = true;
    this.look.needsUpdate = true;
  }
}

export type View = { x: number; y: number; z: number; tx: number; ty: number; tz: number; fov: number; ox: number; oy: number };
export type ViewName = "field" | "cabin" | "reader" | "plan" | "end";

export class Scene {
  readonly state = { field: 1, pair: 0, plain: 0, link: 0, roof: 0, snowfall: 0.3 };
  readonly view: View;
  readonly reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(36, 1, 0.1, 400);
  private readonly shared = { uSun: { value: SUN }, uTime: { value: 0 } };
  private readonly fan = new Tracks(16000, this.shared, false, 2);
  private readonly yours = new Tracks(800, this.shared, true, 4);
  private readonly deposit = new Tracks(60, this.shared, true, 4);
  private readonly arriving = new Tracks(60, this.shared, true, 4);
  private readonly leaving = new Tracks(60, this.shared, true, 4);
  private readonly direct = new Tracks(80, this.shared, true, 4);
  private readonly inside = new Tracks(30, this.shared, true, 5);
  private readonly roof = new THREE.Group();
  private readonly roofShadow = new THREE.Group();
  private readonly flakes = { uAmount: { value: 0.3 }, uScale: { value: 1 } };
  private readonly smoke = { uScale: { value: 1 }, uOn: { value: 1 } };
  private readonly mailbox = new THREE.Group();
  private readonly anchors = new Map<HTMLElement, () => THREE.Vector3>();
  private readonly listeners = new Set<() => void>();
  private laneWidth = 20;
  private laneCentre = 0;
  private boots = 1;
  private flows: Flow[] = [];
  private span: [number, number] = [0, 1];
  private amounts: number[] = [];
  private width = 1;
  private height = 1;

  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: "high-performance" });
    this.scene.fog = new THREE.Fog(new THREE.Color("#dcdcec"), 34, 120);
    this.scene.add(new THREE.HemisphereLight("#e6f0ff", "#b4c6ea", 2.9));
    const sun = new THREE.DirectionalLight("#ffd9ae", 2.6);
    sun.position.copy(SUN);
    this.scene.add(sun);
    this.addFlakes();
    this.addSmoke();
    this.addGround();
    this.addCabin();
    this.addTrees();
    this.addStakes();
    this.addMailbox();
    for (const tracks of [this.fan, this.yours, this.deposit, this.arriving, this.leaving, this.direct, this.inside]) this.scene.add(tracks.mesh);
    this.inside.uniforms.uLift.value = 0.32;
    this.measure();
    this.view = this.target("field");
  }

  // ---------- world ----------

  private addGround() {
    const geometry = new THREE.PlaneGeometry(260, 190, 260, 190).rotateX(-Math.PI / 2).translate(0, 0, -60);
    const ground = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ vertexShader: GROUND_VERTEX, fragmentShader: GROUND_FRAGMENT, uniforms: this.shared }));
    ground.frustumCulled = false;
    this.scene.add(ground);
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(10, 32, 24),
      new THREE.ShaderMaterial({ vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, uniforms: this.shared, side: THREE.BackSide, depthWrite: false }),
    );
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    this.scene.add(sky);
    [
      { z: -190, height: 30, colour: "#c9d3ea", seed: 3 },
      { z: -155, height: 17, colour: "#aebfdf", seed: 11 },
    ].forEach(({ z, height, colour, seed }) => {
      const shape = new THREE.Shape();
      shape.moveTo(-190, -8);
      for (let x = -190; x <= 190; x += 3) {
        const ridge = Math.abs(Math.sin(x * 0.021 + seed)) * 0.55 + Math.abs(Math.sin(x * 0.057 + seed * 2)) * 0.27 + random(x + seed) * 0.08;
        shape.lineTo(x, ridge * height);
      }
      shape.lineTo(190, -8);
      const range = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: colour, fog: false }));
      range.position.z = z;
      this.scene.add(range);
    });
  }

  private castShadow(object: THREE.Object3D, into: THREE.Object3D = this.scene) {
    object.updateMatrixWorld(true);
    const { x, y, z } = SUN;
    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const at = new THREE.Vector3().setFromMatrixPosition(child.matrixWorld);
      const floor = drift(at.x, at.z) + 0.03;
      const flat = new THREE.Matrix4().set(1, -x / y, 0, (x / y) * floor, 0, 0, 0, floor, 0, -z / y, 1, (z / y) * floor, 0, 0, 0, 1);
      const material = new THREE.MeshBasicMaterial({
        color: "#5f7fbd", transparent: true, opacity: 0.36, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40,
        stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: 0, stencilZPass: THREE.IncrementStencilOp,
      });
      let shadow: THREE.Mesh;
      if (child instanceof THREE.InstancedMesh) {
        const copy = new THREE.InstancedMesh(child.geometry, material, child.count);
        const matrix = new THREE.Matrix4();
        for (let i = 0; i < child.count; i++) {
          child.getMatrixAt(i, matrix);
          const base = matrix.elements[13] ?? 0;
          const local = flat.clone();
          local.elements[12] = (x / y) * base;
          local.elements[13] = base + 0.03;
          local.elements[14] = (z / y) * base;
          copy.setMatrixAt(i, local.multiply(matrix));
        }
        shadow = copy;
      } else {
        shadow = new THREE.Mesh(child.geometry, material);
        shadow.matrixAutoUpdate = false;
        shadow.matrix.multiplyMatrices(flat, child.matrixWorld);
      }
      shadow.frustumCulled = false;
      shadow.renderOrder = 3;
      into.add(shadow);
    });
  }

  private addCabin() {
    const wood = (colour: string) => new THREE.MeshLambertMaterial({ color: colour });
    const cabin = new THREE.Group();
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, colour: string, parent: THREE.Object3D = cabin) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wood(colour));
      mesh.position.set(x, y, z);
      parent.add(mesh);
      return mesh;
    };
    const W = 5.4, D = 4.2, H = 2.3, T = 0.24;
    // Logs, front wall with a door opening at the centre right, left wall with a door opening.
    const rows = 7, log = H / rows;
    for (let i = 0; i < rows; i++) {
      const y = log * (i + 0.5), tone = i % 2 ? "#8a4a2f" : "#7c4029", door = i < 6;
      box(W, log * 0.94, T, 0, y, -D / 2, tone);
      box(T, log * 0.94, D, W / 2, y, 0, tone);
      if (door) {
        box(3.1, log * 0.94, T, -W / 2 + 1.55, y, D / 2, tone);
        box(W - 3.1 - 1.1, log * 0.94, T, W / 2 - (W - 4.2) / 2, y, D / 2, tone);
        box(T, log * 0.94, 1.5, -W / 2, y, -D / 2 + 0.75, tone);
        box(T, log * 0.94, D - 2.6, -W / 2, y, D / 2 - (D - 2.6) / 2, tone);
      } else {
        box(W, log * 0.94, T, 0, y, D / 2, tone);
        box(T, log * 0.94, D, -W / 2, y, 0, tone);
      }
    }
    box(W - 0.2, 0.1, D - 0.2, 0, 0.12, 0, "#d7a878");
    for (let i = 0; i < 8; i++) box(0.03, 0.02, D - 0.3, -W / 2 + 0.6 + i * 0.6, 0.175, 0, "#b98558");
    box(0.9, 0.55, 0.55, -1.7, 0.45, -1.4, "#4f3a33");
    const glow = new THREE.Mesh(new THREE.BoxGeometry(1, 0.8, 0.06), new THREE.MeshBasicMaterial({ color: "#ffcf73", fog: false }));
    glow.position.set(-1.25, 1.35, D / 2 + 0.13);
    cabin.add(glow);
    box(0.06, 0.8, 0.08, -1.25, 1.35, D / 2 + 0.15, "#f3e6d4");
    box(1, 0.06, 0.08, -1.25, 1.35, D / 2 + 0.15, "#f3e6d4");
    for (const side of [-1, 1]) box(0.1, 0.96, 0.1, -1.25 + side * 0.53, 1.35, D / 2 + 0.14, "#f3e6d4");

    const pitch = 0.62, run = D / 2 + 0.55, length = run / Math.cos(pitch);
    for (const side of [-1, 1]) {
      const slab = box(W + 1, 0.14, length, 0, H + (run * Math.tan(pitch)) / 2 - 0.32, (side * run) / 2, "#5b3324", this.roof);
      slab.rotation.x = side * pitch;
      const snow = box(W + 1.12, 0.34, length + 0.08, 0, H + (run * Math.tan(pitch)) / 2 - 0.1, (side * run) / 2, "#f4f7ff", this.roof);
      snow.rotation.x = side * pitch;
    }
    const gable = new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(0, (D / 2) * Math.tan(pitch))]);
    for (const x of [-W / 2, W / 2]) {
      const end = new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: 0.14, bevelEnabled: false }), wood("#7c4029"));
      end.rotation.y = Math.PI / 2;
      end.position.set(x - 0.07, H, 0);
      this.roof.add(end);
    }
    box(0.62, 1.5, 0.62, 1.7, H + 1.35, -0.5, "#8d8f9c", this.roof);
    box(0.76, 0.18, 0.76, 1.7, H + 2.15, -0.5, "#f4f7ff", this.roof);

    const base = drift(CABIN.x, CABIN.z) - 0.02;
    cabin.position.set(CABIN.x, base, CABIN.z);
    this.roof.position.copy(cabin.position);
    this.scene.add(cabin, this.roof, this.roofShadow);
    this.castShadow(cabin);
    this.castShadow(this.roof, this.roofShadow);
  }

  private addTrees() {
    const layers = [0, 1, 2, 3, 4].map((i) => {
      const cone = new THREE.ConeGeometry(1.25 - i * 0.22, 1.5, 9, 3, true);
      cone.translate(0, 1.15 + i * 0.86, 0);
      const position = cone.getAttribute("position");
      const colour = new Float32Array(position.count * 3);
      for (let v = 0; v < position.count; v++) {
        const height = (position.getY(v) - (0.4 + i * 0.86)) / 1.5;
        const jag = 1 + (random(v * 3.1 + i) - 0.5) * 0.3 * (1 - height);
        position.setXYZ(v, position.getX(v) * jag, position.getY(v) - (1 - height) * random(v + i * 9) * 0.22, position.getZ(v) * jag);
        const c = new THREE.Color("#1f4350").lerp(new THREE.Color("#f2f6ff"), THREE.MathUtils.smoothstep(height + random(v * 7) * 0.25, 0.45, 0.85));
        c.toArray(colour, v * 3);
      }
      cone.setAttribute("color", new THREE.BufferAttribute(colour, 3));
      return cone;
    });
    const trunk = new THREE.CylinderGeometry(0.13, 0.17, 0.9, 6, 1).translate(0, 0.3, 0);
    trunk.setAttribute("color", new THREE.BufferAttribute(new Float32Array(trunk.getAttribute("position").count * 3).fill(0.12), 3));
    const geometry = mergeGeometries([...layers, trunk]);
    geometry.computeVertexNormals();
    const spots: [number, number, number][] = [];
    for (let i = 0; i < 230; i++) {
      const back = i < 170;
      const x = back ? (random(i) - 0.5) * 150 : (random(i) > 0.5 ? 1 : -1) * (24 + random(i + 5) * 22);
      const z = back ? -33 - random(i + 60) * 38 : -30 + random(i + 60) * 26;
      if (Math.abs(x - CABIN.x) < 6 && z > -36) continue;
      // The left of the sky stays open for the headline.
      if (x < CABIN.x - 7) continue;
      spots.push([x, z, 0.85 + random(i + 90) * 0.95]);
    }
    // A few trees keep the cabin company.
    spots.push([CABIN.x + 5.6, CABIN.z - 3.6, 1.25], [CABIN.x + 7.7, CABIN.z - 1.4, 0.9], [CABIN.x - 5.4, CABIN.z - 5.4, 1.4], [CABIN.x + 3.4, CABIN.z - 7, 1.55]);
    const trees = new THREE.InstancedMesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), spots.length);
    const matrix = new THREE.Matrix4();
    spots.forEach(([x, z, scale], i) => {
      matrix.compose(new THREE.Vector3(x, drift(x, z) - 0.1, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), i), new THREE.Vector3(scale, scale * (0.95 + random(i) * 0.3), scale));
      trees.setMatrixAt(i, matrix);
    });
    trees.frustumCulled = false;
    this.scene.add(trees);
    this.castShadow(trees);
  }

  private readonly stakes = new THREE.Group();
  private readonly stakeShadows = new THREE.Group();

  private addStakes() {
    for (let i = 0; i < POLES.length; i++) {
      const stake = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.5, 8), new THREE.MeshLambertMaterial({ color: "#c98b52" }));
      pole.position.y = 0.6;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.26, 8), new THREE.MeshLambertMaterial({ color: "#1d4f8f" }));
      top.position.y = 1.2;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshLambertMaterial({ color: "#f8faff" }));
      cap.position.y = 1.37;
      stake.add(pole, top, cap);
      this.stakes.add(stake);
    }
    this.scene.add(this.stakes, this.stakeShadows);
  }

  private placeStakes() {
    this.stakeShadows.clear();
    this.stakes.children.forEach((stake, i) => {
      const x = this.lane(MIN * 10 ** i);
      stake.position.set(x, drift(x, NEAR), NEAR + 0.2);
      this.castShadow(stake, this.stakeShadows);
    });
  }

  private addMailbox() {
    const box = new THREE.Group();
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.3, 0.16), new THREE.MeshLambertMaterial({ color: "#8a5a38" }));
    post.position.y = 0.6;
    const profile = new THREE.Shape();
    profile.moveTo(-0.34, 0).lineTo(0.34, 0).lineTo(0.34, 0.38).absarc(0, 0.38, 0.34, 0, Math.PI, false).lineTo(-0.34, 0);
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(profile, { depth: 1, bevelEnabled: false }), new THREE.MeshLambertMaterial({ color: "#2b62a8" }));
    body.position.set(0, 1.2, -0.5);
    const snow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#f8faff" }));
    snow.scale.set(0.62, 0.3, 1.02);
    snow.position.y = 1.86;
    box.add(post, body, snow);
    const { x, z } = MAILBOX;
    box.position.set(x + 0.4, drift(x, z), z + 1);
    box.rotation.y = 0.5;
    this.mailbox.add(box);
    this.castShadow(box, this.mailbox);
    this.scene.add(this.mailbox);
  }

  private addFlakes() {
    const count = 900;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => random(i + 0.5)), 3));
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { ...this.shared, ...this.flakes },
      vertexShader: /* glsl */ `
        uniform float uTime, uAmount, uScale; varying float vA;
        void main() {
          vec3 r = position;
          vec3 box = vec3(30., 14., 30.);
          vec3 p = r * box + vec3(sin(uTime * .5 + r.x * 40.) * .7 + uTime * .35, -uTime * (.7 + r.x * .7), 0.);
          p = mod(p - cameraPosition + box * .5, box) - box * .5 + cameraPosition;
          vec4 v = viewMatrix * vec4(p, 1.);
          vA = step(r.z * r.x, uAmount * uAmount) * smoothstep(1.5, 4., -v.z);
          gl_Position = projectionMatrix * v;
          gl_PointSize = uScale * (28. + 34. * r.y) / -v.z;
        }`,
      fragmentShader: /* glsl */ `varying float vA; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(1., .995, .98, vA * smoothstep(.5, .2, d) * .9); }`,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 9;
    this.scene.add(points);
  }

  private addSmoke() {
    const puffs = 14;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(Float32Array.from({ length: puffs * 3 }, (_, i) => (i % 3 ? random(i) : i / 3 / puffs)), 3));
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { ...this.shared, ...this.smoke, uFrom: { value: new THREE.Vector3(CABIN.x + 1.7, drift(CABIN.x, CABIN.z) + 4.7, CABIN.z - 0.5) } },
      vertexShader: /* glsl */ `
        uniform float uTime, uScale; uniform vec3 uFrom; varying float vT;
        void main() {
          vT = fract(position.x + uTime * .05);
          vec3 p = uFrom + vec3(-vT * vT * 5. + sin(vT * 9. + position.y * 6.) * .25 * vT, vT * 6., 0.);
          vec4 v = viewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * v; gl_PointSize = uScale * (520. + 2300. * vT) / -v.z;
        }`,
      fragmentShader: /* glsl */ `uniform float uOn; varying float vT; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(mix(vec3(.80,.82,.92), vec3(1.,.95,.9), vT), uOn * .34 * smoothstep(.5, .05, d) * smoothstep(0., .1, vT) * (1. - vT)); }`,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 8;
    this.scene.add(points);
  }

  // ---------- data ----------

  private lane(amount: number) {
    return this.laneCentre + (share(amount) - 0.5) * this.laneWidth;
  }

  private lanePath(amount: number, seed: number, end: number) {
    const from = { x: CABIN.x + 0.95 + (random(seed) - 0.5) * 1.1, z: CABIN.z + 2.6 };
    const to = this.lane(amount) + (random(seed + 7) - 0.5) * 0.025 * this.laneWidth;
    const bend = (random(seed + 13) - 0.5) * 2.4;
    return (s: number): Point => {
      const z = from.z + (end - from.z) * s;
      const u = (z - from.z) / (NEAR - from.z);
      const x = from.x + (to - from.x) * (u * 0.72 + 0.28 * u * u) + Math.sin(Math.min(u, 1) * Math.PI) * bend + Math.sin(u * 9 + seed) * 0.12;
      return { x, z };
    };
  }

  setFlows(flows: Flow[]) {
    this.flows = flows.filter((f) => f.dir === "out");
    this.span = [Math.min(...flows.map((f) => f.t)), Math.max(...flows.map((f) => f.t))];
    this.layFan();
  }

  private layFan() {
    const [from, to] = this.span;
    const prints = this.flows.flatMap((flow, i) => {
      const path = this.lanePath(flow.amount, i + 1, NEAR + 9);
      const start = path(0), end = path(1);
      const fresh = 0.62 + 0.38 * ((flow.t - from) / Math.max(1, to - from));
      return walk(path, Math.hypot(end.x - start.x, end.z - start.z), { size: bootSize(flow.amount) * this.boots, fresh, amount: flow.amount });
    });
    this.fan.set(prints.slice(0, 16000));
  }

  private lay(tracks: Tracks, points: Point[], amount: number) {
    const path = curve(points);
    let length = 0;
    for (let i = 0; i < 20; i++) length += Math.hypot(path((i + 1) / 20).x - path(i / 20).x, path((i + 1) / 20).z - path(i / 20).z);
    tracks.set(walk(path, length, { size: bootSize(amount) * 1.15, fresh: 1, amount: 0 }));
  }

  /** Lays your tracks. `walkIn` replays the walk; dragging moves them without a replay. */
  setAmounts(amounts: number[], walkIn: boolean) {
    this.amounts = amounts.slice(0, 4);
    const prints = this.amounts.flatMap((amount, i) => {
      const path = this.lanePath(amount, 0.31 + i, NEAR - 0.3);
      const start = path(0), end = path(1);
      const all = walk(path, Math.hypot(end.x - start.x, end.z - start.z), { size: bootSize(amount) * 1.12 * this.boots, fresh: 1, amount: 0 });
      return all;
    });
    this.yours.set(prints);
    this.lay(this.deposit, TO_POOL, this.amounts.reduce((sum, amount) => sum + amount, 0));
    const [a = 0, b = 0, c = 0, d = 0] = this.amounts;
    this.fan.uniforms.uPicked.value.set(a, b, c, d);
    const paidIn = this.deposit.uniforms.uProgress, paidOut = this.yours.uniforms.uProgress;
    gsap.killTweensOf([paidIn, paidOut]);
    if (walkIn && !this.reduced) {
      // The deposit walks in first, then the payout leaves.
      gsap.fromTo(paidIn, { value: 0 }, { value: 1, duration: 1, ease: "none" });
      gsap.fromTo(paidOut, { value: 0 }, { value: 1, duration: 1.7, delay: 1, ease: "power1.inOut" });
    } else paidIn.value = paidOut.value = 1;
  }

  setPair(amountIn: number, amountOut: number) {
    const { x, z } = CABIN;
    this.lay(this.arriving, TO_POOL, amountIn);
    this.lay(this.leaving, [{ x: x + 0.95, z: z + 2.6 }, { x: x + 1, z: z + 4.6 }, { x: x + 1.7, z: z + 6.2 }, MAILBOX], amountOut);
    this.lay(this.inside, [{ x: x - 2.2, z: z + 0.05 }, { x: x - 0.4, z: z + 0.1 }, { x: x + 0.75, z: z + 0.7 }, { x: x + 0.95, z: z + 1.7 }], amountIn);
    this.lay(this.direct, [YOU, { x: x - 3.2, z: z + 6.2 }, { x: x - 0.2, z: z + 6.2 }, MAILBOX], amountIn);
    if (this.reduced) return;
    gsap.fromTo(this.arriving.uniforms.uProgress, { value: 0 }, { value: 1, duration: 1.2, ease: "none" });
    gsap.fromTo(this.leaving.uniforms.uProgress, { value: 0 }, { value: 1, duration: 1, delay: 1.35, ease: "none" });
  }

  // ---------- camera ----------

  target(name: ViewName): View {
    const narrow = this.width < 760, short = this.height < 520;
    const { x, z } = CABIN;
    switch (name) {
      case "field":
        return narrow
          ? { x: 2.2, y: 5.6, z: 23, tx: 2.2, ty: 0.3, tz: -14, fov: 46, ox: 0, oy: 0.17 }
          : { x: -0.6, y: 5.6, z: 21, tx: -0.6, ty: 0.3, tz: -14, fov: short ? 38 : 40, ox: 0, oy: short ? 0.01 : 0.1 };
      case "cabin":
        return narrow
          ? { x: x - 0.9, y: 22, z: z + 23, tx: x - 0.9, ty: 0, tz: z + 3, fov: 56, ox: 0, oy: -0.14 }
          : { x: x - 1.2, y: 14.5, z: z + 20, tx: x - 1.2, ty: 0.3, tz: z + 2.6, fov: 36, ox: 0.15, oy: 0 };
      case "reader":
        return narrow
          ? { x: x - 0.9, y: 25, z: z + 18, tx: x - 0.9, ty: 0, tz: z + 2.8, fov: 56, ox: 0, oy: -0.14 }
          : { x: x - 3.4, y: 18, z: z + 15.5, tx: x - 1.6, ty: 0, tz: z + 2.6, fov: 38, ox: 0.16, oy: 0 };
      case "plan":
        return narrow
          ? { x: 3, y: 24, z: 13, tx: 3, ty: 0, tz: -5.5, fov: 52, ox: 0, oy: -0.12 }
          : { x: 0, y: 27, z: 16, tx: 0, ty: 0, tz: -4.6, fov: 44, ox: 0.2, oy: 0.08 };
      case "end":
        return { x: -9, y: 3, z: 12, tx: narrow ? 4 : -3.5, ty: 2.4, tz: -20, fov: narrow ? 52 : 44, ox: 0, oy: narrow ? 0.12 : 0.02 };
    }
  }

  /** Screen x of both ends of the amount scale and the y of the boots, for the slider that sits on it. */
  rail() {
    const at = (x: number, y = 0) => this.project(new THREE.Vector3(x, drift(x, NEAR) + y, NEAR));
    const left = at(this.lane(MIN)), right = at(this.lane(MAX));
    return { left: left.x, width: right.x - left.x, y: at(0).y };
  }

  private project(point: THREE.Vector3) {
    const p = point.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * this.width, y: ((1 - p.y) / 2) * this.height, visible: p.z < 1 };
  }

  anchor(element: HTMLElement, name: AnchorName) {
    const fixed = name in ANCHORS ? new THREE.Vector3(...ANCHORS[name as keyof typeof ANCHORS]) : null;
    const power = Number(name.slice(5));
    this.anchors.set(element, () => fixed ?? new THREE.Vector3(this.lane(10 ** power), 0, NEAR + 0.3));
    return () => void this.anchors.delete(element);
  }

  onLayout(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  measure() {
    const before = this.laneWidth;
    this.width = this.canvas.clientWidth || innerWidth;
    this.height = this.canvas.clientHeight || innerHeight;
    this.laneWidth = this.width < 760 ? THREE.MathUtils.clamp((this.width / this.height) * 12.8, 5.4, 12) : THREE.MathUtils.clamp((this.width / this.height) * 9.4, 12, 20);
    this.laneCentre = this.width < 760 ? 2.2 : 0;
    this.boots = this.width < 760 ? 0.62 : 1;
    const ratio = Math.min(devicePixelRatio, 1.75);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
    this.flakes.uScale.value = (this.height * ratio) / 800;
    this.smoke.uScale.value = (this.height * ratio) / 800 / 2;
    this.camera.aspect = this.width / this.height;
    this.placeStakes();
    if (this.flows.length && before !== this.laneWidth) {
      this.layFan();
      this.setAmounts(this.amounts, false);
    }
  }

  /** Points the camera without drawing, so overlays can be placed before the first frame. */
  aim() {
    const v = this.view;
    this.camera.position.set(v.x, v.y, v.z);
    this.camera.fov = v.fov;
    this.camera.lookAt(v.tx, v.ty, v.tz);
    this.camera.setViewOffset(this.width, this.height, -v.ox * this.width, -v.oy * this.height, this.width, this.height);
    this.camera.updateMatrixWorld();
  }

  render(seconds: number) {
    const time = this.reduced ? 12 : seconds;
    this.shared.uTime.value = time;
    const s = this.state;
    this.fan.uniforms.uVisible.value = s.field;
    this.yours.uniforms.uVisible.value = s.field;
    this.deposit.uniforms.uVisible.value = s.field;
    // On the amount scale the payee stands at the poles, so the mailbox would be a second, unnamed payee.
    this.mailbox.visible = s.field < 0.4;
    this.arriving.uniforms.uVisible.value = s.pair;
    this.leaving.uniforms.uVisible.value = s.pair;
    this.direct.uniforms.uVisible.value = s.plain;
    this.inside.uniforms.uVisible.value = s.link;
    this.flakes.uAmount.value = s.snowfall;
    this.smoke.uOn.value = 1 - s.roof;
    this.roof.position.y = drift(CABIN.x, CABIN.z) - 0.02 + s.roof * 9;
    this.roof.rotation.z = -s.roof * 0.25;
    this.roof.visible = s.roof < 0.98;
    this.roofShadow.visible = s.roof < 0.5;
    this.aim();
    this.renderer.render(this.scene, this.camera);
    for (const [element, point] of this.anchors) {
      const at = this.project(point());
      element.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    }
    this.listeners.forEach((listener) => listener());
  }

  dispose() {
    this.renderer.dispose();
  }
}

const YOU: Point = { x: CABIN.x - 5.4, z: CABIN.z + 7.4 };
const MAILBOX: Point = { x: CABIN.x + 3, z: CABIN.z + 7 };
const TO_POOL: Point[] = [YOU, { x: CABIN.x - 5.8, z: CABIN.z + 4 }, { x: CABIN.x - 4.8, z: CABIN.z + 0.9 }, { x: CABIN.x - 3.1, z: CABIN.z + 0.05 }];
const ANCHORS = {
  you: [YOU.x, 0.2, YOU.z + 0.9],
  payee: [MAILBOX.x - 0.2, 0, MAILBOX.z + 2],
  pool: [CABIN.x + 0.2, 0, CABIN.z - 4.4],
  trails: [CABIN.x - 5, 0, CABIN.z + 13.5],
  roof: [CABIN.x, 3.7, CABIN.z + 1.4],
} satisfies Record<string, [number, number, number]>;
export type AnchorName = keyof typeof ANCHORS | `stake${number}`;
