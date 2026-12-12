// The hero: PDF sheets on a paper-ream plinth, merged, fanned apart (split),
// locked with a password and signed, in one fast loop.
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, DoubleSide,
  Group, LineDashedMaterial, LineLoop, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NormalBlending,
  PlaneGeometry, RingGeometry, Shape, ShapeGeometry, TorusGeometry, TubeGeometry, Vector3,
} from "three";
import {
  block, bump, canvas2d, createKit, docOutline, drawPage, inOut, lerp, out, outBack, plate, rect, roundedPoly, runScene,
  smooth, span, type CreateScene, type Palette,
} from "./scene-kit";

const LOOP = 11;
const STILL_AT = 6.9;
const DOC_W = 1.38;
const DOC_H = 1.84;
const DOC_CUT = 0.3;
const FACE_Z = 0.042;
const PLINTH = 3.7;
const LAYERS = 6;
const LAYER_H = 0.075;
const TOP = LAYERS * LAYER_H;
const HOVER = TOP + 1.36;
const LEAN = -0.2;
const AZ = 0.62;
const EL = 0.5;

interface Pose {
  x: number;
  y: number;
  z: number;
  ry: number;
  rz: number;
}
const P = (x: number, y: number, z: number, ry: number, rz: number): Pose => ({ x, y, z, ry, rz });
// Three sheets: A (blue) in front, B (teal) and C (grey) behind.
const APART = [P(-1.12, HOVER - 0.06, 0.14, 0.52, 0.12), P(1.12, HOVER + 0.06, -0.24, 0.18, -0.12), P(0.18, HOVER + 0.1, -0.1, 0.35, -0.08)];
const PILE = [P(0, HOVER, 0.06, 0.35, 0), P(0.09, HOVER + 0.06, -0.02, 0.35, -0.045), P(0.18, HOVER + 0.12, -0.1, 0.35, -0.09)];
const FAN = [P(-0.98, HOVER - 0.1, 0.16, 0.42, 0.3), P(0, HOVER + 0.15, 0, 0.35, 0), P(0.98, HOVER - 0.1, -0.16, 0.28, -0.3)];
const mixPose = (a: Pose, b: Pose, k: number): Pose =>
  P(lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k), lerp(a.ry, b.ry, k), lerp(a.rz, b.rz, k));

