"use client";

// Runs one of the landing page's three.js scenes inside a stage element: loads
// it (and three.js) only when needed, plays while on screen, pauses in hidden
// tabs, shows a still frame under reduced motion, follows the theme, and falls
// back to the page's own markup if WebGL is unavailable or lost.
import { useEffect, useRef, useState, type RefObject } from "react";
import type { CreateScene, LandingScene, Palette } from "./scene-kit";

/** flat: no scene (no JavaScript, no WebGL, or still loading). live: looping. still: reduced motion. */
export type SceneMode = "flat" | "live" | "still";

export interface SceneView {
  width: number;
  height: number;
  compact: boolean;
  still: boolean;
}

/** Reads the design tokens a scene is painted with. */
export function readPalette(el: HTMLElement): Palette {
  const css = getComputedStyle(el);
  const v = (name: string) => css.getPropertyValue(name).trim();
  return {
    dark: document.documentElement.dataset.theme === "dark",
    canvas: v("--canvas"),
    surface: v("--surface"),
    surfaceMuted: v("--surface-muted"),
    line: v("--line"),
    lineStrong: v("--line-strong"),
    ink: v("--ink"),
    primary: v("--primary"),
    success: v("--success"),
    paper: v("--paper"),
    paperFold: v("--paper-fold"),
    paperLine: v("--paper-line"),
    paperLineStrong: v("--paper-line-strong"),
    font: getComputedStyle(document.body).fontFamily,
  };
}

interface Options<F> {
  stage: RefObject<HTMLElement | null>;
  canvas: RefObject<HTMLCanvasElement | null>;
  /** A dynamic import of the scene module, so three.js stays out of the page bundle. */
  load: () => Promise<CreateScene<F>>;
  onFrame?: (frame: F, view: SceneView) => void;
  /** Stage width below which the scene uses its compact framing. */
  compactBelow?: number;
  /** Load straight after the page settles (above the fold) instead of when scrolled near. */
  eager?: boolean;
}

export function useLandingScene<F>({ stage, canvas, load, onFrame, compactBelow = 640, eager = false }: Options<F>) {
  const [mode, setMode] = useState<SceneMode>("flat");
  const [compact, setCompact] = useState(false);
  const frameRef = useRef(onFrame);
  const loadRef = useRef(load);
  useEffect(() => {
    frameRef.current = onFrame;
  });

  useEffect(() => {
    const el = stage.current;
    const cv = canvas.current;
    if (!el || !cv) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    // With Data Saver on, keep the lightweight markup instead of downloading three.js.
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    const view: SceneView = { width: el.clientWidth, height: el.clientHeight, compact: false, still: motion.matches };
    let scene: LandingScene | null = null;
    let disposed = false;
    let booting = false;
    let near = false;
    let shown: SceneMode = "flat";

    // The attribute is written straight away so labels are measured in their final layout.
    const show = (m: SceneMode) => {
      if (m === shown) return;
      el.dataset.mode = shown = m;
      setMode(m);
    };
    const frame = (f: F) => {
      view.still = motion.matches;
      show(view.still ? "still" : "live");
      frameRef.current?.(f, view);
    };
    const sync = () => {
      if (!scene) return;
      if (motion.matches) scene.still();
      else if (near && !document.hidden) scene.play();
      else scene.pause();
    };
    const measure = () => {
      view.width = el.clientWidth;
      view.height = el.clientHeight;
      view.compact = view.width < compactBelow;
      if (view.compact) el.dataset.compact = "";
      else delete el.dataset.compact;
      setCompact(view.compact);
      scene?.resize(view.width, view.height, view.compact);
    };
    const lost = (e: Event) => {
      e.preventDefault();
      scene?.dispose();
      scene = null;
      show("flat");
    };
    const boot = async () => {
      if (booting || saveData) return;
      booting = true;
      try {
        const create = await loadRef.current();
        if (disposed) return;
        scene = create(cv, readPalette(el), frame);
        cv.addEventListener("webglcontextlost", lost);
        measure();
        sync();
      } catch {
        // No WebGL here: the page's own markup tells the story.
        scene = null;
        show("flat");
      }
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting;
        if (near) void boot();
        sync();
      },
      { rootMargin: "240px 0px" },
    );
    io.observe(el);
    let idle = 0;
    if (eager) idle = window.setTimeout(() => void boot(), 120);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const themes = new MutationObserver(() => scene?.setPalette(readPalette(el)));
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !scene) return;
      const r = el.getBoundingClientRect();
      scene.lean((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
    };
    const onLeave = () => scene?.lean(0, 0);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);

    return () => {
      disposed = true;
      window.clearTimeout(idle);
      io.disconnect();
      ro.disconnect();
      themes.disconnect();
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      cv.removeEventListener("webglcontextlost", lost);
      scene?.dispose();
      scene = null;
    };
  }, [stage, canvas, compactBelow, eager]);

  return { mode, compact };
}
