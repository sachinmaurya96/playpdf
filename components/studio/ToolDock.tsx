"use client";

// The floating tool dock beside the page: every drawing and markup tool one
// click away, with its keyboard shortcut in the tooltip.
import {
  Circle, Eraser, EyeOff, Hand, Highlighter, ImagePlus, Mic, MousePointer2, MoveUpRight, PenLine, Shapes, Signature, Slash, Square,
  StickyNote, Type, type LucideIcon,
} from "lucide-react";
import type { Tool } from "./Canvas";
import styles from "./studio.module.css";

const GROUPS: [Tool, string, LucideIcon, string?][][] = [
  [["select", "Select", MousePointer2, "V"], ["hand", "Pan", Hand, "H"]],
  [["text", "Text", Type, "T"], ["rect", "Rectangle", Square, "R"], ["ellipse", "Ellipse", Circle, "O"], ["polygon", "Shapes", Shapes, "S"], ["line", "Line", Slash, "L"], ["arrow", "Arrow", MoveUpRight, "A"]],
  [["ink", "Pen", PenLine, "P"], ["highlight", "Highlighter", Highlighter], ["eraser", "Eraser", Eraser]],
  [["note", "Comment", StickyNote, "N"], ["redact", "Redact", EyeOff]],
];

export function ToolDock({ tool, setTool, onImage, onSign, onVoice, locked }: { tool: Tool; setTool: (t: Tool) => void; onImage: () => void; onSign: () => void; onVoice: () => void; locked?: boolean }) {
  return (
    <div className={styles.dockArea}>
      <div className={styles.dock} role="toolbar" aria-label="Tools" aria-orientation="vertical">
        {GROUPS.map((g, gi) => (
          <div key={gi} className={styles.dockGroup}>
            {g.map(([id, label, Icon, key]) => (
              <button
                key={id}
                type="button"
                className={styles.dockBtn}
                aria-label={`${label} tool`}
                aria-pressed={tool === id}
                aria-keyshortcuts={key}
                data-tip={key ? `${label} · ${key}` : label}
                disabled={locked && id !== "select" && id !== "hand"}
                onClick={() => setTool(tool === id && id !== "select" ? "select" : id)}
              >
                <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
              </button>
            ))}
          </div>
        ))}
        <div className={styles.dockGroup}>
          <button type="button" className={styles.dockBtn} aria-label="Place an image" data-tip="Image" onClick={onImage} disabled={locked}>
            <ImagePlus size={18} strokeWidth={1.9} aria-hidden="true" />
          </button>
          <button type="button" className={styles.dockBtn} aria-label="Place a signature" data-tip="Signature" onClick={onSign} disabled={locked}>
            <Signature size={18} strokeWidth={1.9} aria-hidden="true" />
          </button>
          <button type="button" className={styles.dockBtn} aria-label="Voice typing" data-tip="Voice typing" onPointerDown={(e) => e.preventDefault()} onClick={onVoice} disabled={locked}>
            <Mic size={18} strokeWidth={1.9} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
