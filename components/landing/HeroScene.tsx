"use client";

import { useRef, useState } from "react";
import { PaperTheatre } from "./PaperTheatre";
import { useLandingScene } from "./useLandingScene";
import styles from "./HeroScene.module.css";

/** The hero illustration: a 3D scene once it loads; the CSS paper sculpture until then, or without WebGL. */
export function HeroScene() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [faded, setFaded] = useState(false);
  const { mode } = useLandingScene<null>({
    stage: stageRef,
    canvas: canvasRef,
    load: () => import("./hero-scene").then((m) => m.createHeroScene),
    eager: true,
    compactBelow: 0,
  });
  const live = mode !== "flat";

  return (
    <figure className={styles.hero} aria-label="Animated illustration: PDF pages being merged, split, locked with a password and signed">
      <div ref={stageRef} className={styles.stage} data-mode="flat">
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          aria-hidden="true"
          onTransitionEnd={(e) => {
            if (e.propertyName === "opacity") setFaded(live);
          }}
        />
        {(!live || !faded) && (
          <div className={styles.fallback} aria-hidden="true">
            <PaperTheatre />
          </div>
        )}
      </div>
    </figure>
  );
}
