"use client";

// Makes a custom dialog behave as a real modal: everything outside it is made
// inert, focus starts inside it, Tab and Shift+Tab cycle within it, and focus
// returns to where it was when the dialog closes.
import { useEffect, useState, type RefObject } from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusables(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0 && !el.closest("[inert]"));
}

export function useModal(ref: RefObject<HTMLElement | null>) {
  // Read on the first render: by the time effects run, autoFocus has already moved focus into the dialog.
  const [before] = useState(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)));
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Inert every sibling on the way up to <body>, so the page behind can't be reached.
    const made: Element[] = [];
    for (let n: Element = el; n.parentElement && n !== document.body; n = n.parentElement) {
      for (const sib of Array.from(n.parentElement.children)) {
        if (sib === n || sib.hasAttribute("inert") || sib.tagName === "SCRIPT") continue;
        sib.setAttribute("inert", "");
        made.push(sib);
      }
    }
    if (!el.contains(document.activeElement)) (el.querySelector<HTMLElement>("[autofocus]") ?? focusables(el)[0] ?? el).focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const f = focusables(el);
      if (!f.length) {
        e.preventDefault();
        return;
      }
      const first = f[0];
      const last = f[f.length - 1];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || !el.contains(at))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (at === last || !el.contains(at))) {
        e.preventDefault();
        first.focus();
      }
    };
    // On the document, so focus that slipped out (e.g. a button disabled mid-task) is pulled back too.
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      for (const sib of made) sib.removeAttribute("inert");
      if (before?.isConnected) before.focus();
    };
  }, [ref, before]);
}
