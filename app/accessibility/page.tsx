import type { Metadata } from "next";
import { InfoPage } from "@/components/site/InfoPage";

export const metadata: Metadata = {
  title: "Accessibility",
  description: "How PlayPDF supports keyboard, screen reader and low-vision use, and its known limitations.",
};

export default function AccessibilityPage() {
  return (
    <InfoPage
      eyebrow="Accessibility"
      title="Accessibility"
      lead="PlayPDF aims to meet WCAG 2.2 level AA. It has not been independently audited."
      updated="10 December 2026"
    >
      <h2>What we&apos;ve built in</h2>
      <ul>
        <li>Every tool can be used with a keyboard alone. Anything you can drag also has buttons.</li>
        <li>Progress, results and errors are announced to screen readers, and errors stay on screen.</li>
        <li>Text and controls are designed to meet contrast requirements in both light and dark themes.</li>
        <li>Pages reflow at narrow widths and when zoomed to 200%, without horizontal scrolling.</li>
        <li>If you ask your system to reduce motion, animations are turned off.</li>
        <li>The landing page illustration is decorative; its controls are standard buttons with visible text.</li>
      </ul>
      <h2>Known limitations</h2>
      <ul>
        <li>Page thumbnails are images of pages; they are labelled with page numbers, not their content.</li>
        <li>
          Documents created by PlayPDF tools may not keep accessibility tags from the original PDF, such as reading
          order and alternative text.
        </li>
        <li>Testing so far has used automated checks and keyboard testing; screen reader testing is ongoing.</li>
      </ul>
    </InfoPage>
  );
}
