"use client";

import { ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import styles from "./StudioPreview.module.css";

type Scene = "edit" | "insert" | "annotate" | "organize";
const SCENES: { id: Scene; tab: string; text: string }[] = [
  { id: "edit", tab: "Edit", text: "Add a text box anywhere on the page, then style it." },
  { id: "insert", tab: "Insert", text: "Drop in an image, then move, resize or rotate it." },
  { id: "annotate", tab: "Annotate", text: "Highlight the PDF's own text and leave a comment." },
  { id: "organize", tab: "Organize", text: "Reorder and rotate pages from the sidebar." },
];
const HOLD = 1800;
const q = "(prefers-reduced-motion: reduce)";
const sub = (cb: () => void) => {
  const m = window.matchMedia(q);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

export function StudioPreview() {
  const [index, setIndex] = useState(0);
  const [inView, setInView] = useState(false);
  const [hidden, setHidden] = useState(false);
  const reduced = useSyncExternalStore(sub, () => window.matchMedia(q).matches, () => true);
  const running = inView && !hidden && !reduced;
  const ref = useRef<HTMLElement>(null);
  const scene = SCENES[index % SCENES.length];

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    const vis = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", vis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(() => setIndex((i) => i + 1), HOLD);
    return () => window.clearTimeout(t);
  }, [running, index]);

  return (
    <figure ref={ref} className={styles.frame} aria-label="Animated preview of PlayPDF Studio: adding a text box, inserting an image, highlighting text and reordering pages">
      <div className={styles.app} data-scene={scene.id} data-running={running || undefined} aria-hidden="true">
        <div className={styles.topbar}>
          <span className={styles.dot} />
          <span className={styles.title}>Quarterly report.pdf</span>
          <span className={styles.pill}>
            <ShieldCheck size={11} /> On this device
          </span>
          <span className={styles.export}>Export</span>
        </div>
        <div className={styles.ribbon}>
          {SCENES.map((s) => (
            <span key={s.id} className={styles.rtab} data-on={s.id === scene.id || undefined}>
              {s.tab}
            </span>
          ))}
        </div>
        <div className={styles.work}>
          <div className={styles.thumbs}>
            <span className={`${styles.mini} ${styles.m1}`} />
            <span className={`${styles.mini} ${styles.m2}`} />
            <span className={`${styles.mini} ${styles.m3}`} />
          </div>
          <div className={styles.sheet}>
            <span className={`${styles.ln} ${styles.h}`} />
            <span className={styles.ln} />
            <span className={`${styles.ln} ${styles.hlLine}`}>
              <span className={styles.hl} />
            </span>
            <span className={`${styles.ln} ${styles.short}`} />
            <span className={styles.ln} />
            <span className={styles.textBox}>
              <span className={styles.typed}>Approved by finance</span>
              <span className={styles.caret} />
            </span>
            <span className={styles.image}>
              <svg viewBox="0 0 60 40" preserveAspectRatio="none">
                <rect width="60" height="40" fill="var(--accent-soft)" />
                <path d="M0 40 L18 20 L30 30 L42 14 L60 32 V40 Z" fill="var(--primary)" opacity="0.75" />
                <circle cx="46" cy="10" r="4" fill="var(--paper-fold)" />
              </svg>
              <span className={styles.handles} />
            </span>
            <span className={styles.note}>✎</span>
          </div>
        </div>
      </div>
    </figure>
  );
}
