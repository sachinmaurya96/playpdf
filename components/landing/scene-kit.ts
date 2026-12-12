// Shared building blocks for the landing page's three.js scenes: renderer and
// studio lighting, shape helpers, printed PDF pages, camera framing and the
// animation loop. Scenes are decorative; their meaning is always in the HTML.
import {
  CanvasTexture, DirectionalLight, ExtrudeGeometry, HemisphereLight, Mesh, NeutralToneMapping, PCFShadowMap,
  PerspectiveCamera, PMREMGenerator, Scene, Shape, SRGBColorSpace, Vector3, WebGLRenderer, Color,
  type BufferGeometry, type Material, type Object3D, type Texture,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/** Colours from the page's design tokens, so scenes follow the theme. */
export interface Palette {
  dark: boolean;
  canvas: string;
  surface: string;
  surfaceMuted: string;
  line: string;
  lineStrong: string;
  ink: string;
  primary: string;
  success: string;
  paper: string;
  paperFold: string;
  paperLine: string;
  paperLineStrong: string;
  font: string;
}

export type Point = [x: number, y: number];

export interface LandingScene {
  play(): void;
  pause(): void;
  /** Draws one explanatory frame and stops, for reduced motion. */
  still(): void;
  resize(width: number, height: number, compact: boolean): void;
  setPalette(p: Palette): void;
  /** Pointer position over the stage (-0.5…0.5) for a little parallax. */
  lean(x: number, y: number): void;
  dispose(): void;
}

export type CreateScene<F> = (canvas: HTMLCanvasElement, palette: Palette, onFrame: (f: F) => void) => LandingScene;

// ---- Easing ----
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const smooth = (x: number) => x * x * (3 - 2 * x);
export const inOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
export const out = (x: number) => 1 - (1 - x) ** 3;
/** Overshoots a little, then settles: for things that land. */
export const outBack = (x: number) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
export const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
/** Rises over [a, b], holds, falls over [c, d]. */
export const bump = (t: number, a: number, b: number, c: number, d: number) => smooth(span(t, a, b)) * (1 - smooth(span(t, c, d)));

// ---- Shapes ----
/** A polygon with rounded corners (one radius, or one per corner). */
export function roundedPoly(pts: [number, number][], r: number | number[]): Shape {
  const s = new Shape();
  pts.forEach(([cx, cy], i) => {
    const [px, py] = pts[(i - 1 + pts.length) % pts.length];
    const [nx, ny] = pts[(i + 1) % pts.length];
    const rad = Array.isArray(r) ? r[i] : r;
    const d1 = Math.hypot(px - cx, py - cy);
    const d2 = Math.hypot(nx - cx, ny - cy);
    const k1 = Math.min(rad, d1 / 2) / d1;
    const k2 = Math.min(rad, d2 / 2) / d2;
    if (i === 0) s.moveTo(cx + (px - cx) * k1, cy + (py - cy) * k1);
    else s.lineTo(cx + (px - cx) * k1, cy + (py - cy) * k1);
    s.quadraticCurveTo(cx, cy, cx + (nx - cx) * k2, cy + (ny - cy) * k2);
  });
  s.closePath();
  return s;
}

export const rect = (w: number, h: number): [number, number][] => [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
export const docOutline = (w: number, h: number, cut: number): [number, number][] =>
  [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2 - cut], [w / 2 - cut, h / 2], [-w / 2, h / 2]];

/** A rounded-rectangle block lying flat, bottom at y = 0, overall size w × h × d. */
export function block(w: number, d: number, h: number, r: number, bevel: number): BufferGeometry {
  const geo = new ExtrudeGeometry(roundedPoly(rect(w - 2 * bevel, d - 2 * bevel), r), {
    depth: h - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevel, 0);
  return geo;
}

/** A shape extruded towards +z, standing upright. */
export function plate(shape: Shape, depth: number, bevel: number): BufferGeometry {
  return new ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 8,
  });
}

