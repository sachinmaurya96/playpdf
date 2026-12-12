"use client";

// Add Page Numbers and Add Watermark.
import { useCallback, useEffect, useState } from "react";
import { sanitizeFilename } from "@/lib/files";
import { runPdfJob } from "@/lib/jobs";
import { SinglePdfTool, type SingleCtx } from "@/components/workspace/SinglePdfTool";
import { PageRangeField, usePageSelection } from "@/components/workspace/PageSelector";
import { FilenameField } from "@/components/workspace/FilenameField";
import { Thumb } from "@/components/workspace/PageGrid";
import { finalizePdf } from "@/components/workspace/results";
import { throwIfAborted } from "@/components/workspace/useJob";
import type { NumberFormat } from "@/engines/pdf/stamp";
import styles from "./tools.module.css";
import type { ToolProps } from "./types";

const FORMATS: [NumberFormat, string][] = [
  ["n", "1"],
  ["page-n", "Page 1"],
  ["n-slash-total", "1 / 10"],
  ["page-n-of-total", "Page 1 of 10"],
];
const POSITIONS = [
  ["top", "left"],
  ["top", "center"],
  ["top", "right"],
  ["bottom", "left"],
  ["bottom", "center"],
  ["bottom", "right"],
] as const;
const MARGINS = [
  [18, "Close"],
  [28, "Standard"],
  [42, "Wide"],
] as const;

function formatSample(f: NumberFormat, n: number, total: number) {
  return f === "page-n" ? `Page ${n}` : f === "page-n-of-total" ? `Page ${n} of ${total}` : f === "n-slash-total" ? `${n} / ${total}` : `${n}`;
}

function useNamed(suffix: string) {
  const [name, setName] = useState<string | null>(null);
  return { setName, reset: useCallback(() => setName(null), []), value: (c: SingleCtx | null) => name ?? (c ? `${c.baseName}-${suffix}` : suffix) };
}

