// "Privacy is built in": documents orbit inside a sealed glass dome (the
// browser on this device). Around it, the loop walks through the four facts:
// no server receives files, no account, nothing kept once the tab closes (a
// clear sweep), and
// labelled downloads that only ever come in through the top.
import {
  AdditiveBlending, BoxGeometry, Color, CylinderGeometry, DoubleSide, Group, MeshBasicMaterial, MeshPhysicalMaterial,
  MeshStandardMaterial, NormalBlending, PlaneGeometry, RingGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  bump, canvas2d, createKit, docOutline, drawPage, lerp, out, plate, roundedPoly, runScene, smooth, span,
  type CreateScene, type Palette, type Point,
} from "./scene-kit";

export interface PrivacyFrame {
  /** Which fact the loop is showing (0–3), and how far through it. */
  phase: number;
  progress: number;
  chip: { text: string; at: Point } | null;
}

const LOOP = 12;
const PHASE = 3;
const STILL_AT = 1.6;
const BASE_R = 2.1;
const BASE_H = 0.36;
const DOME_R = 1.95;
const DOC_W = 0.74;
const DOC_H = 0.98;
const DOC_CUT = 0.17;
const ORBIT_Y = BASE_H + 0.95;
const GATE_Y = BASE_H + DOME_R;
const CLOUD = new Vector3(2.05, 2.62, -0.7);
const CARD = new Vector3(-2.2, 1.62, 0.55);
const AZ = 0.38;
const EL = 0.34;

