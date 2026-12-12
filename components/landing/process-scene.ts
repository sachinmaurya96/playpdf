// "How it works" as a looping diorama: a file rises out of a folder on this
// device, passes through a worker inside the browser and is saved back to the
// device, while the website above only sends downloads.
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group,
  LineBasicMaterial, LineDashedMaterial, LineLoop, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial,
  NormalBlending, Plane, PlaneGeometry, RepeatWrapping, ShaderMaterial, Shape, ShapeGeometry, SphereGeometry,
  TorusGeometry, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  block, bump, canvas2d, clamp, createKit, docOutline, drawPage, inOut, lerp, out, plate, rect, roundedPoly, runScene,
  smooth, span, type CreateScene, type Palette, type Point,
} from "./scene-kit";

export interface Chip {
  text: string;
  at: Point;
}

/** What the HTML around the canvas needs each frame: the step, and where to pin labels. */
export interface Frame {
  step: number;
  progress: number;
  host: Point;
  hostTop: Point;
  beam: Point;
  device: Point;
  chip: Chip | null;
  tool: Chip | null;
}

// ---- Timeline (seconds). Step 1 chooses, step 2 processes, step 3 saves. ----
const LOOP = 13;
const STEP_AT = [0, 4.2, 8.4, LOOP];
const STILL_AT = 6.3;

// ---- Layout (world units, y up). Stations sit in a row across the slab. ----
const SLAB_W = 8.6;
const SLAB_D = 4.5;
const TOP = 0.34;
const ROW_Z = 0.42;
const X_FOLDER = -2.9;
const X_PAD = 2.9;
const X_IN = -1.65;
const X_OUT = 1.65;
const DOC_W = 0.9;
const DOC_H = 1.2;
const DOC_CUT = 0.22;
const DOC_TURN = 0.1;
const REST_Y = TOP + 0.04 + DOC_H / 2;
const LIFT_Y = TOP + 1.98;
const RING_R = 0.9;
const RING_TUBE = 0.095;
const RING_Y = TOP + 0.22 + RING_TUBE + RING_R + 0.16;
/** The ring stands across the file's path but turned towards the viewer, so it reads as a ring. */
const RING_TURN = 1.0;
const PAD_TOP = TOP + 0.26;
const SUNK_Y = PAD_TOP - DOC_H / 2 - 0.08;
const ARROW_HALF = 0.42;
const ARROW_Y = RING_Y + DOC_H / 2 + 0.38 + ARROW_HALF;
const BAR_Z = -SLAB_D / 2 + 0.55;
const BAR_TOP = TOP + 0.05;
/** The website and its beam stand to the right of the worker, landing on the browser's top bar. */
const WEB_X = 0.95;
const SOCKET_Z = BAR_Z;
const SOCKET_TOP = BAR_TOP + 0.16;
const GLOBE_Y = TOP + 3.6;
const STAND_Y = GLOBE_Y - 0.86;
const BEAM_TOP = STAND_Y - 0.07;
const AZ = 0.5;
const EL = 0.42;

