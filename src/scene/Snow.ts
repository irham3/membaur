import {
  Camera, CustomBlending, DoubleSide, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter,
  LinearMipmapLinearFilter, LinearSRGBColorSpace, MaxEquation, Mesh, OneFactor, PlaneGeometry, Scene, ShaderMaterial, TextureLoader, Vector2, Vector3, Vector4,
  WebGLRenderer, WebGLRenderTarget, type IUniform, type Texture,
} from "three";
import { STEEL, type Painter } from "./painter.ts";
import type { Print } from "./paths.ts";
import { GROUND_F, LIGHT_F, PRINT_F, PRINT_V, QUAD } from "./shaders.ts";

const MAX_PRINTS = 9000;
/** Drawn only when something changes, so a sharp picture is affordable. */
const MAX_PIXELS = 3.2e6;

const target = () => new WebGLRenderTarget(2, 2, { type: HalfFloatType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });

function fullScreen(fragmentShader: string, uniforms: Record<string, IUniform>) {
  const mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ vertexShader: QUAD, fragmentShader, uniforms, depthTest: false }));
  mesh.frustumCulled = false;
  return new Scene().add(mesh);
}

export class Snow implements Painter {
  private readonly gl: WebGLRenderer;
  private readonly camera = new Camera();
  private readonly prints = target();
  private readonly ground = target();
  private readonly size = new Vector2(1, 1);
  private readonly ratio = { value: 1 };
  private readonly plateAt = new Vector3();
  private readonly calmAt = new Vector4(-9999, -9999, 1, 1);
  private readonly loader = new TextureLoader();
  private readonly steel = { value: null as Texture | null };
  private readonly pose = new InstancedBufferAttribute(new Float32Array(MAX_PRINTS * 4), 4);
  private readonly kind = new InstancedBufferAttribute(new Float32Array(MAX_PRINTS * 4), 4);
  private readonly boots = new InstancedBufferGeometry();
  private readonly scenes: { ground: Scene; prints: Scene; light: Scene };

  constructor(canvas: HTMLCanvasElement, seed: number) {
    this.gl = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.gl.outputColorSpace = LinearSRGBColorSpace;
    this.gl.autoClear = false;
    const size = { value: this.size }, px = this.ratio;

    const quad = new PlaneGeometry(2, 2);
    this.boots.index = quad.index;
    this.boots.setAttribute("position", quad.getAttribute("position"));
    this.boots.setAttribute("pose", this.pose);
    this.boots.setAttribute("kind", this.kind);
    this.boots.instanceCount = 0;
    // Where prints cross, the deeper one wins.
    const stamp = new Mesh(this.boots, new ShaderMaterial({
      vertexShader: PRINT_V, fragmentShader: PRINT_F, uniforms: { size }, depthTest: false, transparent: true, side: DoubleSide,
      blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor,
    }));
    stamp.frustumCulled = false;

    this.scenes = {
      ground: fullScreen(GROUND_F, { size, px, seed: { value: seed } }),
      prints: new Scene().add(stamp),
      light: fullScreen(LIGHT_F, {
        size, px, steel: this.steel, prints: { value: this.prints.texture }, ground: { value: this.ground.texture },
        plate: { value: this.plateAt }, calm: { value: this.calmAt },
      }),
    };
  }

  /** Compiles off the main thread where the browser can, so the page keeps answering meanwhile. */
  async compile() {
    const steel = this.steel.value = await this.loader.loadAsync(STEEL);
    steel.minFilter = LinearMipmapLinearFilter;
    steel.anisotropy = 4;
    await Promise.all(Object.values(this.scenes).map((scene) => this.gl.compileAsync(scene, this.camera)));
  }

  resize(width: number, height: number) {
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(MAX_PIXELS / (width * height))), w = width * ratio, h = height * ratio;
    this.ratio.value = ratio;
    this.gl.setPixelRatio(ratio);
    this.gl.setSize(width, height, false);
    this.size.set(w, h);
    this.prints.setSize(w, h);
    this.ground.setSize(w, h);
    this.renderTo(this.ground, this.scenes.ground);
  }

  plate(x: number, y: number, radius: number) { this.plateAt.set(x, y, radius).multiplyScalar(this.ratio.value); }
  calm(x: number, y: number, radiusX: number, radiusY: number) { this.calmAt.set(x, y, radiusX, radiusY).multiplyScalar(this.ratio.value); }

  set(prints: Print[]) {
    const ratio = this.ratio.value, count = Math.min(MAX_PRINTS, prints.length);
    prints.slice(0, count).forEach((p, i) => {
      this.pose.setXYZW(i, p.x * ratio, p.y * ratio, p.angle, p.size * ratio);
      this.kind.setXYZW(i, p.foot, p.red, p.press, p.mark);
    });
    this.pose.needsUpdate = this.kind.needsUpdate = true;
    this.boots.instanceCount = count;
    this.renderTo(this.prints, this.scenes.prints);
  }

  draw() { this.gl.render(this.scenes.light, this.camera); }

  dispose() {
    for (const scene of Object.values(this.scenes)) {
      scene.traverse((node) => {
        if (node instanceof Mesh) {
          node.geometry.dispose();
          node.material.dispose();
        }
      });
    }
    this.steel.value?.dispose();
    this.prints.dispose();
    this.ground.dispose();
    this.gl.dispose();
  }

  private renderTo(buffer: WebGLRenderTarget, scene: Scene) {
    this.gl.setRenderTarget(buffer);
    this.gl.setClearColor(0, 0);
    this.gl.clear();
    this.gl.render(scene, this.camera);
    this.gl.setRenderTarget(null);
  }
}
