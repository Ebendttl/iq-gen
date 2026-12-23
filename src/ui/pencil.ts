import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** A bubble to fill in: where, and when (on the performance.now clock). */
export interface Stroke {
  x: number;
  y: number;
  at: number;
}

export interface Pencil {
  /** The size of the sheet in CSS pixels. All positions below are inside it. */
  resize(width: number, height: number): void;
  write(strokes: Stroke[]): void;
  /** Follow the visitor's pointer, or null to stop. `lift` is how far above the paper. */
  follow(to: { x: number; y: number } | null, lift?: number): void;
  /** Where to wait when there is nothing to write. */
  rest(at: { x: number; y: number }): void;
  /** Leave the sheet, or come back. */
  away(gone: boolean): void;
  recolour(body: string, print: string): void;
  destroy(): void;
}

export const STROKE_MS = 260;

const RADIUS = 13;
const WOOD = 44;
const PAINT_END = 318;
/** From the tip towards the end: right, up, and out of the page. */
const LEAN = new THREE.Vector3(0.66, 0.6, 0.5).normalize();
const UP = new THREE.Vector3(0, 1, 0);

/** The painted part. Sharpening a hexagon to a cone is what leaves the scalloped edge, so it is cut the same way here. */
function hexagon(): THREE.BufferGeometry {
  const steps = 120;
  const flat = RADIUS * Math.cos(Math.PI / 6);
  const position: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = flat / Math.cos((a % (Math.PI / 3)) - Math.PI / 6);
    const low = (r / RADIUS) * WOOD;
    position.push(Math.cos(a) * r, low, Math.sin(a) * r, Math.cos(a) * r, PAINT_END, Math.sin(a) * r);
    if (i < steps) {
      const n = i * 2;
      index.push(n, n + 1, n + 2, n + 2, n + 1, n + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const cone = (from: number, to: number, r0: number, r1: number) => new THREE.CylinderGeometry(r1, r0, to - from, 48, 1).translate(0, (from + to) / 2, 0);

/** Gold lettering along one face. */
function lettering(font: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 64;
  const pen = c.getContext('2d')!;
  pen.font = `800 40px ${font}`;
  pen.textBaseline = 'middle';
  pen.fillStyle = '#ffffff';
  pen.fillText('IQ GEN', 40, 34);
  pen.fillText('HB 2', 820, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Throws when WebGL is unavailable; the page works the same without a pencil. */
export function createPencil(canvas: HTMLCanvasElement, body: string, print: string, density = () => Math.min(2, devicePixelRatio)): Pencil {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, stencil: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(density());
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  const studio = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const reflections = studio.fromScene(room, 0.03);
  scene.environment = reflections.texture;
  scene.environmentIntensity = 0.75;
  room.dispose();
  studio.dispose();
  const sun = new THREE.DirectionalLight('#fff4ea', 2.4);
  sun.position.set(-0.6, 1, 1.2);
  scene.add(sun);

  const paint = new THREE.MeshPhysicalMaterial({ color: body, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.18, side: THREE.DoubleSide });
  const foil = new THREE.MeshStandardMaterial({ color: print, map: lettering(getComputedStyle(canvas).fontFamily), transparent: true, roughness: 0.4 });
  const parts: [THREE.BufferGeometry, THREE.Material][] = [
    [cone(0, 9, 0.5, 2.7), new THREE.MeshStandardMaterial({ color: '#2b2d36', roughness: 0.42, metalness: 0.35 })],
    [cone(9, WOOD, 2.7, RADIUS), new THREE.MeshStandardMaterial({ color: '#e9bd8b', roughness: 0.82 })],
    [hexagon(), paint],
    [cone(PAINT_END - 2, PAINT_END + 24, RADIUS + 0.4, RADIUS + 0.4), new THREE.MeshStandardMaterial({ color: '#d5d8e2', roughness: 0.24, metalness: 1 })],
    [cone(PAINT_END + 5, PAINT_END + 8, RADIUS + 1.1, RADIUS + 1.1), new THREE.MeshStandardMaterial({ color: '#b9bdcb', roughness: 0.3, metalness: 1 })],
    [cone(PAINT_END + 14, PAINT_END + 17, RADIUS + 1.1, RADIUS + 1.1), new THREE.MeshStandardMaterial({ color: '#b9bdcb', roughness: 0.3, metalness: 1 })],
    [new THREE.CapsuleGeometry(RADIUS - 0.6, 18, 8, 32).translate(0, PAINT_END + 30, 0), new THREE.MeshStandardMaterial({ color: '#f39a9d', roughness: 0.9 })],
  ];
  const pencil = new THREE.Group();
  const shadow = new THREE.Group();
  shadow.matrixAutoUpdate = false;
  // Overlapping parts of a flat shadow would darken twice; the stencil lets each pixel darken once.
  const shade = new THREE.MeshBasicMaterial({ color: '#131422', transparent: true, opacity: 0.26, depthTest: false, depthWrite: false, stencilWrite: true, stencilFunc: THREE.NotEqualStencilFunc, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp, side: THREE.DoubleSide });
  for (const [geometry, material] of parts) {
    pencil.add(new THREE.Mesh(geometry, material));
    const flat = new THREE.Mesh(geometry, shade);
    flat.renderOrder = -1;
    flat.frustumCulled = false;
    shadow.add(flat);
  }
  const label = new THREE.Mesh(new THREE.PlaneGeometry(210, 210 / 16), foil);
  label.rotation.set(0, 0, Math.PI / 2);
  label.position.set(0, 178, RADIUS * Math.cos(Math.PI / 6) + 0.15);
  const spin = new THREE.Group();
  spin.add(label);
  pencil.add(spin);
  scene.add(pencil, shadow);

  const lens = 24;
  const camera = new THREE.PerspectiveCamera(lens, 1, 10, 9000);
  /** Slides every point along the light onto the paper. */
  const press = new THREE.Matrix4().set(1, 0, 0.42, 0, 0, 1, -0.5, 0, 0, 0, 0, 0.4, 0, 0, 0, 1);

  let width = 1;
  let height = 1;
  let strokes: Stroke[] = [];
  let pointer: { x: number; y: number } | null = null;
  let hover = 12;
  let home = { x: 0, y: 0 };
  let gone = false;
  let frame = 0;
  let last = 0;
  const at = { x: 0, y: 0, lift: 260, vx: 0 };
  let placed = false;

  const draw = (now: number) => {
    // A frame's timestamp can be earlier than the moment it was asked for, so time must not run backwards.
    const dt = Math.max(0.001, Math.min(0.05, (now - last) / 1000));
    last = now;
    while (strokes[0] && now > strokes[0].at + STROKE_MS) strokes.shift();
    const next = strokes[0];
    const busy = next !== undefined && now >= next.at;
    let target = home;
    let lift = 46;
    let pace = 7;
    if (gone) {
      target = { x: width + 160, y: -420 };
      lift = 260;
      pace = 5;
    } else if (next) {
      target = next;
      lift = busy ? 0 : 9;
      pace = 42;
    } else if (pointer) {
      target = pointer;
      lift = hover;
      pace = 48;
    }
    let { x, y } = target;
    if (busy && next) {
      // Three quick strokes across the bubble, working downwards.
      const t = (now - next.at) / STROKE_MS;
      x += Math.sin(t * Math.PI * 6) * 6;
      y += (t - 0.5) * 9;
    }
    const k = 1 - Math.exp(-dt * pace);
    const dx = (x - at.x) * k;
    at.x += dx;
    at.y += (y - at.y) * k;
    at.lift += (lift - at.lift) * (1 - Math.exp(-dt * Math.max(pace * 0.6, 7)));
    at.vx += (dx / dt - at.vx) * (1 - Math.exp(-dt * 9));

    pencil.position.set(at.x - width / 2, height / 2 - at.y, at.lift);
    // It leans into the direction it is moving.
    const swing = Math.max(-0.3, Math.min(0.3, at.vx / 4200));
    const lean = LEAN.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), swing);
    pencil.quaternion.setFromUnitVectors(UP, lean);
    pencil.scale.setScalar(Math.max(0.72, Math.min(1.15, height / 780)));
    pencil.updateMatrixWorld(true);
    shadow.matrix.multiplyMatrices(press, pencil.matrixWorld);
    shadow.matrixWorldNeedsUpdate = true;
    shade.opacity = 0.28 / (1 + at.lift / 90);
    renderer.render(scene, camera);

    const settled = strokes.length === 0 && Math.abs(x - at.x) + Math.abs(y - at.y) < 0.15 && Math.abs(lift - at.lift) < 0.3 && Math.abs(at.vx) < 4;
    frame = settled ? 0 : requestAnimationFrame(draw);
  };
  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  };

  return {
    resize(w, h) {
      // Setting a size, even the same one, throws the drawing buffers away.
      if (w === width && h === height && density() === renderer.getPixelRatio()) return;
      width = w;
      height = h;
      renderer.setPixelRatio(density());
      renderer.setSize(w, h, false);
      // One unit is one CSS pixel on the paper, so the tip lands exactly on a bubble.
      camera.aspect = w / h;
      camera.position.z = h / 2 / Math.tan(THREE.MathUtils.degToRad(lens / 2));
      camera.updateProjectionMatrix();
      if (!placed) {
        placed = true;
        at.x = w + 120;
        at.y = -200;
      }
      wake();
    },
    write(next) {
      strokes = [...strokes, ...next].sort((a, b) => a.at - b.at);
      wake();
    },
    follow(to, above = 12) {
      pointer = to;
      hover = above;
      wake();
    },
    rest(to) {
      home = to;
      wake();
    },
    away(next) {
      if (next === gone) return;
      gone = next;
      wake();
    },
    recolour(nextBody, nextPrint) {
      paint.color.set(nextBody);
      foil.color.set(nextPrint);
      wake();
    },
    destroy() {
      cancelAnimationFrame(frame);
      for (const [geometry, material] of parts) {
        geometry.dispose();
        material.dispose();
      }
      label.geometry.dispose();
      foil.map?.dispose();
      foil.dispose();
      shade.dispose();
      reflections.dispose();
      renderer.dispose();
    },
  };
}
