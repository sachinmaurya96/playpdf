"use client";

// "+ New" in the top bar: open a PDF from this device, or create a new one
// (blank, from the Create dialog, or straight from a template).
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, FilePlus2, FileUp, LayoutTemplate, Plus } from "lucide-react";
import { TEMPLATES, type TemplateKey } from "./Create";
import styles from "./studio.module.css";

export function NewMenu({ onOpen, onCreate, onTemplate }: { onOpen: () => void; onCreate: () => void; onTemplate: (t: TemplateKey) => void }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

  const items: { key: string; label: string; hint?: string; icon: React.ReactNode; run: () => void }[] = [
    { key: "open", label: "Open a PDF…", hint: "From this device. Nothing is uploaded.", icon: <FileUp size={17} aria-hidden="true" />, run: onOpen },
    { key: "create", label: "Create a new PDF…", hint: "Choose a template, size and pages", icon: <FilePlus2 size={17} aria-hidden="true" />, run: onCreate },
    ...TEMPLATES.map((t) => ({
      key: `tpl-${t.id}`,
      label: t.id === "blank" ? "Blank page" : t.name,
      icon: <LayoutTemplate size={17} aria-hidden="true" />,
      run: () => onTemplate(t.id),
    })),
  ];

  function close(refocus = true) {
    setOpen(false);
    if (refocus) btn.current?.focus({ preventScroll: true });
  }
  function choose(run: () => void) {
    close();
    run();
  }

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    setPlace({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - 300)) });
    requestAnimationFrame(() => menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true }));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [open]);

  function onKey(e: React.KeyboardEvent) {
    const all = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const i = all.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => all[(n + all.length) % all.length]?.focus();
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(all.length - 1);
    else if (e.key === "Escape") close();
    else if (e.key === "Tab") close(false);
    else return;
    if (e.key !== "Tab") e.preventDefault();
    e.stopPropagation();
  }

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={styles.newBtn}
        aria-label="New"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => (open ? close() : setOpen(true))}
        onKeyDown={(e) => {
          if (!open && e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        <Plus size={16} aria-hidden="true" /> <span className={styles.newLabel}>New</span> <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && place && (
        <div ref={menu} id={id} className={styles.newMenu} role="menu" aria-label="New" style={{ top: place.top, left: place.left }} onKeyDown={onKey}>
          {items.map((it, i) => (
            <div key={it.key}>
              {i === 2 && <div className={styles.newSep} role="separator"><span>Start from a template</span></div>}
              <button type="button" role="menuitem" tabIndex={-1} className={styles.newItem} data-main={i < 2 || undefined} onClick={() => choose(it.run)}>
                <span className={styles.newIcon}>{it.icon}</span>
                <span>
                  <span className={styles.newItemLabel}>{it.label}</span>
                  {it.hint && <span className={styles.newHint}>{it.hint}</span>}
                </span>
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
