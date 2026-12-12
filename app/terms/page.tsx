import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/site/InfoPage";

export const metadata: Metadata = {
  title: "Terms",
  description: "The terms for using PlayPDF.",
};

export default function TermsPage() {
  return (
    <InfoPage eyebrow="Terms" title="Terms of use" lead="Plain-language terms for using PlayPDF." updated="10 December 2026">
      <h2>Using PlayPDF</h2>
      <p>
        PlayPDF is a website with tools that run in your browser. You don&apos;t need an account. Use it only with
        documents you have the right to work with, and not for anything unlawful.
      </p>
      <h2>Your documents</h2>
      <p>
        Your files are processed on your device and are not sent to PlayPDF. You remain responsible for your documents
        and for the copies you download. See <Link href="/privacy/">how privacy works</Link>.
      </p>
      <h2>No guarantees</h2>
      <p>
        The tools are provided as they are, without warranties. PlayPDF checks results automatically, but conversions
        and edits can still differ from what you expect. Review results before relying on them, especially for legal,
        financial or official use. Keep your original files.
      </p>
      <h2>Open-source software</h2>
      <p>
        PlayPDF includes open-source components under their own licences, listed on the{" "}
        <Link href="/licenses/">licences page</Link>.
      </p>
      <h2>Changes</h2>
      <p>These terms may be updated as PlayPDF changes. The date above shows when they last changed.</p>
    </InfoPage>
  );
}
