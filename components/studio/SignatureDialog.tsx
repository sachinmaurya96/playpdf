"use client";

// Make a signature on this device (draw it, type it or use a picture) and
// place it on the page as a transparent PNG. Nothing is stored.
import { useEffect, useId, useRef, useState } from "react";
import { Eraser } from "lucide-react";
import styles from "./studio.module.css";
import { useModal } from "./useModal";

type Mode = "draw" | "type" | "upload";
const INKS = [["#14213d", "Black"], ["#1d4ed8", "Blue"], ["#0f766e", "Green"]] as const;
const W = 600;
const H = 200;

/** Crops a canvas to its drawn pixels (plus a margin) and returns a PNG file. */
async function trimmed(c: HTMLCanvasElement): Promise<File | null> {
  const x = c.getContext("2d")!;
  const { data, width, height } = x.getImageData(0, 0, c.width, c.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let i = 0; i < width; i++) {
      if (data[(y * width + i) * 4 + 3] > 8) {
        if (i < x0) x0 = i;
        if (i > x1) x1 = i;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const pad = 12;
  const out = document.createElement("canvas");
  out.width = x1 - x0 + 1 + pad * 2;
  out.height = y1 - y0 + 1 + pad * 2;
  out.getContext("2d")!.drawImage(c, x0, y0, x1 - x0 + 1, y1 - y0 + 1, pad, pad, x1 - x0 + 1, y1 - y0 + 1);
  const blob = await new Promise<Blob | null>((res) => out.toBlob(res, "image/png"));
  return blob ? new File([blob], "signature.png", { type: "image/png" }) : null;
}

export function SignatureDialog({ onInsert, onClose }: { onInsert: (f: File) => void; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>("draw");
  const [ink, setInk] = useState<string>(INKS[0][0]);
  const [typed, setTyped] = useState("");
  const [drawn, setDrawn] = useState(false);
  const [upload, setUpload] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const padRef = useRef<HTMLCanvasElement>(null);
  const typeRef = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useModal(box);
  const dpr = typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1);

  // The typed signature is drawn in the handwriting font once it has loaded.
  useEffect(() => {
    if (mode !== "type") return;
    const c = typeRef.current;
    if (!c) return;
    let live = true;
    void document.fonts.load(`64px "PP Caveat"`).catch(() => undefined).then(() => {
      if (!live) return;
      const x = c.getContext("2d")!;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.clearRect(0, 0, W, H);
      x.fillStyle = ink;
      x.textAlign = "center";
      x.textBaseline = "middle";
      let size = 72;
      x.font = `${size}px "PP Caveat", cursive`;
      while (size > 28 && x.measureText(typed).width > W - 40) x.font = `${(size -= 4)}px "PP Caveat", cursive`;
      x.fillText(typed, W / 2, H / 2 + 6);
    });
    return () => {
      live = false;
    };
  }, [mode, typed, ink, dpr]);

  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }

  function clearPad() {
    const c = padRef.current;
    c?.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setDrawn(false);
  }

  async function insert() {
    setErr(null);
    let file: File | null = null;
    if (mode === "upload") file = upload;
    else if (mode === "draw" && padRef.current) file = await trimmed(padRef.current);
    else if (mode === "type" && typeRef.current) file = await trimmed(typeRef.current);
    if (!file) {
      setErr(mode === "upload" ? "Choose a picture of your signature first." : mode === "draw" ? "Draw your signature in the box first." : "Type your name first.");
      return;
    }
    onInsert(file);
  }

  const ready = mode === "draw" ? drawn : mode === "type" ? typed.trim().length > 0 : !!upload;
  return (
    <div className={styles.dialogBackdrop} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div ref={box} className={`${styles.dialog} ${styles.dialogWide}`} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`}>
        <h2 id={`${id}-t`} className={styles.dialogTitle}>Add your signature</h2>
        <div className={styles.segmented} role="tablist" aria-label="How to sign">
          {(["draw", "type", "upload"] as Mode[]).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}>
              {m === "draw" ? "Draw" : m === "type" ? "Type" : "Upload"}
            </button>
          ))}
        </div>

        {mode !== "upload" && (
          <div className={styles.inkRow} role="radiogroup" aria-label="Ink colour">
            {INKS.map(([c, label]) => (
              <button key={c} type="button" role="radio" aria-checked={ink === c} aria-label={label} className={styles.inkDot} style={{ background: c }} onClick={() => setInk(c)} />
            ))}
          </div>
        )}

        {mode === "draw" && (
          <div className={styles.sigPad}>
            <canvas
              ref={padRef}
              width={W * dpr}
              height={H * dpr}
              aria-label="Signature pad: draw with your mouse, finger or pen"
              role="img"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                last.current = point(e);
              }}
              onPointerMove={(e) => {
                if (!last.current) return;
                const p = point(e);
                const x = e.currentTarget.getContext("2d")!;
                x.setTransform(dpr, 0, 0, dpr, 0, 0);
                x.strokeStyle = ink;
                x.lineCap = "round";
                x.lineJoin = "round";
                // Faster strokes come out thinner, like a pen.
                const speed = Math.hypot(p.x - last.current.x, p.y - last.current.y);
                x.lineWidth = Math.max(1.6, 4.2 - speed * 0.08) * (e.pressure > 0 && e.pointerType === "pen" ? 0.6 + e.pressure : 1);
                x.beginPath();
                x.moveTo(last.current.x, last.current.y);
                x.quadraticCurveTo(last.current.x, last.current.y, (last.current.x + p.x) / 2, (last.current.y + p.y) / 2);
                x.lineTo(p.x, p.y);
                x.stroke();
                last.current = p;
                setDrawn(true);
              }}
              onPointerUp={() => (last.current = null)}
              onPointerCancel={() => (last.current = null)}
            />
            <span className={styles.sigLine} aria-hidden="true" />
            <button type="button" className="btn btn-quiet btn-sm" onClick={clearPad} disabled={!drawn}>
              <Eraser size={15} aria-hidden="true" /> Clear
            </button>
          </div>
        )}

        {mode === "type" && (
          <>
            <label htmlFor={`${id}-n`} className="field-label">Your name</label>
            <input id={`${id}-n`} className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="name" autoFocus maxLength={60} />
            <div className={styles.sigPad}>
              <canvas ref={typeRef} width={W * dpr} height={H * dpr} aria-hidden="true" />
              <span className={styles.sigLine} aria-hidden="true" />
            </div>
          </>
        )}

        {mode === "upload" && (
          <>
            <label htmlFor={`${id}-u`} className="field-label">Picture of your signature (PNG or JPG)</label>
            <input id={`${id}-u`} type="file" accept="image/png,image/jpeg,image/webp" className="input" onChange={(e) => setUpload(e.target.files?.[0] ?? null)} />
            <p className="field-hint">A PNG with a transparent background looks best.</p>
          </>
        )}

        {err && <p className="field-error" role="alert">{err}</p>}
        <p className="field-hint">Your signature stays on this device. It isn&apos;t saved anywhere and disappears when you close Studio.</p>
        <div className={styles.dialogActions}>
          <button type="button" className="btn btn-quiet" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={() => void insert()} disabled={!ready}>Insert signature</button>
        </div>
      </div>
    </div>
  );
}
