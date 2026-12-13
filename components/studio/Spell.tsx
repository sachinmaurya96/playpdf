"use client";

// A textarea with live spell checking: misspelled words get a wavy underline
// (drawn by a mirror layer underneath), and clicking one shows suggestions.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore } from "react";
import { formatBytes } from "@/lib/files";
import {
  addWord, getModelState, ignoreWord, loadSpellModel, misspelled, spellModelInfo, subscribeSpell, suggestions, wordsIn,
} from "@/lib/spell";
import styles from "./studio.module.css";

interface Props {
  value: string;
  onChange: (v: string) => void;
  css: React.CSSProperties;
  placeholder?: string;
  "aria-label": string;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onBlur?: (e: React.FocusEvent<HTMLTextAreaElement>) => void;
  onPointerDown?: (e: React.PointerEvent) => void;
  onMouseDown?: (e: React.MouseEvent<HTMLTextAreaElement>) => void;
  className?: string;
  /** Text whose words are never flagged (e.g. a PDF line's own wording, before it was edited). */
  trusted?: string;
}

interface Popover {
  word: string;
  start: number;
  top: number;
  left: number;
  list: string[] | null;
  ranked: boolean;
}

export const SpellField = forwardRef<HTMLTextAreaElement, Props>(function SpellField(
  { value, onChange, css, placeholder, onKeyDown, onBlur, onPointerDown, className, trusted, ...rest },
  outer,
) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  useImperativeHandle(outer, () => ref.current!);
  const [wrong, setWrong] = useState<Set<string>>(new Set());
  const [pop, setPop] = useState<Popover | null>(null);
  const [hover, setHover] = useState(false);
  const modelState = useSyncExternalStore(subscribeSpell, getModelState, getModelState);
  const [version, setVersion] = useState(0);

  // Re-check after a short pause in typing, and when words are ignored or added.
  useEffect(() => subscribeSpell(() => setVersion((v) => v + 1)), []);
  useEffect(() => {
    let live = true;
    const t = window.setTimeout(async () => {
      const known = new Set(trusted ? wordsIn(trusted).map((x) => x.word) : []);
      const words = wordsIn(value).map((x) => x.word).filter((w) => !known.has(w));
      const bad = words.length ? await misspelled(words) : new Set<string>();
      if (live) setWrong(bad);
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [value, version, trusted]);

  // Keep the textarea tall enough for its text, so the mirror lines up.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value, css.fontSize]);

  // Pieces of text, with misspelled words marked; the trailing space keeps the last line's height.
  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const { word, start } of wordsIn(value)) {
    if (!wrong.has(word)) continue;
    if (start > at) parts.push(value.slice(at, start));
    parts.push(<mark key={start} data-start={start} data-word={word} className={styles.misspelt}>{value.slice(start, start + word.length)}</mark>);
    at = start + word.length;
  }
  parts.push(value.slice(at) + " ");

  function markAt(x: number, y: number): HTMLElement | null {
    const m = mirror.current;
    if (!m) return null;
    for (const mark of m.querySelectorAll<HTMLElement>("mark")) {
      for (const r of mark.getClientRects()) if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return mark;
    }
    return null;
  }

  async function open(mark: HTMLElement) {
    const word = mark.dataset.word!;
    const start = Number(mark.dataset.start);
    const r = mark.getBoundingClientRect();
    setPop({ word, start, top: r.bottom + 4, left: r.left, list: null, ranked: false });
    const res = await suggestions(word, value.slice(0, start), value.slice(start + word.length));
    setPop((p) => (p && p.start === start ? { ...p, list: res.list, ranked: res.ranked } : p));
  }

  function replace(p: Popover, w: string) {
    const fixed = p.word[0] === p.word[0].toUpperCase() ? w[0].toUpperCase() + w.slice(1) : w;
    onChange(value.slice(0, p.start) + fixed + value.slice(p.start + p.word.length));
    setPop(null);
    ref.current?.focus();
  }

  // Re-rank the open list once the model finishes loading.
  const ready = modelState.status === "ready";
  useEffect(() => {
    if (ready && pop?.list && !pop.ranked) {
      void suggestions(pop.word, value.slice(0, pop.start), value.slice(pop.start + pop.word.length)).then((res) =>
        setPop((p) => (p && p.start === pop.start ? { ...p, list: res.list, ranked: res.ranked } : p)),
      );
    }
  }, [ready, pop, value]);

  const keep = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className={`${styles.spellWrap} ${className ?? ""}`} style={{ background: css.background }}>
      <div ref={mirror} className={styles.spellMirror} style={{ ...css, background: "none" }} aria-hidden="true">
        {parts}
      </div>
      <textarea
        ref={ref}
        className={styles.spellInput}
        style={{ ...css, background: "none", cursor: hover ? "pointer" : undefined }}
        value={value}
        placeholder={placeholder}
        spellCheck={false}
        rows={1}
        {...rest}
        onChange={(e) => {
          setPop(null);
          onChange(e.target.value);
        }}
        onKeyDown={(e) => {
          if (pop && e.key === "Escape") {
            e.stopPropagation();
            setPop(null);
            return;
          }
          onKeyDown?.(e);
        }}
        onBlur={onBlur}
        onPointerDown={onPointerDown}
        onMouseMove={(e) => setHover(!!markAt(e.clientX, e.clientY))}
        onMouseLeave={() => setHover(false)}
        onClick={(e) => {
          const mark = markAt(e.clientX, e.clientY);
          if (mark) void open(mark);
          else setPop(null);
        }}
      />
      {pop && (
        <div className={styles.spellPop} style={{ top: pop.top, left: pop.left }} role="dialog" aria-label={`Spelling: ${pop.word}`} onPointerDown={keep}>
          <p className={styles.spellHead}>Did you mean</p>
          {pop.list === null ? (
            <p className={styles.spellNote}>Finding suggestions…</p>
          ) : pop.list.length === 0 ? (
            <p className={styles.spellNote}>No suggestions for “{pop.word}”.</p>
          ) : (
            <div className={styles.spellList}>
              {pop.list.map((s, i) => (
                <button key={s} type="button" data-best={(i === 0 && pop.ranked) || undefined} onClick={() => replace(pop, s)}>{s}</button>
              ))}
            </div>
          )}
          <div className={styles.spellActions}>
            <button type="button" onClick={() => { ignoreWord(pop.word); setPop(null); }}>Ignore</button>
            <button type="button" onClick={() => { addWord(pop.word); setPop(null); }}>Add to dictionary</button>
          </div>
          {modelState.status === "ready" ? (
            <p className={styles.spellNote}>Ranked for this sentence by {spellModelInfo.displayName.split(" (")[0]}, on this device.</p>
          ) : modelState.status === "loading" ? (
            <p className={styles.spellNote}>Downloading the suggestion model… {Math.round((modelState.loaded / modelState.total) * 100)}%</p>
          ) : (
            <button type="button" className={styles.spellModel} onClick={loadSpellModel}>
              {modelState.status === "error" ? "Download failed. Try again" : `Smarter suggestions: download ${spellModelInfo.displayName.split(" (")[0]} (${formatBytes(modelState.total)}) once`}
            </button>
          )}
        </div>
      )}
    </div>
  );
});
