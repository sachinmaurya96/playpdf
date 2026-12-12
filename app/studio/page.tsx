import type { Metadata } from "next";
import { Studio } from "@/components/studio/Studio";
import "./fonts.generated.css";
import { absoluteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "PlayPDF Studio: Private PDF Editor in Your Browser",
  description:
    "Edit PDFs without uploading them: add text, images, shapes, signatures and notes, highlight and redact, reorder and rotate pages, then export. Everything runs on your device.",
  alternates: absoluteUrl("/studio/") ? { canonical: absoluteUrl("/studio/") } : undefined,
};

export default function StudioPage() {
  return <Studio />;
}
