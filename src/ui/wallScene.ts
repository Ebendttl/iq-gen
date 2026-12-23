import * as THREE from 'three';
import type { Wall } from '../replay/walls';

export interface WallScene {
  resize(width: number, height: number): void;
  /** 0 is the flat plot seen face on; 1 is turned to show every wall. */
  turn(progress: number): void;
  drag(dx: number, dy: number): void;
  /** 1 fits everything; more moves in. */
  zoom(factor: number): void;
  select(id: string | null): void;
  recolour(colours: WallColours): void;
  destroy(): void;
}

export interface WallColours {
  ink: string;
  light: string;
  line: string;
}

const LEFT = -5.4;
const EDGE = -2.5;
const RIGHT = 5.4;
const TALL = 4.6;
const GAP = 1.25;

const xOf = (ability: number, bluffer: boolean) => (bluffer ? (LEFT + EDGE) / 2 : EDGE + 0.35 + ability * (RIGHT - EDGE - 0.6));
const yOf = (score: number) => (score / 10) * TALL;

/** Places an HTML label. `depth` lets nearer ones sit on top. */
export type Place = (key: string, x: number, y: number, seen: boolean) => void;

/** Throws when WebGL is unavailable; the table under the scene holds the same numbers. */
export function createWallScene(canvas: HTMLCanvasElement, walls: readonly Wall[], colours: WallColours, still: boolean, place: Place): WallScene {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const scene = new THREE.Scene();
  const stage = new THREE.Group();
  scene.add(stage);
  const camera = new THREE.PerspectiveCamera(20, 1, 1, 200);
  const depth = (walls.length - 1) * GAP;

  const floorLines: number[] = [];
  const back = -depth / 2 - 0.7;
  const front = depth / 2 + 0.7;
  for (let i = 0; i <= 10; i++) {
    const x = EDGE + (i / 10) * (RIGHT - EDGE);
    floorLines.push(x, 0, back, x, 0, front);
  }
  for (const w of walls.keys()) {
    const z = depth / 2 - w * GAP;
    floorLines.push(LEFT, 0, z, RIGHT, 0, z);
  }
  const floor = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(floorLines, 3)),
    new THREE.LineBasicMaterial({ color: colours.line }),
  );
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(EDGE - LEFT, front - back).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: colours.ink, transparent: true, opacity: 0.16, depthWrite: false }));
  strip.position.set((LEFT + EDGE) / 2, -0.01, 0);
  strip.renderOrder = -2;
  floor.matrixAutoUpdate = false;
  strip.matrixAutoUpdate = false;
  stage.add(floor, strip);

  const ball = new THREE.SphereGeometry(0.135, 20, 14);
  const lanes = walls.map((wall, i) => {
    const group = new THREE.Group();
    group.position.z = depth / 2 - i * GAP;
    const path = [
      new THREE.Vector3(LEFT + 0.35, yOf(wall.start), 0),
      new THREE.Vector3(EDGE, yOf(wall.start), 0),
      ...wall.line.slice(1).map((p) => new THREE.Vector3(xOf(p.ability, false), yOf(p.score), 0)),
    ];
    const face = new THREE.BufferGeometry();
    face.setAttribute('position', new THREE.Float32BufferAttribute(path.flatMap((p) => [p.x, p.y, 0, p.x, 0, 0]), 3));
    face.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(path.length * 8), 4));
    face.setIndex(path.slice(1).flatMap((_, n) => [n * 2, n * 2 + 1, n * 2 + 2, n * 2 + 2, n * 2 + 1, n * 2 + 3]));
    const faceSkin = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const curve = new THREE.CurvePath<THREE.Vector3>();
    path.slice(1).forEach((p, n) => curve.add(new THREE.LineCurve3(path[n]!, p)));
    const rim = new THREE.TubeGeometry(curve as unknown as THREE.Curve<THREE.Vector3>, path.length * 2, 0.042, 8);
    rim.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(rim.getAttribute('position').count * 3), 3));
    const rimSkin = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true });
    const ballSkin = new THREE.MeshBasicMaterial({ transparent: true });
    const balls = new THREE.InstancedMesh(ball, ballSkin, wall.marks.length);
    const taken = new Map<string, number>();
    const spot = new THREE.Matrix4();
    wall.marks.forEach((m, n) => {
      // Equal marks at the same place stand beside each other rather than inside each other.
      const key = `${m.bluffer ? 'b' : m.ability.toFixed(2)}/${m.score}`;
      const nth = taken.get(key) ?? 0;
      taken.set(key, nth + 1);
      const step = (nth % 2 ? 1 : -1) * Math.ceil(nth / 2) * 0.32;
      balls.setMatrixAt(n, spot.makeTranslation(xOf(m.ability, m.bluffer) + step, yOf(m.score), 0));
    });
    const faceMesh = new THREE.Mesh(face, faceSkin);
    const rimMesh = new THREE.Mesh(rim, rimSkin);
    // Nearest lane is drawn last, so see-through walls stack correctly.
    const order = (walls.length - i) * 3;
    faceMesh.renderOrder = order;
    rimMesh.renderOrder = order + 1;
    balls.renderOrder = order + 2;
    group.add(faceMesh, rimMesh, balls);
    stage.add(group);
    return { wall, group, face, rim, balls, skins: [faceSkin, rimSkin, ballSkin], end: path.at(-1)!, shown: wall.out === null ? 1 : 0.5 };
  });

  const paint = (c: WallColours) => {
    const ink = new THREE.Color(c.ink);
    const light = new THREE.Color(c.light);
    const mix = new THREE.Color();
    const across = (x: number) => mix.copy(ink).lerp(light, THREE.MathUtils.smoothstep(x, EDGE - 0.9, EDGE + 1.1));
    for (const lane of lanes) {
      const spots = lane.face.getAttribute('position');
      const skin = lane.face.getAttribute('color');
      for (let i = 0; i < spots.count; i++) {
        across(spots.getX(i));
        skin.setXYZW(i, mix.r, mix.g, mix.b, i % 2 ? 0.05 : 0.14 + 0.5 * (spots.getY(i) / TALL));
      }
      skin.needsUpdate = true;
      const rimSpots = lane.rim.getAttribute('position');
      const rimSkin = lane.rim.getAttribute('color');
      for (let i = 0; i < rimSpots.count; i++) {
        across(rimSpots.getX(i));
        rimSkin.setXYZ(i, mix.r, mix.g, mix.b);
      }
      rimSkin.needsUpdate = true;
      lane.wall.marks.forEach((m, n) => lane.balls.setColorAt(n, mix.copy(m.bluffer ? ink : light).multiplyScalar(0.5 + 0.05 * m.score)));
      if (lane.balls.instanceColor) lane.balls.instanceColor.needsUpdate = true;
    }
    (floor.material as THREE.LineBasicMaterial).color.set(c.line);
    strip.material.color.copy(ink);
  };
  paint(colours);

  let width = 1;
  let height = 1;
  /** Phones: the lanes lean less and the block fills more of the width. */
  let narrow = false;
  let progress = still ? 1 : 0;
  let chosen: string | null = null;
  const pull = { yaw: 0, tilt: 0 };
  const now = { yaw: 0, tilt: 0.02, slide: 0 };
  let risen = still ? 99 : 0;
  let frame = 0;
  let last = 0;
  const ease = (t: number) => 1 - (1 - t) ** 3;
  const point = new THREE.Vector3();

  const label = (key: string, x: number, y: number, z: number, seen: boolean) => {
    point.set(x + now.slide * z, y, z).applyMatrix4(stage.matrixWorld).project(camera);
    // Kept inside the frame, so no label is ever cut in half.
    const edge = /\d/.test(key) ? 14 : 44;
    place(key, Math.max(edge, Math.min(width - edge, ((point.x + 1) / 2) * width)), Math.max(14, Math.min(height - 14, ((1 - point.y) / 2) * height)), seen);
  };

  const draw = (time: number) => {
    // A frame's timestamp can be earlier than the moment it was asked for, so time must not run backwards.
    const dt = Math.max(0.001, Math.min(0.05, (time - last) / 1000));
    last = time;
    risen += dt;
    const p = progress * progress * (3 - 2 * progress);
    // Turning the block would tip every wall, so a falling one could look like a climb. Tilting it and sliding
    // the lanes sideways keeps level lines level. Only the visitor's own drag turns it.
    const yaw = pull.yaw;
    const tilt = 0.02 + 0.46 * p + pull.tilt;
    const slide = (narrow ? -0.22 : -0.5) * p;
    const k = still ? 1 : 1 - Math.exp(-dt * 9);
    now.yaw += (yaw - now.yaw) * k;
    now.tilt += (tilt - now.tilt) * k;
    now.slide += (slide - now.slide) * k;
    stage.rotation.set(now.tilt, now.yaw, 0, 'XYZ');
    stage.position.y = -TALL * 0.4 + (camera.aspect < 1.1 ? 1 : 0);
    // The floor is skewed; the lanes only move, so the marks on them stay round.
    for (const flat of [floor, strip]) {
      flat.matrix.set(1, 0, now.slide, flat.position.x, 0, 1, 0, flat.position.y, 0, 0, 1, 0, 0, 0, 0, 1);
      flat.matrixWorldNeedsUpdate = true;
    }
    let moving = Math.abs(yaw - now.yaw) + Math.abs(tilt - now.tilt) + Math.abs(slide - now.slide) > 0.0006;
    lanes.forEach((lane, i) => {
      const up = Math.max(0.001, ease(Math.min(1, Math.max(0, risen - i * 0.08) / 1.1)));
      if (up < 1) moving = true;
      lane.group.scale.y = up;
      lane.group.position.x = now.slide * lane.group.position.z;
      const wanted = chosen === null ? (lane.wall.out === null ? 1 : 0.5) : lane.wall.id === chosen ? 1 : 0.13;
      lane.shown += (wanted - lane.shown) * (still ? 1 : 1 - Math.exp(-dt * 10));
      if (Math.abs(wanted - lane.shown) > 0.004) moving = true;
      for (const skin of lane.skins) skin.opacity = lane.shown;
    });
    renderer.render(scene, camera);
    for (const lane of lanes) label(lane.wall.id, lane.end.x + (lane.wall.out === null ? 0.45 : 1.05), lane.end.y * lane.group.scale.y, lane.group.position.z, true);
    label('bluffers', (LEFT + EDGE) / 2, 0, front + 0.35, true);
    // On a phone this name would run into the bluffers'.
    label('little', EDGE + (width < 560 ? 1.9 : 1.1), 0, front + 0.35, true);
    label('all', RIGHT - 0.8, 0, front + 0.35, true);
    frame = moving ? requestAnimationFrame(draw) : 0;
  };
  const wake = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  };

  return {
    resize(w, h) {
      width = w;
      height = h;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      narrow = camera.aspect < 1.1 || w < 560;
      // Far enough back that the turned block fits whichever way the window is short.
      const fit = Math.max(8.8 / 2, (narrow ? 13.6 : 16.6) / 2 / camera.aspect);
      camera.position.z = fit / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) + 4;
      camera.updateProjectionMatrix();
      wake();
    },
    turn(next) {
      if (still || next === progress) return;
      progress = next;
      wake();
    },
    drag(dx, dy) {
      pull.yaw = Math.max(-1.1, Math.min(1.1, pull.yaw + dx * 0.006));
      pull.tilt = Math.max(-0.35, Math.min(0.6, pull.tilt + dy * 0.004));
      wake();
    },
    zoom(factor) {
      camera.zoom = factor;
      camera.updateProjectionMatrix();
      wake();
    },
    select(id) {
      chosen = id;
      wake();
    },
    recolour(next) {
      paint(next);
      wake();
    },
    destroy() {
      cancelAnimationFrame(frame);
      ball.dispose();
      floor.geometry.dispose();
      strip.geometry.dispose();
      for (const lane of lanes) {
        lane.face.dispose();
        lane.rim.dispose();
        lane.balls.dispose();
        lane.skins.forEach((s) => s.dispose());
      }
      renderer.dispose();
    },
  };
}
