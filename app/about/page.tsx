import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/site/InfoPage";
import { plannedTools, readyTools } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "About",
  description: "PlayPDF is a privacy-first PDF workspace that runs in your browser.",
};

export default function AboutPage() {
  const ready = readyTools().length;
  const planned = plannedTools().length;
  return (
    <InfoPage eyebrow="About" title="About PlayPDF" lead="A calm, private place to get everyday PDF work done.">
      <p>
        Most online PDF tools ask you to upload your documents to someone else&apos;s computer. PlayPDF does the work in
        your browser instead, so contracts, statements and drafts stay on your device.
      </p>
      <h2>Principles</h2>
      <ul>
        <li>
          <strong>Your files stay with you.</strong> No uploads, no accounts, no tracking.
        </li>
        <li>
          <strong>Honest tools.</strong> A tool is listed only when it works and its results are checked. Limitations
          are written on each tool&apos;s page.
        </li>
        <li>
          <strong>Quiet design.</strong> Clear steps, readable type, and nothing competing for your attention.
        </li>
      </ul>
      <h2>Where things stand</h2>
      <p>
        {ready} tools are available today. {planned} more are planned, including compression, password protection,
        text recognition and tools that use AI models running on your device. They&apos;ll appear in the{" "}
        <Link href="/dashboard/">tools list</Link> once they pass their checks.
      </p>
      <h2>Built with open source</h2>
      <p>
        PlayPDF relies on open-source software such as PDF.js and pdf-lib. See the{" "}
        <Link href="/licenses/">licences page</Link> for the full list.
      </p>
    </InfoPage>
  );
}
