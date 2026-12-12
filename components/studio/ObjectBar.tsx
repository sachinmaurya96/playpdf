"use client";

// A floating bar above selected shapes, drawings, marks and pictures: colour,
// fill, line width, dashes, opacity, order, duplicate and delete, right where
// you're working, without opening a panel.
import { useRef } from "react";
import { BringToFront, Copy, SendToBack, Trash2 } from "lucide-react";
import { deleteObjects, reorderObjects, updateObjects } from "@/lib/studio/store";
import type { StudioObject } from "@/lib/studio/types";
import styles from "./studio.module.css";
import { useBarPlace } from "./barPlace";

const WIDTHS = [1, 2, 3, 5, 8, 12];

export function ObjectBar({ objects, zoom, page, onDuplicate }: { objects: StudioObject[]; zoom: number; page: { w: number; h: number }; onDuplicate: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const ids = objects.map((o) => o.id);
  const first = objects[0];
  const left = Math.min(...objects.map((o) => o.x)) * zoom;
  const top = Math.min(...objects.map((o) => o.y)) * zoom;
  const bottom = Math.max(...objects.map((o) => o.y + o.h)) * zoom;
  const place = useBarPlace(ref, { left, top, bottom }, page);
  const set = (p: Record<string, unknown>) => updateObjects(ids, () => p as Partial<StudioObject>);
  const stroke = objects.find((o) => "stroke" in o) as (StudioObject & { stroke: string | null; strokeWidth: number }) | undefined;
  const fillable = objects.find((o) => o.type === "rect" || o.type === "ellipse" || o.type === "polygon") as (StudioObject & { fill: string | null; dashed?: boolean }) | undefined;
  const marked = objects.find((o) => o.type === "highlight" || o.type === "underline" || o.type === "strike" || o.type === "note") as (StudioObject & { color: string }) | undefined;
  // Strokes of shapes may be "none"; lines and drawings always have one.
  const strokeIds = objects.filter((o) => "stroke" in o).map((o) => o.id);
  const fillIds = objects.filter((o) => o.type === "rect" || o.type === "ellipse" || o.type === "polygon").map((o) => o.id);
  const colorIds = objects.filter((o) => o.type === "highlight" || o.type === "underline" || o.type === "strike" || o.type === "note").map((o) => o.id);

  return (
    <div
      ref={ref}
      className={styles.objectBar}
      role="toolbar"
      aria-label="Object options"
      style={place}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {objects.length > 1 && <span className={styles.objCount}>{objects.length} selected</span>}
      {stroke && (
        <label className={styles.objColor} title="Line colour">
          <span className="visually-hidden">Line colour</span>
          <input type="color" value={stroke.stroke ?? "#2563eb"} onChange={(e) => updateObjects(strokeIds, () => ({ stroke: e.target.value }) as Partial<StudioObject>)} />
        </label>
      )}
      {fillable && (
        <>
          <label className={styles.objColor} title="Fill colour" data-none={fillable.fill === null || undefined}>
            <span className="visually-hidden">Fill colour</span>
            <input type="color" value={fillable.fill ?? "#ffffff"} onChange={(e) => updateObjects(fillIds, () => ({ fill: e.target.value }) as Partial<StudioObject>)} />
          </label>
          <button type="button" aria-pressed={fillable.fill === null} onClick={() => updateObjects(fillIds, () => ({ fill: fillable.fill === null ? "#dbeafe" : null }) as Partial<StudioObject>)} title="No fill">
            No fill
          </button>
        </>
      )}
      {marked && (
        <label className={styles.objColor} title="Colour">
          <span className="visually-hidden">Colour</span>
          <input type="color" value={marked.color} onChange={(e) => updateObjects(colorIds, () => ({ color: e.target.value }) as Partial<StudioObject>)} />
        </label>
      )}
      {stroke && (
        <select aria-label="Line width" value={stroke.strokeWidth} onChange={(e) => updateObjects(strokeIds, () => ({ strokeWidth: Number(e.target.value) }) as Partial<StudioObject>)}>
          {[...new Set([...WIDTHS, stroke.strokeWidth])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n} pt</option>)}
        </select>
      )}
      {fillable && (
        <button type="button" aria-pressed={!!fillable.dashed} onClick={() => updateObjects(fillIds, () => ({ dashed: !fillable.dashed }) as Partial<StudioObject>)} title="Dashed border">
          Dashed
        </button>
      )}
      <label className={styles.objOpacity} title="Opacity">
        <span className="visually-hidden">Opacity</span>
        <input type="range" min={10} max={100} step={5} value={Math.round(first.opacity * 100)} onChange={(e) => set({ opacity: Number(e.target.value) / 100 })} />
        <span className="num" aria-hidden="true">{Math.round(first.opacity * 100)}%</span>
      </label>
      <span className={styles.objSep} aria-hidden="true" />
      <button type="button" aria-label="Bring to front" title="Bring to front" onClick={() => reorderObjects(ids, "front")}><BringToFront size={15} aria-hidden="true" /></button>
      <button type="button" aria-label="Send to back" title="Send to back" onClick={() => reorderObjects(ids, "back")}><SendToBack size={15} aria-hidden="true" /></button>
      <button type="button" aria-label="Duplicate selection" title="Duplicate (⌘D)" onClick={onDuplicate}><Copy size={15} aria-hidden="true" /></button>
      <button type="button" aria-label="Delete selection" title="Delete" onClick={() => deleteObjects(ids)} className={styles.objDanger}><Trash2 size={15} aria-hidden="true" /></button>
    </div>
  );
}
