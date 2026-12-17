import type { Metadata } from "next";
import { IS_INDEXABLE, SITE_DESCRIPTION, SITE_NAME, absoluteUrl } from "./site";

// A shared registry keeps page metadata, social cards and the sitemap aligned.
export const SEO_PAGES = {
  "/": {
    title: "Free Online PDF Tools: Edit, Merge & Convert",
    description: SITE_DESCRIPTION,
    imageTitle: "Your PDFs. Your device.",
    imageDescription: "Merge, split, edit and convert. All in your browser.",
  },
  "/dashboard/": {
    title: "All Free PDF Tools: Merge, Split, Compress & Convert",
    description: "Explore free PDF tools to merge, split, compress, convert, sign and organize documents. Your files stay on your device. No uploads or sign-up.",
    imageTitle: "Everyday PDF tools.",
    imageDescription: "Find the right tool. Keep your files on your device.",
  },
  "/studio/": {
    title: "Free Online PDF Editor — PlayPDF Studio",
    description: "Edit PDFs privately in PlayPDF Studio. Add text, images, signatures and notes, highlight, redact and organize pages. No document uploads or sign-up.",
    imageTitle: "Meet your PDF studio.",
    imageDescription: "Edit, annotate, sign and organize. One private workspace.",
  },
  "/about/": {
    title: "About PlayPDF: Private PDF Tools in Your Browser",
    description: "Learn how PlayPDF works: PDF tools that process files on your device, with no uploads or account. Read our principles and see the available tools.",
    imageTitle: "Built around your privacy.",
    imageDescription: "A private place to get everyday PDF work done.",
  },
  "/privacy/": {
    title: "Privacy: How PlayPDF Handles Your Files",
    description: "See how PlayPDF processes PDFs on your device, how Studio keeps work in your tab, and when optional AI models download. Your documents are never uploaded.",
    imageTitle: "Your files stay with you.",
    imageDescription: "Understand local processing, storage and optional AI downloads.",
  },
  "/accessibility/": {
    title: "Accessibility: Keyboard & Screen Reader Support",
    description: "Read about PlayPDF's keyboard controls, screen reader support, contrast and reduced motion, along with known accessibility limitations in PDF tools.",
    imageTitle: "A workspace for more people.",
    imageDescription: "Keyboard controls, readable design and clear limitations.",
  },
  "/terms/": {
    title: "Terms of Use",
    description: "Read the terms for using PlayPDF's browser-based PDF tools, including your responsibility for documents, tool limitations and open-source software.",
    imageTitle: "Clear terms. Simple tools.",
    imageDescription: "What to know when using PlayPDF.",
  },
  "/licenses/": {
    title: "Open-Source Software & Font Licenses",
    description: "Explore the open-source PDF engines, browser libraries and fonts used by PlayPDF, with links to their licenses and details of how each component is used.",
    imageTitle: "Built with open source.",
    imageDescription: "The libraries, engines and fonts behind PlayPDF.",
  },
} as const;

export type SeoPagePath = keyof typeof SEO_PAGES;

export function socialImagePath(path: string): string {
  return `/og/${path === "/" ? "home" : path.replace(/^\/+|\/+$/g, "")}.png`;
}

export function robotsMetadata(index = true): Metadata["robots"] {
  const canIndex = IS_INDEXABLE && index;
  return {
    index: canIndex,
    follow: true,
    googleBot: {
      index: canIndex,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  };
}

export function createMetadata({ path, title, description, index = true }: {
  path: string;
  title: string;
  description: string;
  index?: boolean;
}): Metadata {
  const fullTitle = `${title} | ${SITE_NAME}`;
  const image = {
    url: absoluteUrl(socialImagePath(path)),
    width: 1200,
    height: 630,
    alt: `${SITE_NAME} — ${title}`,
    type: "image/png",
  };
  return {
    // Absolute titles also brand the homepage, where layout templates do not apply.
    title: { absolute: fullTitle },
    description,
    alternates: { canonical: absoluteUrl(path) },
    robots: robotsMetadata(index),
    openGraph: {
      type: "website",
      locale: "en_US",
      siteName: SITE_NAME,
      title: fullTitle,
      description,
      url: absoluteUrl(path),
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [{ url: image.url, alt: image.alt }],
    },
  };
}

export function pageMetadata(path: SeoPagePath): Metadata {
  return createMetadata({ path, ...SEO_PAGES[path] });
}