export const createHeroScene: CreateScene<null> = (canvas, initial, onFrame) => {
  const kit = createKit(canvas, 26, 5);
  const { G, M, mesh } = kit;

  const pages = [canvas2d(600, 800), canvas2d(600, 800), canvas2d(600, 800)];
  const pageTex = pages.map((c) => kit.pageTexture(c, DOC_W, DOC_H));
  const lockCanvas = canvas2d(600, 800);
  const lockTex = kit.texture(lockCanvas);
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
    layerA: M(new MeshStandardMaterial({ roughness: 0.7 })),
    layerB: M(new MeshStandardMaterial({ roughness: 0.7 })),
    top: M(new MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.3 })),
    pages: pageTex.map((map) => M(new MeshStandardMaterial({ roughness: 0.8, map }))),
    fold: M(new MeshStandardMaterial({ roughness: 0.7 })),
    lockWash: M(new MeshBasicMaterial({ map: lockTex, transparent: true, depthWrite: false })),
    accent: M(new MeshStandardMaterial({ roughness: 0.3, metalness: 0.1 })),
    steel: M(new MeshPhysicalMaterial({ roughness: 0.25, metalness: 0.6, clearcoat: 0.5 })),
    ink: M(new MeshStandardMaterial({ roughness: 0.4 })),
    ink2: M(new MeshBasicMaterial({ transparent: true, toneMapped: false })),
    highlight: M(new MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false })),
    pulse: M(new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false })),
    mote: M(new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false })),
    pool: M(new MeshBasicMaterial({ map: texSoft, transparent: true, depthWrite: false, toneMapped: false })),
    shadow: M(new MeshBasicMaterial({ map: texSoft, transparent: true, depthWrite: false })),
    dash: M(new LineDashedMaterial({ transparent: true, dashSize: 0.2, gapSize: 0.16 })),
  };

  const world = new Group();
  kit.scene.add(world);

  // ---- Floor and plinth: a short ream of paper ----
  const floorShadow = mesh(G(new PlaneGeometry(PLINTH * 1.9, PLINTH * 1.9)), mat.shadow, world, false);
  floorShadow.rotation.x = -Math.PI / 2;
  floorShadow.position.y = 0.002;
  const ring = new LineLoop(
    G(new BufferGeometry().setFromPoints(Array.from({ length: 160 }, (_, i) => new Vector3(Math.cos((i / 160) * Math.PI * 2) * 3.0, 0, Math.sin((i / 160) * Math.PI * 2) * 3.0)))),
    mat.dash,
  );
  ring.computeLineDistances();
  ring.position.y = 0.004;
  world.add(ring);
  for (let i = 0; i < LAYERS; i++) {
    const inset = i % 2 ? 0.035 : 0;
    const layer = mesh(G(block(PLINTH - inset, PLINTH - inset, LAYER_H - 0.006, 0.55, 0.012)), i === LAYERS - 1 ? mat.top : i % 2 ? mat.layerB : mat.layerA, world, i === LAYERS - 1, true);
    layer.position.y = i * LAYER_H;
  }
  const pool = mesh(G(new PlaneGeometry(3.0, 3.0)), mat.pool, world, false);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = TOP + 0.003;
  const pulses = Array.from({ length: 2 }, () => {
    const r = mesh(G(new RingGeometry(0.96, 1.0, 96)), mat.pulse, world, false);
    r.rotation.x = -Math.PI / 2;
    r.position.y = TOP + 0.006;
    return r;
  });

  // ---- Sheets ----
  const docGeo = G(plate(roundedPoly(docOutline(DOC_W, DOC_H, DOC_CUT), [0.04, 0.04, 0.01, 0.01, 0.04]), 0.03, 0.006));
  const foldTri = new Shape();
  foldTri.moveTo(DOC_W / 2 - DOC_CUT, DOC_H / 2);
  foldTri.lineTo(DOC_W / 2 - DOC_CUT, DOC_H / 2 - DOC_CUT);
  foldTri.lineTo(DOC_W / 2, DOC_H / 2 - DOC_CUT);
  foldTri.closePath();
  const foldGeo = G(new ShapeGeometry(foldTri));
  const sheets = mat.pages.map((m) => {
    const g = new Group();
    world.add(g);
    mesh(docGeo, m, g);
    mesh(foldGeo, mat.fold, g, false).position.z = FACE_Z - 0.002;
    return g;
  });
  const [sheetA, , sheetC] = sheets;

  // On sheet A: the password wash, a highlight and a signature drawn by a pen.
  const wash = mesh(G(new PlaneGeometry(DOC_W - 0.06, DOC_H - 0.06)), mat.lockWash, sheetA, false);
  wash.position.z = FACE_Z + 0.002;
  const hlGeo = G(new PlaneGeometry(1, 0.075));
  hlGeo.translate(0.5, 0, 0);
  const highlight = mesh(hlGeo, mat.highlight, sheetA, false);
  const sx = DOC_W / 1.2;
  const sy = DOC_H / 1.6;
  highlight.position.set(-0.51 * sx, 0.108 * sy, FACE_Z + 0.003);
  const curve = new CatmullRomCurve3(
    [[-0.46, -0.6], [-0.38, -0.47], [-0.34, -0.58], [-0.29, -0.66], [-0.21, -0.5], [-0.15, -0.6], [-0.07, -0.55], [0, -0.63], [0.08, -0.52], [0.17, -0.58], [0.26, -0.55]]
      .map(([x, y]) => new Vector3(x * sx, y * sy, FACE_Z + 0.006)),
  );
  const sigGeo = G(new TubeGeometry(curve, 180, 0.012, 6, false));
  const sigCount = sigGeo.index!.count;
  const signature = mesh(sigGeo, mat.ink2, sheetA, false);

  // ---- Padlock ----
  const lock = new Group();
  sheetA.add(lock);
  const bodyGeo = G(plate(roundedPoly(rect(0.56, 0.46), 0.09), 0.16, 0.03));
  bodyGeo.translate(0, 0, -0.08);
  mesh(bodyGeo, mat.accent, lock);
  const keyhole = mesh(G(new CircleGeometry(0.055, 24)), mat.ink, lock, false);
  keyhole.position.set(0, 0.03, 0.112);
  const keySlot = mesh(G(new BoxGeometry(0.04, 0.12, 0.004)), mat.ink, lock, false);
  keySlot.position.set(0, -0.04, 0.112);
  const shackle = new Group();
  lock.add(shackle);
  const arc = mesh(G(new TorusGeometry(0.17, 0.048, 16, 48, Math.PI)), mat.steel, shackle);
  arc.position.y = 0.36;
  for (const sx of [-0.17, 0.17]) mesh(G(new CylinderGeometry(0.048, 0.048, 0.22, 20)), mat.steel, shackle).position.set(sx, 0.25, 0);

  // ---- Pen ----
  const pen = new Group();
  sheetA.add(pen);
  const penBody = new Group();
  pen.add(penBody);
  penBody.rotation.set(0.55, 0, -0.62);
  const tip = mesh(G(new CylinderGeometry(0.05, 0.012, 0.14, 20)), mat.steel, penBody);
  tip.position.y = 0.07;
  const grip = mesh(G(new CylinderGeometry(0.06, 0.05, 0.22, 24)), mat.accent, penBody);
  grip.position.y = 0.25;
  const barrel = mesh(G(new CylinderGeometry(0.06, 0.06, 0.62, 24)), mat.ink, penBody);
  barrel.position.y = 0.67;
  const cap = mesh(G(new CylinderGeometry(0.062, 0.062, 0.08, 24)), mat.accent, penBody);
  cap.position.y = 1.0;

  // ---- Particles: sparks on merge, motes rising around the plinth ----
  const moteGeo = G(new PlaneGeometry(0.07, 0.07));
  const sparks = Array.from({ length: 12 }, (_, i) => ({
    o: mesh(moteGeo, mat.mote, world, false),
    d: new Vector3(Math.cos(i * 2.39996), 0.35 * Math.sin(i * 1.7), Math.sin(i * 2.39996)),
  }));
  const motes = Array.from({ length: 14 }, () => mesh(moteGeo, mat.mote, world, false));

  // ---- Theme ----
  let palette = initial;
  function paint(p: Palette) {
    palette = p;
    const c = (hex: string) => new Color(hex);
    const mix = (a: string, b: string, k: number) => new Color(a).lerp(new Color(b), k);
    const accent = c(p.primary);
    const ground = p.dark ? p.surfaceMuted : p.surface;
    mat.layerA.color.copy(mix(ground, p.primary, p.dark ? 0.22 : 0.3));
    mat.layerB.color.copy(mix(ground, p.primary, p.dark ? 0.38 : 0.46));
    mat.top.color.copy(mix(ground, p.primary, p.dark ? 0.12 : 0.1));
    mat.fold.color.copy(c(p.paperFold));
    mat.accent.color.copy(accent);
    mat.accent.emissive.copy(accent);
    mat.accent.emissiveIntensity = p.dark ? 0.35 : 0.12;
    mat.steel.color.copy(mix(p.lineStrong, p.surface, 0.3));
    mat.ink.color.copy(c(p.dark ? p.canvas : p.ink));
    for (const m of [mat.ink2, mat.highlight, mat.pulse, mat.mote, mat.pool]) m.color.copy(accent);
    mat.pool.opacity = p.dark ? 0.22 : 0.1;
    mat.mote.opacity = p.dark ? 0.85 : 0.7;
    mat.shadow.color.copy(c(p.dark ? "#000000" : p.ink));
    mat.shadow.opacity = p.dark ? 0.6 : 0.22;
    mat.dash.color.copy(accent);
    mat.dash.opacity = p.dark ? 0.45 : 0.32;
    const blend = p.dark ? AdditiveBlending : NormalBlending;
    for (const m of [mat.pulse, mat.mote, mat.pool]) {
      m.blending = blend;
      m.needsUpdate = true;
    }
    kit.light(p);
    // A little less fill than the other scenes, so the sheets cast clear shadows.
    kit.hemi.intensity = p.dark ? 0.62 : 0.85;
    kit.scene.environmentIntensity = p.dark ? 0.38 : 0.55;
    drawPage(pages[0], p, { tone: "accent" });
    drawPage(pages[1], p, { tone: "success" });
    drawPage(pages[2], p, { tone: "muted" });
    drawLockWash(lockCanvas, p);
    pageTex.forEach((t) => (t.needsUpdate = true));
    lockTex.needsUpdate = true;
  }
  paint(initial);

  const FIT = [
    ...[-1, 1].flatMap((sx) => [-1, 1].flatMap((sz) => [0, TOP].map((y) => new Vector3((sx * PLINTH) / 2, y, (sz * PLINTH) / 2)))),
    new Vector3(-1.9, HOVER + 1.0, 0.1),
    new Vector3(1.9, HOVER + 1.0, -0.1),
    new Vector3(0, HOVER + 1.15, 0),
  ];
  function pose(t: number, clock: number) {
    // Which arrangement the sheets are in, and how far between two.
    const toPile = inOut(span(t, 0.5, 1.4));
    const toFan = outBack(span(t, 3.1, 4.0));
    const backToPile = inOut(span(t, 5.0, 5.7));
    const toApart = inOut(span(t, 10.2, 11));
    sheets.forEach((s, i) => {
      let q: Pose;
      if (t < 3.1) q = mixPose(APART[i], PILE[i], toPile);
      else if (t < 5.0) q = mixPose(PILE[i], FAN[i], toFan);
      else if (t < 10.2) q = mixPose(FAN[i], PILE[i], backToPile);
      else q = mixPose(PILE[i], APART[i], toApart);
      const bob = Math.sin(clock * 1.9 + i * 1.3) * 0.035;
      s.position.set(q.x, q.y + bob, q.z);
      s.rotation.set(LEAN, q.ry, q.rz);
    });
    // C only exists while the merged file is split into three
    const cScale = smooth(span(t, 2.75, 3.15)) * (1 - smooth(span(t, 10.2, 10.7)));
    sheetC.visible = cScale > 0.01;
    sheetC.scale.setScalar(Math.max(cScale, 0.01));

    // Pulses on the plinth: merging, and the lock clicking shut
    const p1 = span(t, 1.35, 2.3);
    const p2 = span(t, 6.5, 7.5);
    [p1, p2].forEach((k, i) => {
      const r = pulses[i];
      r.visible = k > 0 && k < 1;
      r.scale.setScalar(0.7 + out(k) * 1.4);
    });
    mat.pulse.opacity = Math.max(p1 > 0 && p1 < 1 ? 1 - p1 : 0, p2 > 0 && p2 < 1 ? 1 - p2 : 0) * (palette.dark ? 0.9 : 0.7);
    const sk = span(t, 1.35, 2.1);
    for (const [i, s] of sparks.entries()) {
      s.o.visible = sk > 0 && sk < 1;
      const r = 0.5 + out(sk) * 1.3;
      s.o.position.set(s.d.x * r, HOVER + s.d.y * r, s.d.z * r * 0.6);
      s.o.scale.setScalar((1 - sk) * 1.4);
      s.o.rotation.set(clock * 3 + i, clock * 2 + i, 0);
    }

    // Padlock: drops onto the front sheet, the shackle snaps shut, then it lifts away
    const drop = span(t, 5.7, 6.4);
    const lift = span(t, 7.8, 8.3);
    lock.visible = t > 5.7 && t < 8.3;
    lock.position.set(0, lerp(2.6, -0.16, outBack(drop)) + out(lift) * 1.6, FACE_Z + 0.12);
    lock.scale.setScalar(1 - 0.6 * lift);
    shackle.position.y = lerp(0.14, 0, smooth(span(t, 6.38, 6.52)));
    mat.lockWash.opacity = bump(t, 6.45, 6.85, 7.8, 8.2);

    // Pen: signs along the curve while a line is highlighted, then leaves
    const sign = span(t, 8.7, 9.8);
    const enter = out(span(t, 8.25, 8.7));
    const leave = inOut(span(t, 9.8, 10.25));
    pen.visible = t > 8.25 && t < 10.25;
    const at = curve.getPointAt(Math.min(sign, 0.999));
    pen.position.set(at.x + (1 - enter) * 1.6 + leave * 1.4, at.y + (1 - enter) * 1.2 + leave * 1.0 + 0.02 * Math.sin(sign * 60), at.z + 0.01);
    signature.geometry.setDrawRange(0, Math.floor(sigCount * sign / 3) * 3);
    signature.visible = t > 8.7;
    const fade = 1 - smooth(span(t, 10.2, 10.6));
    mat.ink2.opacity = fade;
    highlight.scale.x = 0.0001 + 0.94 * sx * smooth(span(t, 9.0, 9.7));
    highlight.visible = t > 9.0;
    mat.highlight.opacity = 0.32 * fade;

    // Ambient
    motes.forEach((q, i) => {
      const ph = (clock * 0.12 + i / motes.length) % 1;
      const a = i * 2.39996 + clock * 0.15;
      const r = 1.85 + (i % 3) * 0.22;
      q.position.set(Math.cos(a) * r, TOP + 0.2 + ph * 2.6, Math.sin(a) * r);
      q.scale.setScalar(Math.sin(Math.PI * ph));
      q.rotation.set(clock + i, clock * 0.7 + i, 0);
    });
    ring.rotation.y = clock * 0.05;
  }

  return runScene(
    kit,
    (clock, _dt, still) => {
      const at = still ? STILL_AT : clock % LOOP;
      kit.orbit(AZ, EL, clock, still);
      pose(at, still ? STILL_AT : clock);
      kit.renderer.render(kit.scene, kit.camera);
      onFrame(null);
    },
    { resize: () => kit.fit(FIT, AZ, EL, { x: 0.05, top: 0.06, bottom: 0.06 }), paint },
  );
};

/** A protected page: the text washed out behind a password field. */
function drawLockWash(c: HTMLCanvasElement, p: Palette) {
  const x = c.getContext("2d")!;
  x.clearRect(0, 0, c.width, c.height);
  x.fillStyle = p.paper;
  x.globalAlpha = 0.86;
  x.beginPath();
  x.roundRect(0, 0, c.width, c.height, 20);
  x.fill();
  x.globalAlpha = 1;
  x.fillStyle = p.surface;
  x.strokeStyle = p.primary;
  x.lineWidth = 6;
  x.beginPath();
  x.roundRect(90, 560, 420, 92, 46);
  x.fill();
  x.stroke();
  x.fillStyle = p.ink;
  for (let i = 0; i < 6; i++) {
    x.beginPath();
    x.arc(170 + i * 52, 606, 13, 0, Math.PI * 2);
    x.fill();
  }
}
