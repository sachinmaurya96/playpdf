"use client";

// Custom dropdowns that show each choice as it will look: text styles in their
// own size and weight, fonts in their own typeface. A button opens a listbox
// (arrow keys, Enter, Escape, type a letter to jump). The list is placed with
// fixed positioning so the ribbon's scrolling never clips it.
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { FONTS, FONT_LIST } from "@/lib/studio/fonts";
import type { FontFamily, TextObject } from "@/lib/studio/types";
import { TEXT_PRESETS } from "./Create";
import styles from "./studio.module.css";

export interface PickerOption {
  value: string;
  label: string;
  group?: string;
  /** How the option is drawn (its font, size, weight…). */
  style?: React.CSSProperties;
  /** Extra text after the label, e.g. a sample in another script. */
  note?: string;
}

export function Picker({
  label,
  value,
  options,
  onChange,
  display,
  buttonStyle,
  className,
  keepFocus,
  disabled,
  id,
}: {
  label: string;
  value: string;
  options: PickerOption[];
  onChange: (value: string) => void;
  /** Button text (defaults to the selected option's label). */
  display?: string;
  buttonStyle?: React.CSSProperties;
  className?: string;
  /** Don't take focus on press, so a text being edited keeps the cursor. */
  keepFocus?: boolean;
  disabled?: boolean;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState<{ top: number; left: number; maxHeight: number; minWidth: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const uid = useId();
  const selected = options.findIndex((o) => o.value === value);

  function show(focusList: boolean) {
    setActive(Math.max(0, selected));
    setOpen(true);
    if (focusList) requestAnimationFrame(() => list.current?.focus({ preventScroll: true }));
  }
  function close(refocus = true) {
    setOpen(false);
    if (refocus && !keepFocus) btn.current?.focus({ preventScroll: true });
  }
  function choose(i: number) {
    const o = options[i];
    if (o) onChange(o.value);
    close();
  }

  // Placed under (or over) its button; it follows the button when anything scrolls, and
  // closes only if the button leaves the screen.
  useLayoutEffect(() => {
    if (!open) return;
    const placeIt = () => {
      if (!btn.current) return;
      const r = btn.current.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return close(false);
      const below = window.innerHeight - r.bottom - 12;
      const above = r.top - 12;
      const up = below < 220 && above > below;
      const maxHeight = Math.min(360, up ? above : below);
      const left = Math.max(8, Math.min(r.left, window.innerWidth - Math.max(r.width, 240) - 8));
      setPlace({ top: up ? r.top - 4 - maxHeight : r.bottom + 4, left, maxHeight, minWidth: Math.max(r.width, 220) });
    };
    placeIt();
    const moved = (e: Event) => {
      if (!list.current?.contains(e.target as Node)) placeIt();
    };
    const away = (e: PointerEvent) => {
      if (!list.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", away, true);
    window.addEventListener("resize", placeIt);
    document.addEventListener("scroll", moved, true);
    return () => {
      document.removeEventListener("pointerdown", away, true);
      window.removeEventListener("resize", placeIt);
      document.removeEventListener("scroll", moved, true);
    };
    // close() only uses refs and setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Keep the highlighted option in view by scrolling the list only (scrollIntoView could
  // scroll the page, which closes the list).
  useEffect(() => {
    const box = list.current;
    const el = document.getElementById(`${uid}-o${active}`);
    if (!open || !box || !el) return;
    if (el.offsetTop < box.scrollTop) box.scrollTop = el.offsetTop - 6;
    else if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = el.offsetTop + el.offsetHeight - box.clientHeight + 6;
  }, [open, active, uid, place]);

  function onKey(e: React.KeyboardEvent) {
    const n = options.length;
    if (e.key === "ArrowDown") setActive((a) => (a + 1) % n);
    else if (e.key === "ArrowUp") setActive((a) => (a - 1 + n) % n);
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(n - 1);
    else if (e.key === "Enter" || e.key === " ") choose(active);
    else if (e.key === "Escape" || e.key === "Tab") return close(e.key === "Escape");
    else if (e.key.length === 1 && /\S/.test(e.key)) {
      // Type to jump to an option starting with those letters.
      const now = e.timeStamp;
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + e.key.toLowerCase(), at: now };
      const hit = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (hit >= 0) setActive(hit);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  const heads = options.map((o, i) => (o.group && o.group !== options[i - 1]?.group ? o.group : null));
  return (
    <>
      <button
        ref={btn}
        id={id}
        type="button"
        className={`${styles.picker} ${className ?? ""}`}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${uid}-list` : undefined}
        disabled={disabled}
        onPointerDown={(e) => keepFocus && e.preventDefault()}
        onClick={() => (open ? close() : show(!keepFocus))}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            e.stopPropagation();
            show(true);
          }
        }}
      >
        <span className={styles.pickerValue} style={buttonStyle}>{display ?? options[selected]?.label ?? ""}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && place && (
        <div
          ref={list}
          id={`${uid}-list`}
          className={styles.pickerList}
          role="listbox"
          aria-label={label}
          tabIndex={-1}
          aria-activedescendant={`${uid}-o${active}`}
          style={{ top: place.top, left: place.left, maxHeight: place.maxHeight, minWidth: place.minWidth }}
          onKeyDown={onKey}
          onPointerDown={(e) => e.preventDefault()}
        >
          {options.map((o, i) => {
            const head = heads[i];
            return (
              <div key={o.value}>
                {head && <div className={styles.pickerGroup} aria-hidden="true">{head}</div>}
                <div
                  id={`${uid}-o${i}`}
                  role="option"
                  aria-selected={i === selected}
                  data-active={i === active || undefined}
                  className={styles.pickerOption}
                  onPointerEnter={() => setActive(i)}
                  onClick={() => choose(i)}
                >
                  <span className={styles.pickerCheck} aria-hidden="true">{i === selected && <Check size={14} />}</span>
                  <span style={o.style}>{o.label}</span>
                  {o.note && <span className={styles.pickerNote} style={o.style?.fontFamily ? { fontFamily: o.style.fontFamily } : undefined}>{o.note}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

const KINDS = ["Sans", "Serif", "Display", "Handwriting", "Indian", "Mono", "Document"] as const;
const KIND_LABEL: Record<(typeof KINDS)[number], string> = {
  Sans: "Sans serif", Serif: "Serif", Display: "Display", Handwriting: "Handwriting", Indian: "Hindi and Devanagari", Mono: "Monospace",
  Document: "Matches common document fonts",
};
const FONT_OPTIONS: PickerOption[] = KINDS.flatMap((k) =>
  FONT_LIST.filter((f) => FONTS[f].kind === k).map((f) => ({
    value: f,
    label: FONTS[f].label,
    group: KIND_LABEL[k],
    style: { fontFamily: FONTS[f].css, fontSize: 15 },
    note: FONTS[f].sample ? undefined : FONTS[f].scripts?.includes("devanagari") ? "हिन्दी" : undefined,
  })),
);

/** Font picker: every font shown in its own typeface, grouped by kind. */
export function FontPicker({ value, onChange, keepFocus, id, label = "Font" }: { value: FontFamily; onChange: (f: FontFamily) => void; keepFocus?: boolean; id?: string; label?: string }) {
  return (
    <Picker
      id={id}
      label={label}
      value={value}
      options={FONT_OPTIONS}
      onChange={(v) => onChange(v as FontFamily)}
      buttonStyle={{ fontFamily: FONTS[value].css }}
      keepFocus={keepFocus}
    />
  );
}

/** Text style picker: each style drawn in its own font, weight and (capped) size. */
export function StylePicker({ onPick, placeholder, keepFocus, label = "Text style", disabled, className }: {
  onPick: (index: number) => void;
  placeholder: string;
  keepFocus?: boolean;
  label?: string;
  disabled?: boolean;
  className?: string;
}) {
  const options: PickerOption[] = TEXT_PRESETS.map((p, i) => {
    const st = p.style as Partial<TextObject>;
    return {
      value: String(i),
      label: p.name,
      style: {
        fontFamily: FONTS[(st.font ?? "Helvetica") as FontFamily].css,
        fontSize: Math.min(26, Math.max(12, st.size ?? 14)),
        fontWeight: st.bold ? 700 : 400,
        fontStyle: st.italic ? "italic" : "normal",
        letterSpacing: st.letterSpacing,
        lineHeight: 1.25,
      },
    };
  });
  return (
    <Picker
      label={label}
      value=""
      display={placeholder}
      options={options}
      onChange={(v) => onPick(Number(v))}
      keepFocus={keepFocus}
      disabled={disabled}
      className={className}
    />
  );
}
