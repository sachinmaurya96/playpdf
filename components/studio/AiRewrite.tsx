"use client";

import { useState } from "react";
import { ModelGate, useAiModels } from "@/components/ai/ModelGate";
import { GROUNDING_RULES } from "@/lib/ai/rag";
import { addObjects, getState, updateObjects } from "@/lib/studio/store";
import { visualSize, type TextObject } from "@/lib/studio/types";
import { newText } from "./Canvas";
import styles from "./studio.module.css";

/** Local-model rewrite actions. Results are previewed; nothing changes until accepted. */
export function AiRewrite({ text, target, currentPage, actions }: { text: string; target?: TextObject; currentPage: number; actions: readonly (readonly [string, string])[] }) {
  const ai = useAiModels(["qwen-0.5b"]);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<string | null>(null);

  async function run(instruction: string) {
    const s = ai.session("qwen-0.5b");
    if (!s || !text.trim()) return;
    setBusy(true);
    setLast(instruction);
    setResult("");
    try {
      const out = await s.generate(
        [
          { role: "system", content: `You edit text exactly as asked and reply with the edited text only. ${GROUNDING_RULES}` },
          { role: "user", content: `${instruction}\n\n<text>\n${text.slice(0, 4000)}\n</text>` },
        ],
        320,
        (t) => setResult((r) => (r ?? "") + t),
      );
      setResult(out.trim());
    } catch {
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.aiBlock}>
      <ModelGate ai={ai} keys={["qwen-0.5b"]} purpose="The writing assistant" />
      {ai.state === "ready" && (
        <div className={styles.inlineBtns} role="group" aria-label="AI actions">
          {actions.map(([label, instr]) => (
            <button key={label} type="button" className="btn btn-quiet btn-sm" disabled={busy || !text.trim()} onClick={() => void run(instr)}>
              {label}
            </button>
          ))}
          {busy && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => ai.session("qwen-0.5b")?.interrupt()}>
              Stop
            </button>
          )}
        </div>
      )}
      {result !== null && (
        <div className={styles.preview} aria-live="polite">
          <p className="field-label">Preview (not applied yet)</p>
          <pre className={styles.aiOut}>{result || "Writing…"}</pre>
          {!busy && result && (
            <div className={styles.inlineBtns}>
              {target && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => { updateObjects([target.id], () => ({ text: result })); setResult(null); }}>
                  Replace selection
                </button>
              )}
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => {
                const page = getState().pages[currentPage];
                if (!page) return;
                const below = target ? { x: target.x, y: Math.min(target.y + target.h + 8, visualSize(page).h - 60) } : { x: 40, y: 40 };
                addObjects([{ ...newText(page.id, below.x, below.y, result), w: target?.w ?? 360, h: 120 }]);
                setResult(null);
              }}>
                Insert below
              </button>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => void navigator.clipboard.writeText(result)}>Copy</button>
              {last && <button type="button" className="btn btn-quiet btn-sm" onClick={() => void run(last)}>Regenerate</button>}
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => setResult(null)}>Reject</button>
            </div>
          )}
          <p className="field-hint">Written by a small model on your device. Check it before using it.</p>
        </div>
      )}
    </div>
  );
}
