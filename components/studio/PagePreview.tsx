"use client";

// A scaled-down copy of a page and everything on it. Page thumbnails and
// template previews use the editor's own drawing code, so they match the page.
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { StudioObject } from "@/lib/studio/types";
import { StaticObjects } from "./Canvas";
import styles from "./studio.module.css";

export function PagePreview({
  width,
  height,
  objects,
  image,
  imageRotation = 0,
  className,
  style,
  children,
}: {
  /** Page size in points, as displayed. */
  width: number;
  height: number;
  objects: StudioObject[];
  /** A rendered picture of the original PDF page, if there is one. */
  image?: string | null;
  /** Extra rotation for a reconstructed page's unrotated artwork. */
  imageRotation?: number;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setScale(el.clientWidth / width);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);
  // Hairlines (like ruled lines) would vanish at this size: draw them at least a pixel wide.
  const hair = scale > 0 ? 0.9 / scale : 0;
  const shown = useMemo(
    () => objects.map((o) => ("strokeWidth" in o && o.strokeWidth > 0 && o.strokeWidth < hair ? { ...o, strokeWidth: hair } : o)),
    [objects, hair],
  );
  return (
    <span ref={ref} className={`${styles.pagePreview} ${className ?? ""}`} style={{ aspectRatio: `${width} / ${height}`, ...style }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image && <img src={image} alt="" draggable={false} style={{
        position: "absolute", left: "50%", top: "50%",
        width: imageRotation % 180 ? `${height / width * 100}%` : "100%",
        height: imageRotation % 180 ? `${width / height * 100}%` : "100%",
        transform: `translate(-50%, -50%) rotate(${imageRotation}deg)`,
      }} />}
      {scale > 0 && objects.length > 0 && (
        <span className={styles.pagePreviewLayer} style={{ width, height, transform: `scale(${scale})` }} aria-hidden="true">
          <StaticObjects objects={shown} />
        </span>
      )}
      {children}
    </span>
  );
}