export function canvas2d(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

// ---- Printed pages (600 × 800 canvas, mapped onto a sheet) ----
export interface PageStyle {
  /** Colour of the "PDF" badge and title bar. */
  tone: "accent" | "muted" | "success";
  highlight?: boolean;
  signature?: boolean;
  check?: boolean;
  /** Faint lines and a padlock: an encrypted page. */
  locked?: boolean;
}

export function drawPage(c: HTMLCanvasElement, p: Palette, s: PageStyle) {
  const x = c.getContext("2d")!;
  const ink = p.dark ? p.canvas : p.ink;
  const tone = s.tone === "accent" ? p.primary : s.tone === "success" ? p.success : p.paperLineStrong;
  const onTone = p.dark ? p.canvas : p.paper;
  x.clearRect(0, 0, c.width, c.height);
  x.fillStyle = p.paper;
  x.fillRect(0, 0, c.width, c.height);
  const bar = (bx: number, by: number, bw: number, bh: number, color: string) => {
    x.fillStyle = color;
    x.beginPath();
    x.roundRect(bx, by, bw, bh, bh / 2);
    x.fill();
  };
  x.fillStyle = tone;
  x.beginPath();
  x.roundRect(56, 60, 136, 64, 14);
  x.fill();
  x.fillStyle = onTone;
  x.font = `700 38px ${p.font}`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText("PDF", 124, 94);
  x.globalAlpha = s.locked ? 0.35 : 1;
  bar(56, 168, 380, 30, s.tone === "muted" ? ink : tone);
  bar(56, 224, 250, 16, p.paperLineStrong);
  [488, 450, 470, 330, 466, 412, 356].forEach((w, i) => {
    const y = 292 + i * 46;
    if (s.highlight && i === 1) {
      x.save();
      x.globalAlpha = 0.24;
      x.fillStyle = p.primary;
      x.beginPath();
      x.roundRect(44, y - 13, w + 24, 42, 8);
      x.fill();
      x.restore();
    }
    bar(56, y, w, 16, p.paperLine);
  });
  if (!s.signature) {
    bar(56, 640, 230, 16, p.paperLine);
    bar(56, 686, 170, 16, p.paperLine);
  }
  x.globalAlpha = 1;
  if (s.signature) {
    x.strokeStyle = p.primary;
    x.lineWidth = 8;
    x.lineCap = "round";
    x.lineJoin = "round";
    x.beginPath();
    x.moveTo(64, 712);
    x.bezierCurveTo(96, 640, 124, 650, 120, 700);
    x.bezierCurveTo(116, 742, 160, 650, 186, 668);
    x.bezierCurveTo(206, 682, 196, 724, 232, 700);
    x.bezierCurveTo(262, 680, 282, 706, 320, 690);
    x.stroke();
  }
  if (s.check) {
    x.fillStyle = p.primary;
    x.beginPath();
    x.arc(492, 696, 52, 0, Math.PI * 2);
    x.fill();
    x.strokeStyle = onTone;
    x.lineWidth = 13;
    x.lineCap = "round";
    x.lineJoin = "round";
    x.beginPath();
    x.moveTo(466, 698);
    x.lineTo(486, 718);
    x.lineTo(520, 678);
    x.stroke();
  }
  if (s.locked) {
    x.fillStyle = p.primary;
    x.strokeStyle = p.primary;
    x.lineWidth = 16;
    x.beginPath();
    x.arc(300, 430, 52, Math.PI, 0);
    x.stroke();
    x.beginPath();
    x.roundRect(226, 426, 148, 120, 22);
    x.fill();
    x.fillStyle = onTone;
    x.beginPath();
    x.arc(300, 476, 16, 0, Math.PI * 2);
    x.fill();
    x.fillRect(293, 480, 14, 36);
  }
}

// ---- Renderer, lights, framing ----
export type Kit = ReturnType<typeof createKit>;

export function createKit(canvas: HTMLCanvasElement, fov: number, shadowSize = 7) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.localClippingEnabled = true;

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04);
  scene.environment = env.texture;
  room.dispose();
  pmrem.dispose();
  const camera = new PerspectiveCamera(fov, 1, 0.3, 90);

  // Everything created through the kit is tracked for dispose().
  const geos: BufferGeometry[] = [];
  const mats: Material[] = [];
  const texs: Texture[] = [];
  const G = <T extends BufferGeometry>(g: T) => (geos.push(g), g);
  const M = <T extends Material>(m: T) => (mats.push(m), m);
  function mesh(geo: BufferGeometry, mat: Material, parent: Object3D, cast = true, receive = false) {
    const o = new Mesh(geo, mat);
    o.castShadow = cast;
    o.receiveShadow = receive;
    parent.add(o);
    return o;
  }
  function texture(c: HTMLCanvasElement) {
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    texs.push(t);
    return t;
  }
  /** A page texture for sheets built with docOutline(w, h): extrusion UVs are in shape units. */
  function pageTexture(c: HTMLCanvasElement, w: number, h: number) {
    const t = texture(c);
    t.repeat.set(1 / w, 1 / h);
    t.offset.set(0.5, 0.5);
    return t;
  }

  const hemi = new HemisphereLight(0xffffff, 0xdde6f3, 1);
  const key = new DirectionalLight(0xffffff, 2);
  key.position.set(-5, 12, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 4;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -shadowSize, right: shadowSize, top: shadowSize, bottom: -shadowSize, near: 2, far: 32 });
  key.shadow.camera.updateProjectionMatrix();
  const rim = new DirectionalLight(0xdbe6ff, 0.6);
  rim.position.set(7, 5, -6);
  scene.add(hemi, key, rim);

  /** Studio lighting for the theme: brighter and softer on light, moodier on dark. */
  function light(p: Palette) {
    hemi.color.set(p.dark ? "#c8d6f0" : "#ffffff");
    hemi.groundColor.copy(p.dark ? new Color(p.canvas) : new Color(p.canvas).lerp(new Color(p.primary), 0.06));
    hemi.intensity = p.dark ? 0.75 : 1.05;
    key.intensity = p.dark ? 1.7 : 2.1;
    scene.environmentIntensity = p.dark ? 0.45 : 0.75;
  }

  // Framing: the camera looks at a target from a fixed angle, at a fitted distance.
  const target = new Vector3();
  const look = new Vector3();
  const pv = new Vector3();
  const right = new Vector3();
  const up = new Vector3();
  let dist = 20;
  let W = 1;
  let H = 1;
  const lean = { x: 0, y: 0, tx: 0, ty: 0 };

  function place(az: number, el: number) {
    look.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    camera.position.copy(target).addScaledVector(look, dist);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  }
  /** Fits `points` into the frame minus margins (fractions of the frame), then zooms. */
  function fit(points: Vector3[], az: number, el: number, m: { x: number; top: number; bottom: number }, zoom = 1) {
    target.set(0, 1, 0);
    dist = 20;
    for (let i = 0; i < 8; i++) {
      place(az, el);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of points) {
        pv.copy(p).project(camera);
        x0 = Math.min(x0, pv.x);
        x1 = Math.max(x1, pv.x);
        y0 = Math.min(y0, pv.y);
        y1 = Math.max(y1, pv.y);
      }
      const k = Math.max((x1 - x0) / (2 - 4 * m.x), (y1 - y0) / (2 - 2 * (m.top + m.bottom)));
      const halfH = dist * Math.tan((camera.fov * Math.PI) / 360);
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      up.setFromMatrixColumn(camera.matrixWorld, 1);
      target.addScaledVector(right, ((x0 + x1) / 2) * halfH * camera.aspect).addScaledVector(up, ((y0 + y1) / 2 - (m.bottom - m.top)) * halfH);
      dist *= k;
    }
    dist /= zoom;
  }
  /** Places the camera with a slow sway and the pointer's lean. */
  function orbit(az: number, el: number, clock: number, still: boolean) {
    const s = still ? 0 : 1;
    place(az + s * Math.sin(clock * 0.3) * 0.045 + lean.x * 0.12, el + s * Math.sin(clock * 0.21) * 0.015 - lean.y * 0.06);
  }
  function project(p: Vector3): Point {
    pv.copy(p).project(camera);
    return [((pv.x + 1) / 2) * W, ((1 - pv.y) / 2) * H];
  }
  function size(w: number, h: number) {
    W = Math.max(1, w);
    H = Math.max(1, h);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  }

  function dispose() {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    texs.forEach((t) => t.dispose());
    env.dispose();
    renderer.dispose();
  }

  return { renderer, scene, camera, G, M, mesh, texture, pageTexture, hemi, key, rim, light, fit, orbit, project, size, lean, dispose };
}

