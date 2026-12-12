"use client";

import { useCallback, useState } from "react";
import { sanitizeFilename } from "@/lib/files";
import { runPdfJob } from "@/lib/jobs";
import { ToolError } from "@/lib/errors";
import { SinglePdfTool, type SingleCtx } from "@/components/workspace/SinglePdfTool";
import { FilenameField } from "@/components/workspace/FilenameField";
import { finalizePdf } from "@/components/workspace/results";
import { throwIfAborted } from "@/components/workspace/useJob";
import type { ToolProps } from "./types";

export default function RepairTool({ related }: ToolProps) {
  const [name, setName] = useState<string | null>(null);
  const value = (c: SingleCtx | null) => name ?? (c ? `${c.baseName}-repaired` : "repaired");
  return (
    <SinglePdfTool
      related={related}
      preview={false}
      settingsTitle="Repair"
      runLabel="Repair PDF"
      progressTitle="Rebuilding the PDF"
      resultTitle="A repaired copy is ready"
      resultNote="Check the repaired copy carefully. Recovery rebuilds the file's structure; content that was actually lost or corrupted can't be restored."
      dropTitle="Choose the damaged PDF"
      onFileChange={useCallback(() => setName(null), [])}
      settings={(ctx) =>
        ctx ? (
          <>
            <p className="field-hint">
              PlayPDF reads the file object by object, ignoring a damaged or missing cross-reference table, then writes a
              clean copy. Your original isn&apos;t changed.
            </p>
            <FilenameField value={value(ctx)} onChange={setName} ext="pdf" />
          </>
        ) : null
      }
      blocked={() => null}
      run={async (ctx, { signal, stage }) => {
        const bytes = await ctx.file.arrayBuffer();
        throwIfAborted(signal);
        let out;
        try {
          [out] = await runPdfJob("repair", [bytes], {}, { signal, onStage: stage });
        } catch (e) {
          if (e instanceof ToolError && e.code === "INVALID_FORMAT") throw new ToolError("INVALID_FORMAT", e.detail ?? "This file is too damaged for PlayPDF to recover.");
          throw e;
        }
        stage({ label: "Checking the repaired copy" });
        const result = await finalizePdf(out, sanitizeFilename(value(ctx), "repaired", "pdf"));
        result.facts = ["Verified: opens in an independent PDF reader"];
        return { results: [result], warnings: [] };
      }}
    />
  );
}
