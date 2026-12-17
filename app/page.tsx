import Link from "next/link";
import { ArrowRight, Check, PenLine, ShieldCheck } from "lucide-react";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { HeroScene } from "@/components/landing/HeroScene";
import { StudioPreview } from "@/components/landing/StudioPreview";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { PrivacyPanel } from "@/components/landing/PrivacyPanel";
import { Faq } from "@/components/landing/Faq";
import { ToolCard } from "@/components/ui/ToolCard";
import { popularTools, readyTools } from "@/lib/catalog";
import { JsonLd } from "@/components/site/JsonLd";
import { pageMetadata, SEO_PAGES } from "@/lib/seo";
import { webApplication } from "@/lib/structured-data";
import styles from "./page.module.css";

export const metadata = pageMetadata("/");

export default function HomePage() {
  const popular = popularTools();
  const readyCount = readyTools().length;

  return (
    <>
      <Header />
      <main id="main">
        <section className={`container ${styles.hero}`} aria-labelledby="hero-title">
          <div className={styles.heroText}>
            <p className="eyebrow">Free online PDF tools</p>
            <h1 id="hero-title" className={`display ${styles.heroTitle}`}>
              Play with PDFs, <span className={styles.accent}>not with your privacy.</span>
            </h1>
            <p className={`lead ${styles.heroLead}`}>
              Merge, edit, convert and understand your PDFs directly in your browser. Your documents stay on this
              device.
            </p>
            <div className={styles.heroActions}>
              <Link href="/studio/" className="btn btn-primary btn-lg">
                <PenLine size={18} aria-hidden="true" /> Launch PlayPDF Studio
              </Link>
              <Link href="/dashboard/" className="btn btn-secondary btn-lg">
                Explore all tools <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
            <p className={styles.assurance}>
              <ShieldCheck size={18} aria-hidden="true" />
              No account required <span aria-hidden="true">·</span> No document uploads
            </p>
          </div>
          <div className={styles.heroArt}>
            <HeroScene />
          </div>
        </section>

        <section className={`container ${styles.section}`} aria-labelledby="studio-title">
          <div className={styles.studio}>
            <div className={styles.studioText}>
              <p className="eyebrow">New · PlayPDF Studio</p>
              <h2 id="studio-title" className="section-title">
                Open once. Edit, annotate and organise in one place.
              </h2>
              <p className="lead">
                Studio is a complete PDF workspace in your browser. Add text, images and shapes, highlight and comment,
                reorder pages, redact and protect, then export, all without uploading anything.
              </p>
              <ul className={styles.studioList}>
                {[
                  "Text boxes, images, shapes and freehand drawing, including handwritten signatures",
                  "Highlight, underline and comment on the PDF's own text",
                  "Reorder, rotate, merge and number pages",
                  "Permanent redaction, passwords and metadata removal on export",
                  "Reloaded by accident? Your work is still there: Studio keeps it in this tab until you close it",
                ].map((t) => (
                  <li key={t}>
                    <Check size={16} aria-hidden="true" /> {t}
                  </li>
                ))}
              </ul>
              <div className={styles.heroActions}>
                <Link href="/studio/" className="btn btn-primary">
                  Launch PlayPDF Studio <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <Link href="/dashboard/" className="btn btn-secondary">
                  Explore all tools
                </Link>
              </div>
            </div>
            <StudioPreview />
          </div>
        </section>

        {popular.length > 0 && (
          <section className={`container ${styles.section}`} aria-labelledby="popular-title">
            <div className={styles.sectionHead}>
              <div>
                <h2 id="popular-title" className="section-title">
                  What would you like to do?
                </h2>
                <p className={`lead ${styles.sectionLead}`}>Everyday PDF tasks, handled on your device.</p>
              </div>
              <Link href="/dashboard/" className="text-link">
                Browse all {readyCount} tools <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
            <ul className={styles.toolGrid}>
              {popular.map((t) => (
                <li key={t.slug}>
                  <ToolCard tool={t} />
                </li>
              ))}
            </ul>
          </section>
        )}

        <HowItWorks />
        <PrivacyPanel />
        <Faq />

        <section className={`container ${styles.closing}`} aria-labelledby="closing-title">
          <div className={styles.closingInner}>
            <h2 id="closing-title" className={`section-title ${styles.closingTitle}`}>
              Your next PDF task starts here.
            </h2>
            <p className="lead">Pick a tool, choose a file on this device, and download the result.</p>
            <Link href="/dashboard/" className="btn btn-primary btn-lg">
              Explore all tools <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>
      <Footer />
      <JsonLd data={webApplication({
        path: "/",
        name: "PlayPDF",
        description: SEO_PAGES["/"].description,
        features: ["Merge PDFs", "Split PDFs", "Edit PDFs", "Compress PDFs", "Convert PDFs", "Process documents on your device"],
      })} />
    </>
  );
}
