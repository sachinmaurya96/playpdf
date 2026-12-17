import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { TOOLS } from "@/lib/catalog";
import { LIMITS } from "@/lib/limits";
import styles from "./Faq.module.css";

export function Faq() {
  const aiAvailable = TOOLS.some((t) => ["summarize-pdf", "chat-with-pdf"].includes(t.slug) && t.status !== "planned");
  const desktop = LIMITS.desktop;
  const mobile = LIMITS.mobile;

  const items: { q: string; a: React.ReactNode }[] = [
    {
      q: "Are my documents uploaded?",
      a: (
        <>
          No. Available tools read your files with standard browser APIs and process them on this device, in
          memory. The website only sends you pages, tool code and, for some tools, model files. You can check this
          yourself in your browser&apos;s developer tools, on the Network tab.
        </>
      ),
    },
    {
      q: "What happens if I reload the page by accident?",
      a: (
        <>
          In Studio, your work comes back. Studio keeps the document you&apos;re editing in this tab: the pages and
          your edits in session storage, and the files themselves encrypted on this device. Closing the tab erases
          it, and so does choosing Close. If you leave with changes you haven&apos;t exported, your browser asks
          first. The single-task tools start fresh after a reload.
        </>
      ),
    },
    {
      q: "Does it work offline?",
      a: (
        <>
          Partly. Once a tool page and its engine have loaded, processing doesn&apos;t need a connection. PlayPDF
          doesn&apos;t yet install itself for offline use, so opening a page you haven&apos;t loaded still needs the
          internet.
        </>
      ),
    },
    {
      q: "Why would an AI tool download a model?",
      a: aiAvailable ? (
        <>
          AI tools run a model inside your browser instead of sending text to a cloud service. Model files are large
          (about 500 MB), so PlayPDF shows the size and asks before downloading them from huggingface.co. The download
          contains only the model, never your document, and it&apos;s kept in your browser for next time.
        </>
      ) : (
        <>
          AI tools are still in development. When they arrive, they will run a model inside your browser instead of
          sending text to a cloud service. Because model files can be large, PlayPDF will show the size and ask
          before downloading. The download will contain only the model, never your document.
        </>
      ),
    },
    {
      q: "Are there file size limits?",
      a: (
        <>
          Yes. To keep your browser responsive, each task accepts up to {desktop.totalMiB} MB and {desktop.pages}{" "}
          pages on a computer, or {mobile.totalMiB} MB and {mobile.pages} pages on a phone or tablet. Each tool shows
          its limits before you start. Very large files depend on your device&apos;s memory.
        </>
      ),
    },
    {
      q: "Do I need an account?",
      a: <>No. There is no sign-up, and nothing about your files is linked to you.</>,
    },
    {
      q: "Can I edit the existing text in a PDF?",
      a: (
        <>
          Yes. Open PlayPDF Studio and choose Edit PDF text to make the uploaded page&apos;s text editable.
          Fonts and layout may be approximated when the original fonts aren&apos;t available. Image-only scanned
          pages need OCR before their text can be edited. You can also add text boxes, annotations and signatures.
        </>
      ),
    },
  ];

  return (
    <section className={`container ${styles.section}`} aria-labelledby="faq-title">
      <div className={styles.grid}>
        <div className={styles.head}>
          <p className="eyebrow">Questions</p>
          <h2 id="faq-title" className="section-title">
            Good to know
          </h2>
          <p className={styles.more}>
            More detail is in the <Link href="/privacy/">privacy notes</Link>.
          </p>
        </div>
        <div className={styles.list}>
          {items.map((item) => (
            <details key={item.q} className={styles.item}>
              <summary className={styles.summary}>
                <span>{item.q}</span>
                <ChevronDown className={styles.chevron} size={20} aria-hidden="true" />
              </summary>
              <div className={styles.answer}>
                <p>{item.a}</p>
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
