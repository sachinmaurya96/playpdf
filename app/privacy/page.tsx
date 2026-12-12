import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/site/InfoPage";
import { absoluteUrl } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How PlayPDF handles your documents: processed in your browser, never uploaded, and kept only while your tab is open.",
  alternates: absoluteUrl("/privacy/") ? { canonical: absoluteUrl("/privacy/") } : undefined,
};

export default function PrivacyPage() {
  return (
    <InfoPage
      current="privacy"
      eyebrow="Privacy"
      title="How privacy works"
      lead="PlayPDF processes your documents in your browser, on your device. This page explains exactly what that means, and its limits."
      updated="11 December 2026"
    >
      <div className="callout">
        <strong>In short:</strong> your files are never uploaded to PlayPDF. They are read into your browser&apos;s
        memory, processed there, and released when you clear the session or close the tab.
      </div>

      <h2>What happens to your files</h2>
      <ul>
        <li>When you choose or drop a file, your browser reads it into memory. Choosing a file is not an upload.</li>
        <li>Processing runs in a background worker inside your browser tab, using open-source engines delivered with the page.</li>
        <li>Results are kept in memory until you download them. Downloading saves a copy through your browser, like any other download.</li>
        <li>
          The single-task tools never write files, file names, extracted text or results to cookies, local storage,
          IndexedDB, the Cache API or web addresses. Studio keeps work in the tab, as described below.
        </li>
        <li>“Clear and start over” or closing the tab releases files and results from the page.</li>
      </ul>

      <h2>What PlayPDF downloads</h2>
      <p>
        To work, your browser downloads the website itself: pages, styles, scripts, fonts and the PDF engine (PDF.js,
        its fonts and decoders). All of these come from the same site you&apos;re visiting. These requests never contain
        your documents, file names or anything derived from them.
      </p>
      <p>
        AI tools (currently experimental: Chat with PDF and the AI mode of the Summarizer) need model files. Only after
        you choose to download them, your browser fetches them from huggingface.co at fixed versions. PlayPDF shows the
        size first. These requests ask for model files by name only; they never include your document, its text, your
        questions or anything derived from them. The answers are produced on your device.
      </p>

      <h2>Voice typing in Studio</h2>
      <p>
        The microphone beside the writing cursor is optional. The first time you use it, Studio asks before
        downloading a speech-recognition model (Whisper base, about 80 MB) from huggingface.co. It is kept in
        your browser for next time. The microphone is used only after you choose Start recording and grant
        permission. Your recording stays in the tab and is turned into text by that model on your device; it is
        not uploaded, and no remote speech service is used. The recognized text becomes ordinary editable text.
        Recording stops when you press Stop, close voice typing, close the writing block or hide the tab, and
        PlayPDF does not save audio recordings.
      </p>

      <h2>What is stored on your device</h2>
      <p>
        Your light or dark theme choice, saved under <code>playpdf-theme</code>. If you download an AI model, its files
        are kept in your browser&apos;s cache storage (<code>playpdf-models</code>) so you don&apos;t download them again.
        You can remove them with “Remove downloaded models” in an AI tool, or by clearing this site&apos;s data in your
        browser.
      </p>
      <h3>Studio keeps your work while the tab is open</h3>
      <p>
        So that reloading the page, or a crash, doesn&apos;t lose your work, Studio saves the document you&apos;re
        editing on this device:
      </p>
      <ul>
        <li>
          The pages, your edits and the document&apos;s name go into this tab&apos;s session storage
          (<code>playpdf-studio-session</code>). Browsers clear session storage when the tab closes.
        </li>
        <li>
          The PDF, image and video files are too large for session storage, so they go into IndexedDB
          (<code>playpdf-studio</code>), encrypted with AES-256-GCM under a random key that exists only in this
          tab&apos;s session storage. When the tab closes, the key goes with it and the files can&apos;t be read; they
          are deleted the next time you open Studio.
        </li>
        <li>Choosing Close in Studio deletes all of it straight away.</li>
        <li>
          On a shared computer you can turn this off for a tab with “Keep work on reload” in Studio&apos;s File tab.
        </li>
        <li>None of this is sent anywhere. If you try to leave with changes you haven&apos;t exported, your browser asks first.</li>
      </ul>

      <h2>What the website host can see</h2>
      <p>
        Like any website, the server that delivers PlayPDF may record standard access logs: your IP address, browser
        type, the pages and files requested, and when. PlayPDF does not use analytics, advertising, tracking scripts,
        cookies for tracking, or third-party fonts and scripts. Visiting the site is therefore not anonymous, but your
        documents are not part of any request.
      </p>

      <h2>What local processing can&apos;t protect against</h2>
      <ul>
        <li>A compromised device, or browser extensions with permission to read web pages, can see what the page sees.</li>
        <li>On a shared computer, downloaded results stay in your downloads folder until you delete them.</li>
        <li>
          Clearing releases files from the page, but browsers and operating systems may keep traces in memory, swap or
          crash reports. PlayPDF can&apos;t securely erase memory.
        </li>
      </ul>

      <h2>Untrusted documents</h2>
      <p>
        PDFs can contain scripts, links and embedded files. PlayPDF never runs scripts inside documents, never follows
        links in them automatically, and never fetches resources a document refers to.
      </p>

      <h2>Check it yourself</h2>
      <p>
        Open your browser&apos;s developer tools, go to the Network tab, and use any tool: you&apos;ll see only requests
        for the site&apos;s own files. Or load a tool page, disconnect from the internet, and process a file: it still
        works.
      </p>

      <h2>Questions</h2>
      <p>
        See the <Link href="/#how-it-works">how it works</Link> overview or the questions on each tool page.
      </p>
    </InfoPage>
  );
}
