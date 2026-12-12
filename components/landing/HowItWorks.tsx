"use client";

import { useRef, useState } from "react";
import { Globe, Laptop } from "lucide-react";
import type { Chip, Frame } from "./process-scene";
import type { Point } from "./scene-kit";
import { useLandingScene, type SceneView } from "./useLandingScene";
import styles from "./HowItWorks.module.css";

const STEPS = [
  {
    title: "Choose a file",
    body: "Select PDFs or images on this device. Your browser reads them into memory; nothing is sent anywhere.",
  },
  {
    title: "Process locally",
    body: "A background worker in your browser does the work. Some tools first download software or a model, once.",
  },
  {
    title: "Download the result",
    body: "Check the result, then save it. Clearing the session releases your files from memory.",
  },
];

/** Where a label sits relative to its anchor point. */
type Align = "right-of" | "left-of" | "above" | "from";

/** Pins a label next to a projected point, kept inside the stage. */
function pin(el: HTMLElement | null, [x, y]: Point, align: Align, view: SceneView) {
  if (!el) return;
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  let left = align === "right-of" ? x + 18 : align === "left-of" ? x - w - 14 : align === "above" ? x - w / 2 : x;
  let top = align === "above" ? y - h - 8 : y - h / 2;
  left = Math.min(Math.max(left, 8), view.width - w - 8);
  top = Math.min(Math.max(top, 6), view.height - h - 6);
  el.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
}

function chip(el: HTMLElement | null, c: Chip | null, align: Align, view: SceneView) {
  if (!el) return;
  if (!c) {
    el.removeAttribute("data-on");
    return;
  }
  if (el.textContent !== c.text) el.textContent = c.text;
  el.setAttribute("data-on", "");
  pin(el, c.at, align, view);
}

export function HowItWorks() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLParagraphElement>(null);
  const beamRef = useRef<HTMLParagraphElement>(null);
  const deviceRef = useRef<HTMLParagraphElement>(null);
  const chipRef = useRef<HTMLSpanElement>(null);
  const toolRef = useRef<HTMLSpanElement>(null);
  const fillRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const stepRef = useRef(-1);
  const [active, setActive] = useState(-1);

  const { mode } = useLandingScene<Frame>({
    stage: stageRef,
    canvas: canvasRef,
    load: () => import("./process-scene").then((m) => m.createProcessScene),
    onFrame: (f, view) => {
      pin(hostRef.current, view.compact ? f.hostTop : f.host, view.compact ? "above" : "right-of", view);
      // On small stages the beam's label is docked at the bottom by CSS.
      if (!view.compact) pin(beamRef.current, f.beam, "left-of", view);
      pin(deviceRef.current, f.device, "from", view);
      chip(chipRef.current, f.chip, "above", view);
      chip(toolRef.current, view.compact ? null : f.tool, "right-of", view);
      const step = view.still ? -1 : f.step;
      if (step !== stepRef.current) setActive((stepRef.current = step));
      fillRefs.current.forEach((el, i) => el?.style.setProperty("--p", String(i < step ? 1 : i === step ? f.progress : 0)));
    },
  });

  return (
    <section id="how-it-works" className={`container ${styles.section}`} aria-labelledby="how-title">
      <div className={styles.head}>
        <p className="eyebrow">How it works</p>
        <h2 id="how-title" className="section-title">
          A simpler way to work.
        </h2>
        <p className="lead">PlayPDF brings the tools to your files, instead of taking your files to a server.</p>
      </div>

      <div className={styles.show} data-mode={mode}>
        <div ref={stageRef} className={styles.stage} data-mode="flat">
          <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
          <p ref={hostRef} className={`${styles.tag} ${styles.host}`}>
            <span className={styles.hostIcon} aria-hidden="true">
              <Globe size={18} strokeWidth={1.8} />
            </span>
            <span>
              <strong>PlayPDF website</strong>
              <span className={styles.hostText}>Sends pages, tool code and optional AI models.</span>
            </span>
          </p>
          <p ref={beamRef} className={`${styles.tag} ${styles.beam}`}>
            <span>Downloads only. Your documents never travel this way.</span>
          </p>
          <p ref={deviceRef} className={`${styles.tag} ${styles.device}`}>
            <Laptop size={15} strokeWidth={1.8} aria-hidden="true" />
            This device <span aria-hidden="true">·</span> your browser
          </p>
          <span ref={chipRef} className={styles.chip} aria-hidden="true" />
          <span ref={toolRef} className={`${styles.chip} ${styles.toolChip}`} aria-hidden="true" />
        </div>

        <ol className={styles.steps}>
          {STEPS.map((s, i) => (
            <li key={s.title} className={styles.step} data-active={active === i || undefined}>
              <span className={styles.track} aria-hidden="true">
                <span
                  ref={(el) => {
                    fillRefs.current[i] = el;
                  }}
                  className={styles.fill}
                />
              </span>
              <span className={styles.num} aria-hidden="true">
                {i + 1}
              </span>
              <h3 className={styles.title}>{s.title}</h3>
              <p className={styles.body}>{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
