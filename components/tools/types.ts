import type { ToolDef } from "@/lib/catalog";

export interface ToolProps {
  tool: ToolDef;
  related: ToolDef[];
}
