import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ShieldCheck, TriangleAlert } from "lucide-react";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { ToolCard } from "@/components/ui/ToolCard";
import { ToolMount } from "@/components/tools/ToolMount";
import { getCategory } from "@/lib/catalog";
import { getToolContent } from "@/lib/tool-content";
import { relatedTools, routedTools } from "@/lib/routes";
import { absoluteUrl, SITE_NAME } from "@/lib/site";
import styles from "./tool.module.css";

export const dynamicParams = false;

export function generateStaticParams() {
  return routedTools().map((t) => ({ tool: t.slug }));
}

type Props = { params: Promise<{ tool: string }> };

function resolve(slug: string) {
  const tool = routedTools().find((t) => t.slug === slug);
  const content = getToolContent(slug);
  if (!tool || !content) return null;
  return { tool, content };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tool: slug } = await params;
  const r = resolve(slug);
  if (!r) return {};
  const url = absoluteUrl(`/${slug}/`);
  const preview = r.tool.status === "planned";
  return {
    title: r.content.seoTitle,
    description: r.content.seoDescription,
    alternates: url ? { canonical: url } : undefined,
    robots: preview || r.tool.status === "experimental" ? { index: false, follow: true } : undefined,
    openGraph: {
      title: `${r.content.seoTitle} | ${SITE_NAME}`,
      description: r.content.seoDescription,
      url,
      siteName: SITE_NAME,
      type: "website",
    },
  };
}

export default async function ToolPage({ params }: Props) {
  const { tool: slug } = await params;
  const r = resolve(slug);
  if (!r) notFound();
  const { tool, content } = r;
  const category = getCategory(tool.category);
  const related = relatedTools(content.related);
  const url = absoluteUrl(`/${slug}/`);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "All tools", item: absoluteUrl("/dashboard/") },
        { "@type": "ListItem", position: 2, name: category.name, item: absoluteUrl(`/dashboard/?category=${category.id}`) },
        { "@type": "ListItem", position: 3, name: tool.name, item: url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: `${tool.name} — ${SITE_NAME}`,
      description: content.seoDescription,
      url,
      applicationCategory: "UtilitiesApplication",
      operatingSystem: "Any",
      browserRequirements: "Requires a modern browser with JavaScript and Web Workers.",
    },
  ];

  return (
    <>
      <Header current="tools" />
      <main id="main">
        <div className={`container ${styles.head}`}>
          <nav aria-label="Breadcrumb" className={styles.crumbs}>
            <ol>
              <li>
                <Link href="/dashboard/">All tools</Link>
              </li>
              <li>
                <Link href={`/dashboard/?category=${category.id}`}>{category.name}</Link>
              </li>
              <li aria-current="page">{tool.name}</li>
            </ol>
          </nav>
          <h1 className={styles.title}>{tool.name}</h1>
          <p className={`lead ${styles.summary}`}>{content.summary}</p>
          <p className={styles.local}>
            <ShieldCheck size={17} aria-hidden="true" />
            Local processing <span aria-hidden="true">·</span> No document uploads
          </p>
          {tool.status === "planned" && (
            <p className="note note-warning">
              <TriangleAlert size={18} aria-hidden="true" />
              Development preview: this tool hasn&apos;t passed its release checks yet.
            </p>
          )}
          {tool.status === "experimental" && (
            <p className="note note-warning">
              <TriangleAlert size={18} aria-hidden="true" />
              Experimental: works for many files but has known limits, listed below.
            </p>
          )}
        </div>

        <div className={`container ${styles.workspace}`}>
          <ToolMount tool={tool} related={related} />
        </div>

        <div className={`container ${styles.info}`}>
          <section aria-labelledby="howto-title" className={styles.howto}>
            <h2 id="howto-title" className={styles.h2}>
              How to use {tool.name}
            </h2>
            <ol className={styles.steps}>
              {content.steps.map(([title, body], i) => (
                <li key={title}>
                  <span className={styles.stepNum} aria-hidden="true">
                    {i + 1}
                  </span>
                  <div>
                    <h3>{title}</h3>
                    <p>{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <div className={styles.twoCol}>
            <section aria-labelledby="limits-title">
              <h2 id="limits-title" className={styles.h2}>
                Good to know
              </h2>
              <ul className={styles.limits}>
                {content.limitations.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              <p className={styles.formats}>
                <strong>Supported files:</strong> {content.formats}
              </p>
            </section>
            <section aria-labelledby="tool-faq-title">
              <h2 id="tool-faq-title" className={styles.h2}>
                Questions
              </h2>
              <div className={styles.faq}>
                {content.faqs.map((f) => (
                  <details key={f.q}>
                    <summary>{f.q}</summary>
                    <p>{f.a}</p>
                  </details>
                ))}
                <details>
                  <summary>Are my files uploaded?</summary>
                  <p>
                    No. {tool.name} runs in your browser on this device. Your files are read into memory, processed
                    by a background worker and never sent to a server. See <Link href="/privacy/">how privacy works</Link>.
                  </p>
                </details>
              </div>
            </section>
          </div>

          {related.length > 0 && (
            <section aria-labelledby="related-title">
              <h2 id="related-title" className={styles.h2}>
                Related tools
              </h2>
              <ul className={styles.related}>
                {related.map((t) => (
                  <li key={t.slug}>
                    <ToolCard tool={t} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </main>
      <Footer />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </>
  );
}