export function PageNumbersTool({ related }: ToolProps) {
  const [count, setCount] = useState(0);
  const sel = usePageSelection(count, "all");
  const [format, setFormat] = useState<NumberFormat>("page-n-of-total");
  const [pos, setPos] = useState<(typeof POSITIONS)[number]>(["bottom", "center"]);
  const [start, setStart] = useState(1);
  const [size, setSize] = useState(10);
  const [margin, setMargin] = useState<number>(28);
  const [color, setColor] = useState<"ink" | "gray">("ink");
  const nm = useNamed("numbered");

  const startError = !Number.isInteger(start) || start < 0 || start > 99999 ? "Use a whole number from 0 to 99999." : null;

  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Page numbers"
      runLabel="Add page numbers"
      progressTitle="Adding page numbers"
      resultTitle="Your numbered PDF is ready"
      dropTitle="Choose the PDF to number"
      onFileChange={nm.reset}
      onPageCount={setCount}
      settings={(ctx, busy) => {
        const total = start + Math.max(sel.pages.length, 1) - 1;
        return ctx ? (
          <>
            <fieldset className="choice-group" disabled={busy}>
              <legend className="field-label">Position</legend>
              <div className={styles.pos}>
                {POSITIONS.map(([v, h]) => (
                  <label key={`${v}-${h}`}>
                    <input
                      type="radio"
                      name="pn-pos"
                      checked={pos[0] === v && pos[1] === h}
                      onChange={() => setPos([v, h])}
                      aria-label={`${v} ${h}`}
                    />
                    <span aria-hidden="true">{h === "center" ? "•" : h === "left" ? "◂" : "▸"}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className={styles.numPreview} aria-hidden="true">
              <span
                style={{
                  [pos[0]]: `${(margin / 842) * 100}%`,
                  ...(pos[1] === "left" ? { left: `${(margin / 595) * 100}%` } : pos[1] === "right" ? { right: `${(margin / 595) * 100}%` } : { left: "50%", transform: "translateX(-50%)" }),
                  fontSize: `${Math.max(8, size)}px`,
                  color: color === "gray" ? "var(--muted)" : "var(--ink)",
                }}
              >
                {formatSample(format, start, total)}
              </span>
            </div>
            <div className="field">
              <label htmlFor="pn-format" className="field-label">
                Format
              </label>
              <select id="pn-format" className="select" value={format} disabled={busy} onChange={(e) => setFormat(e.target.value as NumberFormat)}>
                {FORMATS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div className={styles.mmRow}>
              <div className="field">
                <label htmlFor="pn-start" className="field-label">
                  First number
                </label>
                <input
                  id="pn-start"
                  type="number"
                  className="input"
                  min={0}
                  max={99999}
                  value={Number.isFinite(start) ? start : ""}
                  onChange={(e) => setStart(e.target.valueAsNumber)}
                  aria-invalid={startError ? true : undefined}
                  aria-describedby="pn-start-err"
                  disabled={busy}
                />
              </div>
              <div className="field">
                <label htmlFor="pn-size" className="field-label">
                  Text size
                </label>
                <select id="pn-size" className="select" value={size} disabled={busy} onChange={(e) => setSize(Number(e.target.value))}>
                  {[8, 9, 10, 11, 12, 14, 16].map((s) => (
                    <option key={s} value={s}>
                      {s} pt
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {startError && (
              <p id="pn-start-err" className="field-error">
                {startError}
              </p>
            )}
            <div className={styles.mmRow}>
              <div className="field">
                <label htmlFor="pn-margin" className="field-label">
                  Distance from edge
                </label>
                <select id="pn-margin" className="select" value={margin} disabled={busy} onChange={(e) => setMargin(Number(e.target.value))}>
                  {MARGINS.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="pn-color" className="field-label">
                  Colour
                </label>
                <select id="pn-color" className="select" value={color} disabled={busy} onChange={(e) => setColor(e.target.value as "ink" | "gray")}>
                  <option value="ink">Dark</option>
                  <option value="gray">Grey</option>
                </select>
              </div>
            </div>
            <PageRangeField
              sel={sel}
              pageCount={ctx.pageCount}
              label="Pages to number"
              hint="The first page listed gets the first number."
              disabled={busy}
            />
            <FilenameField value={nm.value(ctx)} onChange={nm.setName} ext="pdf" />
          </>
        ) : null;
      }}
      blocked={() => {
        if (sel.error) return "Fix the page selection.";
        if (sel.pages.length === 0) return "Select at least one page to number.";
        if (startError) return startError;
        return null;
      }}
      run={async (ctx, { signal, stage }) => {
        const bytes = await ctx.file.arrayBuffer();
        throwIfAborted(signal);
        const pages = [...sel.pages].sort((a, b) => a - b);
        const [out] = await runPdfJob(
          "page-numbers",
          [bytes],
          { pages, start, format, vertical: pos[0], horizontal: pos[1], margin, fontSize: size, color },
          { signal, onStage: stage },
        );
        stage({ label: "Checking the result" });
        return { results: [await finalizePdf(out, sanitizeFilename(nm.value(ctx), "numbered", "pdf"), ctx.pageCount)] };
      }}
    />
  );
}

// Characters the PDF standard fonts can draw (WinAnsi).
const WIN_ANSI = /^[\x20-\x7E -ÿ–—‘’‚“”„†‡•…‰‹›€™ŒœŠšŸŽžƒˆ˜]*$/;

const WM_COLORS = { pine: "#1D4ED8", gray: "#727A75", red: "#A12F32" } as const;

export function WatermarkTool({ related }: ToolProps) {
  const [count, setCount] = useState(0);
  const sel = usePageSelection(count, "all");
  const [text, setText] = useState("CONFIDENTIAL");
  const [size, setSize] = useState(56);
  const [opacity, setOpacity] = useState(25);
  const [angle, setAngle] = useState(45);
  const [layout, setLayout] = useState<"center" | "tile">("center");
  const [color, setColor] = useState<keyof typeof WM_COLORS>("gray");
  const [pageW, setPageW] = useState(595);
  const nm = useNamed("watermarked");

  const textError = !text.trim()
    ? "Enter the watermark text."
    : text.length > 120
      ? "Use 120 characters or fewer."
      : !WIN_ANSI.test(text)
        ? "Use Latin letters, numbers and common punctuation. Other scripts aren't supported yet."
        : null;

  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Watermark"
      runLabel="Add watermark"
      progressTitle="Adding watermark"
      resultTitle="Your watermarked PDF is ready"
      resultNote="A watermark is a visible label, not protection: it can be removed with editing software."
      dropTitle="Choose the PDF to watermark"
      onFileChange={nm.reset}
      onPageCount={setCount}
      main={(ctx) => (
        <WatermarkPreview ctx={ctx} onWidth={setPageW}>
          {layout === "center" ? (
            <span
              className={styles.wmText}
              style={{
                fontSize: `${(size / pageW) * 100}cqw`,
                color: WM_COLORS[color],
                opacity: opacity / 100,
                transform: `translate(-50%, -50%) rotate(${-angle}deg)`,
              }}
            >
              {text}
            </span>
          ) : (
            [-1, 0, 1].flatMap((r) =>
              [-1, 0, 1].map((c) => (
                <span
                  key={`${r}${c}`}
                  className={styles.wmText}
                  style={{
                    fontSize: `${(size / pageW) * 100}cqw`,
                    color: WM_COLORS[color],
                    opacity: opacity / 100,
                    transform: `translate(calc(-50% + ${c * 60}cqw), calc(-50% + ${r * 55}cqw)) rotate(${-angle}deg)`,
                  }}
                >
                  {text}
                </span>
              )),
            )
          )}
        </WatermarkPreview>
      )}
      settings={(ctx, busy) =>
        ctx ? (
          <>
            <div className="field">
              <label htmlFor="wm-text" className="field-label">
                Text
              </label>
              <input
                id="wm-text"
                className="input"
                value={text}
                maxLength={140}
                onChange={(e) => setText(e.target.value)}
                aria-invalid={textError ? true : undefined}
                aria-describedby="wm-text-msg"
                disabled={busy}
              />
              <p id="wm-text-msg" className={textError ? "field-error" : "field-hint"}>
                {textError ?? "Shown on every selected page."}
              </p>
            </div>
            <RangeField id="wm-size" label="Text size" value={size} min={12} max={140} step={2} unit=" pt" onChange={setSize} disabled={busy} />
            <RangeField id="wm-opacity" label="Opacity" value={opacity} min={10} max={100} step={5} unit="%" onChange={setOpacity} disabled={busy} />
            <div className={styles.mmRow}>
              <div className="field">
                <label htmlFor="wm-angle" className="field-label">
                  Angle
                </label>
                <select id="wm-angle" className="select" value={angle} disabled={busy} onChange={(e) => setAngle(Number(e.target.value))}>
                  {[0, 30, 45, 60, 90, -45].map((a) => (
                    <option key={a} value={a}>
                      {a}°
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="wm-color" className="field-label">
                  Colour
                </label>
                <select id="wm-color" className="select" value={color} disabled={busy} onChange={(e) => setColor(e.target.value as keyof typeof WM_COLORS)}>
                  <option value="gray">Grey</option>
                  <option value="pine">Blue</option>
                  <option value="red">Red</option>
                </select>
              </div>
            </div>
            <fieldset className="choice-group" disabled={busy}>
              <legend className="field-label">Layout</legend>
              <div className="choice-row">
                <label className="choice">
                  <input type="radio" name="wm-layout" checked={layout === "center"} onChange={() => setLayout("center")} />
                  <span>Once, centred</span>
                </label>
                <label className="choice">
                  <input type="radio" name="wm-layout" checked={layout === "tile"} onChange={() => setLayout("tile")} />
                  <span>Repeated</span>
                </label>
              </div>
            </fieldset>
            <PageRangeField sel={sel} pageCount={ctx.pageCount} label="Pages" disabled={busy} />
            <FilenameField value={nm.value(ctx)} onChange={nm.setName} ext="pdf" />
          </>
        ) : null
      }
      blocked={() => {
        if (textError) return textError;
        if (sel.error) return "Fix the page selection.";
        if (sel.pages.length === 0) return "Select at least one page.";
        return null;
      }}
      run={async (ctx, { signal, stage }) => {
        const bytes = await ctx.file.arrayBuffer();
        throwIfAborted(signal);
        const [out] = await runPdfJob(
          "watermark",
          [bytes],
          { pages: [...sel.set], text, fontSize: size, opacity: opacity / 100, angle, layout, color },
          { signal, onStage: stage },
        );
        stage({ label: "Checking the result" });
        return { results: [await finalizePdf(out, sanitizeFilename(nm.value(ctx), "watermarked", "pdf"), ctx.pageCount)] };
      }}
    />
  );
}

function WatermarkPreview({ ctx, onWidth, children }: { ctx: SingleCtx; onWidth: (w: number) => void; children: React.ReactNode }) {
  useEffect(() => {
    let live = true;
    ctx.pdf.doc
      ?.getPage(1)
      .then((p) => live && onWidth(p.getViewport({ scale: 1 }).width))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [ctx.pdf.doc, onWidth]);
  return (
    <figure style={{ margin: 0, display: "grid", gap: 8, justifyItems: "center" }}>
      <div className={styles.wmPreview} style={{ containerType: "inline-size" }} aria-hidden="true">
        <Thumb pdf={ctx.pdf} source={0} rotation={0} />
        {children}
      </div>
      <figcaption className="field-hint">Approximate preview of page 1. Check the result before saving.</figcaption>
    </figure>
  );
}

export function RangeField({
  id,
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (n: number) => void;
  disabled?: boolean;
}) {
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className={styles.rangeRow}>
        <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} />
        <output htmlFor={id}>
          {value}
          {unit}
        </output>
      </div>
    </div>
  );
}
