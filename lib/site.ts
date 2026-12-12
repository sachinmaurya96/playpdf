// Site-wide configuration. The production origin is never hard-coded: set
// NEXT_PUBLIC_SITE_URL at build time once a domain is verified. Without it,
// builds are treated as staging (noindex, no absolute canonicals).
const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();

export const SITE_URL: string | null = raw ? raw.replace(/\/+$/, "") : null;
export const IS_INDEXABLE = SITE_URL !== null;

export const SITE_NAME = "PlayPDF";
export const TAGLINE = "Play with PDFs, not with your privacy.";
export const SITE_DESCRIPTION =
  "Merge, edit, convert and understand your PDFs directly in your browser. Your documents are processed on this device, with no uploads and no account.";

export function absoluteUrl(path: string): string | undefined {
  return SITE_URL ? `${SITE_URL}${path}` : undefined;
}