export const createProcessScene: CreateScene<Frame> = (canvas, initial, onFrame) => {
  const kit = createKit(canvas, 24);
  const { G, M, mesh, project } = kit;

  // Clipping: the document changes as it crosses the worker's ring (x = 0)
  // and disappears into the save slot (below the pad's top).
  const keepBefore = new Plane(new Vector3(-1, 0, 0), 0);
  const keepAfter = new Plane(new Vector3(1, 0, 0), 0);
  const abovePad = new Plane(new Vector3(0, 1, 0), -PAD_TOP);
  const aboveSlab = new Plane(new Vector3(0, 1, 0), -TOP);

  const pageBefore = canvas2d(600, 800);
  const pageAfter = canvas2d(600, 800);
  const address = canvas2d(512, 48);
  const texBefore = kit.pageTexture(pageBefore, DOC_W, DOC_H);
  const texAfter = kit.pageTexture(pageAfter, DOC_W, DOC_H);
  const texAddress = kit.texture(address);

  const dots = canvas2d(64, 64);
  {
    const x = dots.getContext("2d")!;
    x.fillStyle = "#fff";
    x.beginPath();
    x.arc(32, 32, 3.2, 0, Math.PI * 2);
    x.fill();
  }
  const texDots = kit.texture(dots);
  texDots.wrapS = texDots.wrapT = RepeatWrapping;
  const soft = canvas2d(256, 256);
  {
    const x = soft.getContext("2d")!;
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.55, "rgba(255,255,255,0.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 256);
  }
  const texSoft = kit.texture(soft);

  const mat = {
    slab: M(new MeshStandardMaterial({ roughness: 0.6 })),
    porcelain: M(new MeshPhysicalMaterial({ roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.25 })),
    chrome: M(new MeshStandardMaterial({ roughness: 0.7 })),
    quiet: M(new MeshStandardMaterial({ roughness: 0.6 })),
    address: M(new MeshBasicMaterial({ map: texAddress, transparent: true, depthWrite: false })),
    folderBack: M(new MeshStandardMaterial({ roughness: 0.5 })),
    folderFront: M(new MeshStandardMaterial({ roughness: 0.5 })),
    sheet: M(new MeshStandardMaterial({ roughness: 0.8 })),
    before: M(new MeshStandardMaterial({ roughness: 0.8, map: texBefore, transparent: true, clippingPlanes: [keepBefore, aboveSlab], clipShadows: true })),
    after: M(new MeshStandardMaterial({ roughness: 0.8, map: texAfter, transparent: true, clippingPlanes: [keepAfter, abovePad], clipShadows: true })),
    fold: M(new MeshStandardMaterial({ roughness: 0.7, transparent: true, clippingPlanes: [abovePad, aboveSlab], clipShadows: true })),
    select: M(new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false })),
    cursor: M(new MeshStandardMaterial({ roughness: 0.45, transparent: true })),
    cursorEdge: M(new MeshStandardMaterial({ roughness: 0.45, transparent: true })),
    accent: M(new MeshStandardMaterial({ roughness: 0.32, metalness: 0.05 })),
    led: M(new MeshStandardMaterial({ roughness: 0.3 })),
    ringGlow: M(new MeshBasicMaterial({ transparent: true, toneMapped: false })),
    baseGlow: M(new MeshBasicMaterial({ transparent: true, toneMapped: false })),
    pool: M(new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false })),
    socketGlow: M(new MeshBasicMaterial({ transparent: true, toneMapped: false })),
    padGlow: M(new MeshBasicMaterial({ transparent: true, toneMapped: false })),
    rim: M(new MeshBasicMaterial({ toneMapped: false })),
    scan: M(new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false })),
    mote: M(new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false })),
    slot: M(new MeshBasicMaterial()),
    grid: M(new MeshBasicMaterial({ map: texDots, transparent: true, depthWrite: false })),
    shadow: M(new MeshBasicMaterial({ map: texSoft, transparent: true, depthWrite: false })),
    floor: M(new LineBasicMaterial({ transparent: true })),
    dash: M(new LineDashedMaterial({ transparent: true, dashSize: 0.24, gapSize: 0.18 })),
    beam: M(new ShaderMaterial({
      uniforms: { uColor: { value: new Color() }, uOpacity: { value: 0.3 }, uTime: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      // Bands of light that only ever travel downwards: downloads.
      fragmentShader: `
        uniform vec3 uColor; uniform float uOpacity; uniform float uTime; varying vec2 vUv;
        void main() {
          float ends = smoothstep(0.0, 0.1, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
          float bands = smoothstep(0.5, 1.0, fract(vUv.y * 4.5 + uTime * 0.8));
          gl_FragColor = vec4(uColor, uOpacity * ends * (0.42 + 0.58 * bands));
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    })),
  };

  const world = new Group();
  kit.scene.add(world);

  // ---- Floor: soft contact shadow and two rings, the outer one turning ----
  const floorShadow = mesh(G(new PlaneGeometry(SLAB_W * 1.45, SLAB_D * 1.75)), mat.shadow, world, false);
  floorShadow.rotation.x = -Math.PI / 2;
  floorShadow.position.y = 0.002;
  const circle = (r: number) => G(new BufferGeometry().setFromPoints(
    Array.from({ length: 180 }, (_, i) => new Vector3(Math.cos((i / 180) * Math.PI * 2) * r, 0, Math.sin((i / 180) * Math.PI * 2) * r)),
  ));
  const ring1 = new LineLoop(circle(5.05), mat.floor);
  const ring2 = new LineLoop(circle(5.55), mat.dash);
  ring2.computeLineDistances();
  for (const r of [ring1, ring2]) {
    r.position.y = 0.004;
    r.scale.z = 0.66;
  }
  world.add(ring1, ring2);

  // ---- The device: a browser window lying flat ----
  mesh(G(block(SLAB_W, SLAB_D, TOP, 0.55, 0.07)), mat.slab, world, false, true);
  const gridFront = SLAB_D / 2 - 0.32;
  const gridBack = BAR_Z + 0.5;
  const grid = mesh(G(new PlaneGeometry(SLAB_W - 0.8, gridFront - gridBack)), mat.grid, world, false);
  grid.rotation.x = -Math.PI / 2;
  grid.position.set(0, TOP + 0.003, (gridFront + gridBack) / 2);
  texDots.repeat.set((SLAB_W - 0.8) / 0.36, (gridFront - gridBack) / 0.36);
  const bar = mesh(G(block(SLAB_W - 0.5, 0.66, 0.05, 0.2, 0.015)), mat.chrome, world, false, true);
  bar.position.set(0, TOP, BAR_Z);
  const dotGeo = G(new CylinderGeometry(0.075, 0.075, 0.03, 24));
  for (let i = 0; i < 3; i++) mesh(dotGeo, mat.quiet, world, false).position.set(-SLAB_W / 2 + 0.62 + i * 0.25, BAR_TOP + 0.015, BAR_Z);
  const pill = mesh(G(block(2.3, 0.34, 0.035, 0.17, 0.01)), mat.porcelain, world, false, true);
  pill.position.set(-1.8, BAR_TOP, BAR_Z);
  const addressBar = mesh(G(new PlaneGeometry(2.16, 0.3)), mat.address, world, false);
  addressBar.rotation.x = -Math.PI / 2;
  addressBar.position.set(-1.8, BAR_TOP + 0.037, BAR_Z);

  // ---- Station 1: a folder of files on this device ----
  const folder = new Group();
  folder.position.set(X_FOLDER, TOP, ROW_Z);
  world.add(folder);
  const back = mesh(G(plate(roundedPoly([[-0.76, 0], [0.76, 0], [0.76, 1.02], [-0.1, 1.02], [-0.2, 1.15], [-0.76, 1.15]], 0.05), 0.04, 0.012)), mat.folderBack, folder, true, true);
  back.position.z = -0.24;
  back.rotation.x = -0.14;
  const sheet = mesh(G(plate(roundedPoly(docOutline(DOC_W, DOC_H - 0.08, DOC_CUT), 0.02), 0.02, 0.004)), mat.sheet, folder, true, true);
  sheet.position.set(-0.14, (DOC_H - 0.08) / 2 + 0.03, -0.13);
  sheet.rotation.set(-0.06, 0, 0.06);
  const frontPivot = new Group();
  frontPivot.position.z = 0.2;
  folder.add(frontPivot);
  mesh(G(plate(roundedPoly(rect(1.52, 0.8), 0.06), 0.04, 0.012)), mat.folderFront, frontPivot, true, true).position.y = 0.4;

  // ---- The document: two printed faces, swapped where it crosses the ring ----
  const doc = new Group();
  world.add(doc);
  const docGeo = G(plate(roundedPoly(docOutline(DOC_W, DOC_H, DOC_CUT), [0.03, 0.03, 0.008, 0.008, 0.03]), 0.03, 0.006));
  mesh(docGeo, mat.before, doc);
  mesh(docGeo, mat.after, doc);
  const foldTri = new Shape();
  foldTri.moveTo(DOC_W / 2 - DOC_CUT, DOC_H / 2);
  foldTri.lineTo(DOC_W / 2 - DOC_CUT, DOC_H / 2 - DOC_CUT);
  foldTri.lineTo(DOC_W / 2, DOC_H / 2 - DOC_CUT);
  foldTri.closePath();
  mesh(G(new ShapeGeometry(foldTri)), mat.fold, doc, false).position.z = 0.038;
  const outline = mesh(G(new ShapeGeometry(roundedPoly(docOutline(DOC_W + 0.1, DOC_H + 0.1, DOC_CUT + 0.04), 0.06))), mat.select, doc, false);
  outline.position.z = -0.018;

  // ---- A pointer that picks the file ----
  const pointer = new Group();
  world.add(pointer);
  const arrowPts = ([[0, 0], [0, -15], [4, -11.2], [7, -18], [9.4, -17], [6.6, -10.4], [11.4, -10.4]] as [number, number][]).map(
    ([x, y]) => [(x / 19) * 0.52, (y / 19) * 0.52] as [number, number],
  );
  const cx = arrowPts.reduce((s, p) => s + p[0], 0) / arrowPts.length;
  const cy = arrowPts.reduce((s, p) => s + p[1], 0) / arrowPts.length;
  mesh(G(plate(roundedPoly(arrowPts, 0.012), 0.035, 0.008)), mat.cursor, pointer, false);
  const edge = mesh(G(plate(roundedPoly(arrowPts.map(([x, y]) => [cx + (x - cx) * 1.22, cy + (y - cy) * 1.2]), 0.02), 0.02, 0.008)), mat.cursorEdge, pointer, false);
  edge.position.z = -0.022;

  // ---- Station 2: the worker, a ring the document passes through ----
  const base = mesh(G(new CylinderGeometry(1.06, 1.14, 0.22, 72)), mat.porcelain, world, true, true);
  base.position.set(0, TOP + 0.11, ROW_Z);
  const baseRing = mesh(G(new TorusGeometry(0.96, 0.02, 8, 120)), mat.baseGlow, world, false);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.set(0, TOP + 0.222, ROW_Z);
  const pool = mesh(G(new CircleGeometry(0.86, 64)), mat.pool, world, false);
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, TOP + 0.224, ROW_Z);
  const ring = new Group();
  ring.position.set(0, RING_Y, ROW_Z);
  ring.rotation.y = RING_TURN;
  world.add(ring);
  mesh(G(new TorusGeometry(RING_R, RING_TUBE, 28, 160)), mat.porcelain, ring);
  mesh(G(new TorusGeometry(RING_R - 0.1, 0.014, 8, 160)), mat.ringGlow, ring, false);
  const scan = mesh(G(new CircleGeometry(RING_R - 0.11, 72)), mat.scan, ring, false);
  scan.renderOrder = 2;
  const spinner = new Group();
  ring.add(spinner);
  const ledGeo = G(new BoxGeometry(0.05, 0.14, 0.04));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (const side of [-1, 1]) {
      const led = mesh(ledGeo, mat.led, spinner, false);
      led.position.set(Math.cos(a) * RING_R, Math.sin(a) * RING_R, side * (RING_TUBE - 0.004));
      led.rotation.z = a;
    }
  }

  // ---- The website: a globe on a stand, with a beam down to a socket on the browser bar ----
  const stand = mesh(G(new CylinderGeometry(0.92, 0.98, 0.14, 64)), mat.porcelain, world);
  stand.position.set(WEB_X, STAND_Y, SOCKET_Z);
  const standRim = mesh(G(new TorusGeometry(0.95, 0.018, 8, 100)), mat.rim, world, false);
  standRim.rotation.x = Math.PI / 2;
  standRim.position.set(WEB_X, STAND_Y + 0.07, SOCKET_Z);
  const globe = new Group();
  globe.position.set(WEB_X, GLOBE_Y, SOCKET_Z);
  globe.rotation.z = 0.32;
  world.add(globe);
  mesh(G(new SphereGeometry(0.62, 48, 32)), mat.porcelain, globe);
  const meridian = G(new TorusGeometry(0.628, 0.011, 6, 100));
  for (let i = 0; i < 3; i++) mesh(meridian, mat.accent, globe, false).rotation.y = (i * Math.PI) / 3;
  mesh(meridian, mat.accent, globe, false).rotation.x = Math.PI / 2;
  for (const y of [-0.31, 0.31]) {
    const lat = mesh(G(new TorusGeometry(Math.sqrt(0.628 ** 2 - y * y), 0.011, 6, 90)), mat.accent, globe, false);
    lat.rotation.x = Math.PI / 2;
    lat.position.y = y;
  }
  const beamLen = BEAM_TOP - SOCKET_TOP;
  const beam = mesh(G(new CylinderGeometry(0.2, 0.26, beamLen, 40, 1, true)), mat.beam, world, false);
  beam.position.set(WEB_X, SOCKET_TOP + beamLen / 2, SOCKET_Z);
  beam.renderOrder = 1;
  const socket = mesh(G(new CylinderGeometry(0.34, 0.4, 0.16, 48)), mat.porcelain, world, true, true);
  socket.position.set(WEB_X, BAR_TOP + 0.08, SOCKET_Z);
  const socketRing = mesh(G(new TorusGeometry(0.25, 0.022, 8, 48)), mat.socketGlow, world, false);
  socketRing.rotation.x = Math.PI / 2;
  socketRing.position.set(WEB_X, SOCKET_TOP + 0.002, SOCKET_Z);
  const socketCore = mesh(G(new CircleGeometry(0.16, 40)), mat.socketGlow, world, false);
  socketCore.rotation.x = -Math.PI / 2;
  socketCore.position.set(WEB_X, SOCKET_TOP + 0.004, SOCKET_Z);
  // A groove from the socket to the worker's base: tool code is handed to the worker.
  const toBase = new Vector3(-WEB_X, 0, ROW_Z - SOCKET_Z).normalize();
  const trackFrom = new Vector3(WEB_X, TOP + 0.006, SOCKET_Z).addScaledVector(toBase, 0.44);
  const trackTo = new Vector3(0, TOP + 0.006, ROW_Z).addScaledVector(toBase, -1.16);
  const track = mesh(G(new BoxGeometry(0.06, 0.012, trackFrom.distanceTo(trackTo))), mat.quiet, world, false, true);
  track.position.copy(trackFrom).lerp(trackTo, 0.5);
  track.rotation.y = Math.atan2(toBase.x, toBase.z);
  const pulse = mesh(G(new BoxGeometry(0.11, 0.035, 0.14)), mat.accent, world, false);
  pulse.rotation.y = track.rotation.y;
  const packetGeo = G(new RoundedBoxGeometry(0.2, 0.2, 0.2, 3, 0.045));
  const packets = Array.from({ length: 3 }, () => mesh(packetGeo, mat.accent, world));
  const moteGeo = G(new PlaneGeometry(0.075, 0.075));
  const motes = Array.from({ length: 10 }, () => mesh(moteGeo, mat.mote, world, false));
  const sparks = Array.from({ length: 14 }, (_, i) => {
    const a = i * 2.39996;
    const z = 1 - (2 * (i + 0.5)) / 14;
    const r = Math.sqrt(1 - z * z);
    return { o: mesh(moteGeo, mat.mote, world, false), d: new Vector3(Math.cos(a) * r * 0.5, z, Math.sin(a) * r) };
  });

  // ---- Station 3: a pad with a slot; the download arrow presses the file in ----
  const pad = mesh(G(block(1.8, 1.25, 0.26, 0.2, 0.04)), mat.porcelain, world, true, true);
  pad.position.set(X_PAD, TOP, ROW_Z);
  const slot = mesh(G(block(1.14, 0.14, 0.01, 0.06, 0)), mat.slot, world, false);
  slot.position.set(X_PAD, PAD_TOP + 0.001, ROW_Z);
  const strip = mesh(G(new BoxGeometry(1.0, 0.036, 0.012)), mat.padGlow, world, false);
  strip.position.set(X_PAD, TOP + 0.13, ROW_Z + 0.631);
  const arrowGeo = G(plate(roundedPoly([[-0.11, 0.42], [0.11, 0.42], [0.11, 0.04], [0.3, 0.04], [0, -0.38], [-0.3, 0.04], [-0.11, 0.04]], 0.035), 0.14, 0.03));
  arrowGeo.translate(0, 0, -0.07);
  const arrow = mesh(arrowGeo, mat.accent, world);

  // ---- Theme ----
  let palette = initial;
  function paint(p: Palette) {
    palette = p;
    const c = (hex: string) => new Color(hex);
    const mix = (a: string, b: string, k: number) => new Color(a).lerp(new Color(b), k);
    const accent = c(p.primary);
    const ground = p.dark ? p.surfaceMuted : p.surface;
    mat.slab.color.copy(p.dark ? mix(p.surface, p.surfaceMuted, 0.7) : c(p.surface));
    mat.porcelain.color.copy(p.dark ? mix(p.surfaceMuted, p.lineStrong, 0.45) : mix(p.surface, p.primary, 0.07));
    mat.chrome.color.copy(c(p.dark ? p.line : p.surfaceMuted));
    mat.quiet.color.copy(c(p.lineStrong));
    mat.folderBack.color.copy(mix(ground, p.primary, p.dark ? 0.42 : 0.3));
    mat.folderFront.color.copy(mix(ground, p.primary, p.dark ? 0.3 : 0.18));
    mat.sheet.color.copy(mix(p.paper, p.paperLine, 0.25));
    mat.fold.color.copy(c(p.paperFold));
    mat.cursor.color.copy(c(p.ink));
    mat.cursorEdge.color.copy(c(p.surface));
    mat.slot.color.copy(c(p.dark ? p.canvas : p.ink));
    mat.shadow.color.copy(c(p.dark ? "#000000" : p.ink));
    mat.shadow.opacity = p.dark ? 0.55 : 0.2;
    mat.grid.color.copy(c(p.lineStrong));
    mat.grid.opacity = p.dark ? 0.5 : 0.75;
    mat.accent.color.copy(accent);
    mat.accent.emissive.copy(accent);
    mat.accent.emissiveIntensity = p.dark ? 0.5 : 0.16;
    mat.led.color.copy(accent);
    mat.led.emissive.copy(accent);
    for (const m of [mat.select, mat.ringGlow, mat.baseGlow, mat.pool, mat.socketGlow, mat.padGlow, mat.rim, mat.scan, mat.mote]) m.color.copy(accent);
    mat.floor.color.copy(accent);
    mat.floor.opacity = p.dark ? 0.32 : 0.22;
    mat.dash.color.copy(accent);
    mat.dash.opacity = p.dark ? 0.4 : 0.3;
    mat.mote.opacity = p.dark ? 0.9 : 0.75;
    mat.beam.uniforms.uColor.value.copy(accent);
    // Light adds up on a dark stage; on a light one it would wash out.
    const blend = p.dark ? AdditiveBlending : NormalBlending;
    for (const m of [mat.beam, mat.scan, mat.mote, mat.pool, mat.select]) {
      m.blending = blend;
      m.needsUpdate = true;
    }
    kit.light(p);
    drawPage(pageBefore, p, { tone: "muted" });
    drawPage(pageAfter, p, { tone: "accent", highlight: true, signature: true, check: true });
    drawAddress(address, p);
    texBefore.needsUpdate = texAfter.needsUpdate = texAddress.needsUpdate = true;
  }
  paint(initial);

  const FIT = [
    ...[-1, 1].flatMap((sx) => [-1, 1].flatMap((sz) => [0, TOP].map((y) => new Vector3((sx * SLAB_W) / 2, y, (sz * SLAB_D) / 2)))),
    new Vector3(WEB_X, GLOBE_Y + 0.72, SOCKET_Z),
    new Vector3(WEB_X - 0.98, STAND_Y, SOCKET_Z),
    new Vector3(WEB_X + 0.98, STAND_Y, SOCKET_Z),
    new Vector3(X_PAD, ARROW_Y + 0.5, ROW_Z),
  ];

  // ---- Pose everything for a moment in the loop ----
  let spin = 0;
  const v = new Vector3();

  function pose(t: number, first: boolean, clock: number, dt: number): Frame {
    // Document path
    const glide = span(t, 2.6, 4.2);
    const toPad = span(t, 8.4, 9.6);
    const save = span(t, 9.6, 10.7);
    let x = X_FOLDER;
    let y = REST_Y;
    let tilt = 0;
    let alpha = 1;
    if (t < 2.6) y = lerp(REST_Y, LIFT_Y, out(span(t, 1.55, 2.6)));
    else if (t < 4.2) {
      const e = inOut(glide);
      x = lerp(X_FOLDER, X_IN, e);
      y = lerp(LIFT_Y, RING_Y, e) + Math.sin(Math.PI * e) * 0.22;
      tilt = -Math.sin(Math.PI * e) * 0.1;
    } else if (t < 8.4) {
      x = lerp(X_IN, X_OUT, inOut(span(t, 5, 7.6)));
      y = RING_Y;
    } else if (t < 9.6) {
      const e = inOut(toPad);
      x = lerp(X_OUT, X_PAD, e);
      y = RING_Y + Math.sin(Math.PI * e) * 0.16;
      tilt = -Math.sin(Math.PI * e) * 0.08;
    } else if (t < 10.7) {
      x = X_PAD;
      y = lerp(RING_Y, SUNK_Y, clamp((save - 0.3) / 0.7) ** 2);
    } else if (t >= 12) {
      const e = out(span(t, 12, 12.9));
      y = lerp(REST_Y - 0.6, REST_Y, e);
      alpha = e;
    }
    const docTop = y + DOC_H / 2;
    y += Math.sin(clock * 2.3) * 0.035 * bump(t, 2.6, 3.1, 9.1, 9.6);
    doc.visible = t < 10.7 || t >= 12;
    doc.position.set(x, y, ROW_Z);
    doc.rotation.set(0, DOC_TURN, tilt);
    mat.before.opacity = mat.after.opacity = mat.fold.opacity = alpha;
    mat.select.opacity = bump(t, 1.3, 1.5, 3.6, 4.2) * (palette.dark ? 0.85 : 1);
    outline.visible = mat.select.opacity > 0.01;

    // Pointer: glides in, clicks, follows the lift, fades
    const cin = span(t, 0.3, 1.2);
    const press = Math.sin(Math.PI * span(t, 1.2, 1.55));
    const cout = span(t, 1.8, 2.35);
    pointer.visible = t > 0.3 && t < 2.35;
    pointer.position.set(
      lerp(X_FOLDER + 1.7, X_FOLDER + 0.16, out(cin)) + 0.4 * cout,
      lerp(TOP + 2.7, REST_Y + 0.44, out(cin)) + (t > 1.55 ? docTop - REST_Y - DOC_H / 2 : 0) + 0.2 * cout,
      lerp(ROW_Z + 1.1, ROW_Z + 0.16, out(cin)) - 0.06 * press,
    );
    pointer.rotation.set(-0.1, DOC_TURN + 0.25, 0.12);
    pointer.scale.setScalar(1 - 0.14 * press);
    mat.cursor.opacity = mat.cursorEdge.opacity = clamp(cin * 4) * (1 - cout);

    // Folder opens as the file leaves, and again as the original settles back
    frontPivot.rotation.x = 0.2 + 0.34 * bump(t, 1.5, 2, 3, 3.6) + 0.24 * bump(t, 11.9, 12.2, 12.6, 12.95);

    // Worker: wakes, spins and scans while the file passes through
    const act = bump(t, 4.5, 5, 7.7, 8.5);
    spin += dt * (0.25 + 6 * act);
    spinner.rotation.z = spin;
    mat.ringGlow.opacity = 0.2 + 0.8 * act;
    mat.baseGlow.opacity = 0.22 + 0.78 * act;
    mat.pool.opacity = act * (palette.dark ? 0.3 : 0.16);
    mat.led.emissiveIntensity = (palette.dark ? 0.25 : 0.06) + act * (palette.dark ? 1.5 : 0.85);
    const crossing = t > 4.2 && t < 8.4 ? clamp(1 - Math.abs(x) / 0.6) : 0;
    mat.scan.opacity = act * (0.07 + 0.45 * crossing);

    // Tool code arrives from the website on the first pass only: it's cached after that
    let flash = 0;
    packets.forEach((pk, i) => {
      const start = 4.25 + i * 0.24;
      const land = start + 0.62;
      pk.visible = first && t >= start && t < land + 0.12;
      if (pk.visible) {
        const k = span(t, start, land);
        pk.position.set(WEB_X, lerp(BEAM_TOP - 0.15, SOCKET_TOP + 0.1, k * k), SOCKET_Z);
        pk.rotation.set(t * 3 + i, t * 2.2 + i, 0);
        pk.scale.setScalar(t > land ? 1 - (t - land) / 0.12 : 1);
      }
      if (first && t > land) flash = Math.max(flash, Math.exp(-(t - land) * 5));
    });
    mat.socketGlow.opacity = 0.3 + 0.7 * flash;
    mat.beam.uniforms.uTime.value = clock;
    mat.beam.uniforms.uOpacity.value = (palette.dark ? 0.32 : 0.22) + (first ? 0.25 * bump(t, 4.1, 4.3, 5.1, 5.5) : 0);
    pulse.visible = t > 4.8 && t < 5.25;
    pulse.position.lerpVectors(trackFrom, trackTo, span(t, 4.8, 5.25)).setY(TOP + 0.02);

    // Download: the arrow presses the file into the slot, then lifts away
    let ay = ARROW_Y + Math.sin(clock * 2.6) * 0.05 * (t < 9.6 ? 1 : smooth(span(t, 11.5, 12.1)));
    if (t >= 9.6 && t < 10.7) {
      const touch = Math.max(docTop, PAD_TOP + 0.08) + ARROW_HALF;
      ay = save < 0.3 ? lerp(ay, touch, inOut(save / 0.3)) : touch;
    } else if (t >= 10.7 && t < 11.5) ay = lerp(PAD_TOP + 0.08 + ARROW_HALF, ARROW_Y, inOut(span(t, 10.7, 11.5)));
    arrow.position.set(X_PAD, ay, ROW_Z);
    arrow.rotation.y = Math.sin(clock * 0.9) * 0.35;
    mat.padGlow.opacity = 0.22 + 0.78 * bump(t, 10.3, 10.55, 11.4, 12);

    // The session's memory is released: sparks scatter from the worker and vanish
    const sc = span(t, 11.2, 12.2);
    for (const [i, s] of sparks.entries()) {
      s.o.visible = sc > 0 && sc < 1;
      const r = 0.2 + out(sc) * 1.05;
      s.o.position.set(s.d.x * r, RING_Y + s.d.y * r * 0.8, ROW_Z + s.d.z * r);
      s.o.scale.setScalar((1 - sc) * 1.3);
      s.o.rotation.set(t * 2 + i, t * 1.4 + i, 0);
    }

    // Ambient: specks drifting down the beam, the globe turning, the outer ring
    motes.forEach((q, i) => {
      const ph = (clock * 0.16 + i / motes.length) % 1;
      const a = i * 2.39996 + clock * 0.35;
      const r = 0.36 + (i % 3) * 0.13;
      q.position.set(WEB_X + Math.cos(a) * r, lerp(BEAM_TOP - 0.2, SOCKET_TOP + 0.35, ph), SOCKET_Z + Math.sin(a) * r);
      q.scale.setScalar(Math.sin(Math.PI * ph));
      q.rotation.set(clock + i, clock * 0.7 + i, 0);
    });
    globe.rotation.y = clock * 0.28;
    globe.position.y = GLOBE_Y + Math.sin(clock * 1.3) * 0.05;
    ring2.rotation.y = clock * 0.04;

    // Labels for the HTML layer
    const step = t < STEP_AT[1] ? 0 : t < STEP_AT[2] ? 1 : 2;
    const text =
      t >= 1.3 && t < 2.4 ? "report.pdf · on this device"
      : t >= 2.4 && t < 5 ? "Reading it into memory"
      : t >= 5 && t < 8.4 ? "Working in your browser"
      : t >= 8.4 && t < 9.9 ? "Done. Nothing was uploaded"
      : t >= 9.9 && t < 11.2 ? "Saved to this device"
      : t >= 11.2 && t < 12.2 ? "Memory cleared"
      : "";
    const chip = text
      ? {
        text,
        at: project(
          t < 9.9 ? v.set(x, docTop + 0.3, ROW_Z)
          : t < 11.2 ? v.set(X_PAD, PAD_TOP + 0.9, ROW_Z)
          : v.set(0, RING_Y + RING_R + 0.35, ROW_Z),
        ),
      }
      : null;
    return {
      step,
      progress: span(t, STEP_AT[step], STEP_AT[step + 1]),
      host: project(v.set(WEB_X + 1.02, globe.position.y, SOCKET_Z)),
      hostTop: project(v.set(WEB_X, GLOBE_Y + 0.84, SOCKET_Z)),
      beam: project(v.set(WEB_X - 0.34, BEAM_TOP - 0.42, SOCKET_Z)),
      device: project(v.set(-SLAB_W / 2 + 1.2, TOP / 2, SLAB_D / 2)),
      chip,
      tool: first && t >= 4.3 && t < 5.8 ? { text: "Tool code · downloaded once", at: project(v.set(WEB_X + 0.45, SOCKET_TOP + 0.3, SOCKET_Z)) } : null,
    };
  }

  return runScene(
    kit,
    (clock, dt, still) => {
      const at = still ? LOOP + STILL_AT : clock;
      const n = Math.floor(at / LOOP);
      kit.orbit(AZ, EL, clock, still);
      const frame = pose(at - n * LOOP, n === 0, at, dt);
      kit.renderer.render(kit.scene, kit.camera);
      onFrame(frame);
    },
    {
      // Compact stages zoom in a little and leave room above the globe for its label.
      resize: (_w, _h, compact) => kit.fit(FIT, AZ, EL, { x: 0.04, top: compact ? 0.2 : 0.06, bottom: 0.07 }, compact ? 1.16 : 1),
      paint,
    },
  );
};

/** The browser's address bar: a padlock and a blurred address. */
function drawAddress(c: HTMLCanvasElement, p: Palette) {
  const x = c.getContext("2d")!;
  x.clearRect(0, 0, c.width, c.height);
  x.fillStyle = p.lineStrong;
  x.strokeStyle = p.lineStrong;
  x.lineWidth = 5;
  x.beginPath();
  x.arc(40, 24, 9, Math.PI, 0);
  x.stroke();
  x.beginPath();
  x.roundRect(27, 24, 26, 20, 4);
  x.fill();
  x.beginPath();
  x.roundRect(72, 23, 300, 12, 6);
  x.fill();
}
