"use client";

import { useId } from "react";
import { sanitizeFilename } from "@/lib/files";
import styles from "./Fields.module.css";

export function FilenameField({ value, onChange, ext, label = "Output file name" }: { value: string; onChange: (v: string) => void; ext: string; label?: string }) {
  const id = useId();
  const safe = sanitizeFilename(value, "document", ext);
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className={styles.suffixWrap}>
        <input
          id={id}
          className={`input ${styles.suffixInput}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          maxLength={120}
          aria-describedby={`${id}-hint`}
        />
        <span className={styles.suffix} aria-hidden="true">
          .{ext}
        </span>
      </div>
      <p id={`${id}-hint`} className="field-hint">
        Saved as <span className={styles.mono}>{safe}</span>
      </p>
    </div>
  );
}

/** Useful default output names from an input file name. */
export function deriveName(input: string | undefined, suffix: string, fallback: string): string {
  if (!input) return fallback;
  const base = input.replace(/\.[^.]+$/, "").trim();
  return base ? `${base}-${suffix}` : fallback;
}
