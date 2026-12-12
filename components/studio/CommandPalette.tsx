"use client";

// ⌘K: every Studio action in one searchable list, plus the shortcuts sheet.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CornerDownLeft, Search, X } from "lucide-react";
import styles from "./studio.module.css";
import { useModal } from "./useModal";

export interface Command {
  id: string;
  label: string;
  group: string;
  icon?: React.ReactNode;
  shortcut?: string;
  /** Extra words people might type for this action. */
  keywords?: string;
  disabled?: boolean;
  run: () => void;
}

/** How well a query matches text: prefixes and whole words first, then words in any order, then letters in order. */
export function matchScore(query: string, text: string): number {
  const q = query.toLowerCase().trim();
  if (!q) return 1;
  const t = text.toLowerCase();
  if (t.startsWith(q)) return 100 - t.length / 100;
  if (t.split(/[^a-z0-9]+/).some((w) => w.startsWith(q))) return 80 - t.length / 100;
  if (t.includes(q)) return 60;
  const parts = q.split(/\s+/);
  if (parts.length > 1 && parts.every((p) => t.includes(p))) return 50;
  let i = 0;
  for (const ch of t) if (ch === q[i]) i++;
  return i === q.length ? 20 + (q.length / t.length) * 10 : 0;
}

/** Ranks commands for a query; with no query, keeps their order (grouped). */
export function rankCommands(commands: Command[], query: string): Command[] {
  if (!query.trim()) return commands;
  return commands
    .map((c) => ({ c, s: Math.max(matchScore(query, c.label), matchScore(query, `${c.keywords ?? ""} ${c.group}`) * 0.75) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || Number(!!a.c.disabled) - Number(!!b.c.disabled))
    .map((r) => r.c);
}

export function CommandPalette({ commands, onClose, extra }: { commands: Command[]; onClose: () => void; extra?: (query: string) => Command[] }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useModal(box);
  const id = useId();
  const results = useMemo(() => [...(extra?.(query) ?? []), ...rankCommands(commands, query)], [commands, query, extra]);
  const current = Math.min(active, Math.max(0, results.length - 1));

  useEffect(() => {
    document.getElementById(`${id}-o${current}`)?.scrollIntoView({ block: "nearest" });
  }, [current, id]);

  function run(c: Command | undefined) {
    if (!c || c.disabled) return;
    onClose();
    // Let the palette unmount (and focus return) before the action opens anything.
    requestAnimationFrame(() => c.run());
  }

  function move(d: number) {
    if (!results.length) return;
    setActive((current + d + results.length) % results.length);
  }

  let lastGroup = "";
  return (
    <div className={styles.paletteBackdrop} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className={styles.palette} role="dialog" aria-modal="true" aria-label="Search tools and actions">
        <div className={styles.paletteSearch}>
          <Search size={18} aria-hidden="true" />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={results.length ? `${id}-o${current}` : undefined}
            aria-autocomplete="list"
            aria-label="Search tools and actions"
            placeholder="Search tools and actions… try “rotate”, “sign” or “page 3”"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
              else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
              else if (e.key === "Enter") { e.preventDefault(); run(results[current]); }
              else if (e.key === "Escape") { e.preventDefault(); onClose(); }
            }}
          />
          <button type="button" className={styles.paletteClose} onClick={onClose} aria-label="Close search">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <ul id={`${id}-list`} role="listbox" aria-label="Actions" className={styles.paletteList}>
          {results.length === 0 && <li className={styles.paletteEmpty}>No matching action. Try another word.</li>}
          {results.map((c, i) => {
            const heading = !query.trim() && c.group !== lastGroup ? c.group : null;
            lastGroup = c.group;
            return (
              <li key={c.id} role="presentation">
                {heading && <p className={styles.paletteGroup} aria-hidden="true">{heading}</p>}
                <div
                  id={`${id}-o${i}`}
                  role="option"
                  aria-selected={i === current}
                  aria-disabled={c.disabled || undefined}
                  className={styles.paletteItem}
                  onPointerMove={() => i !== current && setActive(i)}
                  onClick={() => run(c)}
                >
                  <span className={styles.paletteIcon} aria-hidden="true">{c.icon}</span>
                  <span className={styles.paletteLabel}>{c.label}</span>
                  {query.trim() && <span className={styles.paletteMeta}>{c.group}</span>}
                  {c.shortcut && <kbd className={styles.kbd}>{c.shortcut}</kbd>}
                  {i === current && !c.disabled && <CornerDownLeft size={14} className={styles.paletteEnter} aria-hidden="true" />}
                </div>
              </li>
            );
          })}
        </ul>
        <p className={styles.paletteFoot}>
          <span><kbd className={styles.kbd}>↑</kbd><kbd className={styles.kbd}>↓</kbd> move</span>
          <span><kbd className={styles.kbd}>Enter</kbd> run</span>
          <span><kbd className={styles.kbd}>Esc</kbd> close</span>
          <span><kbd className={styles.kbd}>?</kbd> all shortcuts</span>
        </p>
      </div>
    </div>
  );
}

const SHORTCUTS: [string, [string, string][]][] = [
  ["General", [["⌘K", "Search tools and actions"], ["⌘O", "Open a PDF"], ["⌘S", "Export"], ["⌘F", "Find and replace"], ["?", "This list"]]],
  ["Edit", [["⌘Z", "Undo"], ["⇧⌘Z", "Redo"], ["⌘D", "Duplicate"], ["Delete", "Delete selection"], ["⌘A", "Select everything on the page"], ["Arrows", "Nudge (Shift: 10 pt)"], ["Esc", "Deselect, back to Select"]]],
  ["Tools", [["V", "Select"], ["H", "Pan"], ["T", "Text box"], ["R", "Rectangle"], ["O", "Ellipse"], ["S", "Shapes"], ["L", "Line"], ["A", "Arrow"], ["P", "Pen"], ["N", "Sticky note"]]],
  ["View", [["⌘+", "Zoom in"], ["⌘−", "Zoom out"], ["⌘ + scroll", "Zoom at the pointer"], ["Pinch", "Zoom on touch screens"]]],
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  useModal(box);
  return (
    <div className={styles.dialogBackdrop} onPointerDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div ref={box} className={`${styles.dialog} ${styles.dialogWide}`} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`}>
        <h2 id={`${id}-t`} className={styles.dialogTitle}>Keyboard shortcuts</h2>
        <div className={styles.shortcutGrid}>
          {SHORTCUTS.map(([group, rows]) => (
            <section key={group}>
              <h3>{group}</h3>
              <dl>
                {rows.map(([k, v]) => (
                  <div key={k}>
                    <dt><kbd className={styles.kbd}>{k}</kbd></dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <p className="field-hint">On Windows and Linux, use Ctrl instead of ⌘.</p>
        <div className={styles.dialogActions}>
          <button type="button" className="btn btn-primary" onClick={onClose} autoFocus>Done</button>
        </div>
      </div>
    </div>
  );
}
