"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, CloudOff, DownloadCloud, MemoryStick, UserX } from "lucide-react";
import type { PrivacyFrame } from "./privacy-scene";
import { useLandingScene } from "./useLandingScene";
import styles from "./PrivacyPanel.module.css";

const FACTS = [
  {
    icon: CloudOff,
    title: "No document uploads",
    body: "Files are read by your browser and processed in memory. There is no PlayPDF server that receives them.",
  },
  {
    icon: UserX,
    title: "No account",
    body: "Every available tool works without signing up or signing in.",
  },
  {
    icon: MemoryStick,
    title: "Safe from accidental reloads",
    body: "Studio keeps your work in this tab's session storage, so a reload or crash doesn't lose it. Close the tab, or choose Close or Clear, and it's gone.",
  },
  {
    icon: DownloadCloud,
    title: "Downloads are labelled",
    body: "Some tools fetch extra software or AI models first. Those requests never include your documents.",
  },
];

export function PrivacyPanel() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chipRef = useRef<HTMLSpanElement>(null);
  const fillRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const phaseRef = useRef(-1);
  const [active, setActive] = useState(-1);

  const { mode } = useLandingScene<PrivacyFrame>({
    stage: stageRef,
    canvas: canvasRef,
    load: () => import("./privacy-scene").then((m) => m.createPrivacyScene),
    onFrame: (f, view) => {
      const phase = view.still ? -1 : f.phase;
      if (phase !== phaseRef.current) setActive((phaseRef.current = phase));
      fillRefs.current.forEach((el, i) => el?.style.setProperty("--p", String(i === phase ? f.progress : 0)));
      const el = chipRef.current;
      if (!el) return;
      if (!f.chip || view.still) {
        el.removeAttribute("data-on");
        return;
      }
      if (el.textContent !== f.chip.text) el.textContent = f.chip.text;
      el.setAttribute("data-on", "");
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const left = Math.min(Math.max(f.chip.at[0] - w / 2, 8), view.width - w - 8);
      const top = Math.min(Math.max(f.chip.at[1] - h - 6, 6), view.height - h - 6);
      el.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
    },
  });

  return (
    <section id="privacy" className={`container ${styles.section}`} aria-labelledby="privacy-title">
      <div className={styles.panel} data-mode={mode}>
        <div className={styles.head}>
          <p className="eyebrow">Privacy</p>
          <h2 id="privacy-title" className="section-title">
            Privacy is built in.
          </h2>
          <p className={`lead ${styles.lead}`}>
            Your documents are processed on this device. Some tools download software or AI models before they can
            run.
          </p>
        </div>
        <ul className={styles.facts}>
          {FACTS.map(({ icon: Icon, title, body }, i) => (
            <li key={title} data-active={active === i || undefined}>
              <span className={styles.factIcon} aria-hidden="true">
                <Icon size={18} strokeWidth={1.8} />
              </span>
              <span>
                <strong>{title}</strong>
                <span className={styles.factBody}>{body}</span>
              </span>
              <span className={styles.track} aria-hidden="true">
                <span
                  ref={(el) => {
                    fillRefs.current[i] = el;
                  }}
                  className={styles.fill}
                />
              </span>
            </li>
          ))}
        </ul>
        <div className={styles.foot}>
          <p className={styles.caveat}>
            Local processing can&apos;t protect against a compromised device or browser extensions that can read web
            pages.
          </p>
          <Link href="/privacy/" className="btn btn-secondary">
            How privacy works <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </div>
        <div ref={stageRef} className={styles.stage} data-mode="flat">
          <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
          <div className={styles.art} aria-hidden="true">
            <NestedFrames />
          </div>
          <span ref={chipRef} className={styles.chip} aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}

function NestedFrames() {
  return (
    <svg viewBox="0 0 360 320" fill="none" className={styles.svg}>
      {/* device */}
      <rect className="pf-device" x="12" y="16" width="336" height="250" rx="22" />
      <rect className="pf-stand" x="138" y="266" width="84" height="22" rx="4" />
      <rect className="pf-stand" x="104" y="288" width="152" height="10" rx="5" />
      {/* browser */}
      <rect className="pf-browser" x="40" y="44" width="280" height="196" rx="14" />
      <path className="pf-bar" d="M40 58a14 14 0 0 1 14-14h252a14 14 0 0 1 14 14v12H40z" />
      <circle className="pf-dot" cx="58" cy="57" r="4" />
      <circle className="pf-dot" cx="72" cy="57" r="4" />
      <rect className="pf-url" x="96" y="51" width="140" height="12" rx="6" />
      {/* boundary */}
      <rect className="pf-boundary" x="64" y="86" width="232" height="134" rx="12" />
      {/* documents */}
      <g className="pf-doc-a"><g transform="translate(118 98) rotate(-6)">
        <path className="pf-paper" d="M0 0h56l16 16v88H0z" />
        <path className="pf-fold" d="M56 0v16h16z" />
        <rect className="pf-line" x="10" y="26" width="40" height="4" rx="2" />
        <rect className="pf-line" x="10" y="36" width="50" height="3" rx="1.5" />
        <rect className="pf-line" x="10" y="45" width="44" height="3" rx="1.5" />
        <rect className="pf-line" x="10" y="54" width="48" height="3" rx="1.5" />
      </g></g>
      <g className="pf-doc-b"><g transform="translate(150 104) rotate(5)">
        <path className="pf-paper" d="M0 0h56l16 16v88H0z" />
        <path className="pf-fold" d="M56 0v16h16z" />
        <rect className="pf-tag" x="10" y="12" width="24" height="10" rx="2" />
        <rect className="pf-line-strong" x="10" y="30" width="40" height="4" rx="2" />
        <rect className="pf-line" x="10" y="40" width="50" height="3" rx="1.5" />
        <rect className="pf-line" x="10" y="49" width="44" height="3" rx="1.5" />
        <rect className="pf-line" x="10" y="58" width="48" height="3" rx="1.5" />
      </g></g>
      {/* lock */}
      <g className="pf-lockg"><g transform="translate(232 150)">
        <path className="pf-shackle" d="M8 18v-7a12 12 0 0 1 24 0v7" />
        <rect className="pf-lock" x="0" y="16" width="40" height="32" rx="7" />
        <circle className="pf-key" cx="20" cy="30" r="4" />
        <path className="pf-keyline" d="M20 33v7" />
      </g></g>
    </svg>
  );
}
