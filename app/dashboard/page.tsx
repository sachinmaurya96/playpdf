import type { Metadata } from "next";
import { Suspense } from "react";
import { Dashboard, DashboardWithParams } from "@/components/dashboard/Dashboard";
import { availableTools, plannedTools, popularTools } from "@/lib/catalog";
import { absoluteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "All PDF tools",
  description: "Find a PDF tool that runs in your browser: merge, split, organise, convert and more, without uploading your files.",
  alternates: absoluteUrl("/dashboard/") ? { canonical: absoluteUrl("/dashboard/") } : undefined,
};

export default function DashboardPage() {
  const props = { tools: availableTools(), planned: plannedTools(), popular: popularTools() };
  return (
    <Suspense fallback={<Dashboard {...props} category={null} />}>
      <DashboardWithParams {...props} />
    </Suspense>
  );
}
