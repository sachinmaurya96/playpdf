"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import styles from "./PaperTheatre.module.css";

type Mode = "merge" | "split" | "protect" | "edit";
type Phase = "before" | "after";

const MODES: { id: Mode; label: string; text: string }[] = [
  { id: "merge", label: "Merge", text: "Two sample files become one document, pages kept in order." },
  { id: "split", label: "Split", text: "Selected pages are separated into new files." },
  { id: "protect", label: "Protect", text: "A password is added on this device, with AES-256." },
  { id: "edit", label: "Edit", text: "A line is highlighted and a signature added to a copy." },
];

/** Autoplay timing: settle into the start pose, play the action, then hold. */
const FIRST_DELAY = 400;
const PLAY_AT = 220;
const HOLD = 1500;

const reducedQuery = "(prefers-reduced-motion: reduce)";
function subscribeReduced(cb: () => void) {
  const mq = window.matchMedia(reducedQuery);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia(reducedQuery).matches;
}

export function PaperTheatre() {
  const [mode, setMode] = useState<Mode>("merge");
  const [phase, setPhase] = useState<Phase>("before");
  // Autoplay loops through the actions until the visitor pauses or picks one.
  const [step, setStep] = useState(0);
  const [started, setStarted] = useState(false);
  const [inView, setInView] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const reduced = useSyncExternalStore(subscribeReduced, () => window.matchMedia(reducedQuery).matches, () => true);
  const running = inView && !tabHidden && !reduced;

  const figureRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const frame = useRef<number | undefined>(undefined);

  useEffect(() => () => {
    window.clearTimeout(timer.current);
    if (frame.current) cancelAnimationFrame(frame.current);
  }, []);

  // Pause while off-screen or in a background tab.
  useEffect(() => {
    const el = figureRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    const onVis = () => setTabHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const m = MODES[step % MODES.length];
    const lead = started ? 0 : FIRST_DELAY;
    const t1 = window.setTimeout(() => {
      setStarted(true);
      setMode(m.id);
      setPhase("before");
    }, lead);
    const t2 = window.setTimeout(() => setPhase("after"), lead + PLAY_AT);
    const t3 = window.setTimeout(() => setStep((n) => n + 1), lead + PLAY_AT + HOLD);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [running, step, started]);

  // Gentle pointer parallax on precise pointers; never captures scroll or clicks.
  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse" || prefersReducedMotion()) return;
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty("--tilt-z", `${(px * 7).toFixed(2)}deg`);
      el.style.setProperty("--tilt-x", `${(-py * 5).toFixed(2)}deg`);
    });
  }

  function onPointerLeave() {
    const el = stageRef.current;
    if (!el) return;
    if (frame.current) cancelAnimationFrame(frame.current);
    el.style.setProperty("--tilt-z", "0deg");
    el.style.setProperty("--tilt-x", "0deg");
  }

  return (
    <figure ref={figureRef} className={styles.theatre} aria-label="Animated illustration: sample PDF pages being merged, split, password-protected and edited">
      <div
        ref={stageRef}
        className={styles.stage}
        data-mode={mode}
        data-phase={phase}
        data-autoplay={running || undefined}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        aria-hidden="true"
      >
        <div className={styles.world}>
          <div className={styles.floorShadow} />
          <div className={styles.plinth}>
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} className={styles.layer} style={{ "--i": i } as React.CSSProperties} />
            ))}
            <span className={styles.plinthTop} />
          </div>

          {(["s1", "s2", "s3"] as const).map((s) => (
            <span key={`sh-${s}`} className={`${styles.shadow} ${styles[s]}`} />
          ))}

          <span className={`${styles.sheet} ${styles.s1}`}>
            <Lines tag="muted" />
          </span>
          <span className={`${styles.sheet} ${styles.s3}`}>
            <Lines tag="muted" />
          </span>
          <span className={`${styles.sheet} ${styles.s2}`}>
            <Lines tag="strong" />
            <span className={styles.highlight} />
            <svg className={styles.signature} viewBox="0 0 120 40" fill="none">
              <path
                pathLength={1}
                d="M6 28c6-10 10-18 14-18s-2 20 3 20 9-22 14-22-1 22 5 22c5 0 7-12 12-12s1 10 6 10 8-8 14-8 4 6 10 6 10-5 16-7"
              />
            </svg>
          </span>

          <span className={styles.ribbon} />
          <span className={styles.band} />
          <span className={styles.lock}>
            <span className={styles.lockBack} />
            <span className={styles.lockFace}>
              <svg viewBox="0 0 40 48" fill="none">
                <path className={styles.shackle} d="M11 21v-7a9 9 0 0 1 18 0v7" />
                <rect className={styles.body} x="5" y="20" width="30" height="24" rx="5" />
                <circle className={styles.keyhole} cx="20" cy="31" r="3" />
                <path className={styles.keyhole} d="M20 33v5" />
              </svg>
            </span>
          </span>
        </div>
      </div>

    </figure>
  );
}

function Lines({ tag }: { tag: "muted" | "strong" }) {
  return (
    <>
      <span className={styles.fold} />
      <span className={`${styles.tag} ${tag === "strong" ? styles.tagStrong : ""}`}>PDF</span>
      <span className={`${styles.line} ${styles.l1}`} />
      <span className={`${styles.line} ${styles.l2}`} />
      <span className={`${styles.line} ${styles.l3}`} />
      <span className={`${styles.line} ${styles.l4}`} />
      <span className={`${styles.line} ${styles.l5}`} />
      <span className={`${styles.line} ${styles.l6}`} />
    </>
  );
}
