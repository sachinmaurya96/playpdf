"use client";

// Places a floating toolbar near a selection but always inside the page:
// above the selection when there's room, otherwise below it, otherwise at the
// page's top; shifted left so it never runs past the right edge (it wraps on
// narrow pages).
import { useLayoutEffect, useState, type RefObject } from "react";

const EDGE = 4;
// On touch screens the resize handles sit outside the box (see .handle): leave them room.
const gap = () => (typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches ? 26 : 8);

export function useBarPlace(
  ref: RefObject<HTMLElement | null>,
  sel: { left: number; top: number; bottom: number },
  page: { w: number; h: number },
): React.CSSProperties {
  const [size, setSize] = useState({ w: 0, h: 40 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = el.offsetWidth, h = el.offsetHeight;
      setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  const g = gap();
  let top = sel.top - size.h - g;
  if (top < EDGE) top = sel.bottom + g + size.h <= page.h - EDGE ? sel.bottom + g : EDGE;
  const left = Math.max(EDGE, Math.min(sel.left, page.w - size.w - EDGE));
  return { left, top, width: "max-content", maxWidth: Math.max(160, page.w - EDGE * 2) };
}
