// AcroForm reading and filling with pdf-lib. XFA (dynamic) forms aren't supported.
import { PDFCheckBox, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFTextField, StandardFonts } from "pdf-lib";
import { ToolError } from "@/lib/errors";
import { loadPdf, savePdf } from "./core";

export type FieldKind = "text" | "checkbox" | "radio" | "dropdown" | "list" | "unsupported";

export interface FormField {
  name: string;
  kind: FieldKind;
  value: string | boolean | string[];
  options: string[];
  readOnly: boolean;
  required: boolean;
  multiline: boolean;
  maxLength?: number;
}

export interface FormReport {
  fields: FormField[];
  /** The document also contains an XFA form (only its AcroForm part can be filled). */
  xfa: boolean;
}

export async function readForm(bytes: Uint8Array | ArrayBuffer): Promise<FormReport> {
  const doc = await loadPdf(bytes);
  const form = doc.getForm();
  const fields: FormField[] = form.getFields().map((f) => {
    const base = { name: f.getName(), readOnly: f.isReadOnly(), required: f.isRequired(), multiline: false, options: [] as string[] };
    if (f instanceof PDFTextField)
      return { ...base, kind: "text" as const, value: f.getText() ?? "", multiline: f.isMultiline(), maxLength: f.getMaxLength() };
    if (f instanceof PDFCheckBox) return { ...base, kind: "checkbox" as const, value: f.isChecked() };
    if (f instanceof PDFRadioGroup) return { ...base, kind: "radio" as const, value: f.getSelected() ?? "", options: f.getOptions() };
    if (f instanceof PDFDropdown) return { ...base, kind: "dropdown" as const, value: f.getSelected()[0] ?? "", options: f.getOptions() };
    if (f instanceof PDFOptionList) return { ...base, kind: "list" as const, value: f.getSelected(), options: f.getOptions() };
    return { ...base, kind: "unsupported" as const, value: "" };
  });
  return { fields, xfa: form.hasXFA() };
}

export interface FillOptions {
  values: Record<string, string | boolean | string[]>;
  flatten: boolean;
}

export async function fillForm(bytes: Uint8Array | ArrayBuffer, opts: FillOptions): Promise<Uint8Array> {
  const doc = await loadPdf(bytes);
  const form = doc.getForm();
  if (form.getFields().length === 0) throw new ToolError("UNSUPPORTED", "This PDF has no fillable form fields.");
  // XFA data would override the AcroForm values in some readers; remove it so filled values show.
  if (form.hasXFA()) form.deleteXFA();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const [name, value] of Object.entries(opts.values)) {
    const f = form.getFieldMaybe(name);
    if (!f || f.isReadOnly()) continue;
    try {
      if (f instanceof PDFTextField && typeof value === "string") {
        const max = f.getMaxLength();
        f.setText(max !== undefined ? value.slice(0, max) : value);
      } else if (f instanceof PDFCheckBox && typeof value === "boolean") {
        if (value) f.check();
        else f.uncheck();
      } else if (f instanceof PDFRadioGroup && typeof value === "string" && value) {
        if (f.getOptions().includes(value)) f.select(value);
      } else if (f instanceof PDFDropdown && typeof value === "string" && value) {
        if (f.getOptions().includes(value) || f.isEditable()) f.select(value);
      } else if (f instanceof PDFOptionList && Array.isArray(value)) {
        const valid = value.filter((v) => f.getOptions().includes(v));
        if (valid.length) f.select(valid);
        else f.clear();
      }
    } catch {
      throw new ToolError("VALIDATION_FAILED", `The value for “${name.slice(0, 60)}” couldn't be set.`);
    }
  }
  try {
    form.updateFieldAppearances(font);
  } catch {
    throw new ToolError("UNSUPPORTED", "A value uses characters outside the Latin character set, which isn't supported yet.");
  }
  if (opts.flatten) form.flatten();
  return savePdf(doc);
}
