"use client";

// Sign PDF: create a signature image locally and place it on a page.
import { Eraser } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { sanitizeFilename } from "@/lib/files";
import { runPdfJob } from "@/lib/jobs";
import { SinglePdfTool, type SingleCtx } from "@/components/workspace/SinglePdfTool";
import { FilenameField } from "@/components/workspace/FilenameField";
import { finalizePdf } from "@/components/workspace/results";
import { throwIfAborted } from "@/components/workspace/useJob";
import styles from "./sign.module.css";
import type { ToolProps } from "./types";

type Source = "draw" | "type" | "image";
interface Sig {
  png: Uint8Array;
  url: string;
  ratio: number; // height / width
}
/** Box on the page as fractions of the displayed page. */
interface Place {
  left: number;
  top: number;
  width: number;
}

const INKS = { black: "#1d2421", blue: "#1f3f8a" } as const;

/** Crops transparent margins and returns PNG bytes. */
async function trimToPng(canvas: HTMLCanvasElement): Promise<Sig | null> {
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
  if (maxX < 0) return null;
  const pad = 6;
  const w = Math.min(width, maxX - minX + 1 + pad * 2);
  const h = Math.min(height, maxY - minY + 1 + pad * 2);
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  out.getContext("2d")!.drawImage(canvas, Math.max(0, minX - pad), Math.max(0, minY - pad), w, h, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((r) => out.toBlob(r, "image/png"));
  if (!blob) return null;
  return { png: new Uint8Array(await blob.arrayBuffer()), url: URL.createObjectURL(blob), ratio: h / w };
}

function DrawPad({ ink, onChange }: { ink: string; onChange: (s: Sig | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * e.currentTarget.width, y: ((e.clientY - r.top) / r.height) * e.currentTarget.height };
  };

  async function commit() {
    if (ref.current) onChange(await trimToPng(ref.current));
  }

  return (
    <div className={styles.pad}>
      <canvas
        ref={ref}
        width={800}
        height={300}
        className={styles.canvas}
        aria-label="Signature drawing area. Draw with a mouse, pen or finger."
        role="img"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          last.current = point(e);
        }}
        onPointerMove={(e) => {
          if (!drawing.current || !last.current) return;
          const ctx = e.currentTarget.getContext("2d")!;
          const p = point(e);
          ctx.strokeStyle = ink;
          ctx.lineWidth = e.pointerType === "pen" ? 3 + (e.pressure || 0.5) * 4 : 5;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          ctx.moveTo(last.current.x, last.current.y);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          last.current = p;
          if (empty) setEmpty(false);
        }}
        onPointerUp={() => {
          drawing.current = false;
          last.current = null;
          void commit();
        }}
        onPointerCancel={() => {
          drawing.current = false;
        }}
      />
      {empty && (
        <span className={styles.padHint} aria-hidden="true">
          Sign here
        </span>
      )}
      <button
        type="button"
        className={`btn btn-quiet btn-sm ${styles.clear}`}
        onClick={() => {
          const c = ref.current!;
          c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
          setEmpty(true);
          onChange(null);
        }}
      >
        <Eraser size={16} aria-hidden="true" /> Clear
      </button>
    </div>
  );
}

async function typedSignature(text: string, ink: string): Promise<Sig | null> {
  if (!text.trim()) return null;
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim() || "Georgia, serif";
  await document.fonts?.ready;
  const c = document.createElement("canvas");
  c.width = 1200;
  c.height = 260;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = ink;
  ctx.font = `italic 400 120px ${family}`;
  ctx.textBaseline = "middle";
  ctx.fillText(text.trim().slice(0, 60), 20, 130, 1160);
  return trimToPng(c);
}

async function imageSignature(file: File): Promise<Sig | null> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / bmp.width, 600 / bmp.height);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * scale));
  c.height = Math.max(1, Math.round(bmp.height * scale));
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return trimToPng(c);
}

const PRESETS: [string, (w: number, hFrac: number) => Place][] = [
  ["Bottom right", (w, h) => ({ left: 1 - w - 0.07, top: 1 - h - 0.07, width: w })],
  ["Bottom left", (w, h) => ({ left: 0.07, top: 1 - h - 0.07, width: w })],
  ["Bottom centre", (w, h) => ({ left: (1 - w) / 2, top: 1 - h - 0.07, width: w })],
  ["Top right", (w) => ({ left: 1 - w - 0.07, top: 0.07, width: w })],
];

