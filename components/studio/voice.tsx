"use client";

// Voice typing's entry points, kept tiny so they load with Studio: the mic
// button, openVoiceTyping() for other buttons, and the host that loads the
// recording and speech code (Dictation.tsx) the first time it's opened.
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Mic } from "lucide-react";

const OPEN = "playpdf:voice";
const VoiceTyping = dynamic(() => import("./Dictation").then((m) => m.VoiceTyping), { ssr: false });

/** Opens voice typing. Words go into `field` (or the text being written) while it's on screen. */
export function openVoiceTyping(field?: HTMLTextAreaElement | null) {
  window.dispatchEvent(new CustomEvent<HTMLTextAreaElement | null>(OPEN, { detail: field ?? null }));
}

function focusedField(): HTMLTextAreaElement | null {
  const a = document.activeElement;
  return a instanceof HTMLTextAreaElement && a.closest("[data-page-root]") ? a : null;
}

/** Mic button for the writing block; keeps the cursor where it is. */
export function MicButton({ field, className }: { field: React.RefObject<HTMLTextAreaElement | null>; className?: string }) {
  return (
    <button type="button" className={className} aria-label="Voice typing" title="Voice typing" onPointerDown={(e) => e.preventDefault()} onClick={() => openVoiceTyping(field.current)}>
      <Mic size={16} aria-hidden="true" />
    </button>
  );
}

/** Mounted once by Studio; shows the voice pill when any mic button asks for it. */
export function VoiceHost({ onNewText, onUpdateText }: { onNewText: (text: string) => string; onUpdateText: (id: string, text: string) => void }) {
  const [open, setOpen] = useState<{ field: HTMLTextAreaElement | null; n: number } | null>(null);
  useEffect(() => {
    const onOpen = (e: Event) => setOpen((o) => ({ field: (e as CustomEvent<HTMLTextAreaElement | null>).detail ?? focusedField(), n: (o?.n ?? 0) + 1 }));
    window.addEventListener(OPEN, onOpen);
    return () => window.removeEventListener(OPEN, onOpen);
  }, []);
  if (!open) return null;
  return <VoiceTyping key={open.n} field={open.field} onClose={() => setOpen(null)} onNewText={onNewText} onUpdateText={onUpdateText} />;
}
