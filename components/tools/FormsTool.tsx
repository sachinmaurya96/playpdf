"use client";

import { useCallback, useEffect, useState } from "react";
import { sanitizeFilename } from "@/lib/files";
import { runPdfJob } from "@/lib/jobs";
import { ToolError } from "@/lib/errors";
import type { FormField, FormReport } from "@/engines/pdf/forms";
import { SinglePdfTool, type SingleCtx } from "@/components/workspace/SinglePdfTool";
import { FilenameField } from "@/components/workspace/FilenameField";
import { finalizePdf } from "@/components/workspace/results";
import { throwIfAborted } from "@/components/workspace/useJob";
import styles from "./tools.module.css";
import type { ToolProps } from "./types";

type Values = Record<string, string | boolean | string[]>;

/** "applicant.first_name" -> "Applicant first name" */
function label(name: string) {
  const s = name.replace(/[._-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").trim();
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

const parse = (o: { bytes: ArrayBuffer }) => JSON.parse(new TextDecoder().decode(o.bytes)) as FormReport;

export default function FormsTool({ related }: ToolProps) {
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<FormReport | null>(null);
  const [failed, setFailed] = useState(false);
  const [values, setValues] = useState<Values>({});
  const [flatten, setFlatten] = useState(false);
  const [name, setName] = useState<string | null>(null);
  const value = (c: SingleCtx | null) => name ?? (c ? `${c.baseName}-filled` : "filled");

  useEffect(() => {
    if (!file) return;
    let live = true;
    file
      .arrayBuffer()
      .then((b) => runPdfJob("form-read", [b], {}))
      .then(([o]) => {
        if (!live) return;
        const r = parse(o);
        setReport(r);
        setValues(Object.fromEntries(r.fields.filter((f) => f.kind !== "unsupported").map((f) => [f.name, f.value])));
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [file]);

  const editable = report?.fields.filter((f) => f.kind !== "unsupported") ?? [];
  const set = (n: string, v: string | boolean | string[]) => setValues((s) => ({ ...s, [n]: v }));

  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Save"
      runLabel="Save filled PDF"
      progressTitle="Filling the form"
      resultTitle="Your filled PDF is ready"
      dropTitle="Choose the PDF form"
      onFile={setFile}
      onFileChange={useCallback(() => {
        setReport(null);
        setFailed(false);
        setValues({});
        setName(null);
      }, [])}
      main={(_, busy) => (
        <section aria-label="Form fields" className={styles.metaPanel}>
          {!report && !failed && <p className="field-hint">Looking for form fields…</p>}
          {failed && <p className="field-error">The form couldn&apos;t be read.</p>}
          {report?.xfa && (
            <p className="note note-warning">
              This PDF also contains an XFA form, which PlayPDF can&apos;t fill. Its standard fields are shown below; the XFA part is removed when you save so the values display correctly.
            </p>
          )}
          {report && editable.length === 0 && <p className="note note-neutral">No fillable fields were found. This may be a flat (printed) form.</p>}
          {editable.length > 0 && (
            <fieldset className={styles.formFields} disabled={busy}>
              <legend className={styles.gridTitle}>
                {editable.length} field{editable.length === 1 ? "" : "s"}
              </legend>
              {editable.map((f) => (
                <Field key={f.name} f={f} value={values[f.name]} onChange={(v) => set(f.name, v)} />
              ))}
            </fieldset>
          )}
        </section>
      )}
      settings={(ctx, busy) =>
        ctx ? (
          <>
            <label className="check">
              <input type="checkbox" checked={flatten} disabled={busy} onChange={(e) => setFlatten(e.target.checked)} />
              Flatten: make the answers part of the page
            </label>
            <p className="field-hint">Flattened forms can&apos;t be edited again, but look the same in every viewer.</p>
            <FilenameField value={value(ctx)} onChange={setName} ext="pdf" />
          </>
        ) : null
      }
      blocked={() => (failed ? "Choose a different PDF." : !report ? "Reading the form…" : editable.length === 0 ? "This PDF has no fillable fields." : null)}
      run={async (ctx, { signal, stage }) => {
        const bytes = await ctx.file.arrayBuffer();
        throwIfAborted(signal);
        const snapshot = { ...values };
        const [out] = await runPdfJob("form-fill", [bytes], { values: snapshot, flatten }, { signal, onStage: stage });
        stage({ label: "Checking the saved values" });
        if (!flatten) {
          const [check] = await runPdfJob("form-read", [out.bytes.slice(0)], {});
          const after = parse(check);
          for (const f of after.fields) {
            const want = snapshot[f.name];
            if (want === undefined || f.readOnly || f.kind === "unsupported") continue;
            const field = editable.find((e) => e.name === f.name);
            const expected = field?.maxLength !== undefined && typeof want === "string" ? want.slice(0, field.maxLength) : want;
            if (JSON.stringify(f.value) !== JSON.stringify(expected) && !(f.kind === "radio" && !want)) throw new ToolError("VALIDATION_FAILED");
          }
        }
        const result = await finalizePdf(out, sanitizeFilename(value(ctx), "filled", "pdf"), ctx.pageCount);
        result.facts = [flatten ? "Answers flattened into the pages" : "Verified: saved values read back correctly"];
        return { results: [result] };
      }}
    />
  );
}

function Field({ f, value, onChange }: { f: FormField; value: FormField["value"] | undefined; onChange: (v: string | boolean | string[]) => void }) {
  const id = `ff-${f.name.replace(/[^a-z0-9]/gi, "-")}`;
  const lbl = (
    <>
      {label(f.name)}
      {f.required && <span aria-hidden="true"> *</span>}
      {f.required && <span className="visually-hidden"> (required)</span>}
      {f.readOnly && <span className="field-hint"> (read-only)</span>}
    </>
  );
  if (f.kind === "checkbox")
    return (
      <label className="check">
        <input type="checkbox" checked={!!value} disabled={f.readOnly} onChange={(e) => onChange(e.target.checked)} />
        {lbl}
      </label>
    );
  if (f.kind === "radio")
    return (
      <fieldset className="choice-group" disabled={f.readOnly}>
        <legend className="field-label">{lbl}</legend>
        <div className="choice-row">
          {f.options.map((o) => (
            <label key={o} className="choice">
              <input type="radio" name={id} checked={value === o} onChange={() => onChange(o)} />
              <span>{o}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  if (f.kind === "dropdown" || f.kind === "list")
    return (
      <div className="field">
        <label htmlFor={id} className="field-label">
          {lbl}
        </label>
        <select
          id={id}
          className="select"
          multiple={f.kind === "list"}
          disabled={f.readOnly}
          value={f.kind === "list" ? ((value as string[]) ?? []) : ((value as string) ?? "")}
          onChange={(e) => onChange(f.kind === "list" ? Array.from(e.target.selectedOptions).map((o) => o.value) : e.target.value)}
        >
          {f.kind === "dropdown" && <option value="">Not selected</option>}
          {f.options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      </div>
    );
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {lbl}
      </label>
      {f.multiline ? (
        <textarea id={id} className="textarea" value={(value as string) ?? ""} maxLength={f.maxLength} readOnly={f.readOnly} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input id={id} className="input" value={(value as string) ?? ""} maxLength={f.maxLength} readOnly={f.readOnly} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}