/**
 * Turns a scene's draw function into the LandingScene contract: a rAF loop
 * whose clock pauses with it, a still frame, resizing, theming and lean.
 */
export function runScene(
  kit: Kit,
  draw: (clock: number, dt: number, still: boolean) => void,
  hooks: { resize(w: number, h: number, compact: boolean): void; paint(p: Palette): void },
): LandingScene {
  let raf = 0;
  let running = false;
  let clock = 0;
  let last = 0;
  let still = false;
  const frame = (dt: number) => {
    const { lean } = kit;
    const k = Math.min(1, dt * 4);
    lean.x += (lean.tx - lean.x) * k;
    lean.y += (lean.ty - lean.y) * k;
    draw(clock, dt, still);
  };
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    frame(dt);
  };
  const api: LandingScene = {
    play() {
      still = false;
      if (running) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    },
    pause() {
      running = false;
      cancelAnimationFrame(raf);
    },
    still() {
      api.pause();
      still = true;
      Object.assign(kit.lean, { x: 0, y: 0, tx: 0, ty: 0 });
      frame(0);
    },
    resize(w, h, compact) {
      kit.size(w, h);
      hooks.resize(w, h, compact);
      if (!running) frame(0);
    },
    setPalette(p) {
      hooks.paint(p);
      if (!running) frame(0);
    },
    lean(x, y) {
      kit.lean.tx = x;
      kit.lean.ty = y;
    },
    dispose() {
      api.pause();
      kit.dispose();
    },
  };
  return api;
}
