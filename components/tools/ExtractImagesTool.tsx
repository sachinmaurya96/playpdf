"use client";

import { runPdfJob } from "@/lib/jobs";
import { plural } from "@/lib/files";
import { ToolError } from "@/lib/errors";
import { SinglePdfTool } from "@/components/workspace/SinglePdfTool";
import { finalizeBlob } from "@/components/workspace/results";
import { throwIfAborted } from "@/components/workspace/useJob";
import type { ToolProps } from "./types";

export default function ExtractImagesTool({ related }: ToolProps) {
  return (
    <SinglePdfTool
      related={related}
      settingsTitle="Extract images"
      runLabel="Extract images"
      progressTitle="Finding images"
      resultTitle={(r) => (r.length === 1 ? "1 image extracted" : `${r.length} images extracted`)}
      zipName={(c) => `${c.baseName}-images.zip`}
      dropTitle="Choose the PDF with images"
      settings={(ctx) =>
        ctx ? (
          <p className="field-hint">
            Saves the pictures stored inside the PDF at their original resolution. Photos stored as JPG are saved exactly as
            they are; other pictures are saved as PNG. Very small images (under 16 pixels) are skipped.
          </p>
        ) : null
      }
      blocked={() => null}
      run={async (ctx, { signal, stage }) => {
        const bytes = await ctx.file.arrayBuffer();
        throwIfAborted(signal);
        const [summaryOut, ...images] = await runPdfJob("extract-images", [bytes], {}, { signal, onStage: stage });
        const summary = JSON.parse(new TextDecoder().decode(summaryOut.bytes)) as { skippedUnsupported: number; skippedSmall: number; dims: [number, number][] };
        const warnings: string[] = [];
        if (summary.skippedUnsupported)
          warnings.push(`${plural(summary.skippedUnsupported, "image")} use${summary.skippedUnsupported === 1 ? "s" : ""} a format PlayPDF can't export yet (for example JPEG 2000, CMYK or indexed colour) and ${summary.skippedUnsupported === 1 ? "was" : "were"} skipped.`);
        if (!images.length) {
          throw new ToolError(
            "UNSUPPORTED",
            summary.skippedUnsupported
              ? "This PDF's images use formats PlayPDF can't export yet. PDF to JPG can save whole pages as pictures instead."
              : "No embedded images were found. Text and drawings aren't images; PDF to JPG can save whole pages as pictures.",
          );
        }
        const results = images.map((o, i) => {
          const head = new Uint8Array(o.bytes.slice(0, 4));
          const valid = o.mime === "image/png" ? head[0] === 0x89 && head[1] === 0x50 : head[0] === 0xff && head[1] === 0xd8;
          if (!valid) throw new ToolError("VALIDATION_FAILED");
          const [w, h] = summary.dims[i];
          return finalizeBlob(new Blob([o.bytes], { type: o.mime }), `${ctx.baseName}-${o.label}`, { facts: [`${w} × ${h} px`] });
        });
        return { results, warnings };
      }}
    />
  );
}
