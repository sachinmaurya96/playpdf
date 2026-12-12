"use client";

import { ArrowLeft, ArrowRight, Copy, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import type { PdfDocHandle } from "./usePdfDoc";
import styles from "./PageGrid.module.css";

export interface GridPage {
  /** Stable unique id for this tile. */
  key: string;
  /** 0-based source page. */
  source: number;
  /** Extra clockwise rotation for preview. */
  rotation?: number;
  /** Label shown on the tile, defaults to source page number. */
  label?: string;
}

interface Common {
  pdf: PdfDocHandle;
  pages: GridPage[];
  disabled?: boolean;
}

interface SelectProps extends Common {
  mode: "select";
  selected: Set<number>;
  onToggle: (source: number, additive: boolean) => void;
  /** How selected pages are presented (e.g. "removed"). */
  selectedTone?: "keep" | "remove";
  selectLabel?: string;
}

interface OrganizeProps extends Common {
  mode: "organize";
  onMove: (key: string, delta: number) => void;
  onMoveTo: (key: string, index: number) => void;
  onRotate: (key: string, delta: number) => void;
  onDuplicate: (key: string) => void;
  onDelete: (key: string) => void;
}

export function PageGrid(props: SelectProps | OrganizeProps) {
  const { pages, pdf, disabled } = props;
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);

  return (
    <ol className={styles.grid} data-mode={props.mode}>
      {pages.map((p, i) => {
        const label = p.label ?? `Page ${p.source + 1}`;
        if (props.mode === "select") {
          const checked = props.selected.has(p.source);
          return (
            <li key={p.key} className={styles.tile} data-selected={checked || undefined} data-tone={props.selectedTone ?? "keep"}>
              <label className={styles.selectLabel}>
                <input
                  type="checkbox"
                  className={styles.check}
                  checked={checked}
                  disabled={disabled}
                  onChange={(e) => props.onToggle(p.source, (e.nativeEvent as MouseEvent).shiftKey)}
                  aria-label={`${props.selectLabel ?? "Select"} ${label.toLowerCase()}`}
                />
                <Thumb pdf={pdf} source={p.source} rotation={p.rotation ?? 0} />
                <span className={styles.num} aria-hidden="true">
                  {p.source + 1}
                </span>
              </label>
            </li>
          );
        }
        const o = props;
        return (
          <li
            key={p.key}
            className={styles.tile}
            draggable={!disabled}
            data-dragging={dragKey === p.key || undefined}
            data-over={over === i && dragKey !== p.key ? "true" : undefined}
            onDragStart={(e) => {
              e.dataTransfer.setData("application/x-playpdf-page", p.key);
              e.dataTransfer.effectAllowed = "move";
              setDragKey(p.key);
            }}
            onDragOver={(e) => {
              if (!dragKey) return;
              e.preventDefault();
              setOver(i);
            }}
            onDrop={(e) => {
              if (!dragKey) return;
              e.preventDefault();
              o.onMoveTo(dragKey, i);
              setDragKey(null);
              setOver(null);
            }}
            onDragEnd={() => {
              setDragKey(null);
              setOver(null);
            }}
          >
            <div className={styles.organizeBody}>
              <Thumb pdf={pdf} source={p.source} rotation={p.rotation ?? 0} />
              <span className={styles.num}>
                <span className="visually-hidden">Position {i + 1}: </span>
                {p.label ?? p.source + 1}
              </span>
            </div>
            <div className={styles.actions} role="group" aria-label={`Actions for position ${i + 1}, ${label.toLowerCase()}`}>
              <IconAction label={`Move ${label.toLowerCase()} earlier`} disabled={disabled || i === 0} onClick={() => o.onMove(p.key, -1)}>
                <ArrowLeft size={16} />
              </IconAction>
              <IconAction label={`Move ${label.toLowerCase()} later`} disabled={disabled || i === pages.length - 1} onClick={() => o.onMove(p.key, 1)}>
                <ArrowRight size={16} />
              </IconAction>
              <IconAction label={`Rotate ${label.toLowerCase()} left`} disabled={disabled} onClick={() => o.onRotate(p.key, -90)}>
                <RotateCcw size={16} />
              </IconAction>
              <IconAction label={`Rotate ${label.toLowerCase()} right`} disabled={disabled} onClick={() => o.onRotate(p.key, 90)}>
                <RotateCw size={16} />
              </IconAction>
              <IconAction label={`Duplicate ${label.toLowerCase()}`} disabled={disabled} onClick={() => o.onDuplicate(p.key)}>
                <Copy size={16} />
              </IconAction>
              <IconAction label={`Delete ${label.toLowerCase()}`} disabled={disabled || pages.length === 1} onClick={() => o.onDelete(p.key)}>
                <Trash2 size={16} />
              </IconAction>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function IconAction({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" className={styles.iconAction} onClick={onClick} disabled={disabled} aria-label={label} title={label}>
      <span aria-hidden="true">{children}</span>
    </button>
  );
}

/** Lazily rendered page preview; only renders when scrolled into view. */
export const Thumb = memo(function Thumb({ pdf, source, rotation }: { pdf: PdfDocHandle; source: number; rotation: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [loaded, setLoaded] = useState<{ key: string; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const key = `${source}:${rotation}`;
  const url = loaded?.key === key ? loaded.url : null;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const { doc, thumb } = pdf;
  useEffect(() => {
    if (!visible || !doc) return;
    let live = true;
    thumb(source, rotation)
      .then((u) => live && setLoaded({ key: `${source}:${rotation}`, url: u }))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, doc, source, rotation]);

  return (
    <span ref={ref} className={styles.thumb} data-loaded={url ? true : undefined}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" draggable={false} />
      ) : (
        <span className={failed ? styles.thumbFail : styles.thumbWait} />
      )}
    </span>
  );
});
