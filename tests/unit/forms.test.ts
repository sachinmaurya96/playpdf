import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { fillForm, readForm } from "@/engines/pdf/forms";
import { pageTexts } from "./helpers";

async function formPdf() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 400]);
  const form = doc.getForm();
  const name = form.createTextField("applicant.name");
  name.addToPage(page, { x: 20, y: 330, width: 200, height: 24 });
  const agree = form.createCheckBox("agree");
  agree.addToPage(page, { x: 20, y: 290, width: 16, height: 16 });
  const size = form.createDropdown("size");
  size.addOptions(["Small", "Medium", "Large"]);
  size.addToPage(page, { x: 20, y: 250, width: 120, height: 24 });
  const plan = form.createRadioGroup("plan");
  plan.addOptionToPage("basic", page, { x: 20, y: 210, width: 14, height: 14 });
  plan.addOptionToPage("pro", page, { x: 60, y: 210, width: 14, height: 14 });
  return doc.save();
}

describe("forms", () => {
  it("lists AcroForm fields by kind", async () => {
    const r = await readForm(await formPdf());
    expect(r.xfa).toBe(false);
    expect(r.fields.map((f) => [f.name, f.kind])).toEqual([
      ["applicant.name", "text"],
      ["agree", "checkbox"],
      ["size", "dropdown"],
      ["plan", "radio"],
    ]);
    expect(r.fields.find((f) => f.name === "size")?.options).toEqual(["Small", "Medium", "Large"]);
  });
  it("fills values that read back, and flattens to static text", async () => {
    const values = { "applicant.name": "Sam Example", agree: true, size: "Large", plan: "pro" };
    const filled = await fillForm(await formPdf(), { values, flatten: false });
    const r = await readForm(filled);
    expect(Object.fromEntries(r.fields.map((f) => [f.name, f.value]))).toEqual(values);
    const flat = await fillForm(await formPdf(), { values, flatten: true });
    expect((await readForm(flat)).fields).toEqual([]);
    expect((await pageTexts(flat))[0]).toContain("Sam Example");
  });
  it("rejects unsupported characters and forms without fields", async () => {
    await expect(fillForm(await formPdf(), { values: { "applicant.name": "日本語" }, flatten: false })).rejects.toMatchObject({ code: "UNSUPPORTED" });
    const empty = await (await PDFDocument.create()).save();
    await expect(fillForm(empty, { values: {}, flatten: false })).rejects.toMatchObject({ code: "UNSUPPORTED" });
  });
});