export default function SignTool({ related }: ToolProps) {
  const [source, setSource] = useState<Source>("draw");
  const [ink, setInk] = useState<keyof typeof INKS>("black");
  const [typed, setTyped] = useState("");
  const [sig, setSig] = useState<Sig | null>(null);
  const [page, setPage] = useState(0);
  const [place, setPlace] = useState<Place>({ left: 0.58, top: 0.82, width: 0.32 });
  const [aspect, setAspect] = useState(1.414); // page height / width
  const [count, setCount] = useState(0);
  const [name, setName] = useState<string | null>(null);
  const ids = { typed: useId(), page: useId(), size: useId(), file: useId() };
  const value = (c: SingleCtx | null) => name ?? (c ? `${c.baseName}-signed` : "signed");

  const setSignature = useCallback((s: Sig | null) => {
    setSig((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return s;
    });
  }, []);

  useEffect(() => {
    if (source !== "type") return;
    let live = true;
    const t = window.setTimeout(async () => {
      const s = await typedSignature(typed, INKS[ink]);
      if (live) setSignature(s);
    }, 200);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [typed, ink, source, setSignature]);

  const heightFrac = sig ? place.width * sig.ratio / aspect : 0.1;
  const clamp = (p: Place): Place => ({
    width: p.width,
    left: Math.min(Math.max(0, p.left), 1 - p.width),
    top: Math.min(Math.max(0, p.top), Math.max(0, 1 - (sig ? p.width * sig.ratio / aspect : 0.1))),
  });

  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Signature"
      runLabel="Sign PDF"
      progressTitle="Adding your signature"
      resultTitle="Your signed PDF is ready"
      resultNote="This places an image of your signature on the page. It isn't a certificate-based digital signature, and adding it invalidates any digital signatures already in the file."
      dropTitle="Choose the PDF to sign"
      onFileChange={useCallback(() => {
        setName(null);
        setPage(0);
      }, [])}
      onPageCount={setCount}
      main={(ctx, busy) => (
        <Placement
          ctx={ctx}
          page={page}
          sig={sig}
          place={place}
          heightFrac={heightFrac}
          disabled={busy}
          onAspect={setAspect}
          onMove={(p) => setPlace(clamp(p))}
        />
      )}
      settings={(ctx, busy) =>
        ctx ? (
          <>
            <fieldset className="choice-group" disabled={busy}>
              <legend className="field-label">Create your signature</legend>
              <div className="choice-row">
                {(
                  [
                    ["draw", "Draw"],
                    ["type", "Type"],
                    ["image", "Image"],
                  ] as [Source, string][]
                ).map(([v, l]) => (
                  <label key={v} className="choice">
                    <input
                      type="radio"
                      name="sig-source"
                      checked={source === v}
                      onChange={() => {
                        setSource(v);
                        setSignature(null);
                      }}
                    />
                    <span>{l}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {source !== "image" && (
              <fieldset className="choice-group" disabled={busy}>
                <legend className="field-label">Ink</legend>
                <div className="choice-row">
                  {(["black", "blue"] as const).map((c) => (
                    <label key={c} className="choice">
                      <input type="radio" name="sig-ink" checked={ink === c} onChange={() => setInk(c)} />
                      <span>
                        <span className={styles.swatch} style={{ background: INKS[c] }} aria-hidden="true" />
                        {c === "black" ? "Black" : "Blue"}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {source === "draw" && <DrawPad key={ink} ink={INKS[ink]} onChange={setSignature} />}
            {source === "type" && (
              <div className="field">
                <label htmlFor={ids.typed} className="field-label">
                  Your name
                </label>
                <input id={ids.typed} className="input" value={typed} maxLength={60} onChange={(e) => setTyped(e.target.value)} disabled={busy} autoComplete="name" />
              </div>
            )}
            {source === "image" && (
              <div className="field">
                <label htmlFor={ids.file} className="field-label">
                  Signature image (PNG or JPG)
                </label>
                <input
                  id={ids.file}
                  type="file"
                  accept="image/png,image/jpeg"
                  disabled={busy}
                  className={styles.fileInput}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) setSignature(await imageSignature(f).catch(() => null));
                  }}
                />
                <p className="field-hint">A transparent PNG looks best. The image is redrawn locally, which drops its metadata.</p>
              </div>
            )}
            {sig && (
              <div className={styles.previewSig}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={sig.url} alt="Your signature" />
              </div>
            )}
            <div className={styles.row}>
              <div className="field">
                <label htmlFor={ids.page} className="field-label">
                  Page
                </label>
                <select id={ids.page} className="select" value={page} disabled={busy} onChange={(e) => setPage(Number(e.target.value))}>
                  {Array.from({ length: count }, (_, i) => (
                    <option key={i} value={i}>
                      {i + 1}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor={ids.size} className="field-label">
                  Size
                </label>
                <input
                  id={ids.size}
                  type="range"
                  min={10}
                  max={60}
                  value={Math.round(place.width * 100)}
                  disabled={busy}
                  onChange={(e) => setPlace(clamp({ ...place, width: Number(e.target.value) / 100 }))}
                  aria-valuetext={`${Math.round(place.width * 100)}% of the page width`}
                />
              </div>
            </div>
            <fieldset className="choice-group" disabled={busy}>
              <legend className="field-label">Quick position</legend>
              <div className={styles.presets}>
                {PRESETS.map(([label, f]) => (
                  <button key={label} type="button" className="btn btn-quiet btn-sm" onClick={() => setPlace(clamp(f(place.width, heightFrac)))}>
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
            <FilenameField value={value(ctx)} onChange={setName} ext="pdf" />
          </>
        ) : null
      }
      blocked={() => (sig ? null : source === "type" ? "Type your name to create a signature." : source === "image" ? "Choose a signature image." : "Draw your signature in the box.")}
      run={async (ctx, { signal, stage }) => {
        if (!sig) throw new Error("no signature");
        const pdfPage = await ctx.pdf.doc!.getPage(page + 1);
        const vp = pdfPage.getViewport({ scale: 1 });
        const width = place.width * vp.width;
        const height = width * sig.ratio;
        const x = place.left * vp.width;
        const y = vp.height - place.top * vp.height - height;
        const bytes = await ctx.file.arrayBuffer();
        throwIfAborted(signal);
        const [out] = await runPdfJob("place-image", [bytes, sig.png.slice().buffer], { page, x, y, width, height }, { signal, onStage: stage });
        stage({ label: "Checking the result" });
        return { results: [await finalizePdf(out, sanitizeFilename(value(ctx), "signed", "pdf"), ctx.pageCount)] };
      }}
    />
  );
}

function Placement({
  ctx,
  page,
  sig,
  place,
  heightFrac,
  disabled,
  onAspect,
  onMove,
}: {
  ctx: SingleCtx;
  page: number;
  sig: Sig | null;
  place: Place;
  heightFrac: number;
  disabled: boolean;
  onAspect: (a: number) => void;
  onMove: (p: Place) => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [vp, setVp] = useState<{ w: number; h: number } | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const descId = useId();

  useEffect(() => {
    let live = true;
    let made: string | null = null;
    (async () => {
      const p = await ctx.pdf.doc!.getPage(page + 1);
      const v = p.getViewport({ scale: 1 });
      if (!live) return;
      setVp({ w: v.width, h: v.height });
      onAspect(v.height / v.width);
      const { thumbnailUrl } = await import("@/lib/pdfjs");
      made = await thumbnailUrl(p, 520);
      if (live) setUrl(made);
      else URL.revokeObjectURL(made);
    })().catch(() => {});
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [ctx.pdf.doc, page, onAspect]);

  function toFrac(e: React.PointerEvent) {
    const r = frame.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  }

  return (
    <figure className={styles.stage}>
      <div ref={frame} className={styles.page} style={vp ? { aspectRatio: `${vp.w} / ${vp.h}` } : undefined}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={`Page ${page + 1} preview`} draggable={false} />
        ) : (
          <span className={styles.loading}>Loading page…</span>
        )}
        {sig && (
          <div
            className={styles.box}
            role="button"
            tabIndex={disabled ? -1 : 0}
            aria-label="Signature position"
            aria-describedby={descId}
            style={{ left: `${place.left * 100}%`, top: `${place.top * 100}%`, width: `${place.width * 100}%`, height: `${heightFrac * 100}%` }}
            onPointerDown={(e) => {
              if (disabled) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              const f = toFrac(e);
              drag.current = { dx: f.x - place.left, dy: f.y - place.top };
            }}
            onPointerMove={(e) => {
              if (!drag.current) return;
              const f = toFrac(e);
              onMove({ ...place, left: f.x - drag.current.dx, top: f.y - drag.current.dy });
            }}
            onPointerUp={() => (drag.current = null)}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 0.05 : 0.01;
              const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
              if (!d) return;
              e.preventDefault();
              onMove({ ...place, left: place.left + d[0], top: place.top + d[1] });
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sig.url} alt="" draggable={false} />
          </div>
        )}
      </div>
      <figcaption id={descId} className="field-hint">
        {sig
          ? `Drag the signature, or focus it and use the arrow keys (Shift moves further). Now ${Math.round(place.left * 100)}% from the left and ${Math.round(place.top * 100)}% from the top of page ${page + 1}.`
          : "Create a signature in the settings, then position it here."}
      </figcaption>
    </figure>
  );
}