export const createPrivacyScene: CreateScene<PrivacyFrame> = (canvas, initial, onFrame) => {
  const kit = createKit(canvas, 28, 5);
  const { G, M, mesh, project } = kit;

  const pages = [canvas2d(600, 800), canvas2d(600, 800), canvas2d(600, 800)];
  const pageTex = pages.map((c) => kit.pageTexture(c, DOC_W, DOC_H));
  const cardCanvas = canvas2d(512, 320);
  const cardTex = kit.texture(cardCanvas);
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
    porcelain: M(new MeshPhysicalMaterial({ roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.25 })),
    pages: pageTex.map((map) => M(new MeshStandardMaterial({ roughness: 0.8, map, transparent: true }))),
    glow: M(new MeshBasicMaterial({ transparent: true, toneMapped: false })),
    gate: M(new MeshBasicMaterial({ transparent: true, toneMapped: false })),
    accent: M(new MeshStandardMaterial({ roughness: 0.32, metalness: 0.05 })),
    ghost: M(new MeshStandardMaterial({ roughness: 0.6, transparent: true })),
    card: M(new MeshBasicMaterial({ map: cardTex, transparent: true })),
    slash: M(new MeshBasicMaterial({ transparent: true, toneMapped: false })),
    mote: M(new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false })),
    pool: M(new MeshBasicMaterial({ map: texSoft, transparent: true, depthWrite: false, toneMapped: false })),
    shadow: M(new MeshBasicMaterial({ map: texSoft, transparent: true, depthWrite: false })),
    sweep: M(new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false })),
    dome: M(new ShaderMaterial({
      uniforms: { uColor: { value: new Color() }, uOpacity: { value: 0.6 }, uTime: { value: 0 } },
      vertexShader: `
        varying vec3 vN; varying vec3 vV; varying float vY;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * normal);
          vV = normalize(cameraPosition - wp.xyz);
          vY = position.y;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      // Glass: clear in the middle, bright at the rim, with faint rings drifting up.
      fragmentShader: `
        uniform vec3 uColor; uniform float uOpacity; uniform float uTime;
        varying vec3 vN; varying vec3 vV; varying float vY;
        void main() {
          float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
          float rings = 0.5 + 0.5 * sin(vY * 26.0 - uTime * 1.6);
          gl_FragColor = vec4(uColor, uOpacity * (0.05 + 0.85 * rim) * (0.8 + 0.2 * rings));
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthWrite: false,
    })),
  };

  const world = new Group();
  kit.scene.add(world);

  // ---- Pedestal and dome: the browser on this device ----
  const floorShadow = mesh(G(new PlaneGeometry(BASE_R * 3.4, BASE_R * 3.4)), mat.shadow, world, false);
  floorShadow.rotation.x = -Math.PI / 2;
  floorShadow.position.y = 0.002;
  const base = mesh(G(new CylinderGeometry(BASE_R, BASE_R + 0.08, BASE_H, 96)), mat.porcelain, world, false, true);
  base.position.y = BASE_H / 2;
  const baseRing = mesh(G(new TorusGeometry(DOME_R + 0.02, 0.022, 8, 160)), mat.glow, world, false);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = BASE_H + 0.004;
  const pool = mesh(G(new PlaneGeometry(3.4, 3.4)), mat.pool, world, false);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = BASE_H + 0.003;
  const dome = mesh(G(new SphereGeometry(DOME_R, 72, 36, 0, Math.PI * 2, 0, Math.PI / 2)), mat.dome, world, false);
  dome.position.y = BASE_H;
  dome.renderOrder = 3;
  const gate = mesh(G(new TorusGeometry(0.3, 0.03, 10, 64)), mat.gate, world, false);
  gate.rotation.x = Math.PI / 2;
  gate.position.y = GATE_Y + 0.01;
  const sweep = mesh(G(new RingGeometry(0.2, 1, 96)), mat.sweep, world, false);
  sweep.rotation.x = -Math.PI / 2;

  // ---- Documents orbiting inside ----
  const docGeo = G(plate(roundedPoly(docOutline(DOC_W, DOC_H, DOC_CUT), [0.025, 0.025, 0.006, 0.006, 0.025]), 0.02, 0.004));
  const docs = mat.pages.map((m) => {
    const g = new Group();
    world.add(g);
    mesh(docGeo, m, g);
    return g;
  });
  const moteGeo = G(new PlaneGeometry(0.06, 0.06));
  const bits = Array.from({ length: 18 }, (_, i) => ({
    o: mesh(moteGeo, mat.mote, world, false),
    doc: i % 3,
    d: new Vector3(Math.cos(i * 2.39996), Math.sin(i * 1.3) * 0.8, Math.sin(i * 2.39996)),
  }));
  const motes = Array.from({ length: 10 }, () => mesh(moteGeo, mat.mote, world, false));

  // ---- Things that don't exist: a server and an account ----
  const cloud = new Group();
  cloud.position.copy(CLOUD);
  world.add(cloud);
  for (const [x, y, r] of [[-0.42, -0.06, 0.32], [0, 0.12, 0.42], [0.42, -0.04, 0.34], [0.05, -0.16, 0.3]]) {
    mesh(G(new SphereGeometry(r, 32, 20)), mat.ghost, cloud, false).position.set(x, y, 0);
  }
  const card = new Group();
  card.position.copy(CARD);
  card.rotation.y = 0.55;
  world.add(card);
  mesh(G(new RoundedBoxGeometry(1.15, 0.72, 0.05, 3, 0.05)), mat.ghost, card, false);
  const face = mesh(G(new PlaneGeometry(1.08, 0.66)), mat.card, card, false);
  face.position.z = 0.027;
  const slashGeo = G(new BoxGeometry(1.5, 0.07, 0.06));
  const cloudSlash = mesh(slashGeo, mat.slash, cloud, false);
  cloudSlash.position.z = 0.48;
  cloudSlash.rotation.z = -0.62;
  const cardSlash = mesh(slashGeo, mat.slash, card, false);
  cardSlash.position.z = 0.06;
  cardSlash.rotation.z = -0.55;

  // ---- Labelled downloads: packets that come in through the gate ----
  const packetGeo = G(new RoundedBoxGeometry(0.22, 0.22, 0.22, 3, 0.05));
  const packets = [mesh(packetGeo, mat.accent, world), mesh(packetGeo, mat.accent, world)];

  // ---- Theme ----
  let palette = initial;
  function paint(p: Palette) {
    palette = p;
    const c = (hex: string) => new Color(hex);
    const mix = (a: string, b: string, k: number) => new Color(a).lerp(new Color(b), k);
    const accent = c(p.primary);
    mat.porcelain.color.copy(p.dark ? mix(p.surfaceMuted, p.lineStrong, 0.35) : mix(p.surface, p.primary, 0.06));
    mat.accent.color.copy(accent);
    mat.accent.emissive.copy(accent);
    mat.accent.emissiveIntensity = p.dark ? 0.5 : 0.16;
    for (const m of [mat.glow, mat.gate, mat.mote, mat.pool, mat.sweep]) m.color.copy(accent);
    mat.ghost.color.copy(c(p.dark ? p.lineStrong : p.paperLine));
    mat.slash.color.copy(c(p.ink));
    mat.pool.opacity = p.dark ? 0.28 : 0.12;
    mat.mote.opacity = p.dark ? 0.9 : 0.75;
    mat.shadow.color.copy(c(p.dark ? "#000000" : p.ink));
    mat.shadow.opacity = p.dark ? 0.55 : 0.2;
    mat.dome.uniforms.uColor.value.copy(p.dark ? accent : mix(p.primary, p.ink, 0.15));
    mat.dome.uniforms.uOpacity.value = p.dark ? 0.75 : 0.5;
    const blend = p.dark ? AdditiveBlending : NormalBlending;
    for (const m of [mat.dome, mat.mote, mat.pool, mat.sweep]) {
      m.blending = blend;
      m.needsUpdate = true;
    }
    kit.light(p);
    drawPage(pages[0], p, { tone: "accent" });
    drawPage(pages[1], p, { tone: "success" });
    drawPage(pages[2], p, { tone: "muted" });
    drawCard(cardCanvas, p);
    pageTex.forEach((t) => (t.needsUpdate = true));
    cardTex.needsUpdate = true;
  }
  paint(initial);

  const FIT = [
    ...[0, BASE_H].flatMap((y) => Array.from({ length: 12 }, (_, i) => new Vector3(Math.cos((i / 12) * Math.PI * 2) * (BASE_R + 0.1), y, Math.sin((i / 12) * Math.PI * 2) * (BASE_R + 0.1)))),
    new Vector3(0, GATE_Y + 0.4, 0),
    CLOUD.clone().add(new Vector3(0.85, 0.55, 0)),
    CARD.clone().add(new Vector3(-0.55, 0.5, 0.35)),
    CARD.clone().add(new Vector3(-0.55, -0.45, 0.35)),
  ];
  const v = new Vector3();

  function pose(t: number, clock: number): PrivacyFrame {
    const phase = Math.min(3, Math.floor(t / PHASE));

    // Documents orbit; in the "nothing kept" phase they break up and a new session forms
    const gone = smooth(span(t, 6.4, 7.2));
    const back = smooth(span(t, 8.2, 8.9));
    const present = t < 6.4 ? 1 : t < 8.2 ? 1 - gone : back;
    docs.forEach((d, i) => {
      const a = clock * 0.32 + (i * Math.PI * 2) / 3;
      d.position.set(Math.cos(a) * 0.82, ORBIT_Y + Math.sin(clock * 1.4 + i * 2) * 0.12, Math.sin(a) * 0.82);
      d.rotation.set(-0.08, -a + Math.PI / 2, Math.sin(clock + i) * 0.06);
      d.scale.setScalar(Math.max(0.01, 0.4 + 0.6 * present));
      d.visible = present > 0.01;
      mat.pages[i].opacity = present;
    });
    const burst = span(t, 6.4, 7.4);
    for (const [i, b] of bits.entries()) {
      b.o.visible = burst > 0 && burst < 1;
      const from = docs[b.doc].position;
      const r = out(burst) * 0.9;
      b.o.position.set(from.x + b.d.x * r, from.y + b.d.y * r, from.z + b.d.z * r);
      b.o.scale.setScalar((1 - burst) * 1.5);
      b.o.rotation.set(clock * 3 + i, clock * 2 + i, 0);
    }
    const sw = span(t, 6.3, 7.4);
    sweep.visible = sw > 0 && sw < 1;
    const h = sw * DOME_R;
    sweep.position.y = BASE_H + h;
    sweep.scale.setScalar(Math.max(0.05, Math.sqrt(Math.max(0, DOME_R * DOME_R - h * h))));
    mat.sweep.opacity = (palette.dark ? 0.45 : 0.3) * Math.sin(Math.PI * sw);

    // No server, no account: ghosts fade in, get struck through, fade out
    const ghost = (a: number) => bump(t, a + 0.2, a + 0.7, a + 2.4, a + 2.9);
    const strike = (a: number) => smooth(span(t, a + 0.75, a + 1.15));
    const cloudOn = ghost(0);
    const cardOn = ghost(3);
    cloud.visible = cloudOn > 0.01;
    card.visible = cardOn > 0.01;
    cloud.position.y = CLOUD.y + Math.sin(clock * 1.2) * 0.06;
    card.position.y = CARD.y + Math.sin(clock * 1.3 + 1) * 0.05;
    mat.ghost.opacity = Math.max(cloudOn, cardOn) * (palette.dark ? 0.6 : 0.85);
    mat.card.opacity = cardOn;
    cloudSlash.scale.x = Math.max(0.001, strike(0));
    cardSlash.scale.x = Math.max(0.001, strike(3));
    mat.slash.opacity = Math.max(cloudOn, cardOn);

    // Downloads come in through the gate and settle into the pedestal
    let gateFlash = 0;
    packets.forEach((pk, i) => {
      const a = 9.25 + i * 1.25;
      const k = span(t, a, a + 1.0);
      pk.visible = k > 0 && k < 1;
      pk.position.set(0, lerp(GATE_Y + 1.2, BASE_H + 0.2, k * k), 0);
      pk.rotation.set(clock * 2 + i, clock * 1.5, 0);
      pk.scale.setScalar(k > 0.85 ? (1 - k) / 0.15 : 1);
      gateFlash = Math.max(gateFlash, bump(t, a + 0.3, a + 0.4, a + 0.45, a + 0.7));
    });
    mat.gate.opacity = 0.45 + 0.55 * gateFlash;
    mat.glow.opacity = 0.5 + 0.5 * Math.max(gateFlash, Math.sin(Math.PI * sw));

    motes.forEach((q, i) => {
      const ph = (clock * 0.1 + i / motes.length) % 1;
      const a = i * 2.39996 + clock * 0.2;
      q.position.set(Math.cos(a) * 1.1, BASE_H + 0.2 + ph * 1.5, Math.sin(a) * 1.1);
      q.scale.setScalar(Math.sin(Math.PI * ph));
      q.rotation.set(clock + i, clock * 0.7 + i, 0);
    });
    mat.dome.uniforms.uTime.value = clock;

    const k = (t - phase * PHASE) / PHASE;
    const chip =
      phase === 0 && cloudOn > 0.5 ? { text: "No PlayPDF server receives files", at: project(v.copy(cloud.position).add(new Vector3(0, 0.62, 0))) }
      : phase === 1 && cardOn > 0.5 ? { text: "No sign-in needed", at: project(v.copy(card.position).add(new Vector3(0, 0.55, 0))) }
      : phase === 2 && t > 6.5 && t < 8.6 ? { text: "Tab closed: your work is erased", at: project(v.set(0, GATE_Y + 0.35, 0)) }
      : phase === 3 ? (() => {
        const i = t < 10.5 ? 0 : 1;
        const pk = packets[i];
        return pk.visible ? { text: i ? "Download: AI model, if you choose one" : "Download: tool code", at: project(v.copy(pk.position).add(new Vector3(0, 0.3, 0))) } : null;
      })()
      : null;
    return { phase, progress: k, chip };
  }

  return runScene(
    kit,
    (clock, _dt, still) => {
      const at = still ? STILL_AT : clock % LOOP;
      kit.orbit(AZ, EL, clock, still);
      const frame = pose(at, still ? STILL_AT + 0.4 : clock);
      kit.renderer.render(kit.scene, kit.camera);
      onFrame(frame);
    },
    { resize: (_w, _h, compact) => kit.fit(FIT, AZ, EL, { x: 0.04, top: compact ? 0.12 : 0.08, bottom: 0.04 }), paint },
  );
};

/** A sign-in card that PlayPDF doesn't have. */
function drawCard(c: HTMLCanvasElement, p: Palette) {
  const x = c.getContext("2d")!;
  x.clearRect(0, 0, c.width, c.height);
  x.fillStyle = p.surface;
  x.beginPath();
  x.roundRect(0, 0, c.width, c.height, 26);
  x.fill();
  x.fillStyle = p.paperLine;
  x.beginPath();
  x.arc(92, 110, 46, 0, Math.PI * 2);
  x.fill();
  x.beginPath();
  x.roundRect(170, 82, 260, 22, 11);
  x.fill();
  x.beginPath();
  x.roundRect(170, 122, 190, 18, 9);
  x.fill();
  x.fillStyle = p.lineStrong;
  x.beginPath();
  x.roundRect(46, 206, 420, 66, 33);
  x.fill();
  x.fillStyle = p.surface;
  x.font = `600 30px ${p.font}`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText("Sign in", 256, 240);
}
