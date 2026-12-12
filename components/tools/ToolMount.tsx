"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore, type ComponentType } from "react";
import type { ToolDef } from "@/lib/catalog";
import type { ToolProps } from "./types";
import styles from "./ToolMount.module.css";

function Loading() {
  return (
    <div className={styles.loading} role="status">
      Loading the workspace…
    </div>
  );
}

// One chunk per tool; each renders its idle state at build time for a stable layout.
const TOOLS: Record<string, ComponentType<ToolProps>> = {
  "merge-pdf": dynamic(() => import("./MergeTool"), { loading: Loading }),
  "split-pdf": dynamic(() => import("./SplitTool"), { loading: Loading }),
  "organize-pdf": dynamic(() => import("./OrganizeTool"), { loading: Loading }),
  "remove-pdf-pages": dynamic(() => import("./PageSelectTools").then((m) => m.RemovePagesTool), { loading: Loading }),
  "extract-pdf-pages": dynamic(() => import("./PageSelectTools").then((m) => m.ExtractPagesTool), { loading: Loading }),
  "rotate-pdf": dynamic(() => import("./PageSelectTools").then((m) => m.RotateTool), { loading: Loading }),
  "add-page-numbers": dynamic(() => import("./StampTools").then((m) => m.PageNumbersTool), { loading: Loading }),
  "watermark-pdf": dynamic(() => import("./StampTools").then((m) => m.WatermarkTool), { loading: Loading }),
  "crop-pdf": dynamic(() => import("./GeometryTools").then((m) => m.CropTool), { loading: Loading }),
  "resize-pdf": dynamic(() => import("./GeometryTools").then((m) => m.ResizeTool), { loading: Loading }),
  "pdf-to-jpg": dynamic(() => import("./ConvertTools").then((m) => m.PdfToJpgTool), { loading: Loading }),
  "pdf-to-text": dynamic(() => import("./ConvertTools").then((m) => m.PdfToTextTool), { loading: Loading }),
  "jpg-to-pdf": dynamic(() => import("./ConvertTools").then((m) => m.JpgToPdfTool), { loading: Loading }),
  "protect-pdf": dynamic(() => import("./SecurityTools").then((m) => m.ProtectTool), { loading: Loading }),
  "unlock-pdf": dynamic(() => import("./SecurityTools").then((m) => m.UnlockTool), { loading: Loading }),
  "compress-pdf": dynamic(() => import("./OptimizeTools").then((m) => m.CompressTool), { loading: Loading }),
  "remove-pdf-metadata": dynamic(() => import("./OptimizeTools").then((m) => m.RemoveMetadataTool), { loading: Loading }),
  "pdf-to-markdown": dynamic(() => import("./AnalysisTools").then((m) => m.PdfToMarkdownTool), { loading: Loading }),
  "pdf-to-json": dynamic(() => import("./AnalysisTools").then((m) => m.PdfToJsonTool), { loading: Loading }),
  "pdf-keyword-extractor": dynamic(() => import("./AnalysisTools").then((m) => m.KeywordTool), { loading: Loading }),
  "pdf-privacy-scanner": dynamic(() => import("./AnalysisTools").then((m) => m.PrivacyScanTool), { loading: Loading }),
  "summarize-pdf": dynamic(() => import("./AiTools").then((m) => m.SummarizeTool), { loading: Loading }),
  "chat-with-pdf": dynamic(() => import("./AiTools").then((m) => m.ChatTool), { loading: Loading }),
  "compare-pdf": dynamic(() => import("./CompareTool"), { loading: Loading }),
  "pdf-forms": dynamic(() => import("./FormsTool"), { loading: Loading }),
  "extract-pdf-images": dynamic(() => import("./ExtractImagesTool"), { loading: Loading }),
  "repair-pdf": dynamic(() => import("./RepairTool"), { loading: Loading }),
  "sign-pdf": dynamic(() => import("./SignTool"), { loading: Loading }),
  "find-duplicate-pdf-pages": dynamic(() => import("./AnalysisTools").then((m) => m.DuplicatePagesTool), { loading: Loading }),
};

const noopSubscribe = () => () => {};

export function ToolMount({ tool, related }: { tool: ToolDef; related: ToolDef[] }) {
  // True only after hydration: marks the workspace interactive (used by tests).
  const ready = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const Tool = TOOLS[tool.slug];
  if (!Tool) return null;
  return (
    <div data-workspace={tool.slug} data-ready={ready || undefined}>
      <Tool tool={tool} related={related} />
    </div>
  );
}
