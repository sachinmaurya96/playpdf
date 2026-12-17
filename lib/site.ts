// The verified public domain is the default, including builds on static hosts.
// Preview deployments must opt out of indexing, not lose their canonical origin.
export const PRODUCTION_URL = "https://playpdf.browserailab.com";
const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim() || PRODUCTION_URL;
const origin = new URL(raw);
if (
  !["https:", "http:"].includes(origin.protocol) ||
  origin.username || origin.password || origin.search || origin.hash ||
  origin.pathname !== "/"
) {
  throw new Error("NEXT_PUBLIC_SITE_URL must be an HTTP(S) origin without a path, credentials, query or fragment.");
}

export const SITE_URL = origin.origin;
export const IS_INDEXABLE =
  SITE_URL === PRODUCTION_URL &&
  process.env.NODE_ENV !== "development" &&
  process.env.PLAYPDF_NOINDEX !== "1" &&
  (!process.env.VERCEL_ENV || process.env.VERCEL_ENV === "production");

export const SITE_NAME = "PlayPDF";
export const TAGLINE = "Play with PDFs, not with your privacy.";
export const SITE_DESCRIPTION =
  "Free online PDF tools to merge, split, edit, compress and convert PDFs. Process files privately in your browser, with no uploads or account required.";

export function absoluteUrl(path: string): string {
  return new URL(path, `${SITE_URL}/`).toString();
}
